// Turns the AI's suggestions into quote lines. Everything that matters is
// decided here, in code: prices come only from the company's own price list,
// sums are done here, and anything unmatched has no price at all.

export interface PriceItem {
  id: string;
  name: string;
  description: string | null;
  type: "labour" | "material" | "service" | "uplift";
  unit: "each" | "hour" | "percent" | "metre" | "day";
  unit_price: number;
}

/** What the AI is allowed to say about one line. No prices. */
export interface Suggestion {
  description: string;
  price_ref: string | null;
  quantity: number;
  kind: "labour" | "materials";
}

export interface QuoteLine {
  description: string;
  item_type: "labour" | "materials";
  quantity: number;
  /** null: not in the price list, the user must add their price */
  unit_price: number | null;
  line_total: number;
  needs_price: boolean;
  is_uplift?: boolean;
  uplift_percent?: number;
}

export const MAX_LINES = 40;
export const MAX_NOTES_LENGTH = 2000;
export const DAILY_LIMIT = 30;

/** The ref the AI sees for a price list entry. Database ids never leave the server. */
export const refFor = (index: number) => `P${index + 1}`;

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  // deno-lint-ignore no-control-regex
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanQuantity(value: unknown): number {
  const n = typeof value === "number" && Number.isFinite(value) ? value : 1;
  if (n <= 0) return 1;
  return Math.min(round2(n), 9999);
}

export function buildLines(suggestions: Suggestion[], priceItems: PriceItem[]): QuoteLine[] {
  const byRef = new Map(priceItems.map((item, index) => [refFor(index), item]));
  const upliftsUsed = new Set<string>();
  const lines: QuoteLine[] = [];

  for (const suggestion of suggestions) {
    if (lines.length >= MAX_LINES) break;
    const match = typeof suggestion?.price_ref === "string" ? byRef.get(suggestion.price_ref.trim()) : undefined;

    if (match) {
      const price = Number(match.unit_price);
      if (match.type === "uplift") {
        if (upliftsUsed.has(match.id)) continue;
        upliftsUsed.add(match.id);
        lines.push({
          description: `${match.name} (${price}%)`,
          item_type: "labour",
          quantity: 1,
          unit_price: 0,
          line_total: 0,
          needs_price: false,
          is_uplift: true,
          uplift_percent: price,
        });
        continue;
      }
      const quantity = cleanQuantity(suggestion.quantity);
      lines.push({
        description: match.name,
        item_type: match.type === "material" ? "materials" : "labour",
        quantity,
        unit_price: price,
        line_total: round2(quantity * price),
        needs_price: false,
      });
      continue;
    }

    const description = cleanText(suggestion?.description, 120);
    if (!description) continue;
    lines.push({
      description,
      item_type: suggestion.kind === "materials" ? "materials" : "labour",
      quantity: cleanQuantity(suggestion.quantity),
      unit_price: null,
      line_total: 0,
      needs_price: true,
    });
  }
  return lines;
}
