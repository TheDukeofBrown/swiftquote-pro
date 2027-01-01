// Public endpoint: starts Stripe Checkout for a booking or staged payment on a
// sent quote. Direct charge on the tradesman's connected account.
// The amount and the stage always come from the saved quote, never the browser.
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";
import { getStripe, StripeConfigError } from "../_shared/stripe.ts";
import { hasRunOut } from "../_shared/quote-dates.ts";
import { savedSessionAction } from "./saved-session.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Anything else in the body (amount, stage, payment id) is ignored.
const BodySchema = z.object({ token: z.string().uuid() });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const refuse = (message: string) => json({ error: message }, 400);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const stripe = getStripe();
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return refuse("Invalid link");
    const { token } = parsed.data;

    const { data: tok } = await admin
      .from("quote_tokens")
      .select("quote_id, expires_at, revoked_at")
      .eq("token", token)
      .maybeSingle();
    if (!tok || tok.revoked_at) return refuse("Invalid link");
    if (tok.expires_at && new Date(tok.expires_at) < new Date()) return refuse("This link has expired");

    const { data: quote } = await admin
      .from("quotes")
      .select("id, reference, status, valid_until, company_id, customer_email, total, payment_mode, booking_payment_amount, staged_payments")
      .eq("id", tok.quote_id)
      .maybeSingle();
    if (!quote) return refuse("Quote not found");
    if (quote.status === "draft") return refuse("This quote hasn't been sent yet");
    if (quote.status === "declined") return refuse("This quote was declined");
    // Paying the first stage accepts the quote. Later stages of an accepted one can still be paid.
    if (quote.status !== "accepted" && hasRunOut(quote.valid_until)) {
      return refuse("This quote has run out. Ask the business for an up-to-date price.");
    }

    const { data: company } = await admin
      .from("companies")
      .select("id, business_name, stripe_account_id, stripe_connect_status")
      .eq("id", quote.company_id)
      .maybeSingle();
    if (!company?.stripe_account_id || company.stripe_connect_status !== "active") {
      return refuse("Online payment isn't available for this quote");
    }

    const { data: payments, error: paymentsError } = await admin
      .from("quote_payments")
      .select("id, stage_label, amount, status, stripe_checkout_session_id")
      .eq("quote_id", quote.id);
    if (paymentsError) throw paymentsError;
    const isPaid = (label: string) => (payments || []).some((p) => p.stage_label === label && p.status === "paid");

    // What is due, from the saved quote only.
    let label: string | null = null;
    let amount = 0;
    if (quote.payment_mode === "booking") {
      label = "Booking payment";
      amount = Number(quote.booking_payment_amount || 0);
      if (isPaid(label)) return refuse("This payment has already been made");
    } else if (quote.payment_mode === "staged") {
      const stages = Array.isArray(quote.staged_payments)
        ? (quote.staged_payments as Array<{ label?: unknown; amount?: unknown }>)
        : [];
      const next = stages.find((s) => typeof s.label === "string" && s.label && !isPaid(s.label as string));
      if (!next) return refuse("Every stage has already been paid");
      label = next.label as string;
      amount = Number(next.amount || 0);
    } else {
      return refuse("No online payment is due on this quote");
    }
    amount = Math.round(amount * 100) / 100;
    if (!(amount > 0) || amount > Number(quote.total)) return refuse("No payment amount is set on this quote");

    // One pending row per stage, always carrying the saved amount.
    let payment = (payments || []).find((p) => p.stage_label === label && p.status === "pending") ?? null;
    const stripeAccount = company.stripe_account_id;
    const amountPence = Math.round(amount * 100);

    // A checkout already opened for this payment is reused, replaced or, if it
    // has been paid, final. It is never silently overwritten.
    if (payment?.stripe_checkout_session_id) {
      const savedId = payment.stripe_checkout_session_id as string;
      const fetchSaved = async () => {
        try {
          return await stripe.checkout.sessions.retrieve(savedId, {}, { stripeAccount });
        } catch (e) {
          // A session Stripe doesn't know on this account can't be paid.
          if ((e as { code?: string }).code === "resource_missing") return null;
          throw e;
        }
      };
      let saved = await fetchSaved();
      let action = savedSessionAction(saved, amountPence);
      if (action === "reuse") return json({ url: saved!.url });
      if (action === "expire") {
        try {
          await stripe.checkout.sessions.expire(savedId, {}, { stripeAccount });
        } catch (e) {
          // It may have been paid or closed in the meantime: look again.
          console.error("[BOOKING-CHECKOUT] Could not expire session", savedId, (e as Error).message);
          saved = await fetchSaved();
          action = savedSessionAction(saved, amountPence);
          if (action === "reuse" || action === "expire") throw e;
        }
      }
      if (action === "already_paid") return refuse("This payment has already been made");
    }

    if (payment) {
      if (Number(payment.amount) !== amount) {
        const { error } = await admin.from("quote_payments").update({ amount, currency: "gbp" }).eq("id", payment.id);
        if (error) throw error;
      }
    } else {
      const { data, error } = await admin
        .from("quote_payments")
        .insert({ quote_id: quote.id, company_id: quote.company_id, stage_label: label, amount, currency: "gbp", status: "pending" })
        .select("id, stage_label, amount, status, stripe_checkout_session_id")
        .single();
      if (error) throw error;
      payment = data;
    }

    const origin = req.headers.get("origin") || "";
    const metadata = { quote_id: quote.id, quote_payment_id: payment!.id, company_id: company.id };

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        payment_method_types: ["card"],
        customer_email: quote.customer_email || undefined,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "gbp",
              unit_amount: amountPence,
              product_data: {
                name: `${label} — Quote ${quote.reference}`,
                description: `Payment to ${company.business_name}`,
              },
            },
          },
        ],
        success_url: `${origin}/q/${token}?paid=1`,
        cancel_url: `${origin}/q/${token}`,
        metadata,
        payment_intent_data: { metadata },
      },
      { stripeAccount }
    );

    const { error: saveError } = await admin
      .from("quote_payments")
      .update({ stripe_checkout_session_id: session.id })
      .eq("id", payment!.id);
    if (saveError) throw saveError;

    return json({ url: session.url });
  } catch (e) {
    if (e instanceof StripeConfigError) {
      console.error("[BOOKING-CHECKOUT]", e.message);
      return json({ error: "Online payment isn't available." }, 500);
    }
    console.error("[BOOKING-CHECKOUT]", (e as Error).message);
    return json({ error: "Couldn't start the payment. Try again." }, 500);
  }
});
