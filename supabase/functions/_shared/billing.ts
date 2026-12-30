// Finds the signed-in user's company and its Stripe customer.
import { createClient } from "npm:@supabase/supabase-js@2";
import type Stripe from "https://esm.sh/stripe@18.5.0";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export function adminClient() {
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
}

/** The company comes from the signed-in user, never from the request body. */
export async function getOwnCompany(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) throw new HttpError(401, "Unauthorized");
  const admin = adminClient();
  const { data: userData, error: userError } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
  const user = userData?.user;
  if (userError || !user) throw new HttpError(401, "Unauthorized");

  const { data: company, error: companyError } = await admin
    .from("companies")
    .select("id, business_name, email")
    .eq("user_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (companyError) throw new HttpError(500, "Couldn't load your account.");
  if (!company) throw new HttpError(404, "Set up your business first.");

  const { data: subscription, error: subError } = await admin
    .from("subscriptions")
    .select("id, status, trial_ends_at, stripe_customer_id, stripe_subscription_id")
    .eq("company_id", company.id)
    .maybeSingle();
  if (subError || !subscription) throw new HttpError(500, "Couldn't load your plan.");

  return { admin, user, company, subscription };
}

/**
 * Our saved Stripe customer for this company. Never looked up by email.
 * One is created (and saved) the first time, or if the saved one is gone.
 */
export async function ensureCustomer(
  stripe: Stripe,
  ctx: Awaited<ReturnType<typeof getOwnCompany>>,
  create: boolean
): Promise<string | null> {
  const saved = ctx.subscription.stripe_customer_id;
  if (saved) {
    try {
      const customer = await stripe.customers.retrieve(saved);
      if (!(customer as { deleted?: boolean }).deleted) return saved;
    } catch (e) {
      if ((e as { code?: string }).code !== "resource_missing") throw e;
    }
  }
  if (!create) return null;

  const customer = await stripe.customers.create({
    email: ctx.user.email ?? ctx.company.email ?? undefined,
    name: ctx.company.business_name,
    metadata: { company_id: ctx.company.id },
  });
  const { error } = await ctx.admin
    .from("subscriptions")
    .update({ stripe_customer_id: customer.id, stripe_subscription_id: null, stripe_subscription_created: null })
    .eq("id", ctx.subscription.id);
  if (error) throw new HttpError(500, "Couldn't save your billing details. Try again.");
  return customer.id;
}
