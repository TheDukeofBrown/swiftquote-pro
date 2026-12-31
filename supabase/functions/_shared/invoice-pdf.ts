// One invoice PDF for both the emailed and the downloaded copy.
// Everything printed comes from the invoice's own saved details, so a copy
// downloaded next year is the same as the one the customer was sent.
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";
import { fitLogo, formatCurrency, tradeColors, type PdfLogo } from "./quote-pdf.ts";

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
export interface PdfInvoiceItem {
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

const niceDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export function buildInvoicePdf(invoice: PdfInvoice, items: PdfInvoiceItem[], trade: string, logo: PdfLogo | null): jsPDF {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  const right = pageWidth - margin;
  const bottom = pageHeight - 25;
  const brandColor = tradeColors[trade] || [100, 116, 139];
  let y = 55;
  const room = (needed: number) => {
    if (y + needed <= bottom) return;
    doc.addPage();
    y = margin;
  };

  // ===== HEADER =====
  doc.setFillColor(...brandColor);
  doc.rect(0, 0, pageWidth, 40, "F");
  let textX = margin;
  if (logo) {
    try {
      const size = fitLogo(logo.width, logo.height, 34, 26);
      doc.addImage(logo.dataUrl, logo.format, margin, 20 - size.height / 2, size.width, size.height, undefined, "FAST");
      textX = margin + size.width + 6;
    } catch (err) {
      console.error("Failed to add logo to PDF:", err);
    }
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(doc.splitTextToSize(invoice.business_name ?? "", right - 50 - textX).slice(0, 2), textX, 16);
  doc.setFontSize(14);
  doc.text("INVOICE", right, 14, { align: "right" });
  doc.text(invoice.reference ?? "DRAFT", right, 24, { align: "right" });
  if (invoice.status === "cancelled" || invoice.status === "paid") {
    doc.setFontSize(11);
    doc.text(invoice.status.toUpperCase(), right, 34, { align: "right" });
  }

  // ===== WHO AND WHEN =====
  const column = (title: string, lines: string[], x: number, width: number) => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(title, x, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const wrapped = lines.filter(Boolean).flatMap((line) => doc.splitTextToSize(line, width) as string[]);
    doc.text(wrapped, x, y + 6);
    return wrapped.length * 4.6 + 12;
  };
  const middle = pageWidth / 2 + 5;
  const half = pageWidth / 2 - margin - 5;
  const jobAddress = invoice.job_address && invoice.job_address !== invoice.customer_address ? invoice.job_address : null;
  y += Math.max(
    column("INVOICE TO", [invoice.customer_name, ...(invoice.customer_address ?? "").split(/\r?\n/)], margin, half),
    column(
      "FROM",
      [
        invoice.business_name ?? "",
        ...(invoice.business_address ?? "").split(/\r?\n/),
        invoice.business_phone ?? "",
        invoice.business_email ?? "",
        invoice.vat_number ? `VAT number: ${invoice.vat_number}` : "",
      ],
      middle,
      half
    )
  );
  y += Math.max(
    column(
      "DATES",
      [
        invoice.issue_date ? `Invoice date: ${niceDate(invoice.issue_date)}` : "",
        `Work finished: ${niceDate(invoice.supply_date)}`,
        `Please pay by: ${niceDate(invoice.due_date)}`,
      ],
      margin,
      half
    ),
    jobAddress ? column("WORK DONE AT", jobAddress.split(/\r?\n/), middle, half) : 0
  );
  y += 2;

  // ===== LINES =====
  const quantityX = margin + 98;
  const priceX = margin + 134;
  const tableHead = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, right - margin, 10, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text("Description", margin + 4, y + 7);
    doc.text("Qty", quantityX, y + 7, { align: "center" });
    doc.text("Unit price", priceX, y + 7, { align: "right" });
    doc.text("Amount", right - 4, y + 7, { align: "right" });
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
  };
  room(35);
  tableHead();
  for (const item of items) {
    const lines = doc.splitTextToSize(item.description, 84) as string[];
    const height = Math.max(lines.length * 5, 6) + 4;
    if (y + height > bottom) {
      doc.addPage();
      y = margin;
      tableHead();
    }
    doc.text(lines, margin + 4, y);
    doc.text(String(Number(item.quantity)), quantityX, y, { align: "center" });
    doc.text(formatCurrency(Number(item.unit_price)), priceX, y, { align: "right" });
    doc.text(formatCurrency(Number(item.line_total)), right - 4, y, { align: "right" });
    y += height;
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y - 5, right, y - 5);
  }

  // ===== TOTALS =====
  room(52);
  y += 4;
  const totalsX = right - 85;
  const row = (name: string, amount: number, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    doc.text(name, totalsX, y);
    doc.text(formatCurrency(amount), right - 4, y, { align: "right" });
    y += 7;
  };
  if (Number(invoice.vat_amount) > 0) {
    row("Subtotal", Number(invoice.subtotal));
    row(`VAT (${Number(invoice.vat_rate ?? 20)}%)`, Number(invoice.vat_amount));
  }
  row("Total", Number(invoice.total), true);
  if (Number(invoice.amount_paid) > 0) row("Already paid", -Number(invoice.amount_paid));
  y += 1;
  doc.setFillColor(...brandColor);
  doc.rect(totalsX - 5, y - 5, right - totalsX + 5, 14, "F");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  const settled = invoice.status === "paid";
  doc.text(settled ? "PAID IN FULL" : "TO PAY", totalsX, y + 4);
  doc.text(formatCurrency(settled ? 0 : Number(invoice.balance)), right - 4, y + 4, { align: "right" });
  y += 22;

  // ===== HOW TO PAY AND NOTES =====
  const block = (title: string, value: string) => {
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(value, right - margin) as string[];
    room(lines.length * 4.8 + 14);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(71, 85, 105);
    doc.text(title, margin, y);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(30, 41, 59);
    doc.text(lines, margin, y + 6);
    y += lines.length * 4.8 + 12;
  };
  if (invoice.status !== "paid" && invoice.status !== "cancelled" && invoice.bank_sort_code && invoice.bank_account_number) {
    block(
      "Pay by bank transfer",
      `${invoice.business_name ?? ""}\nSort code: ${invoice.bank_sort_code}\nAccount number: ${invoice.bank_account_number}\nReference: ${invoice.reference ?? ""}`
    );
  }
  if (invoice.notes) block("Notes", invoice.notes);

  // ===== FOOTER, on every page =====
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${invoice.reference ?? "Draft"}${pages > 1 ? `, page ${page} of ${pages}` : ""}. Sent with QuoteProper`,
      pageWidth / 2,
      pageHeight - 12,
      { align: "center" }
    );
  }
  return doc;
}
