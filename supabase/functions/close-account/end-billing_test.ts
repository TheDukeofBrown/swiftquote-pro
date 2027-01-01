import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { endBilling } from "./end-billing.ts";

const stripe = (result: () => Promise<unknown>) => ({ customers: { del: result } });

Deno.test("ends the plan", async () => {
  assertEquals(await endBilling(stripe(() => Promise.resolve({ deleted: true })), "cus_1"), "ended");
});

Deno.test("carries on when Stripe has no such customer", async () => {
  const missing = Object.assign(new Error("No such customer"), { code: "resource_missing" });
  assertEquals(await endBilling(stripe(() => Promise.reject(missing)), "cus_1"), "nothing to end");
});

Deno.test("stops on any other failure, so nothing is deleted while a plan could still charge", async () => {
  await assertRejects(() => endBilling(stripe(() => Promise.reject(new Error("Stripe is down"))), "cus_1"), Error, "Stripe is down");
});
