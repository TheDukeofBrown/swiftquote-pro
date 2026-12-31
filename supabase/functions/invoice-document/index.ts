// The PDF of a sent invoice, downloaded or emailed to the customer.
// Reads go through the caller's own token, so the database's row rules decide
// what they can see. It never changes an invoice.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "https://esm.sh/resend@4.0.0";
import { z } from "https://esm.sh/zod@3.23.8";
import { escapeHtml, getEmailConfig, MissingConfigError, safeSenderName } from "../_shared/email.ts";
import { buildInvoicePdf } from "../_shared/invoice-pdf.ts";
import { fetchLogo, formatCurrency } from "../_shared/quote-pdf.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const DAILY_EMAILS = 50;
const BodySchema = z.object({ invoiceId: z.string().uuid(), email: z.boolean().optional().default(false) });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userError } = await db.auth.getUser();
    if (userError || !user) return json({ error: "Unauthorized" }, 401);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: "Invoice not found" }, 400);

    const { data: invoice } = await db.from("invoices").select("*").eq("id", parsed.data.invoiceId).maybeSingle();
    if (!invoice) return json({ error: "Invoice not found" }, 404);
    const { data: company } = await db
      .from("companies")
      .select("id, trade, logo_url")
      .eq("id", invoice.company_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!company) return json({ error: "Invoice not found" }, 404);
    if (invoice.status === "draft") return json({ error: "Finish the invoice first, so it has a number." }, 400);

    const { data: items, error: itemsError } = await db
      .from("invoice_items")
      .select("description, quantity, unit_price, line_total")
      .eq("invoice_id", invoice.id)
      .order("sort_order");
    if (itemsError || !items) {
      console.error("Invoice lines failed to load:", itemsError);
      return json({ error: "Couldn't load the invoice's lines. Try again." }, 500);
    }

    const pdf = buildInvoicePdf(invoice, items, company.trade, await fetchLogo(company.logo_url));

    if (!parsed.data.email) {
      return new Response(pdf.output("arraybuffer"), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${invoice.reference}.pdf"`,
        },
      });
    }

    // ===== EMAIL =====
    if (invoice.status === "cancelled") return json({ error: "This invoice is cancelled, so it can't be sent." }, 400);
    if (!invoice.customer_email) return json({ error: "This invoice has no email address on it. Download the PDF instead." }, 400);

    const { data: canSend, error: accessError } = await db.rpc("can_modify_quotes", { _company_id: company.id });
    if (accessError) {
      console.error("Access check failed:", accessError);
      return json({ error: "Couldn't check your plan. Try again." }, 500);
    }
    if (canSend !== true) return json({ error: "Your account is read-only. Subscribe to send invoices.", code: "READ_ONLY" }, 403);

    let fromEmail: string;
    try {
      fromEmail = getEmailConfig(["FROM_EMAIL"]).fromEmail;
    } catch (configError) {
      const message = configError instanceof MissingConfigError ? configError.message : "Email is not set up.";
      console.error(message);
      return json({ error: message, code: "CONFIG_MISSING" }, 500);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: allowed, error: allowanceError } = await admin.rpc("take_daily_allowance", {
      p_key: `invoice-email:${company.id}`,
      p_limit: DAILY_EMAILS,
    });
    if (allowanceError) {
      console.error("Allowance check failed:", allowanceError);
      return json({ error: "The invoice email didn't send. Try again." }, 500);
    }
    if (allowed !== true) return json({ error: "That's today's limit for invoice emails. Try again tomorrow." }, 429);

    const firm = invoice.business_name ?? "";
    const due = new Date(`${invoice.due_date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
    const paid = invoice.status === "paid";
    const subject = `Invoice ${invoice.reference} from ${firm}`.replace(/[\r\n]+/g, " ");
    const line = paid
      ? "This invoice is paid. The PDF is attached for your records."
      : `${formatCurrency(Number(invoice.balance))} to pay by ${due}. The invoice is attached as a PDF.`;
    const bank = !paid && invoice.bank_sort_code && invoice.bank_account_number
      ? `<p style="margin:0 0 16px">Pay by bank transfer to ${escapeHtml(firm)}<br>Sort code: ${escapeHtml(invoice.bank_sort_code)}<br>Account number: ${escapeHtml(invoice.bank_account_number)}<br>Reference: ${escapeHtml(invoice.reference)}</p>`
      : "";
    const contact = [invoice.business_phone, invoice.business_email].filter(Boolean).map(escapeHtml).join(" | ");

    const result = await new Resend(Deno.env.get("RESEND_API_KEY")).emails.send({
      from: `${safeSenderName(firm)} <${fromEmail}>`,
      ...(invoice.business_email ? { replyTo: invoice.business_email } : {}),
      to: [invoice.customer_email],
      subject,
      html: `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#f5f5f5;font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1e293b"><div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff;border-radius:8px"><h1 style="margin:0 0 16px;font-size:22px">Invoice ${escapeHtml(invoice.reference)}</h1><p style="margin:0 0 16px">Hi ${escapeHtml(invoice.customer_name)},</p><p style="margin:0 0 16px">${escapeHtml(line)}</p>${bank}<p style="margin:0">Thank you,<br><strong>${escapeHtml(firm)}</strong>${contact ? `<br>${contact}` : ""}</p></div></body></html>`,
      attachments: [{ filename: `${invoice.reference}.pdf`, content: pdf.output("datauristring").split(",")[1] }],
    });

    await admin.from("email_events").insert({
      company_id: company.id,
      quote_id: invoice.quote_id,
      provider: "resend",
      to_email: invoice.customer_email,
      subject,
      status: result.error ? "failed" : "sent",
      error: result.error?.message ?? null,
      provider_message_id: result.data?.id ?? null,
    });
    if (result.error) {
      console.error("Invoice email failed:", result.error);
      return json({ error: "The invoice email didn't send. It's saved with its number, so try again.", code: "EMAIL_FAILED" }, 502);
    }
    return json({ success: true, to: invoice.customer_email });
  } catch (error) {
    console.error("invoice-document error:", error);
    return json({ error: "Something went wrong with the invoice. Try again." }, 500);
  }
});
