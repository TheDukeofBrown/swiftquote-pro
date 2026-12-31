// What the quote and invoice PDFs share: fonts, colours, header, table, footer.
// It carries the firm's own name; the only product name is the small footer line.
import { jsPDF } from "https://esm.sh/jspdf@2.5.1";
import { HANKEN_BOLD, HANKEN_REGULAR } from "./pdf-fonts.ts";

type Rgb = [number, number, number];

export interface PdfLogo {
  dataUrl: string;
  format: "PNG" | "JPEG";
  width: number;
  height: number;
}

// One colour per trade, each dark enough for white text on top.
const tradeColors: Record<string, Rgb> = {
  plumber: [3, 88, 140],
  electrician: [29, 78, 190],
  plasterer: [71, 85, 105],
  builder: [30, 41, 59],
  painter: [15, 110, 102],
  roofer: [68, 64, 60],
};
const INK: Rgb = [23, 28, 38];
const MUTED: Rgb = [92, 101, 116];
const RULE: Rgb = [218, 223, 230];

export function formatCurrency(amount: number): string {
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

export const longDate = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/London",
  });

export interface PdfLine {
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}
export interface PdfFirm {
  name: string;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  vatNumber?: string | null;
}
/** A heading with lines of text under it. The first line can be set bold. */
export interface PdfBlock {
  title: string;
  lines: (string | null | undefined)[];
  strongFirst?: boolean;
}

const FONT = "Hanken";
const LEFT = 18;
const RIGHT = 192;
const WIDTH = RIGHT - LEFT;
const TOP = 16;
/** Lowest point for content; the footer sits under it. */
const BOTTOM = 276;
const AMOUNT = RIGHT - 4;
const UNIT = 160;
const QTY = 129;

export class PdfPage {
  readonly doc: jsPDF;
  y = TOP;
  private readonly accent: Rgb;
  private readonly tint: Rgb;

  constructor(private readonly kind: "Quote" | "Invoice", private readonly reference: string, private readonly firm: PdfFirm, trade: string) {
    this.doc = new jsPDF();
    this.doc.addFileToVFS("Hanken-Regular.ttf", HANKEN_REGULAR);
    this.doc.addFont("Hanken-Regular.ttf", FONT, "normal");
    this.doc.addFileToVFS("Hanken-Bold.ttf", HANKEN_BOLD);
    this.doc.addFont("Hanken-Bold.ttf", FONT, "bold");
    this.accent = tradeColors[trade] ?? tradeColors.plasterer;
    this.tint = this.accent.map((part) => Math.round(255 - (255 - part) * 0.06)) as Rgb;
    this.doc.setProperties({ title: `${kind} ${reference}`, author: firm.name });
  }

  private font(size: number, bold = false, colour: Rgb = INK) {
    this.doc.setFont(FONT, bold ? "bold" : "normal");
    this.doc.setFontSize(size);
    this.doc.setTextColor(...colour);
  }
  private wrap(value: string, width: number): string[] {
    return this.doc.splitTextToSize(value, width) as string[];
  }
  /** Starts a new page when the next part won't fit on this one. */
  private room(needed: number): boolean {
    if (this.y + needed <= BOTTOM) return false;
    this.doc.addPage();
    this.font(9, true);
    this.doc.text(this.wrap(this.firm.name, 120)[0] ?? "", LEFT, TOP);
    this.font(9, false, MUTED);
    this.doc.text(`${this.kind} ${this.reference}`, RIGHT, TOP, { align: "right" });
    this.rule(TOP + 4);
    this.y = TOP + 14;
    return true;
  }
  private rule(y: number, colour: Rgb = RULE, weight = 0.25) {
    this.doc.setDrawColor(...colour);
    this.doc.setLineWidth(weight);
    this.doc.line(LEFT, y, RIGHT, y);
  }

  /** The firm on the left, what this is on the right. */
  header(logo: PdfLogo | null, status?: string) {
    const { doc, firm } = this;
    doc.setFillColor(...this.accent);
    doc.rect(0, 0, 210, 4, "F");

    let x = LEFT;
    let logoBottom = TOP;
    if (logo) {
      try {
        const size = fitLogo(logo.width, logo.height, 40, 24);
        doc.addImage(logo.dataUrl, logo.format, LEFT, TOP, size.width, size.height, undefined, "FAST");
        x = LEFT + size.width + 6;
        logoBottom = TOP + size.height;
      } catch (err) {
        console.error("Failed to add logo to PDF:", err);
      }
    }

    this.font(27, true, this.accent);
    doc.text(this.kind, RIGHT, TOP + 8, { align: "right" });
    this.font(11, true);
    doc.text(this.reference, RIGHT, TOP + 15, { align: "right" });
    if (status) {
      this.font(10, true, this.accent);
      doc.text(status, RIGHT, TOP + 21, { align: "right" });
    }

    const width = 146 - x;
    this.font(17, true);
    const name = this.wrap(firm.name, width).slice(0, 3);
    doc.text(name, x, TOP + 5.2);
    let y = TOP + 5.2 + (name.length - 1) * 6.9 + 6;
    this.font(9, false, MUTED);
    const address = (firm.address ?? "").split(/\r?\n/).map((part) => part.trim().replace(/,$/, "")).filter(Boolean).join(", ");
    for (const value of [address, firm.phone, firm.email, firm.vatNumber && `VAT number ${firm.vatNumber}`]) {
      if (!value) continue;
      const lines = this.wrap(value, width);
      doc.text(lines, x, y);
      y += lines.length * 4.4;
    }
    this.y = Math.max(y - 2, logoBottom, TOP + 22) + 9;
  }

  /** Who, where and when, side by side in one panel. */
  details(blocks: PdfBlock[]) {
    const gap = 6;
    const width = (WIDTH - 12 - gap * (blocks.length - 1)) / blocks.length;
    const drawn = blocks.map((block) =>
      block.lines.flatMap((line, index) => {
        if (!line) return [];
        const strong = Boolean(block.strongFirst && index === 0);
        this.font(strong ? 11 : 9.5, strong);
        return line.split(/\r?\n/).flatMap((part) => this.wrap(part, width)).map((text) => ({ text, strong }));
      })
    );
    const height = 15.5 + Math.max(...drawn.map((lines) => lines.length)) * 4.9;
    this.doc.setFillColor(...this.tint);
    this.doc.roundedRect(LEFT, this.y, WIDTH, height, 2, 2, "F");
    blocks.forEach((block, index) => {
      const x = LEFT + 6 + index * (width + gap);
      this.font(8.5, true, MUTED);
      this.doc.text(block.title, x, this.y + 7.5);
      drawn[index].forEach((line, row) => {
        this.font(line.strong ? 11 : 9.5, line.strong);
        this.doc.text(line.text, x, this.y + 13.5 + row * 4.9);
      });
    });
    this.y += height + 11;
  }

  private tableHead() {
    this.font(8.5, true, MUTED);
    this.doc.text("Description", LEFT, this.y);
    this.doc.text("Qty", QTY, this.y, { align: "right" });
    this.doc.text("Price", UNIT, this.y, { align: "right" });
    this.doc.text("Amount", AMOUNT, this.y, { align: "right" });
    this.y += 3;
    this.rule(this.y, this.accent, 0.5);
  }

  table(lines: PdfLine[]) {
    this.room(30);
    this.tableHead();
    const step = 5;
    for (const line of lines) {
      this.font(10.5);
      const text = this.wrap(line.description, 96);
      // Each row owns its own space above and below the words, so a rule can't touch them.
      const height = text.length * step + 6;
      if (this.room(height)) this.tableHead();
      const base = this.y + 6.8;
      this.font(10.5);
      this.doc.text(text, LEFT, base, { lineHeightFactor: step / (10.5 * 0.3528) });
      this.font(10, false, MUTED);
      this.doc.text(String(Number(line.quantity)), QTY, base, { align: "right" });
      this.doc.text(formatCurrency(Number(line.unit_price)), UNIT, base, { align: "right" });
      this.font(10.5, true);
      this.doc.text(formatCurrency(Number(line.line_total)), AMOUNT, base, { align: "right" });
      this.y += height;
      this.rule(this.y);
    }
    this.y += 9;
  }

  /** Sums on the right with the payment terms beside them. */
  totals(rows: [string, number][], total: [string, number], beside: PdfBlock | null, plan: [string, number][] = []) {
    const { doc } = this;
    const x = 116;
    const width = 86;
    this.font(9.5);
    const words = (beside?.lines ?? []).filter(Boolean).flatMap((line) => line!.split(/\r?\n/).flatMap((part) => this.wrap(part, width)));
    const planRows = plan.map(([name, amount]) => ({ name: this.wrap(name, width - 28), amount }));
    const planHeight = planRows.reduce((sum, row) => sum + row.name.length * 4.8 + 1.4, 0);
    this.room(Math.max(rows.length * 6.5 + 18, 7 + words.length * 4.8 + planHeight));
    const start = this.y;

    let y = start;
    for (const [name, amount] of rows) {
      this.font(10, false, MUTED);
      doc.text(name, x + 5, y);
      this.font(10);
      doc.text(formatCurrency(amount), AMOUNT, y, { align: "right" });
      y += 6.5;
    }
    y += rows.length ? -1.5 : -4;
    doc.setFillColor(...this.accent);
    doc.roundedRect(x, y, RIGHT - x, 16, 2, 2, "F");
    this.font(11, true, [255, 255, 255]);
    doc.text(total[0], x + 5, y + 9.9);
    // A very large total is set smaller, so it never runs into its label.
    const space = AMOUNT - x - 9 - doc.getTextWidth(total[0]);
    const amount = formatCurrency(total[1]);
    this.font(17, true, [255, 255, 255]);
    doc.setFontSize(Math.min(17, (17 * space) / doc.getTextWidth(amount)));
    doc.text(amount, AMOUNT, y + 10.3, { align: "right" });
    y += 16;

    let left = start;
    if (beside) {
      this.font(10.5, true);
      doc.text(beside.title, LEFT, left);
      left += 6;
      this.font(9.5);
      for (const line of words) {
        doc.text(line, LEFT, left);
        left += 4.8;
      }
      for (const row of planRows) {
        this.font(9.5);
        doc.text(row.name, LEFT, left);
        this.font(9.5, true);
        doc.text(formatCurrency(row.amount), LEFT + width, left, { align: "right" });
        left += row.name.length * 4.8 + 1.4;
      }
    }
    this.y = Math.max(y, left - 3) + 11;
  }

  /** Free text the firm typed. Long notes carry on over the page. */
  notes(title: string, value: string) {
    this.room(18);
    this.font(10.5, true);
    this.doc.text(title, LEFT, this.y);
    this.y += 6;
    this.font(9.5);
    for (const line of value.trim().split(/\r?\n/).flatMap((part) => (part.trim() ? this.wrap(part, WIDTH) : [""]))) {
      this.room(5);
      this.font(9.5);
      this.doc.text(line, LEFT, this.y);
      this.y += 4.8;
    }
    this.y += 7;
  }

  /** The panel at the foot of the last page: accept online, or sign. */
  goAhead(title: string, message: string, action: { url: string } | "sign" | null) {
    const { doc } = this;
    const online = action !== null && action !== "sign";
    const width = online ? 98 : WIDTH - 12;
    this.font(9.5);
    const lines = this.wrap(message, width);
    const height = Math.max(17 + lines.length * 4.8 + (online ? 5 : 0), online ? 27 : 0) + (action === "sign" ? 18 : 0);
    this.room(height);
    const top = Math.max(this.y, BOTTOM - height);
    doc.setFillColor(...this.tint);
    doc.roundedRect(LEFT, top, WIDTH, height, 2, 2, "F");
    this.font(12, true);
    doc.text(title, LEFT + 6, top + 9);
    this.font(9.5);
    lines.forEach((line, index) => doc.text(line, LEFT + 6, top + 15.5 + index * 4.8));
    if (online) {
      // Shown in full too, for a printed copy or a viewer that ignores links.
      this.font(7.5, false, MUTED);
      doc.text(action.url.replace(/^https:\/\//, ""), LEFT + 6, top + 16.5 + lines.length * 4.8);
      doc.link(LEFT + 6, top + 13.5 + lines.length * 4.8, doc.getTextWidth(action.url), 4, { url: action.url });
      const w = 54;
      const x = RIGHT - 6 - w;
      const y = top + height / 2 - 6.5;
      doc.setFillColor(...this.accent);
      doc.roundedRect(x, y, w, 13, 2, 2, "F");
      this.font(11, true, [255, 255, 255]);
      doc.text("Accept this quote", x + w / 2, y + 8.1, { align: "center" });
      doc.link(x, y, w, 13, { url: action.url });
    }
    if (action === "sign") {
      const y = top + height - 9;
      doc.setDrawColor(...MUTED);
      doc.setLineWidth(0.25);
      for (const [name, x, w] of [["Name", LEFT + 6, 58], ["Signature", LEFT + 70, 58], ["Date", LEFT + 134, 34]] as [string, number, number][]) {
        doc.line(x, y, x + w, y);
        this.font(8.5, false, MUTED);
        doc.text(name, x, y + 4.5);
      }
    }
    this.y = top + height;
  }

  /** Footer on every page, once the number of pages is known. */
  finish(): jsPDF {
    const { doc } = this;
    const pages = doc.getNumberOfPages();
    for (let page = 1; page <= pages; page++) {
      doc.setPage(page);
      this.font(8, false, MUTED);
      doc.text(pages > 1 ? `${this.reference}, page ${page} of ${pages}` : this.reference, LEFT, 287);
      doc.text("Sent with QuoteProper", RIGHT, 287, { align: "right" });
    }
    return doc;
  }
}
