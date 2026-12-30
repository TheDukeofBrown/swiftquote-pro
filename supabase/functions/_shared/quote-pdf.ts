// One quote PDF for both the emailed copy (send-quote) and the downloaded
// copy (generate-pdf). It carries the firm's own name only.
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";

export interface PdfQuoteItem {
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface PdfQuote {
  reference: string;
  customer_name: string;
  customer_email?: string | null;
  job_address: string | null;
  notes: string | null;
  subtotal: number;
  vat_amount: number;
  total: number;
  created_at: string;
}

export interface PdfCompany {
  business_name: string;
  email: string | null;
  phone: string | null;
  trade: string;
  vat_rate: number | null;
}

export interface PdfLogo {
  dataUrl: string;
  format: "PNG" | "JPEG";
  width: number;
  height: number;
}

// Header colour by trade. A colour only: no product name is printed.
const tradeColors: Record<string, [number, number, number]> = {
  plumber: [56, 189, 248],
  electrician: [59, 130, 246],
  plasterer: [100, 116, 139],
  builder: [51, 65, 85],
  painter: [20, 184, 166],
  roofer: [71, 85, 105],
};

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount);
}

/** Reads the pixel size from a PNG or JPG file, or null for anything else. */
export function readImageSize(
  bytes: Uint8Array
): { format: "PNG" | "JPEG"; width: number; height: number } | null {
  const u32 = (o: number) => ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
  const u16 = (o: number) => (bytes[o] << 8) | bytes[o + 1];

  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    const width = u32(16);
    const height = u32(20);
    return width > 0 && height > 0 ? { format: "PNG", width, height } : null;
  }

  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let o = 2;
    while (o + 9 < bytes.length) {
      if (bytes[o] !== 0xff) { o++; continue; }
      const marker = bytes[o + 1];
      if (marker === 0xff) { o++; continue; }
      // Start-of-frame markers hold the size (C4, C8 and CC are not frames).
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        const height = u16(o + 5);
        const width = u16(o + 7);
        return width > 0 && height > 0 ? { format: "JPEG", width, height } : null;
      }
      // Markers without a length
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { o += 2; continue; }
      o += 2 + u16(o + 2);
    }
  }
  return null;
}

/** Downloads the firm's logo. PNG and JPG only; anything else is left out. */
export async function fetchLogo(url: string | null | undefined): Promise<PdfLogo | null> {
  if (!url) return null;
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const size = readImageSize(bytes);
    if (!size) {
      console.error("Logo is not a PNG or JPG, so it was left out of the PDF");
      return null;
    }
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    const mime = size.format === "PNG" ? "image/png" : "image/jpeg";
    return { dataUrl: `data:${mime};base64,${btoa(binary)}`, ...size };
  } catch (err) {
    console.error("Failed to fetch logo:", err);
    return null;
  }
}

/** Largest size that fits the box without changing the logo's proportions. */
export function fitLogo(width: number, height: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

/**
 * acceptUrl: the customer's page for this quote. With one, "Accept this quote"
 * is a real link. Without one the button is left out.
 */
export function buildQuotePdf(
  quote: PdfQuote,
  company: PdfCompany,
  items: PdfQuoteItem[],
  logo: PdfLogo | null,
  acceptUrl: string | null
): jsPDF {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 20;
  let y = margin;

  const brandColor = tradeColors[company.trade] || [100, 116, 139];

  // ===== HEADER =====
  doc.setFillColor(...brandColor);
  doc.rect(0, 0, pageWidth, 40, "F");

  let textStartX = margin;
  if (logo) {
    try {
      const size = fitLogo(logo.width, logo.height, 34, 26);
      const pad = 2;
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(margin, 20 - size.height / 2 - pad, size.width + pad * 2, size.height + pad * 2, 2, 2, "F");
      doc.addImage(logo.dataUrl, logo.format, margin + pad, 20 - size.height / 2, size.width, size.height, undefined, "FAST");
      textStartX = margin + size.width + pad * 2 + 6;
    } catch (e) {
      console.error("Failed to add logo to PDF:", e);
    }
  }

  // Only the firm's own name
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.setFont("helvetica", "bold");
  doc.text(company.business_name, textStartX, 18);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const contactLine = [company.phone, company.email].filter(Boolean).join("  |  ");
  if (contactLine) doc.text(contactLine, textStartX, 28);

  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("QUOTE", pageWidth - margin, 14, { align: "right" });
  doc.setFontSize(14);
  doc.text(quote.reference, pageWidth - margin, 24, { align: "right" });

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  const createdDate = new Date(quote.created_at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  doc.text(createdDate, pageWidth - margin, 34, { align: "right" });

  y = 55;

  // ===== CUSTOMER =====
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.setFont("helvetica", "bold");
  doc.text("QUOTE FOR", margin, y);
  y += 7;

  doc.setFontSize(14);
  doc.setTextColor(30, 41, 59);
  doc.text(quote.customer_name, margin, y);
  y += 6;

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  if (quote.customer_email) {
    doc.text(quote.customer_email, margin, y);
    y += 5;
  }
  if (quote.job_address) {
    const addressLines = doc.splitTextToSize(quote.job_address, pageWidth - margin * 2);
    doc.text(addressLines, margin, y);
    y += addressLines.length * 5;
  }

  y += 10;

  // ===== ITEMS =====
  const colWidths = { desc: 90, qty: 25 };

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, pageWidth - margin * 2, 10, "F");

  doc.setFontSize(9);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(71, 85, 105);

  const tableX = margin + 4;
  doc.text("Description", tableX, y + 7);
  doc.text("Qty", tableX + colWidths.desc, y + 7, { align: "center" });
  doc.text("Unit Price", tableX + colWidths.desc + colWidths.qty + 10, y + 7, { align: "right" });
  doc.text("Amount", pageWidth - margin - 4, y + 7, { align: "right" });

  y += 15;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);

  for (const item of items) {
    if (y > pageHeight - 80) {
      doc.addPage();
      y = margin;
    }

    const descLines = doc.splitTextToSize(item.description, colWidths.desc - 5);
    doc.text(descLines, tableX, y);
    doc.text(String(item.quantity), tableX + colWidths.desc, y, { align: "center" });
    doc.text(formatCurrency(item.unit_price), tableX + colWidths.desc + colWidths.qty + 10, y, { align: "right" });
    doc.text(formatCurrency(item.line_total), pageWidth - margin - 4, y, { align: "right" });

    y += Math.max(descLines.length * 5, 6) + 4;

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y - 2, pageWidth - margin, y - 2);
  }

  y += 5;

  // ===== TOTALS =====
  const totalsX = pageWidth - margin - 80;

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text("Subtotal", totalsX, y);
  doc.setTextColor(30, 41, 59);
  doc.text(formatCurrency(quote.subtotal), pageWidth - margin - 4, y, { align: "right" });
  y += 7;

  if (quote.vat_amount > 0) {
    const vatRate = company.vat_rate || 20;
    doc.setTextColor(71, 85, 105);
    doc.text(`VAT (${vatRate}%)`, totalsX, y);
    doc.setTextColor(30, 41, 59);
    doc.text(formatCurrency(quote.vat_amount), pageWidth - margin - 4, y, { align: "right" });
    y += 7;
  }

  y += 3;
  doc.setFillColor(...brandColor);
  doc.rect(totalsX - 5, y - 5, pageWidth - margin - totalsX + 9, 14, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text("TOTAL", totalsX, y + 4);
  doc.text(formatCurrency(quote.total), pageWidth - margin - 4, y + 4, { align: "right" });

  y += 25;

  // ===== NOTES =====
  if (quote.notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text("Notes & Terms", margin, y);
    y += 6;

    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(9);
    const notesLines = doc.splitTextToSize(quote.notes, pageWidth - margin * 2);
    doc.text(notesLines, margin, y);
    y += notesLines.length * 4 + 10;
  }

  // ===== ACCEPT LINK =====
  // Only with a working link. No tick character: the built-in font can't print it.
  if (acceptUrl) {
    if (y + 15 > pageHeight - 50) {
      doc.addPage();
      y = margin;
    }
    y = Math.max(y + 15, pageHeight - 60);

    const buttonWidth = 140;
    const buttonX = (pageWidth - buttonWidth) / 2;

    doc.setFillColor(34, 197, 94);
    doc.roundedRect(buttonX, y, buttonWidth, 14, 3, 3, "F");
    doc.link(buttonX, y, buttonWidth, 14, { url: acceptUrl });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text("Accept this quote", pageWidth / 2, y + 9.5, { align: "center" });

    y += 20;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(acceptUrl, pageWidth / 2, y, { align: "center" });
    const urlWidth = doc.getTextWidth(acceptUrl);
    doc.link((pageWidth - urlWidth) / 2, y - 3, urlWidth, 4, { url: acceptUrl });
  }

  // ===== FOOTER =====
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text("Sent with QuoteProper", pageWidth / 2, pageHeight - 12, { align: "center" });

  return doc;
}
