/**
 * The date a subscription's paid time runs to, as saved in current_period_end.
 * A cancelled subscription keeps its period end only when its last invoice was
 * paid. If Stripe cancelled it with that invoice unpaid (a renewal that never
 * went through), the period was never paid for, so it ends when the
 * subscription ended and no "cancelled but paid up" time is given.
 */
export function paidUpUntil(
  status: string,
  periodEnd: string | null,
  endedAt: string | null,
  lastInvoiceStatus: string | null
): string | null {
  if (status !== "canceled") return periodEnd;
  if (lastInvoiceStatus === "paid") return periodEnd;
  return endedAt ?? new Date().toISOString();
}
