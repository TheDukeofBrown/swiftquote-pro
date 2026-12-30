import { assertEquals } from "jsr:@std/assert@1";
import { buildLines, MAX_LINES, type PriceItem } from "./build-lines.ts";

const priceList: PriceItem[] = [
  { id: "a", name: "Labour", description: null, type: "labour", unit: "hour", unit_price: 45 },
  { id: "b", name: "Radiator", description: null, type: "material", unit: "each", unit_price: 120.5 },
  { id: "c", name: "Emergency call-out", description: null, type: "uplift", unit: "percent", unit_price: 25 },
];

Deno.test("a matched line takes its price from the price list and the sum is done in code", () => {
  const [line] = buildLines([{ description: "ignored", price_ref: "P2", quantity: 3, kind: "labour" }], priceList);
  assertEquals(line, {
    description: "Radiator",
    item_type: "materials",
    quantity: 3,
    unit_price: 120.5,
    line_total: 361.5,
    needs_price: false,
  });
});

Deno.test("a price the AI tries to supply is never used", () => {
  const sneaky = { description: "Labour", price_ref: "P1", quantity: 2, kind: "labour", unit_price: 1, line_total: 1 };
  // deno-lint-ignore no-explicit-any
  const [line] = buildLines([sneaky as any], priceList);
  assertEquals(line.unit_price, 45);
  assertEquals(line.line_total, 90);
});

Deno.test("anything not in the price list has no price and is marked", () => {
  const lines = buildLines(
    [
      { description: "Skip hire", price_ref: null, quantity: 1, kind: "materials" },
      { description: "Made-up ref", price_ref: "P99", quantity: 2, kind: "labour" },
    ],
    priceList
  );
  assertEquals(lines.map((l) => [l.description, l.unit_price, l.line_total, l.needs_price]), [
    ["Skip hire", null, 0, true],
    ["Made-up ref", null, 0, true],
  ]);
});

Deno.test("an uplift keeps the price list's percentage and is added once", () => {
  const lines = buildLines(
    [
      { description: "x", price_ref: "P3", quantity: 5, kind: "labour" },
      { description: "x", price_ref: "P3", quantity: 1, kind: "labour" },
    ],
    priceList
  );
  assertEquals(lines.length, 1);
  assertEquals(lines[0].is_uplift, true);
  assertEquals(lines[0].uplift_percent, 25);
});

Deno.test("bad quantities fall back to 1, empty descriptions are dropped, lines are capped", () => {
  const lines = buildLines(
    [
      { description: "Labour", price_ref: "P1", quantity: -4, kind: "labour" },
      { description: "   ", price_ref: null, quantity: 1, kind: "labour" },
    ],
    priceList
  );
  assertEquals(lines.length, 1);
  assertEquals(lines[0].quantity, 1);
  const many = Array.from({ length: 100 }, () => ({ description: "Thing", price_ref: null, quantity: 1, kind: "labour" as const }));
  assertEquals(buildLines(many, priceList).length, MAX_LINES);
});
