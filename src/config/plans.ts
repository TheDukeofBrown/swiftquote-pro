// One plan. In the database, "free" means on trial and "pro" means paid.
export type SubscriptionPlan = "free" | "pro";
export type SubscriptionStatus = "trialing" | "active" | "past_due" | "canceled" | "expired";
export type BillingChoice = "monthly" | "yearly";

export const PLAN = {
  name: "QuoteProper",
  priceMonthly: 29,
  priceYearly: 290,
  trialDays: 14,
  // Only things that work today.
  features: [
    "Unlimited quotes",
    "Your own price list and customer list",
    "Quotes emailed as a PDF and a link, in your business name",
    "Customers accept or decline online, and you get an email",
    "Payment terms written on every quote",
    "One user",
  ],
} as const;

export const TRIAL_LINE = `${PLAN.trialDays} days free. No card needed. Cancel any time.`;
export const VAT_LINE = "No VAT to add";
