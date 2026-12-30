// Shared Stripe helpers for billing and both webhooks.
import Stripe from "https://esm.sh/stripe@18.5.0";

export class StripeConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeConfigError";
  }
}

/**
 * The only place a Stripe client is created. It reads QUOTEPROPER_STRIPE_KEY
 * and nothing else. Only sandbox keys are accepted until the project secret
 * STRIPE_ALLOW_LIVE is set to "true".
 */
export function getStripe(): Stripe {
  const key = (Deno.env.get("QUOTEPROPER_STRIPE_KEY") || "").trim();
  if (!key) throw new StripeConfigError("QUOTEPROPER_STRIPE_KEY is not set.");
  const sandbox = key.startsWith("sk_test_") || key.startsWith("rk_test_");
  if (!sandbox && Deno.env.get("STRIPE_ALLOW_LIVE") !== "true") {
    throw new StripeConfigError("QUOTEPROPER_STRIPE_KEY is not a sandbox key. Only sandbox keys are allowed for now.");
  }
  return new Stripe(key, {
    apiVersion: "2025-08-27.basil",
    httpClient: Stripe.createFetchHttpClient(),
  });
}

/** The one plan's two prices, found in Stripe by lookup key (no price IDs in code). */
export const PRICE_LOOKUP_KEYS = {
  monthly: "quoteproper_monthly",
  yearly: "quoteproper_yearly",
} as const;

export function intervalFromLookupKey(key: string | null | undefined): "month" | "year" | null {
  if (key === PRICE_LOOKUP_KEYS.monthly) return "month";
  if (key === PRICE_LOOKUP_KEYS.yearly) return "year";
  return null;
}

export const idOf = (v: unknown): string | null =>
  typeof v === "string" ? v : v && typeof v === "object" && typeof (v as { id?: unknown }).id === "string"
    ? (v as { id: string }).id
    : null;

export const isoFromUnix = (v: unknown): string | null =>
  typeof v === "number" && v > 0 ? new Date(v * 1000).toISOString() : null;

const plain = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * Reads a webhook request and proves Stripe sent it. Everything is refused
 * while the secret is missing, and anything without a valid signature.
 */
export async function readSignedEvent(
  req: Request,
  secretName: "STRIPE_WEBHOOK_SECRET" | "STRIPE_CONNECT_WEBHOOK_SECRET"
): Promise<{ event: Stripe.Event; stripe: Stripe } | { response: Response }> {
  if (req.method !== "POST") return { response: plain({ error: "Method not allowed" }, 405) };

  const secret = (Deno.env.get(secretName) || "").trim();
  if (!secret) {
    console.error(`${secretName} is not set: refusing the request`);
    return { response: plain({ error: "Webhook is not set up yet" }, 503) };
  }

  let stripe: Stripe;
  try {
    stripe = getStripe();
  } catch (e) {
    console.error((e as Error).message);
    return { response: plain({ error: "Stripe is not set up" }, 503) };
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) return { response: plain({ error: "Missing signature" }, 400) };

  const body = await req.text();
  try {
    const event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      secret,
      undefined,
      Stripe.createSubtleCryptoProvider()
    );
    return { event, stripe };
  } catch (e) {
    console.error("Signature check failed:", (e as Error).message);
    return { response: plain({ error: "Invalid signature" }, 400) };
  }
}

// deno-lint-ignore no-explicit-any
type Admin = any;

/** Records the event. Returns false when it has been handled before. */
export async function claimEvent(admin: Admin, event: Stripe.Event, source: "billing" | "connect"): Promise<boolean> {
  const { error } = await admin.from("stripe_events").insert({
    event_id: event.id,
    source,
    event_type: event.type,
    event_created: isoFromUnix(event.created),
  });
  if (!error) return true;
  if (error.code === "23505") return false;
  throw new Error(`Could not record the event: ${error.message}`);
}

/** Forget a failed event so Stripe's retry is handled again. */
export async function releaseEvent(admin: Admin, eventId: string): Promise<void> {
  const { error } = await admin.from("stripe_events").delete().eq("event_id", eventId);
  if (error) console.error("Could not release event", eventId, error.message);
}

/** Opens the billing portal, creating the portal settings the first time. */
export async function createPortalUrl(stripe: Stripe, customerId: string, returnUrl: string): Promise<string> {
  try {
    const session = await stripe.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl });
    return session.url;
  } catch (e) {
    const message = (e as Error).message || "";
    if (!/default configuration has not been created|No configuration provided/i.test(message)) throw e;
    const configuration = await stripe.billingPortal.configurations.create({
      business_profile: { headline: "QuoteProper billing" },
      features: {
        payment_method_update: { enabled: true },
        invoice_history: { enabled: true },
        customer_update: { enabled: true, allowed_updates: ["email", "name", "address"] },
        subscription_cancel: { enabled: true, mode: "at_period_end" },
      },
    });
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
      configuration: configuration.id,
    });
    return session.url;
  }
}
