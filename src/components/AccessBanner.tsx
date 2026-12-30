import { Link, useLocation } from "react-router-dom";
import { AlertTriangle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSubscription, type CompanyAccess } from "@/contexts/SubscriptionContext";
import { cn } from "@/lib/utils";

const days = (n: number | null) => `${n ?? 0} day${n === 1 ? "" : "s"}`;
const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "";

/** The words and button for each state. Exported for the test. */
export function accessMessage(access: CompanyAccess): { text: string; action: string | null; urgent: boolean } | null {
  switch (access.reason) {
    case "free_access":
    case "active":
      return null;
    case "trial":
      if (access.has_subscription && access.cancel_at_period_end) {
        return {
          text: `Free trial: ${days(access.days_left)} left. Your subscription is cancelled, so you won't be charged.`,
          action: null,
          urgent: false,
        };
      }
      return access.has_subscription
        ? { text: `Free trial: ${days(access.days_left)} left. Your plan starts when it ends.`, action: null, urgent: false }
        : { text: `Free trial: ${days(access.days_left)} left.`, action: "Subscribe", urgent: false };
    case "payment_failed":
      return {
        text: `Your last payment didn't go through. Update your card within ${days(access.days_left)} to keep full access.`,
        action: "Update card",
        urgent: true,
      };
    case "cancelled_paid_up":
      return {
        text: `Your plan is cancelled. You have full access until ${date(access.access_until)} (${days(access.days_left)} left).`,
        action: "Subscribe",
        urgent: false,
      };
    case "payment_overdue":
      return {
        text: "Your payment is overdue, so your account is read-only. You can see and download everything, but can't create, edit, send or share quotes.",
        action: "Update card",
        urgent: true,
      };
    case "cancelled":
    case "expired":
      return {
        text: "Your plan has ended, so your account is read-only. You can see and download everything, but can't create, edit, send or share quotes.",
        action: "Subscribe",
        urgent: true,
      };
    default:
      return {
        text: "Your free trial has ended (0 days left), so your account is read-only. You can see and download everything, but can't create, edit, send or share quotes.",
        action: "Subscribe",
        urgent: true,
      };
  }
}

export default function AccessBanner() {
  const { access } = useSubscription();
  const { pathname } = useLocation();
  if (!access) return null;
  const message = accessMessage(access);
  if (!message) return null;

  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 text-sm",
        message.urgent ? "border-warning/40 bg-warning/15" : "border-border bg-card"
      )}
    >
      <p className="flex items-start gap-2 font-medium text-foreground">
        {message.urgent ? (
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        ) : (
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        )}
        <span>{message.text}</span>
      </p>
      {message.action && pathname !== "/billing" && (
        <Button asChild size="sm">
          <Link to="/billing">{message.action}</Link>
        </Button>
      )}
    </div>
  );
}

/** Shown in place of a create or edit screen on a read-only account. */
export function ReadOnlyNotice() {
  return (
    <div className="container max-w-xl py-10">
      <div className="rounded-lg border border-border bg-card p-6 text-center space-y-3">
        <AlertTriangle className="mx-auto h-8 w-8 text-warning" aria-hidden="true" />
        <h1 className="text-lg font-semibold">Your account is read-only</h1>
        <p className="text-sm text-muted-foreground">
          You can still see and download every quote. Subscribe to create, edit, send and share quotes again.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <Button asChild>
            <Link to="/billing">Subscribe</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/quotes">See your quotes</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
