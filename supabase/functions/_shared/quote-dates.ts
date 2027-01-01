// UK calendar days, as YYYY-MM-DD. The database sets a quote's end date the
// same way when it's marked as sent (set_quote_end_date).
export const ukDay = (when = new Date()): string => when.toLocaleDateString("en-CA", { timeZone: "Europe/London" });

/** The last day a quote sent today can be accepted, or null for no end date. */
export function endDateFromToday(days: number | null | undefined, today = ukDay()): string | null {
  if (!days) return null;
  const date = new Date(`${today}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** True once the whole of the last day has passed. */
export const hasRunOut = (validUntil: string | null | undefined, today = ukDay()): boolean =>
  !!validUntil && validUntil < today;
