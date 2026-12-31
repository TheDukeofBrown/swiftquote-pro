// One-off set-up, super admin only: makes sure the QuoteProper product and its
// two prices exist in whichever Stripe account QUOTEPROPER_STRIPE_KEY belongs to.
// Safe to run again: it only creates what is missing.
import { getStripe, PRICE_LOOKUP_KEYS, StripeConfigError } from "../_shared/stripe.ts";
import { adminClient } from "../_shared/billing.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// The few Stripe fields this set-up script reads.
type PriceRow = {
  lookup_key: string | null;
  unit_amount: number | null;
  currency: string;
  recurring?: { interval?: string | null } | null;
  livemode: boolean;
  product: string | { id: string };
};
type ProductRow = { id: string; metadata?: Record<string, string> | null };

const PRICES = [
  { key: PRICE_LOOKUP_KEYS.monthly, amount: 2900, interval: "month" as const },
  { key: PRICE_LOOKUP_KEYS.yearly, amount: 29000, interval: "year" as const },
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const admin = adminClient();
    const { data: userData } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    if (!userData?.user) return json({ error: "Unauthorized" }, 401);
    const { data: role } = await admin
      .from("admin_users")
      .select("role")
      .eq("user_id", userData.user.id)
      .maybeSingle();
    if (role?.role !== "super_admin") return json({ error: "Forbidden" }, 403);

    const stripe = getStripe();
    const found = await stripe.prices.list({ lookup_keys: PRICES.map((p) => p.key), active: true, limit: 10 });
    const byKey = new Map<string, PriceRow>(found.data.map((p: PriceRow) => [p.lookup_key ?? "", p]));

    let productId =
      (found.data[0] && (typeof found.data[0].product === "string" ? found.data[0].product : found.data[0].product.id)) ||
      null;
    if (!productId) {
      const products = await stripe.products.list({ active: true, limit: 100 });
      productId = products.data.find((p: ProductRow) => p.metadata?.app === "quoteproper")?.id ?? null;
    }
    const created: string[] = [];
    if (!productId) {
      const product = await stripe.products.create({
        name: "QuoteProper",
        description: "Everything included. Unlimited quotes, one user.",
        metadata: { app: "quoteproper" },
      });
      productId = product.id;
      created.push("product");
    }

    const result: Record<string, unknown> = {};
    for (const p of PRICES) {
      let price: PriceRow | undefined = byKey.get(p.key);
      if (!price) {
        price = (await stripe.prices.create({
          product: productId,
          currency: "gbp",
          unit_amount: p.amount,
          recurring: { interval: p.interval },
          lookup_key: p.key,
        })) as PriceRow;
        created.push(p.key);
      }
      result[p.key] = {
        amount: price.unit_amount,
        currency: price.currency,
        interval: price.recurring?.interval,
        livemode: price.livemode,
      };
    }

    return json({ created, prices: result });
  } catch (e) {
    if (e instanceof StripeConfigError) return json({ error: e.message }, 500);
    console.error("[STRIPE-SETUP] ERROR", (e as Error).message);
    return json({ error: "Stripe set-up failed." }, 500);
  }
});
