import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { savedSessionAction } from "./saved-session.ts";

const open = { status: "open", payment_status: "unpaid", amount_total: 50000, currency: "gbp", url: "https://checkout.stripe.com/x" };

Deno.test("an open checkout for the same amount is reused", () => {
  assertEquals(savedSessionAction(open, 50000), "reuse");
});
Deno.test("an open checkout for a different amount is expired first", () => {
  assertEquals(savedSessionAction(open, 25000), "expire");
});
Deno.test("a paid checkout refuses another payment", () => {
  assertEquals(savedSessionAction({ ...open, status: "complete", payment_status: "paid", url: null }, 50000), "already_paid");
});
Deno.test("an expired or unknown checkout gets a new one", () => {
  assertEquals(savedSessionAction({ ...open, status: "expired", url: null }, 50000), "new");
  assertEquals(savedSessionAction(null, 50000), "new");
});
