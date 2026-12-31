// One invoice PDF for both the emailed and the downloaded copy.
// Everything printed comes from the invoice's own saved details, so a copy
// downloaded next year says the same as the one the customer was sent.
// The look is shared with quotes in pdf-kit.ts.
import type { jsPDF } from "https://esm.sh/jspdf@2.5.1";
import { longDate, PdfPage, type PdfBlock, type PdfLine, type PdfLogo } from "./pdf-kit.ts";

export interface PdfInvoice {
  status: "draft" | "sent" | "paid" | "cancelled";
  reference: string | null;
  issue_date: string | null;
  supply_date: string;
  due_date: string;
  customer_name: string;
  customer_address: string | null;
  job_address: string | null;
  business_name: string | null;
  business_address: string | null;
  business_email: string | null;
  business_phone: string | null;
  vat_number: string | null;
  bank_sort_code: string | null;
  bank_account_number: string | null;
  subtotal: number;
  vat_rate: number | null;
  vat_amount: number;
  total: number;
  amount_paid: number;
  balance: number;
  notes: string | null;
}

export function buildInvoicePdf(invoice: PdfInvoice, items: PdfLine[], trade: string, logo: PdfLogo | null): jsPDF {
  const page = new PdfPage(
    "Invoice",
    invoice.reference ?? "Draft",
    {
      name: invoice.business_name ?? "",
      address: invoice.business_address,
      phone: invoice.business_phone,
      email: invoice.business_email,
      vatNumber: invoice.vat_number,
    },
    trade
  );
  page.header(logo, invoice.status === "paid" ? "Paid" : invoice.status === "cancelled" ? "Cancelled" : undefined);

  const details: PdfBlock[] = [{ title: "Invoice to", lines: [invoice.customer_name, invoice.customer_address], strongFirst: true }];
  if (invoice.job_address && invoice.job_address !== invoice.customer_address) {
    details.push({ title: "Work done at", lines: [invoice.job_address] });
  }
  details.push({
    title: "Dates",
    lines: [
      invoice.issue_date && `Invoiced: ${longDate(invoice.issue_date)}`,
      `Finished: ${longDate(invoice.supply_date)}`,
      `Pay by: ${longDate(invoice.due_date)}`,
    ],
  });
  page.details(details);

  page.table(items);

  const vat = Number(invoice.vat_amount);
  const paidBefore = Number(invoice.amount_paid);
  const settled = invoice.status === "paid";
  const rows: [string, number][] = [];
  if (vat > 0) rows.push(["Subtotal", Number(invoice.subtotal)], [`VAT (${Number(invoice.vat_rate ?? 20)}%)`, vat]);
  rows.push(["Total", Number(invoice.total)]);
  if (paidBefore > 0) rows.push(["Already paid", -paidBefore]);
  const bank = !settled && invoice.status !== "cancelled" && invoice.bank_sort_code && invoice.bank_account_number;
  page.totals(
    rows,
    [settled ? "Paid in full" : "To pay", settled ? 0 : Number(invoice.balance)],
    bank
      ? {
          title: "Pay by bank transfer",
          lines: [
            invoice.business_name,
            `Sort code: ${invoice.bank_sort_code}`,
            `Account number: ${invoice.bank_account_number}`,
            `Reference: ${invoice.reference ?? ""}`,
          ],
        }
      : null
  );

  if (invoice.notes?.trim()) page.notes("Notes", invoice.notes);
  return page.finish();
}
