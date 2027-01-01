import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "https://esm.sh/resend@4.0.0";
import { buildQuotePdf, fetchLogo } from "../_shared/quote-pdf.ts";
import { longDate } from "../_shared/pdf-kit.ts";
import { endDateFromToday } from "../_shared/quote-dates.ts";
import { escapeHtml, getEmailConfig, MissingConfigError, safeSenderName } from "../_shared/email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const resend = new Resend(Deno.env.get("RESEND_API_KEY"));

interface QuoteItem {
  description: string;
  item_type: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

interface Quote {
  id: string;
  reference: string;
  customer_name: string;
  customer_email: string | null;
  job_address: string | null;
  notes: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  created_at: string;
  valid_until: string | null;
  status: string;
  company_id: string;
}

interface Company {
  id: string;
  business_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  trade: string;
  vat_registered: boolean | null;
  vat_rate: number | null;
  logo_url: string | null;
  quote_valid_days?: number | null;
}

// Event logging helpers
async function logQuoteEvent(
  supabase: SupabaseClient,
  companyId: string,
  quoteId: string,
  eventType: string,
  payload: Record<string, unknown> = {}
) {
  try {
    await supabase
      .from("quote_events")
      .insert({
        company_id: companyId,
        quote_id: quoteId,
        event_type: eventType,
        payload,
      });
    console.log(`Logged quote event: ${eventType}`);
  } catch (err) {
    console.error("Failed to log quote event:", err);
  }
}

async function logEmailEvent(
  supabase: SupabaseClient,
  companyId: string,
  quoteId: string,
  toEmail: string,
  subject: string,
  status: "sent" | "failed",
  error?: string,
  providerMessageId?: string
) {
  try {
    await supabase
      .from("email_events")
      .insert({
        company_id: companyId,
        quote_id: quoteId,
        provider: "resend",
        to_email: toEmail,
        subject,
        status,
        error: error || null,
        provider_message_id: providerMessageId || null,
      });
    console.log(`Logged email event: ${status}`);
  } catch (err) {
    console.error("Failed to log email event:", err);
  }
}

async function isCompanyLocked(supabase: SupabaseClient, companyId: string): Promise<boolean> {
  const { data } = await supabase
    .from("company_flags")
    .select("is_locked")
    .eq("company_id", companyId)
    .maybeSingle();
  return data?.is_locked === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Auth check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { 
        status: 401, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    // Service role client for logging events
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Verify user
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      console.error("Auth error:", userError);
      return new Response(JSON.stringify({ error: "Unauthorized" }), { 
        status: 401, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    const body = await req.json().catch(() => ({}));
    const quoteId = body?.quoteId;
    // An admin resending for another firm. Proved below, never taken on trust.
    const adminResend = body?.adminResend === true;
    const testMode = adminResend ? false : body?.testMode;
    if (!quoteId) {
      return new Response(JSON.stringify({ error: "Quote ID required" }), { 
        status: 400, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    console.log(`Processing send-quote for ${quoteId}, testMode: ${testMode}, adminResend: ${adminResend}`);

    // The web address and sender address come from secrets only. Stop before
    // anything is generated or sent if either is missing.
    let emailConfig: { frontendUrl: string; fromEmail: string };
    try {
      emailConfig = getEmailConfig();
    } catch (configError) {
      const message = configError instanceof MissingConfigError
        ? configError.message
        : "Email is not set up.";
      console.error(message);
      return new Response(JSON.stringify({ error: message, code: "CONFIG_MISSING" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Normal users reach a quote only through their own company. An admin
    // resend skips that only after the database has confirmed the caller is an
    // admin (not support) and written the audit log entry.
    let db = supabase;
    if (adminResend) {
      const { error: adminError } = await supabase.rpc("admin_resend_quote", { p_quote_id: quoteId });
      if (adminError) {
        console.error("Admin resend refused:", adminError.message);
        return new Response(JSON.stringify({ error: "Only an admin can resend this quote.", code: "NOT_ADMIN" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      db = serviceClient;
    }

    // Fetch quote
    const { data: quote, error: quoteError } = await db
      .from("quotes")
      .select("*")
      .eq("id", quoteId)
      .single();

    if (quoteError || !quote) {
      console.error("Quote fetch error:", quoteError);
      return new Response(JSON.stringify({ error: "Quote not found" }), { 
        status: 404, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    // Verify quote belongs to user's company (skipped only for a proven admin)
    let companyQuery = db.from("companies").select("*").eq("id", quote.company_id);
    if (!adminResend) companyQuery = companyQuery.eq("user_id", user.id);
    const { data: company, error: companyError } = await companyQuery.single();

    if (companyError || !company) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { 
        status: 403, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    // Check if company is locked
    if (await isCompanyLocked(serviceClient, company.id)) {
      return new Response(JSON.stringify({ 
        error: "Account locked – contact support",
        code: "COMPANY_LOCKED"
      }), { 
        status: 403, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    // Read-only accounts (trial over, not subscribed) can't send.
    const { data: access, error: accessError } = await serviceClient.rpc("company_access", {
      _company_id: company.id,
    });
    if (accessError) {
      console.error("Access check failed:", accessError);
      return new Response(JSON.stringify({ error: "Couldn't check your plan. Try again." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (access?.full_access !== true) {
      return new Response(JSON.stringify({
        error: "Your account is read-only. Subscribe to send quotes.",
        code: "READ_ONLY",
      }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Validate quote can be sent
    if (!quote.customer_email && !testMode) {
      return new Response(JSON.stringify({ 
        error: "Customer email required",
        code: "NO_EMAIL"
      }), { 
        status: 400, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    // Fetch quote items
    const { data: items, error: itemsError } = await db
      .from("quote_items")
      .select("*")
      .eq("quote_id", quoteId)
      .order("sort_order");

    if (itemsError) {
      console.error("Items fetch error:", itemsError);
      return new Response(JSON.stringify({ error: "Couldn't load the quote's lines. Try again." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Lines suggested from notes with no price yet: nothing goes to the customer.
    if ((items || []).some((item: { needs_price?: boolean }) => item.needs_price === true)) {
      return new Response(JSON.stringify({
        error: "Add a price to every line before sending.",
        code: "NEEDS_PRICE",
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const logo = await fetchLogo(company.logo_url);

    // An admin resend never undoes the customer's answer.
    const keepAnswer = adminResend && (quote.status === "accepted" || quote.status === "declined");
    // Sending starts the quote's time again. The PDF is made before the quote is
    // marked as sent, so it's given the date the database is about to save.
    const sending = keepAnswer
      ? quote
      : { ...quote, status: "sent", valid_until: endDateFromToday(company.quote_valid_days) };

    // The customer's link is made before the PDF, so the PDF's
    // "Accept this quote" button can point at it.
    const { data: tokenData, error: tokenError } = await serviceClient
      .from("quote_tokens")
      .insert({ quote_id: quoteId })
      .select("token")
      .single();

    if (tokenError) {
      console.error("Token generation error:", tokenError);
      return new Response(JSON.stringify({ 
        error: "Failed to generate secure quote link",
        code: "TOKEN_FAILED"
      }), { 
        status: 500, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    const customerViewUrl = `${emailConfig.frontendUrl}/q/${tokenData.token}`;

    // Generate PDF
    console.log("Generating PDF...");
    let pdfBase64: string;
    try {
      const pdfDoc = buildQuotePdf(sending, company, items || [], logo, customerViewUrl);
      pdfBase64 = pdfDoc.output("datauristring").split(",")[1];
      console.log("PDF generated successfully");
      
      // Log PDF generated event
      await logQuoteEvent(serviceClient, company.id, quoteId, "pdf_generated", {
        items_count: items?.length || 0,
        total: quote.total,
      });
    } catch (pdfError) {
      console.error("PDF generation error:", pdfError);
      await logQuoteEvent(serviceClient, company.id, quoteId, "pdf_generated", {
        error: pdfError instanceof Error ? pdfError.message : "Unknown error",
        success: false,
      });
      return new Response(JSON.stringify({ 
        error: "Failed to generate PDF",
        code: "PDF_FAILED"
      }), { 
        status: 500, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    // Determine recipient email
    const recipientEmail = testMode ? company.email : quote.customer_email;
    
    if (!recipientEmail) {
      return new Response(JSON.stringify({ 
        error: "No recipient email available",
        code: "NO_RECIPIENT"
      }), { 
        status: 400, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    const emailSubject = `Quote ${quote.reference} from ${company.business_name}`;

    // Send email
    console.log(`Sending email to ${recipientEmail}...`);
    const emailResult = await resend.emails.send({
      // The customer sees the tradesperson's business as the sender,
      // and their reply goes to the business, not to us.
      from: `${safeSenderName(company.business_name)} <${emailConfig.fromEmail}>`,
      ...(company.email ? { replyTo: company.email } : {}),
      to: [recipientEmail],
      subject: emailSubject,
      html: generateEmailHTML(sending, company, customerViewUrl, testMode),
      attachments: [
        {
          filename: `${quote.reference}.pdf`,
          content: pdfBase64,
        },
      ],
    });

    if (emailResult.error) {
      console.error("Email send error:", emailResult.error);
      
      // Log failed email event
      await logEmailEvent(
        serviceClient,
        company.id,
        quoteId,
        recipientEmail,
        emailSubject,
        "failed",
        emailResult.error.message
      );
      
      // Log failed quote event
      await logQuoteEvent(serviceClient, company.id, quoteId, "email_failed", {
        to_email: recipientEmail,
        error: emailResult.error.message,
      });
      
      return new Response(JSON.stringify({ 
        error: "Failed to send email",
        details: emailResult.error.message,
        code: "EMAIL_FAILED"
      }), { 
        status: 500, 
        headers: { ...corsHeaders, "Content-Type": "application/json" } 
      });
    }

    console.log("Email sent successfully:", emailResult.data?.id);

    // Log successful email event
    await logEmailEvent(
      serviceClient,
      company.id,
      quoteId,
      recipientEmail,
      emailSubject,
      "sent",
      undefined,
      emailResult.data?.id
    );
    
    // Log email sent quote event
    await logQuoteEvent(serviceClient, company.id, quoteId, "email_sent", {
      to_email: recipientEmail,
      provider_message_id: emailResult.data?.id,
      test_mode: testMode || false,
    });

    // Update quote status to "sent" ONLY after email succeeds.
    const { error: updateError } = keepAnswer ? { error: null } : await db
      .from("quotes")
      .update({ 
        status: "sent",
        sent_at: new Date().toISOString()
      })
      .eq("id", quoteId);

    if (updateError) {
      console.error("Quote status update error:", updateError);
      // Email was sent but status update failed - log but don't fail
    } else if (!keepAnswer) {
      // Log status change event
      await logQuoteEvent(serviceClient, company.id, quoteId, "status_changed", {
        from: quote.status,
        to: "sent",
      });
    }

    // Increment usage
    await db.rpc("increment_usage", { 
      p_company_id: company.id, 
      p_metric: "quotes_sent" 
    });
    await db.rpc("increment_usage", { 
      p_company_id: company.id, 
      p_metric: "pdfs_generated" 
    });

    console.log(`Quote ${quote.reference} sent successfully to ${recipientEmail}`);

    return new Response(JSON.stringify({ 
      success: true,
      message: `Quote sent to ${recipientEmail}`,
      emailId: emailResult.data?.id,
      customerViewUrl,
      testMode: testMode || false
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (error: unknown) {
    console.error("Send quote error:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ 
      error: "Failed to send quote",
      details: errorMessage,
      code: "INTERNAL_ERROR"
    }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function generateEmailHTML(
  quote: Quote, 
  company: Company, 
  customerViewUrl: string,
  testMode: boolean
): string {
  const formatCurrency = (amount: number) => 
    new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount);

  // Everything typed by a person is escaped before it goes into the HTML.
  const businessName = escapeHtml(company.business_name);
  const customerName = escapeHtml(quote.customer_name);
  const reference = escapeHtml(quote.reference);
  const contactLine = [company.phone, company.email].filter(Boolean).map(escapeHtml).join(" • ");
  const jobAddress = escapeHtml(quote.job_address);
  const viewUrl = escapeHtml(customerViewUrl);
  const questions = company.email
    ? `Questions? Reply to this email${company.phone ? ` or call ${escapeHtml(company.phone)}` : ""}.`
    : company.phone
      ? `Questions? Call ${escapeHtml(company.phone)}.`
      : "";

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Quote ${reference}</title>
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 20px;">
      ${testMode ? '<div style="background: #fef3c7; border: 1px solid #f59e0b; padding: 12px; border-radius: 8px; margin-bottom: 20px; text-align: center;"><strong>🧪 TEST MODE</strong> - This is a test email sent to yourself</div>' : ''}
      
      <div style="text-align: center; margin-bottom: 30px;">
        <h1 style="color: #0f172a; margin: 0 0 5px 0;">${businessName}</h1>
        <p style="color: #64748b; margin: 0; font-size: 14px;">
          ${contactLine}
        </p>
      </div>
      
      <div style="background: #f8fafc; border-radius: 12px; padding: 24px; margin-bottom: 24px;">
        <p style="margin: 0 0 10px 0;">Hi ${customerName},</p>
        <p style="margin: 0 0 20px 0;">Please find attached your quote <strong>${reference}</strong>.</p>
        
        <div style="background: #fff; border-radius: 8px; padding: 20px; text-align: center;">
          <p style="color: #64748b; margin: 0 0 5px 0; font-size: 14px;">Quote Total</p>
          <p style="font-size: 32px; font-weight: bold; color: #0f172a; margin: 0;">
            ${formatCurrency(quote.total)}
          </p>
          ${quote.vat_amount > 0 ? `<p style="color: #64748b; margin: 5px 0 0 0; font-size: 12px;">Including VAT</p>` : ''}
          ${quote.valid_until ? `<p style="color: #64748b; margin: 5px 0 0 0; font-size: 14px;">Valid until ${longDate(quote.valid_until)}</p>` : ''}
        </div>
      </div>
      
      <div style="text-align: center; margin-bottom: 24px;">
        <a href="${viewUrl}" 
           style="display: inline-block; background: #22c55e; color: white; padding: 16px 32px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 16px;">
          ✓ View & Accept Quote
        </a>
        <p style="color: #64748b; font-size: 12px; margin-top: 12px;">
          Click to view full details and accept online
        </p>
      </div>
      
      ${quote.job_address ? `
        <div style="margin-bottom: 24px;">
          <p style="color: #64748b; font-size: 12px; margin: 0 0 5px 0;">Job Address</p>
          <p style="margin: 0;">${jobAddress}</p>
        </div>
      ` : ''}
      
      <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;">
      
      ${questions ? `<p style="color: #64748b; font-size: 14px; margin-bottom: 10px;">${questions}</p>` : ''}
      
      <p style="color: #94a3b8; font-size: 12px; text-align: center; margin-top: 30px;">
        Sent with QuoteProper
      </p>
    </body>
    </html>
  `;
}
