import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { escapeHtml, getEmailConfig } from "../_shared/email.ts";
import { hasRunOut } from "../_shared/quote-dates.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface QuoteItem {
  description: string;
  item_type: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

async function hashIP(ip: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(ip + "quoteready-salt-2024");
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

async function checkRateLimit(
  supabase: SupabaseClient,
  token: string,
  ipHash: string
): Promise<{ allowed: boolean; retryAfter?: number }> {
  const now = new Date();
  const windowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours());
  const windowKey = windowStart.toISOString();

  // Check token rate limit (30/hour)
  const tokenKey = `token:${token}`;
  const { data: tokenCount } = await supabase
    .from("rate_limit_counters")
    .select("count")
    .eq("key", tokenKey)
    .eq("window_start", windowKey)
    .maybeSingle();

  if (tokenCount && tokenCount.count >= 30) {
    const nextWindow = new Date(windowStart.getTime() + 60 * 60 * 1000);
    return { allowed: false, retryAfter: Math.ceil((nextWindow.getTime() - now.getTime()) / 1000) };
  }

  // Check IP rate limit (60/hour)
  const ipKey = `ip:${ipHash}`;
  const { data: ipCount } = await supabase
    .from("rate_limit_counters")
    .select("count")
    .eq("key", ipKey)
    .eq("window_start", windowKey)
    .maybeSingle();

  if (ipCount && ipCount.count >= 60) {
    const nextWindow = new Date(windowStart.getTime() + 60 * 60 * 1000);
    return { allowed: false, retryAfter: Math.ceil((nextWindow.getTime() - now.getTime()) / 1000) };
  }

  // Increment counters
  for (const key of [tokenKey, ipKey]) {
    await supabase.rpc("increment_rate_limit" as any, { p_key: key, p_window: windowKey });
  }

  return { allowed: true };
}

async function logQuoteEvent(
  supabase: SupabaseClient,
  companyId: string,
  quoteId: string,
  eventType: string,
  payload: Record<string, unknown> = {}
) {
  try {
    const { error } = await supabase
      .from("quote_events")
      .insert({
        company_id: companyId,
        quote_id: quoteId,
        event_type: eventType,
        payload,
      });
    if (error) {
      console.error(`Failed to log quote event ${eventType}:`, error.message);
    } else {
      console.log(`Logged quote event: ${eventType} for quote ${quoteId}`);
    }
  } catch (err) {
    console.error("Failed to log quote event:", err);
  }
}

const gbp = (n: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(Number(n) || 0);

/**
 * Tell the business their customer answered. Called once, straight after the
 * quote's status changes. Never throws: a failed email must not undo the
 * customer's answer.
 */
async function notifyCompanyOfAnswer(
  supabase: SupabaseClient,
  quoteId: string,
  answer: "accepted" | "declined"
) {
  let companyId: string | null = null;
  try {
    const { data: quote } = await supabase
      .from("quotes")
      .select("id, reference, customer_name, total, company_id")
      .eq("id", quoteId)
      .maybeSingle();
    if (!quote) return;
    companyId = quote.company_id;

    const { data: company } = await supabase
      .from("companies")
      .select("business_name, email")
      .eq("id", quote.company_id)
      .maybeSingle();
    if (!company?.email) {
      await logQuoteEvent(supabase, quote.company_id, quoteId, "owner_notify_failed", {
        answer,
        error: "Company has no email address",
      });
      return;
    }

    const { frontendUrl, fromEmail } = getEmailConfig();
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) throw new Error("RESEND_API_KEY is missing from the project secrets.");

    const customer = escapeHtml(quote.customer_name);
    const reference = escapeHtml(quote.reference);
    const link = escapeHtml(`${frontendUrl}/quotes/${quote.id}`);
    const subject = `${String(quote.customer_name).replace(/[\r\n]+/g, " ")} ${answer} quote ${quote.reference}`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `QuoteProper <${fromEmail}>`,
        to: [company.email],
        subject,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #131418; max-width: 560px; margin: 0 auto; padding: 20px;">
            <h2 style="margin: 0 0 12px 0;">Quote ${answer}</h2>
            <p style="margin: 0 0 12px 0;"><strong>${customer}</strong> has ${answer} your quote
            <strong>${reference}</strong> for <strong>${escapeHtml(gbp(quote.total))}</strong>.</p>
            <p style="margin: 0 0 20px 0;"><a href="${link}" style="color: #131418;">Open the quote</a></p>
            <p style="color: #6C6F77; font-size: 12px; margin: 0;">Sent with QuoteProper</p>
          </div>
        `,
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Email provider answered ${response.status}: ${detail.slice(0, 300)}`);
    }
    await logQuoteEvent(supabase, quote.company_id, quoteId, "owner_notified", {
      answer,
      to_email: company.email,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Owner notification failed:", message);
    if (companyId) {
      await logQuoteEvent(supabase, companyId, quoteId, "owner_notify_failed", { answer, error: message });
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const url = new URL(req.url);
    const token = url.searchParams.get("token");

    // Only a customer link (token) opens a quote. A quote id never does.
    if (!token) {
      return new Response(
        JSON.stringify({ error: "Token required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Rate limiting
    const clientIP = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || 
                     req.headers.get("cf-connecting-ip") || "unknown";
    const ipHash = await hashIP(clientIP);
    const rateLimitKey = token;

    const rateCheck = await checkRateLimit(supabase, rateLimitKey, ipHash);
    if (!rateCheck.allowed) {
      // Log rate limit event
      console.warn(`Rate limited: token=${rateLimitKey}, ipHash=${ipHash.substring(0, 8)}...`);
      return new Response(
        JSON.stringify({ error: "Too many requests. Please try again later." }),
        { 
          status: 429, 
          headers: { 
            ...corsHeaders, 
            "Content-Type": "application/json",
            "Retry-After": String(rateCheck.retryAfter || 3600)
          } 
        }
      );
    }

    // Token-based lookup
    const { data: tokenRecord, error: tokenError } = await supabase
      .from("quote_tokens")
      .select("quote_id, expires_at, revoked_at")
      .eq("token", token)
      .maybeSingle();

    if (tokenError || !tokenRecord) {
      return new Response(
        JSON.stringify({ error: "Quote not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (tokenRecord.revoked_at) {
      return new Response(
        JSON.stringify({ error: "This quote link has been revoked. Please contact the business for a new link.", code: "TOKEN_REVOKED" }),
        { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (new Date(tokenRecord.expires_at) < new Date()) {
      // Fetch company name for friendly message
      const { data: quote } = await supabase
        .from("quotes")
        .select("company_id")
        .eq("id", tokenRecord.quote_id)
        .maybeSingle();
      
      let companyName = "the business";
      if (quote) {
        const { data: company } = await supabase
          .from("companies")
          .select("business_name")
          .eq("id", quote.company_id)
          .maybeSingle();
        if (company) companyName = company.business_name;
      }

      return new Response(
        JSON.stringify({ 
          error: `This quote link has expired. Please contact ${companyName} for a new link.`,
          code: "TOKEN_EXPIRED",
          company_name: companyName
        }),
        { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const quoteId: string = tokenRecord.quote_id;

    // GET - Fetch quote for viewing
    if (req.method === "GET") {
      const { data: quote, error: quoteError } = await supabase
        .from("quotes")
        .select("*")
        .eq("id", quoteId)
        .maybeSingle();

      if (quoteError || !quote) {
        return new Response(
          JSON.stringify({ error: "Quote not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (quote.status === "draft") {
        return new Response(
          JSON.stringify({ error: "This quote is not yet available" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: company } = await supabase
        .from("companies")
        .select(
          "business_name, email, phone, address, trade, logo_url, vat_registered, vat_rate, stripe_connect_status, bank_sort_code, bank_account_number"
        )
        .eq("id", quote.company_id)
        .single();

      const { data: items } = await supabase
        .from("quote_items")
        .select("description, item_type, quantity, unit_price, line_total")
        .eq("quote_id", quoteId)
        .order("sort_order");

      const { data: payments } = await supabase
        .from("quote_payments")
        .select("id, stage_label, amount, status, paid_at")
        .eq("quote_id", quoteId)
        .order("created_at");

      // Mark as viewed if not already
      if (!quote.viewed_at && quote.status === "sent") {
        await supabase
          .from("quotes")
          .update({ viewed_at: new Date().toISOString(), status: "viewed" })
          .eq("id", quoteId);

        await logQuoteEvent(supabase, quote.company_id, quoteId, "viewed", {
          viewed_at: new Date().toISOString(),
          previous_status: quote.status,
          ip_hash: ipHash.substring(0, 8),
        });
      }

      return new Response(
        JSON.stringify({
          reference: quote.reference,
          customer_name: quote.customer_name,
          job_address: quote.job_address,
          notes: quote.notes,
          subtotal: quote.subtotal,
          vat_amount: quote.vat_amount,
          total: quote.total,
          valid_until: quote.valid_until,
          created_at: quote.created_at,
          status: quote.status,
          accepted_at: quote.accepted_at,
          declined_at: quote.declined_at,
          payment_mode: quote.payment_mode,
          payment_terms_days: quote.payment_terms_days,
          booking_payment_type: quote.booking_payment_type,
          booking_payment_value: quote.booking_payment_value,
          booking_payment_amount: quote.booking_payment_amount,
          staged_payments: quote.staged_payments,
          company: company || null,
          items: items || [],
          payments: payments || [],
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }


    // POST - Accept or decline quote
    if (req.method === "POST") {
      const { action } = await req.json();

      if (!["accept", "decline"].includes(action)) {
        return new Response(
          JSON.stringify({ error: "Invalid action" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: quote, error: fetchError } = await supabase
        .from("quotes")
        .select("status, accepted_at, declined_at, company_id, valid_until")
        .eq("id", quoteId)
        .maybeSingle();

      if (fetchError || !quote) {
        return new Response(
          JSON.stringify({ error: "Quote not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // A draft hasn't been sent, so it can't be answered.
      if (quote.status === "draft") {
        return new Response(
          JSON.stringify({ error: "This quote is not yet available" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Prevent multiple accepts/declines
      if (quote.status === "accepted" || quote.status === "declined") {
        return new Response(
          JSON.stringify({ 
            error: `This quote has already been ${quote.status}`,
            status: quote.status
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // An old price can't be accepted. It can still be declined.
      if (action === "accept" && hasRunOut(quote.valid_until)) {
        return new Response(
          JSON.stringify({ error: "This quote has run out. Ask the business for an up-to-date price.", code: "QUOTE_RUN_OUT" }),
          { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const updateData = action === "accept"
        ? { status: "accepted", accepted_at: new Date().toISOString() }
        : { status: "declined", declined_at: new Date().toISOString() };

      // Only one request can move the quote out of its unanswered state, so
      // the business is told once even if the button is pressed twice.
      const { data: updatedRows, error: updateError } = await supabase
        .from("quotes")
        .update(updateData)
        .eq("id", quoteId)
        .not("status", "in", "(accepted,declined,draft)")
        .select("id");

      if (updateError) {
        return new Response(
          JSON.stringify({ error: "Failed to update quote" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (!updatedRows || updatedRows.length === 0) {
        return new Response(
          JSON.stringify({ error: "This quote has already been answered" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const eventType = action === "accept" ? "accepted" : "declined";
      await logQuoteEvent(supabase, quote.company_id, quoteId, eventType, {
        previous_status: quote.status,
        timestamp: new Date().toISOString(),
        ip_hash: ipHash.substring(0, 8),
      });

      await notifyCompanyOfAnswer(supabase, quoteId, eventType);

      return new Response(
        JSON.stringify({ success: true, status: action === "accept" ? "accepted" : "declined" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Quote public error:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
