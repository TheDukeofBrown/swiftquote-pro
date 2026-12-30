import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { paidUpUntil } from "./paid-up.ts";

const PERIOD_END = "2027-01-30T14:28:31.000Z";
const ENDED = "2026-12-30T14:28:45.000Z";

Deno.test("cancelled after a failed renewal: no paid-up time for the unpaid month", () => {
  assertEquals(paidUpUntil("canceled", PERIOD_END, ENDED, "open"), ENDED);
  assertEquals(paidUpUntil("canceled", PERIOD_END, ENDED, "uncollectible"), ENDED);
  assertEquals(paidUpUntil("canceled", PERIOD_END, ENDED, null), ENDED);
});

Deno.test("cancelled with the last invoice paid: keeps the time already paid for", () => {
  assertEquals(paidUpUntil("canceled", PERIOD_END, ENDED, "paid"), PERIOD_END);
});

Deno.test("a subscription that is not cancelled keeps its period end", () => {
  assertEquals(paidUpUntil("active", PERIOD_END, null, "paid"), PERIOD_END);
  assertEquals(paidUpUntil("past_due", PERIOD_END, null, "open"), PERIOD_END);
});
