// One quote PDF for both the emailed copy (send-quote) and the downloaded
// copy (generate-pdf). The look is shared with invoices in pdf-kit.ts.
import type { jsPDF } from "https://esm.sh/jspdf@2.5.1";
import { formatCurrency, longDate, PdfPage, type PdfBlock, type PdfLine, type PdfLogo } from "./pdf-kit.ts";

export { fetchLogo, formatCurrency } from "./pdf-kit.ts";

export interface PdfQuote {
  reference: string;
  status?: string | null;
  customer_name: string;
  customer_email?: string | null;
  job_address: string | null;
  notes: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  created_at: string;
  valid_until?: string | null;
  accepted_at?: string | null;
  payment_mode?: string | null;
  payment_terms_days?: number | null;
  booking_payment_amount?: number | null;
  staged_payments?: unknown;
}

export interface PdfCompany {
  business_name: string;
  address?: string | null;
  email: string | null;
  phone: string | null;
  trade: string;
  vat_rate: number | null;
  vat_registered?: boolean | null;
  vat_number?: string | null;
  quote_valid_days?: number | null;
}

/** The same terms the customer reads on the online quote (QuoteView.tsx). */
function paymentTerms(quote: PdfQuote): { block: PdfBlock | null; plan: [string, number][] } {
  const say = (text: string) => ({ block: { title: "Payment", lines: [text] }, plan: [] as [string, number][] });
  switch (quote.payment_mode) {
    case "completion":
      return say("Payment due on completion. Invoice will be sent on the day work finishes.");
    case "booking": {
      const booking = Number(quote.booking_payment_amount || 0);
      const rest = Math.max(Number(quote.total) - booking, 0);
      return say(
        `To secure your booking and cover materials, a payment of ${formatCurrency(booking)} is due on acceptance. Balance of ${formatCurrency(rest)} due on completion.`
      );
    }
    case "account":
      return say(`Invoice terms: ${quote.payment_terms_days || 14} days from completion.`);
    case "staged": {
      const stages = Array.isArray(quote.staged_payments) ? (quote.staged_payments as { label?: unknown; amount?: unknown }[]) : [];
      const plan = stages.map((stage): [string, number] => [String(stage.label ?? ""), Number(stage.amount ?? 0)]);
      return { block: plan.length ? { title: "Payment plan", lines: [] } : null, plan };
    }
    default:
      return { block: null, plan: [] };
  }
}

/**
 * acceptUrl: the customer's page for this quote. With one, "Accept this quote"
 * is a real link. Without one there is a place to sign instead.
 */
export function buildQuotePdf(
  quote: PdfQuote,
  company: PdfCompany,
  items: PdfLine[],
  logo: PdfLogo | null,
  acceptUrl: string | null
): jsPDF {
  const page = new PdfPage(
    "Quote",
    quote.reference,
    {
      name: company.business_name,
      address: company.address,
      phone: company.phone,
      email: company.email,
      vatNumber: company.vat_registered ? company.vat_number : null,
    },
    company.trade
  );
  page.header(logo);

  const details: PdfBlock[] = [{ title: "Prepared for", lines: [quote.customer_name, quote.customer_email], strongFirst: true }];
  if (quote.job_address?.trim()) details.push({ title: "Job address", lines: [quote.job_address.trim()] });
  // A draft has no end date yet: it starts when the quote is sent.
  const days = quote.status === "draft" ? company.quote_valid_days : null;
  const validity = quote.valid_until ? `Valid until ${longDate(quote.valid_until)}` : days && `Valid for ${days} ${days === 1 ? "day" : "days"}`;
  details.push({ title: "Date", lines: [longDate(quote.created_at), validity || null] });
  page.details(details);

  page.table(items);

  const vat = Number(quote.vat_amount);
  const terms = paymentTerms(quote);
  page.totals(
    vat > 0 ? [["Subtotal", Number(quote.subtotal)], [`VAT (${Number(company.vat_rate || 20)}%)`, vat]] : [],
    [vat > 0 ? "Total inc. VAT" : "Total", Number(quote.total)],
    terms.block,
    terms.plan
  );

  if (quote.notes?.trim()) page.notes("Notes and terms", quote.notes);

  const reach = [company.phone && `call ${company.phone}`, company.email && `email ${company.email}`].filter(Boolean).join(" or ");
  if (quote.status === "accepted") {
    page.goAhead("Quote accepted", `${quote.accepted_at ? `Accepted on ${longDate(quote.accepted_at)}. ` : ""}${reach ? `Any questions, ${reach}.` : "Thank you."}`, null);
  } else if (quote.status !== "declined") {
    page.goAhead(
      "Ready to go ahead?",
      acceptUrl
        ? `Accept online and we\u2019ll know straight away.${reach ? ` Any questions, ${reach}.` : ""}`
        : `Sign below and send this back to us.${reach ? ` Any questions, ${reach}.` : ""}`,
      acceptUrl ? { url: acceptUrl } : "sign"
    );
  }
  return page.finish();
}
