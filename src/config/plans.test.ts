import { describe, expect, it } from "vitest";
import { PLAN, TRIAL_LINE, VAT_LINE } from "@/config/plans";
import { accessMessage } from "@/components/AccessBanner";
import { describePlan } from "@/pages/Billing";
import { newPasswordSchema } from "@/pages/Auth";
import type { CompanyAccess } from "@/contexts/SubscriptionContext";

const base: CompanyAccess = {
  full_access: true,
  reason: "trial",
  access_until: "2027-01-13T12:00:00Z",
  days_left: 14,
  plan: "free",
  status: "trialing",
  trial_ends_at: "2027-01-13T12:00:00Z",
  billing_interval: null,
  current_period_end: null,
  cancel_at_period_end: false,
  has_subscription: false,
  free_access: false,
  free_access_until: null,
};

describe("the one plan", () => {
  it("is £29 a month or £290 a year with a 14-day trial and no VAT", () => {
    expect(PLAN.name).toBe("QuoteProper");
    expect(PLAN.priceMonthly).toBe(29);
    expect(PLAN.priceYearly).toBe(290);
    expect(PLAN.trialDays).toBe(14);
    expect(TRIAL_LINE).toBe("14 days free. No card needed. Cancel any time.");
    expect(VAT_LINE).toBe("No VAT to add");
  });

  it("never mentions team members or analytics", () => {
    expect(PLAN.features.join(" ")).not.toMatch(/team|analytics/i);
  });
});

describe("trial banner", () => {
  it("shows the days left and a Subscribe button during the trial", () => {
    expect(accessMessage(base)).toMatchObject({ text: "Free trial: 14 days left.", action: "Subscribe" });
  });

  it("says read-only with a Subscribe button once the trial has ended", () => {
    const message = accessMessage({ ...base, full_access: false, reason: "trial_ended", days_left: null });
    expect(message?.action).toBe("Subscribe");
    expect(message?.text).toMatch(/read-only/);
  });

  it("shows nothing for a paid or free-access account", () => {
    expect(accessMessage({ ...base, reason: "active", status: "active" })).toBeNull();
    expect(accessMessage({ ...base, reason: "free_access", free_access: true })).toBeNull();
  });
});

describe("billing page", () => {
  it("shows the right plan and renewal date", () => {
    const monthly = describePlan({
      ...base,
      reason: "active",
      status: "active",
      plan: "pro",
      billing_interval: "month",
      current_period_end: "2027-02-01T10:00:00Z",
      has_subscription: true,
    });
    expect(monthly).toEqual({ headline: "QuoteProper, £29 a month", detail: "Renews on 1 February 2027." });
    const yearly = describePlan({
      ...base,
      reason: "active",
      status: "active",
      plan: "pro",
      billing_interval: "year",
      current_period_end: "2028-01-01T10:00:00Z",
      has_subscription: true,
    });
    expect(yearly.headline).toBe("QuoteProper, £290 a year");
  });
});

describe("new passwords", () => {
  it("need at least 8 characters", () => {
    expect(newPasswordSchema.safeParse("1234567").success).toBe(false);
    expect(newPasswordSchema.safeParse("12345678").success).toBe(true);
  });
});

describe("subscription cancelled during the free trial", () => {
  const cancelled: CompanyAccess = {
    ...base,
    plan: "pro",
    billing_interval: "month",
    has_subscription: true,
    cancel_at_period_end: true,
  };

  it("never promises a first payment on the billing page", () => {
    const plan = describePlan(cancelled);
    expect(plan.headline).toBe("Free trial");
    expect(plan.detail).toBe(
      "Subscription cancelled. 14 days left. Your trial ends on 13 January 2027 and you won't be charged."
    );
  });

  it("says so in the banner instead of 'Your plan starts when it ends'", () => {
    expect(accessMessage(cancelled)?.text).toBe(
      "Free trial: 14 days left. Your subscription is cancelled, so you won't be charged."
    );
  });

  it("still promises the first payment while the subscription is not cancelled", () => {
    expect(describePlan({ ...cancelled, cancel_at_period_end: false }).detail).toMatch(/first payment is on 13 January 2027/);
  });
});
