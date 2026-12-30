// Stripe Connect webhook (Accounts v2): events from tradesmen's connected accounts only.
// QuoteProper's own subscriptions go to stripe-webhook.
// Refuses everything without a valid STRIPE_CONNECT_WEBHOOK_SECRET signature.
// Handles: checkout.session.completed (mark payment paid + accept quote + email trade),
//          account.updated (sync connect status).
import type Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2";
import { claimEvent, readSignedEvent, releaseEvent } from "../_shared/stripe.ts";
import { escapeHtml, getEmailConfig } from "../_shared/email.ts";
import { isPossibleDoublePayment } from "./match-payment.ts";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const gbp = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(n);

async function notifyTradeOfBookingPayment(
  // deno-lint-ignore no-explicit-any
  admin: any,
  paymentId: string
) {
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) {
    console.log("[CONNECT-WH] No RESEND_API_KEY, skipping email");
    return;
  }

  const { data: payment } = await admin
    .from("quote_payments")
    .select("id, quote_id, company_id, stage_label, amount")
    .eq("id", paymentId)
    .maybeSingle();
  if (!payment) return;

  const { data: quote } = await admin
    .from("quotes")
    .select("id, reference, customer_name, total")
    .eq("id", payment.quote_id)
    .maybeSingle();
  const { data: company } = await admin
    .from("companies")
    .select("id, business_name, email")
    .eq("id", payment.company_id)
    .maybeSingle();
  if (!quote || !company?.email) return;

  // The sender address comes from secrets only; stop here with a clear error
  // if it is missing. The payment itself is already recorded.
  let fromEmail: string;
  try {
    fromEmail = getEmailConfig(["FROM_EMAIL"]).fromEmail;
  } catch (e) {
    console.error("[CONNECT-WH] " + (e as Error).message + " Booking payment email not sent.");
    return;
  }

  const amount = Number(payment.amount);
  const total = Number(quote.total);
  const remainder = Math.max(total - amount, 0);

  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `QuoteProper <${fromEmail}>`,
        to: [company.email],
        subject: `Booking payment received — ${String(quote.reference).replace(/[\r\n]+/g, " ")}`,
        html: `
          <h2>Booking payment received</h2>
          <p><strong>${escapeHtml(quote.customer_name)}</strong> accepted your quote
          ${escapeHtml(quote.reference)} for <strong>${gbp(total)}</strong> and paid
          <strong>${gbp(amount)}</strong>.</p>
          <p>Balance of <strong>${gbp(remainder)}</strong> due on completion.</p>
        `,
      }),
    });
  } catch (e) {
    console.error("[CONNECT-WH] email send failed", (e as Error).message);
  }
}

Deno.serve(async (req) => {
  const signed = await readSignedEvent(req, "STRIPE_CONNECT_WEBHOOK_SECRET");
  if ("response" in signed) return signed.response;
  const { event } = signed;

  if (!event.account) {
    console.error("[CONNECT-WH] Platform event sent to the connected-accounts webhook; ignored", event.type);
    return json({ received: true, ignored: "not a connected account event" });
  }
  if (event.type !== "checkout.session.completed" && event.type !== "account.updated") {
    return json({ received: true, ignored: event.type });
  }

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let fresh: boolean;
  try {
    fresh = await claimEvent(admin, event, "connect");
  } catch (e) {
    console.error("[CONNECT-WH]", (e as Error).message);
    return json({ error: "Could not record the event" }, 500);
  }
  if (!fresh) return json({ received: true, duplicate: true });

  console.log("[CONNECT-WH]", event.type, event.account);

  try {
    if (event.type === "account.updated") {
      const acct = event.data.object as Stripe.Account;
      if (acct.id !== event.account) return json({ received: true, ignored: "account mismatch" });
      const status =
        acct.charges_enabled && acct.payouts_enabled && acct.details_submitted ? "active" : "pending";
      const { error } = await admin
        .from("companies")
        .update({ stripe_connect_status: status })
        .eq("stripe_account_id", acct.id);
      if (error) throw new Error(`Account status save failed: ${error.message}`);
      return json({ received: true });
    }

    const s = event.data.object as Stripe.Checkout.Session;
    const reject = (why: string) => {
      console.error("[CONNECT-WH] Payment not recorded:", why, { session: s.id, account: event.account });
      return json({ received: true, ignored: why });
    };

    // Our own saved record decides, not what the event claims.
    const PAYMENT_COLUMNS = "id, quote_id, company_id, amount, currency, status, stripe_checkout_session_id";
    const { data: bySession, error: paymentError } = await admin
      .from("quote_payments")
      .select(PAYMENT_COLUMNS)
      .eq("stripe_checkout_session_id", s.id)
      .maybeSingle();
    if (paymentError) throw new Error(`Payment lookup failed: ${paymentError.message}`);
    let payment = bySession;

    // A checkout opened before a newer one replaced it on our record: find the
    // payment by the id we put on the session. Every check below still applies.
    if (!payment) {
      const metaId = s.metadata?.quote_payment_id;
      if (metaId && UUID.test(metaId)) {
        const { data: byMeta, error: metaError } = await admin
          .from("quote_payments")
          .select(PAYMENT_COLUMNS)
          .eq("id", metaId)
          .maybeSingle();
        if (metaError) throw new Error(`Payment lookup failed: ${metaError.message}`);
        payment = byMeta;
        if (payment) console.log("[CONNECT-WH] Payment found by its id, not its saved session", { session: s.id, payment: payment.id });
      }
    }
    if (!payment) return reject("no saved payment has this checkout session");
    if (s.metadata?.quote_payment_id && s.metadata.quote_payment_id !== payment.id) {
      return reject("payment id does not match the saved session");
    }

    const { data: company, error: companyError } = await admin
      .from("companies")
      .select("id, stripe_account_id")
      .eq("id", payment.company_id)
      .maybeSingle();
    if (companyError) throw new Error(`Company lookup failed: ${companyError.message}`);
    if (!company?.stripe_account_id || company.stripe_account_id !== event.account) {
      return reject("connected account does not belong to this quote's company");
    }
    if (s.mode !== "payment" || s.payment_status !== "paid") return reject("session is not paid");
    if (s.amount_total !== Math.round(Number(payment.amount) * 100)) return reject("amount does not match");
    if (String(s.currency || "").toLowerCase() !== String(payment.currency || "").toLowerCase()) {
      return reject("currency does not match");
    }

    // Already paid through another checkout: the customer may have paid twice.
    // The record is left exactly as it is for a person to sort out.
    if (isPossibleDoublePayment(payment, s.id)) {
      console.error("[CONNECT-WH] POSSIBLE DOUBLE PAYMENT: this payment is already marked paid by a different checkout. Record not changed.", {
        payment_id: payment.id,
        quote_id: payment.quote_id,
        company_id: payment.company_id,
        paid_by_session: payment.stripe_checkout_session_id,
        second_session: s.id,
        second_payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : null,
        amount_total: s.amount_total,
        account: event.account,
      });
      return json({ received: true, ignored: "possible double payment" });
    }

    if (payment.status !== "paid") {
      const { error } = await admin
        .from("quote_payments")
        .update({
          status: "paid",
          paid_at: new Date().toISOString(),
          stripe_checkout_session_id: s.id,
          stripe_payment_intent_id: typeof s.payment_intent === "string" ? s.payment_intent : null,
        })
        .eq("id", payment.id);
      if (error) throw new Error(`Payment save failed: ${error.message}`);
    }

    // Paying accepts the quote, unless the customer already answered.
    const { error: acceptError } = await admin
      .from("quotes")
      .update({ status: "accepted", accepted_at: new Date().toISOString() })
      .eq("id", payment.quote_id)
      .in("status", ["sent", "viewed"]);
    if (acceptError) throw new Error(`Quote save failed: ${acceptError.message}`);

    const { error: eventError } = await admin.from("quote_events").insert({
      company_id: payment.company_id,
      quote_id: payment.quote_id,
      event_type: "payment_received",
      payload: { session_id: s.id, amount_total: s.amount_total, payment_id: payment.id },
    });
    if (eventError) console.error("[CONNECT-WH] event log failed", eventError.message);

    await notifyTradeOfBookingPayment(admin, payment.id);
    return json({ received: true });
  } catch (e) {
    console.error("[CONNECT-WH] handler error", (e as Error).message);
    await releaseEvent(admin, event.id);
    return json({ error: "Could not process the event" }, 500);
  }
});
