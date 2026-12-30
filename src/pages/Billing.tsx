import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Loader2 } from "lucide-react";
import { useSubscription, type CompanyAccess } from "@/contexts/SubscriptionContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { PLAN, TRIAL_LINE, VAT_LINE, type BillingChoice } from "@/config/plans";
import { openBillingPortal, startCheckout } from "@/lib/billing";

const longDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";
const days = (n: number | null) => `${n ?? 0} day${n === 1 ? "" : "s"}`;

/** What the customer is on now, in one headline and one line. Exported for the test. */
export function describePlan(access: CompanyAccess): { headline: string; detail: string } {
  const price =
    access.billing_interval === "year"
      ? `£${PLAN.priceYearly} a year`
      : access.billing_interval === "month"
        ? `£${PLAN.priceMonthly} a month`
        : "";
  switch (access.reason) {
    case "free_access":
      return {
        headline: "Free access",
        detail: access.free_access_until
          ? `You have full access, free, until ${longDate(access.free_access_until)}.`
          : "You have full access, free, with no end date.",
      };
    case "active":
      return {
        headline: `${PLAN.name}${price ? `, ${price}` : ""}`,
        detail: access.cancel_at_period_end
          ? `Cancelled. You have full access until ${longDate(access.current_period_end)}.`
          : `Renews on ${longDate(access.current_period_end)}.`,
      };
    case "trial":
      if (access.has_subscription && access.cancel_at_period_end) {
        return {
          headline: "Free trial",
          detail: `Subscription cancelled. ${days(access.days_left)} left. Your trial ends on ${longDate(access.trial_ends_at)} and you won't be charged.`,
        };
      }
      return access.has_subscription
        ? {
            headline: `${PLAN.name}${price ? `, ${price}` : ""}`,
            detail: `Free trial: ${days(access.days_left)} left. Your first payment is on ${longDate(access.trial_ends_at)}.`,
          }
        : {
            headline: "Free trial",
            detail: `${days(access.days_left)} left. Your trial ends on ${longDate(access.trial_ends_at)}.`,
          };
    case "payment_failed":
      return {
        headline: "Payment failed",
        detail: `Update your card by ${longDate(access.access_until)} to keep full access.`,
      };
    case "cancelled_paid_up":
      return { headline: "Cancelled", detail: `You have full access until ${longDate(access.access_until)}.` };
    case "payment_overdue":
      return { headline: "Payment overdue", detail: "Your account is read-only until your card is updated." };
    case "cancelled":
    case "expired":
      return { headline: "Plan ended", detail: "Your account is read-only. Subscribe to get full access back." };
    default:
      return { headline: "Free trial ended", detail: "Your account is read-only. Subscribe to get full access back." };
  }
}

export default function Billing() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { access, loading, hasStripeSubscription, refetch } = useSubscription();
  const { toast } = useToast();
  const [busy, setBusy] = useState<BillingChoice | "portal" | null>(null);

  const success = searchParams.get("success") === "true";
  const canceled = searchParams.get("canceled") === "true";

  // Back from Stripe: the plan arrives a moment later, so look again a few times.
  useEffect(() => {
    if (!success && !canceled) return;
    if (canceled) {
      toast({ title: "Checkout cancelled", description: "Nothing has changed." });
    } else {
      toast({ title: "Thanks. You're subscribed.", description: "Your plan will show here in a moment." });
    }
    const timers = success ? [0, 2000, 5000, 10000].map((ms) => window.setTimeout(() => refetch(), ms)) : [];
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("success");
        next.delete("canceled");
        return next;
      },
      { replace: true }
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success, canceled]);

  const run = async (what: BillingChoice | "portal") => {
    setBusy(what);
    try {
      if (what === "portal") await openBillingPortal();
      else await startCheckout(what);
    } catch (err) {
      toast({
        title: "That didn't work",
        description: err instanceof Error ? err.message : "Try again.",
        variant: "destructive",
      });
      setBusy(null);
    }
  };

  const current = access ? describePlan(access) : null;
  const canSubscribe = !!access && !hasStripeSubscription && access.reason !== "free_access";
  const needsCard = access?.reason === "payment_failed" || access?.reason === "payment_overdue";
  // With more than 48 hours of trial left, nothing is taken until the trial ends.
  const trialMsLeft = access?.trial_ends_at ? new Date(access.trial_ends_at).getTime() - Date.now() : 0;
  const chargeNote =
    trialMsLeft > 48 * 60 * 60 * 1000
      ? `You won't be charged until your free trial ends on ${longDate(access?.trial_ends_at ?? null)}.`
      : "Your first payment is taken today.";

  return (
    <div className="min-h-screen bg-muted/30">
      <main className="container max-w-3xl space-y-6 py-6">
        <h1 className="text-2xl font-bold">Billing</h1>

        <Card>
          <CardHeader>
            <CardDescription>Your plan</CardDescription>
            {loading || !current ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Loading" />
            ) : (
              <>
                <CardTitle>{current.headline}</CardTitle>
                <p className="text-sm text-muted-foreground">{current.detail}</p>
              </>
            )}
          </CardHeader>
          {(hasStripeSubscription || needsCard) && (
            <CardContent>
              <Button onClick={() => run("portal")} disabled={busy !== null}>
                {busy === "portal" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {needsCard ? "Update card" : "Manage billing"}
              </Button>
              <p className="mt-2 text-sm text-muted-foreground">
                Change your card, see your invoices, switch between monthly and yearly, or cancel.
              </p>
            </CardContent>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>One price. Everything in it.</CardTitle>
            <CardDescription>
              £{PLAN.priceMonthly} a month or £{PLAN.priceYearly} a year. {TRIAL_LINE} {VAT_LINE}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <ul className="space-y-2 text-sm">
              {PLAN.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>

            {canSubscribe && (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Button size="lg" onClick={() => run("monthly")} disabled={busy !== null}>
                    {busy === "monthly" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Subscribe monthly, £{PLAN.priceMonthly}
                  </Button>
                  <Button size="lg" variant="outline" onClick={() => run("yearly")} disabled={busy !== null}>
                    {busy === "yearly" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Subscribe yearly, £{PLAN.priceYearly}
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground">{chargeNote}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
