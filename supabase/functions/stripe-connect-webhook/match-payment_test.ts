import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { isPossibleDoublePayment } from "./match-payment.ts";

Deno.test("paid by a different checkout is a possible double payment", () => {
  assertEquals(isPossibleDoublePayment({ status: "paid", stripe_checkout_session_id: "cs_1" }, "cs_2"), true);
});
Deno.test("the same checkout arriving again is not", () => {
  assertEquals(isPossibleDoublePayment({ status: "paid", stripe_checkout_session_id: "cs_1" }, "cs_1"), false);
});
Deno.test("a pending payment paid by an earlier checkout is recorded, not flagged", () => {
  assertEquals(isPossibleDoublePayment({ status: "pending", stripe_checkout_session_id: "cs_2" }, "cs_1"), false);
});
