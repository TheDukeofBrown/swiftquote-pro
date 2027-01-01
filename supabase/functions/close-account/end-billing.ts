interface StripeCustomers {
  customers: { del(id: string): Promise<unknown> };
}

/**
 * Deleting a Stripe customer cancels its plan straight away and removes the
 * saved card. Stripe keeps the past payments. Any failure is thrown, so the
 * caller stops before deleting anything; a customer Stripe doesn't have
 * (already deleted, or left over from testing) has nothing to cancel.
 */
export async function endBilling(stripe: StripeCustomers, customerId: string): Promise<"ended" | "nothing to end"> {
  try {
    await stripe.customers.del(customerId);
    return "ended";
  } catch (e) {
    if ((e as { code?: string }).code === "resource_missing") return "nothing to end";
    throw e;
  }
}
