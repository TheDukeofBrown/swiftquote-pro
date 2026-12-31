import type { Database } from "@/integrations/supabase/types";

/** One row per quote from the job_board view: the same rows feed Jobs, Diary and Money. */
export type JobRow = Database["public"]["Views"]["job_board"]["Row"];
export type Stage = "draft" | "waiting" | "won" | "finished" | "invoiced" | "paid" | "declined";

export const formatCurrency = (amount: number | null | undefined) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(Number(amount ?? 0));

// Dates without a time are read at midday, so no time zone can move them a day.
const day = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export function addDays(iso: string, days: number): string {
  const date = day(iso);
  date.setDate(date.getDate() + days);
  return isoDate(date);
}
export const niceDate = (iso: string, long = false) =>
  day(iso).toLocaleDateString("en-GB", {
    weekday: long ? undefined : "short",
    day: "numeric",
    month: long ? "long" : "short",
    ...(long ? { year: "numeric" as const } : {}),
  });

/** The tag on a job card. */
export function jobTag(job: Pick<JobRow, "stage" | "needs_chase" | "quote_status" | "start_date" | "invoice_id" | "invoice_due_date">, today = isoDate(new Date())): { label: string; tone: "plain" | "alert" | "dark" | "good" } {
  switch (job.stage as Stage) {
    case "draft":
      return { label: "Not sent", tone: "plain" };
    case "waiting":
      if (job.needs_chase) return { label: "Time to chase", tone: "alert" };
      return job.quote_status === "viewed" ? { label: "Opened", tone: "dark" } : { label: "Waiting", tone: "plain" };
    case "won":
      return job.start_date ? { label: `Booked ${niceDate(job.start_date)}`, tone: "good" } : { label: "Needs a date", tone: "alert" };
    case "finished":
      return { label: job.invoice_id ? "Invoice not sent" : "Not invoiced", tone: "alert" };
    case "invoiced":
      return job.invoice_due_date && job.invoice_due_date < today
        ? { label: "Payment overdue", tone: "alert" }
        : { label: "Invoiced", tone: "dark" };
    case "paid":
      return { label: "Paid", tone: "good" };
    default:
      return { label: "Declined", tone: "plain" };
  }
}

/** The day after the last day of the job. */
export const jobEnd = (job: { start_date: string | null; days: number | null }) =>
  job.start_date ? addDays(job.start_date, Math.max(1, job.days ?? 1)) : null;

/** Quote ids whose dates run into another booked job. */
export function overlapping(jobs: Pick<JobRow, "quote_id" | "start_date" | "days">[]): Set<string> {
  const clash = new Set<string>();
  const booked = jobs.filter((job) => job.start_date && job.quote_id).sort((a, b) => (a.start_date! < b.start_date! ? -1 : 1));
  booked.forEach((job, i) => {
    for (const other of booked.slice(i + 1)) {
      if (other.start_date! >= jobEnd(job)!) break;
      clash.add(job.quote_id!);
      clash.add(other.quote_id!);
    }
  });
  return clash;
}

/** The Monday of a date's week. */
export function weekOf(iso: string): string {
  return addDays(iso, -((day(iso).getDay() + 6) % 7));
}
export function weekLabel(monday: string, today = isoDate(new Date())): string {
  const current = weekOf(today);
  if (monday === current) return "This week";
  if (monday === addDays(current, 7)) return "Next week";
  return `Week of ${niceDate(monday, true)}`;
}

type CalendarJob = {
  quote_id: string;
  title: string;
  customer: string;
  address: string | null;
  start: string;
  days: number;
  reference?: string | null;
  phone?: string | null;
};
const oneLineAddress = (address: string) => address.split(/\r?\n/).map((part) => part.trim().replace(/,$/, "")).filter(Boolean).join(", ");
/** What to have to hand on the day. */
const calendarNotes = (job: CalendarJob) =>
  [job.customer, job.phone && `Phone: ${job.phone}`, job.reference && `Quote ${job.reference}`].filter(Boolean).join("\n");

export function googleCalendarUrl(job: CalendarJob): string {
  const compact = (iso: string) => iso.replace(/-/g, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${job.title}, ${job.customer}`,
    dates: `${compact(job.start)}/${compact(addDays(job.start, job.days))}`,
  });
  params.set("details", calendarNotes(job));
  if (job.address?.trim()) params.set("location", oneLineAddress(job.address));
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** A calendar file for Outlook and Apple. All-day, so it can't land at the wrong hour. */
export function calendarFile(job: CalendarJob, now = new Date()): string {
  const compact = (iso: string) => iso.replace(/-/g, "");
  const text = (value: string) => value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  // Lines over 75 bytes must be folded, without splitting a character.
  const fold = (value: string) => {
    const encoder = new TextEncoder();
    const lines: string[] = [];
    let current = "";
    for (const character of value) {
      if (encoder.encode(current + character).length > 73) {
        lines.push(current);
        current = "";
      }
      current += character;
    }
    return [...lines, current].join("\r\n ");
  };
  return (
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//QuoteProper//Jobs//EN",
      "BEGIN:VEVENT",
      `UID:${job.quote_id}@quoteproper.co.uk`,
      `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
      `DTSTART;VALUE=DATE:${compact(job.start)}`,
      `DTEND;VALUE=DATE:${compact(addDays(job.start, job.days))}`,
      `SUMMARY:${text(`${job.title}, ${job.customer}`)}`,
      `DESCRIPTION:${text(calendarNotes(job))}`,
      ...(job.address?.trim() ? [`LOCATION:${text(oneLineAddress(job.address))}`] : []),
      "END:VEVENT",
      "END:VCALENDAR",
    ]
      .map(fold)
      .join("\r\n") + "\r\n"
  );
}

/** A UK number the way WhatsApp wants it (447...), or null when it isn't one. */
export function whatsAppNumber(raw: string | null | undefined): string | null {
  const typed = (raw ?? "").replace(/\(0\)/g, "").replace(/[^\d+]/g, "");
  const digits = typed.startsWith("+44")
    ? typed.slice(3)
    : typed.startsWith("0044")
      ? typed.slice(4)
      : typed.startsWith("44") && typed.length >= 12
        ? typed.slice(2)
        : typed;
  const local = digits.replace(/^0/, "");
  return /^[1-37-9]\d{8,9}$/.test(local) ? `44${local}` : null;
}
/** With no number, WhatsApp asks who to send it to. */
export const whatsAppUrl = (message: string, phone?: string | null) =>
  `https://wa.me/${whatsAppNumber(phone) ?? ""}?text=${encodeURIComponent(message)}`;

const lowerFirst = (value: string) => (/^[A-Z][a-z]/.test(value) ? value[0].toLowerCase() + value.slice(1) : value);
export const messages = {
  quote: (customer: string, firm: string, title: string, total: number, link: string) =>
    `Hi ${customer}, here's your quote from ${firm} for ${lowerFirst(title)}: ${formatCurrency(total)}. You can see it and say yes here: ${link}\nAny questions, give me a shout.`,
  nudge: (customer: string, firm: string, title: string, link: string | null) =>
    `Hi ${customer}, just checking you got the quote for ${lowerFirst(title)}.${link ? ` Here it is again: ${link}` : ""}\nAny questions, give me a shout. ${firm}`,
  booking: (customer: string, firm: string, title: string, start: string, days: number, address: string | null) => {
    const full = (iso: string) => day(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
    const when = days > 1 ? `${full(start)} to ${full(addDays(start, days - 1))}` : full(start);
    const place = address?.trim() ? `\nAddress: ${oneLineAddress(address)}` : "";
    return `Hi ${customer}, you're booked in with ${firm}.\nJob: ${title}\nDate: ${when}${place}\nIf anything's not right or you need to change it, let me know.`;
  },
  review: (customer: string, firm: string, link: string) =>
    `Hi ${customer}, thanks for having us. If you've got a minute, an honest review really helps a small firm like ours: ${link}\n${firm}`,
  invoice: (customer: string, firm: string, reference: string, balance: number, due: string) =>
    `Hi ${customer}, here's invoice ${reference} from ${firm} for ${formatCurrency(balance)}, due by ${niceDate(due, true)}. Thank you.`,
};

/** Accepts a link pasted with or without https. */
export function tidyLink(value: string): string | null {
  const typed = value.trim();
  if (!typed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(typed) ? typed.replace(/^http:/i, "https:") : `https://${typed}`);
    return url.hostname.includes(".") && url.href.length <= 500 ? url.href : null;
  } catch {
    return null;
  }
}
