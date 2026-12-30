import { callFunction } from "@/lib/quoteDelivery";
import type { BillingChoice } from "@/config/plans";

/**
 * Starts checkout for the plan. The server picks the price and the company;
 * if there is already a subscription it sends back the billing portal instead.
 * Opens in the same tab, because phones block new ones.
 */
export async function startCheckout(interval: BillingChoice): Promise<void> {
  const data = await callFunction<{ url?: string }>("create-checkout", { interval }, "Couldn't start checkout.");
  if (!data?.url) throw new Error("Couldn't start checkout.");
  window.location.assign(data.url);
}

export async function openBillingPortal(): Promise<void> {
  const data = await callFunction<{ url?: string }>("customer-portal", {}, "Couldn't open billing.");
  if (!data?.url) throw new Error("Couldn't open billing.");
  window.location.assign(data.url);
}
