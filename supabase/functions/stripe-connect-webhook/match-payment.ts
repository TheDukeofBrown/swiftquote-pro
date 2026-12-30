// Is this checkout a second payment for something already paid another way?
export function isPossibleDoublePayment(
  payment: { status: string; stripe_checkout_session_id: string | null },
  sessionId: string
): boolean {
  return payment.status === "paid" && payment.stripe_checkout_session_id !== sessionId;
}
