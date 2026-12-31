// Opens the Stripe billing portal for the signed-in user's company,
// using the Stripe customer we saved. Never looked up by email.
import { getEmailConfig, MissingConfigError } from "../_shared/email.ts";
import { createPortalUrl, getStripe, StripeConfigError } from "../_shared/stripe.ts";
import { ensureCustomer, getOwnCompany, HttpError } from "../_shared/billing.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const ctx = await getOwnCompany(req);
    const stripe = getStripe();
    const { frontendUrl } = getEmailConfig(["FRONTEND_URL"]);

    const customerId = await ensureCustomer(stripe, ctx, false);
    if (!customerId) return json({ error: "You haven't subscribed yet." }, 400);

    const url = await createPortalUrl(stripe, customerId, `${frontendUrl}/billing`);
    return json({ url });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    if (e instanceof StripeConfigError || e instanceof MissingConfigError) {
      console.error("[CUSTOMER-PORTAL]", e.message);
      return json({ error: "Billing isn't set up yet." }, 500);
    }
    console.error("[CUSTOMER-PORTAL] ERROR", (e as Error).message);
    return json({ error: "Couldn't open billing. Try again." }, 500);
  }
});
