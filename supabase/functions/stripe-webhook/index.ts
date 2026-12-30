// Stripe webhook for QuoteProper's own subscriptions (the platform account).
// Payments on tradesmen's connected accounts go to stripe-connect-webhook.
import { createClient } from "npm:@supabase/supabase-js@2";
import type Stripe from "https://esm.sh/stripe@18.5.0";
import {
  claimEvent,
  idOf,
  intervalFromLookupKey,
  isoFromUnix,
  readSignedEvent,
  releaseEvent,
} from "../_shared/stripe.ts";
import { paidUpUntil } from "./paid-up.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const log = (step: string, details?: Record<string, unknown>) =>
  console.log(`[STRIPE-WEBHOOK] ${step}${details ? ` - ${JSON.stringify(details)}` : ""}`);

const HANDLED = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
]);

function mapStatus(status: string): "trialing" | "active" | "past_due" | "canceled" | "expired" {
  switch (status) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
      return "past_due";
    case "canceled":
      return "canceled";
    default:
      // unpaid, incomplete, incomplete_expired, paused
      return "expired";
  }
}

function subscriptionIdFrom(event: Stripe.Event): string | null {
  // deno-lint-ignore no-explicit-any
  const object = event.data.object as any;
  if (event.type === "checkout.session.completed") {
    return object.mode === "subscription" ? idOf(object.subscription) : null;
  }
  if (event.type.startsWith("customer.subscription.")) return idOf(object);
  // Invoices: the subscription sits under parent in this API version.
  return idOf(object?.parent?.subscription_details?.subscription);
}

Deno.serve(async (req) => {
  const signed = await readSignedEvent(req, "STRIPE_WEBHOOK_SECRET");
  if ("response" in signed) return signed.response;
  const { event, stripe } = signed;

  if (event.account) {
    console.error("[STRIPE-WEBHOOK] Connected-account event sent to the subscriptions webhook; ignored", event.type);
    return json({ received: true, ignored: "connected account event" });
  }
  if (!HANDLED.has(event.type)) return json({ received: true, ignored: event.type });

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let fresh: boolean;
  try {
    fresh = await claimEvent(admin, event, "billing");
  } catch (e) {
    console.error("[STRIPE-WEBHOOK]", (e as Error).message);
    return json({ error: "Could not record the event" }, 500);
  }
  if (!fresh) {
    log("Repeated event ignored", { id: event.id, type: event.type });
    return json({ received: true, duplicate: true });
  }

  try {
    const subscriptionId = subscriptionIdFrom(event);
    if (!subscriptionId) {
      log("No subscription on this event", { id: event.id, type: event.type });
      return json({ received: true });
    }

    // Always save what Stripe says now, not what this event said then, so
    // late or out-of-order events can't put old data back.
    const sub = await stripe.subscriptions.retrieve(subscriptionId, { expand: ["latest_invoice"] });
    const customerId = idOf(sub.customer);

    const { data: row, error: rowError } = await admin
      .from("subscriptions")
      .select("id, company_id, stripe_subscription_id, stripe_subscription_created, past_due_since")
      .eq("stripe_customer_id", customerId)
      .maybeSingle();
    if (rowError) throw new Error(`Subscription lookup failed: ${rowError.message}`);
    if (!row) {
      console.error("[STRIPE-WEBHOOK] No company has this Stripe customer; nothing saved", { customerId, subscriptionId });
      return json({ received: true });
    }

    const createdAt = isoFromUnix(sub.created);
    if (
      row.stripe_subscription_id &&
      row.stripe_subscription_id !== sub.id &&
      row.stripe_subscription_created &&
      createdAt &&
      new Date(row.stripe_subscription_created) > new Date(createdAt)
    ) {
      log("Event for an older subscription ignored", { subscriptionId, saved: row.stripe_subscription_id });
      return json({ received: true, ignored: "older subscription" });
    }

    // deno-lint-ignore no-explicit-any
    const item = sub.items.data[0] as any;
    const status = mapStatus(sub.status);
    const interval = intervalFromLookupKey(item?.price?.lookup_key);

    const update: Record<string, unknown> = {
      stripe_subscription_id: sub.id,
      stripe_subscription_created: createdAt,
      status,
      current_period_start: isoFromUnix(item?.current_period_start),
      current_period_end: paidUpUntil(
        status,
        isoFromUnix(item?.current_period_end),
        isoFromUnix(sub.ended_at),
        // deno-lint-ignore no-explicit-any
        typeof sub.latest_invoice === "object" ? (sub.latest_invoice as any)?.status ?? null : null
      ),
      cancel_at_period_end: status !== "canceled" && (sub.cancel_at_period_end === true || !!sub.cancel_at),
      canceled_at: isoFromUnix(sub.canceled_at),
      past_due_since: status === "past_due" ? row.past_due_since ?? isoFromUnix(event.created) : null,
      updated_at: new Date().toISOString(),
    };
    if (interval) {
      update.plan = "pro";
      update.billing_interval = interval;
    } else {
      console.error("[STRIPE-WEBHOOK] Unrecognised price; plan left unchanged", {
        lookup_key: item?.price?.lookup_key ?? null,
        price: item?.price?.id ?? null,
      });
    }

    const { error: saveError } = await admin.from("subscriptions").update(update).eq("id", row.id);
    if (saveError) throw new Error(`Save failed: ${saveError.message}`);

    log("Subscription saved", { company: row.company_id, status, interval, type: event.type });
    return json({ received: true });
  } catch (e) {
    // Let Stripe try again.
    console.error("[STRIPE-WEBHOOK] ERROR", (e as Error).message);
    await releaseEvent(admin, event.id);
    return json({ error: "Could not process the event" }, 500);
  }
});
