// What to do with a checkout that was already opened for a pending payment.
export type SavedSession = {
  status?: string | null;
  payment_status?: string | null;
  amount_total?: number | null;
  currency?: string | null;
  url?: string | null;
} | null;

export type SavedSessionAction = "reuse" | "expire" | "already_paid" | "new";

export function savedSessionAction(saved: SavedSession, amountPence: number): SavedSessionAction {
  if (!saved) return "new";
  if (saved.status === "open") {
    const same = saved.amount_total === amountPence && String(saved.currency || "").toLowerCase() === "gbp";
    return same && saved.url ? "reuse" : "expire";
  }
  if (saved.payment_status === "paid" || saved.status === "complete") return "already_paid";
  return "new"; // expired
}
