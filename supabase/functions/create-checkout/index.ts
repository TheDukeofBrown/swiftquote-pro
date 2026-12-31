// Starts Stripe Checkout for the one QuoteProper plan.
// The browser may only say "monthly" or "yearly". Everything else is decided here.
import { z } from "https://esm.sh/zod@3.23.8";
import { getEmailConfig, MissingConfigError } from "../_shared/email.ts";
import { createPortalUrl, getStripe, PRICE_LOOKUP_KEYS, StripeConfigError } from "../_shared/stripe.ts";
import { ensureCustomer, getOwnCompany, HttpError } from "../_shared/billing.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BodySchema = z.object({ interval: z.enum(["monthly", "yearly"]) }).strict();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const HOURS_48 = 48 * 60 * 60 * 1000;
const LIVE_STATUSES = ["trialing", "active", "past_due", "unpaid", "incomplete", "paused"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const ctx = await getOwnCompany(req);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Choose monthly or yearly." }, 400);

    const stripe = getStripe();
    const { frontendUrl } = getEmailConfig(["FRONTEND_URL"]);
    const customerId = (await ensureCustomer(stripe, ctx, true))!;

    // One subscription per company: send them to the portal instead.
    const existing = await stripe.subscriptions.list({ customer: customerId, status: "all", limit: 20 });
    if (existing.data.some((s: { status: string }) => LIVE_STATUSES.includes(s.status))) {
      const url = await createPortalUrl(stripe, customerId, `${frontendUrl}/billing`);
      return json({ url, portal: true });
    }

    const prices = await stripe.prices.list({
      lookup_keys: [PRICE_LOOKUP_KEYS[parsed.data.interval]],
      active: true,
      limit: 1,
    });
    const price = prices.data[0];
    if (!price) {
      console.error("[CREATE-CHECKOUT] No active price for", PRICE_LOOKUP_KEYS[parsed.data.interval]);
      return json({ error: "The plan isn't set up in Stripe yet." }, 500);
    }

    // No second trial. With more than 48 hours of trial left, billing starts
    // when the trial ends; otherwise the first payment is taken now.
    const trialEnd = ctx.subscription.trial_ends_at ? new Date(ctx.subscription.trial_ends_at).getTime() : 0;
    const deferUntil = trialEnd - Date.now() > HOURS_48 ? Math.floor(trialEnd / 1000) : undefined;

    const metadata = { company_id: ctx.company.id };
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: price.id, quantity: 1 }],
      subscription_data: { metadata, ...(deferUntil ? { trial_end: deferUntil } : {}) },
      metadata,
      // Always charge and show the price in pounds, wherever the buyer is.
      adaptive_pricing: { enabled: false },
      success_url: `${frontendUrl}/billing?success=true`,
      cancel_url: `${frontendUrl}/billing?canceled=true`,
    });

    return json({ url: session.url, portal: false });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof StripeConfigError || e instanceof MissingConfigError) {
      console.error("[CREATE-CHECKOUT]", e.message);
      return json({ error: "Billing isn't set up yet." }, 500);
    }
    console.error("[CREATE-CHECKOUT] ERROR", (e as Error).message);
    return json({ error: "Couldn't start checkout. Try again." }, 500);
  }
});
