// Closes an account for good: ends the plan in Stripe, then deletes the
// business, everything under it, its sign-in and its files.
// The owner closes their own. The super admin can close one that asked by email.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { adminClient, getOwnCompany, HttpError } from "../_shared/billing.ts";
import { getStripe } from "../_shared/stripe.ts";
import { endBilling } from "./end-billing.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BodySchema = z.object({
  // The business name, typed out.
  confirm: z.string().max(300),
  // Super admin only.
  companyId: z.string().uuid().optional(),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const plainName = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();

/** Removes the account's own folder of files. Storage has to be asked; the database can't do it. */
async function removeFiles(admin: ReturnType<typeof adminClient>, userId: string): Promise<boolean> {
  const bucket = admin.storage.from("company-logos");
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data, error } = await bucket.list(userId, { limit: 1000 });
    if (!error && data.length === 0) return true;
    if (!error) await bucket.remove(data.map((file) => `${userId}/${file.name}`));
  }
  const { data, error } = await bucket.list(userId, { limit: 1 });
  return !error && data.length === 0;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  let planEnded = false;
  try {
    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Type your business name to confirm." }, 400);
    const { confirm, companyId } = parsed.data;

    const admin = adminClient();
    let company: { id: string };
    if (companyId) {
      // Proved by the database with the caller's own sign-in, and written to the audit log.
      const caller = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
        auth: { persistSession: false },
      });
      const { error } = await caller.rpc("admin_request_close_company", { p_company_id: companyId, p_confirm: confirm });
      if (error?.code === "22023") return json({ error: "That isn't the business name. Nothing has been deleted." }, 400);
      if (error) return json({ error: "Only the super admin can close an account." }, 403);
      company = { id: companyId };
    } else {
      const own = await getOwnCompany(req);
      company = own.company;
      if (plainName(confirm) !== plainName(own.company.business_name)) {
        return json({ error: "That isn't your business name. Nothing has been deleted." }, 400);
      }
      const { data: flags, error } = await admin
        .from("company_flags")
        .select("is_locked")
        .eq("company_id", company.id)
        .maybeSingle();
      if (error) throw new HttpError(500, "Couldn't check your account. Try again.");
      if (flags?.is_locked) return json({ error: "Your account is locked, so contact us to close it." }, 403);
    }

    // Refuse an admin's own account before Stripe is touched.
    const { data: owner } = await admin.from("companies").select("user_id").eq("id", company.id).single();
    const { data: adminRow, error: adminError } = await admin
      .from("admin_users")
      .select("user_id")
      .eq("user_id", owner?.user_id)
      .maybeSingle();
    if (adminError || !owner) throw new HttpError(500, "Couldn't check the account. Try again.");
    if (adminRow) return json({ error: "An admin's own account can't be closed here." }, 403);

    // Money first: if the plan can't be ended, nothing is deleted.
    const { data: subscription, error: subError } = await admin
      .from("subscriptions")
      .select("stripe_customer_id")
      .eq("company_id", company.id)
      .maybeSingle();
    if (subError) throw new HttpError(500, "Couldn't load the plan. Nothing has been deleted.");
    if (subscription?.stripe_customer_id) {
      try {
        planEnded = (await endBilling(getStripe(), subscription.stripe_customer_id)) === "ended";
      } catch (e) {
        console.error("close-account: the plan could not be ended", (e as Error).message);
        return json({ error: "We couldn't cancel the plan with Stripe, so nothing has been deleted. Try again in a few minutes." }, 502);
      }
    }

    const { data: closed, error: closeError } = await admin.rpc("close_company", {
      p_company_id: company.id,
      p_closed_by: companyId ? "admin" : "owner",
    });
    if (closeError) {
      console.error("close-account: delete failed", closeError.message);
      throw new HttpError(500, "nothing deleted");
    }

    // The account is gone by now. A file that won't go is recorded, not hidden.
    const filesRemoved = await removeFiles(admin, closed.user_id).catch(() => false);
    if (filesRemoved) await admin.from("account_closures").update({ files_removed: true }).eq("id", closed.closure_id);
    else console.error("close-account: files left behind for closure", closed.closure_id);

    return json({ closed: true });
  } catch (e) {
    if (e instanceof HttpError && e.message !== "nothing deleted") return json({ error: e.message }, e.status);
    if (!(e instanceof HttpError)) console.error("close-account:", (e as Error).message);
    return json(
      {
        error: planEnded
          ? "Your plan is cancelled, but we couldn't delete the account. Nothing has been deleted yet. Try again in a few minutes."
          : "We couldn't close the account. Nothing has been deleted. Try again in a few minutes.",
      },
      500
    );
  }
});
