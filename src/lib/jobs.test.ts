import { describe, expect, it } from "vitest";
import { addDays, calendarFile, googleCalendarUrl, jobTag, messages, overlapping, tidyLink, weekLabel, weekOf, whatsAppNumber, whatsAppUrl } from "./jobs";

const base = { stage: "waiting", needs_chase: false, quote_status: "sent", start_date: null, invoice_id: null, invoice_due_date: null } as const;

describe("dates", () => {
  it("crosses months, leap days and clock changes without losing a day", () => {
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-27", 2)).toBe("2027-03-29");
    expect(addDays("2027-10-30", 2)).toBe("2027-11-01");
  });
  it("starts weeks on a Monday", () => {
    expect(weekOf("2027-01-03")).toBe("2026-12-28");
    expect(weekOf("2027-01-04")).toBe("2027-01-04");
    expect(weekLabel("2026-12-28", "2026-12-31")).toBe("This week");
    expect(weekLabel("2027-01-04", "2026-12-31")).toBe("Next week");
    expect(weekLabel("2027-01-11", "2026-12-31")).toBe("Week of 11 January 2027");
  });
  it("finds jobs that run into each other, including a long one over a short one", () => {
    const job = (quote_id: string, start_date: string, days: number) => ({ quote_id, start_date, days });
    expect([...overlapping([job("a", "2027-01-04", 2), job("b", "2027-01-06", 1)])]).toEqual([]);
    expect([...overlapping([job("a", "2027-01-04", 10), job("b", "2027-01-05", 1), job("c", "2027-01-12", 1)])].sort()).toEqual(["a", "b", "c"]);
  });
});

describe("calendar", () => {
  const job = { quote_id: "q1", title: "Slates, ridge; gutter", customer: "Mrs Harris", address: "1 Cliff Road\nTorquay", start: "2027-01-30", days: 3, reference: "HAR-0004", phone: "07700 900123" };
  it("books whole days, ending the day after", () => {
    expect(googleCalendarUrl(job)).toContain("dates=20270130%2F20270202");
    const file = calendarFile(job, new Date("2026-12-31T10:00:00Z"));
    expect(file).toContain("DTSTART;VALUE=DATE:20270130\r\nDTEND;VALUE=DATE:20270202");
    expect(file).toContain("DTSTAMP:20261231T100000Z");
    expect(file).toContain("SUMMARY:Slates\\, ridge\\; gutter\\, Mrs Harris");
    expect(file).toContain("LOCATION:1 Cliff Road\\, Torquay");
  });
  it("fills in the address, phone and quote number", () => {
    const google = new URL(googleCalendarUrl(job)).searchParams;
    expect(google.get("location")).toBe("1 Cliff Road, Torquay");
    expect(google.get("details")).toBe("Mrs Harris\nPhone: 07700 900123\nQuote HAR-0004");
    expect(calendarFile(job)).toContain("DESCRIPTION:Mrs Harris\\nPhone: 07700 900123\\nQuote HAR-0004");
  });
  it("leaves the place out when there's no address", () => {
    const bare = { ...job, address: "  ", phone: null, reference: null };
    expect(new URL(googleCalendarUrl(bare)).searchParams.has("location")).toBe(false);
    expect(calendarFile(bare)).not.toContain("LOCATION");
  });
  it("folds long lines", () => {
    const file = calendarFile({ ...job, title: "é".repeat(120) });
    for (const line of file.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });
});

describe("WhatsApp", () => {
  it.each([["07700 900123", "447700900123"], ["+44 7700 900123", "447700900123"], ["+44 (0)7700 900123", "447700900123"], ["0044 7700900123", "447700900123"], ["01803 123456", "441803123456"]])("turns %s into %s", (typed, number) => {
    expect(whatsAppNumber(typed)).toBe(number);
  });
  it.each(["", null, "12345", "ring me", "0000000000"])("leaves out %s", (typed) => expect(whatsAppNumber(typed)).toBeNull());
  it("carries the whole message", () => {
    const url = whatsAppUrl(messages.quote("Jo", "A & B Roofing", "Chimney flashing", 1434, "https://x.test/q/abc"), "07700900123");
    expect(url.startsWith("https://wa.me/447700900123?text=")).toBe(true);
    expect(decodeURIComponent(url.split("?text=")[1])).toContain("from A & B Roofing for chimney flashing: £1,434.00. You can see it and say yes here: https://x.test/q/abc");
  });
});

describe("booking message", () => {
  it("gives the day and address", () => {
    expect(messages.booking("Jo", "A & B Roofing", "Chimney flashing", "2027-01-09", 1, "1 Cliff Road\nTorquay")).toBe(
      "Hi Jo, you're booked in with A & B Roofing.\nJob: Chimney flashing\nDate: Saturday 9 January\nAddress: 1 Cliff Road, Torquay\nIf anything's not right or you need to change it, let me know.",
    );
  });
  it("gives the last day of a longer job, and leaves out a missing address", () => {
    const text = messages.booking("Jo", "A & B Roofing", "Chimney flashing", "2027-01-30", 3, " ");
    expect(text).toContain("Date: Saturday 30 January to Monday 1 February\n");
    expect(text).not.toContain("Address");
  });
});

describe("job tags", () => {
  it("says what needs doing", () => {
    expect(jobTag({ ...base, needs_chase: true }).label).toBe("Time to chase");
    expect(jobTag({ ...base, quote_status: "viewed" }).label).toBe("Opened");
    expect(jobTag({ ...base, stage: "won" }).label).toBe("Needs a date");
    expect(jobTag({ ...base, stage: "finished" }).label).toBe("Not invoiced");
    expect(jobTag({ ...base, stage: "finished", invoice_id: "i" }).label).toBe("Invoice not sent");
    expect(jobTag({ ...base, stage: "invoiced", invoice_due_date: "2026-12-30" }, "2026-12-31").label).toBe("Payment overdue");
    expect(jobTag({ ...base, stage: "invoiced", invoice_due_date: "2026-12-31" }, "2026-12-31").label).toBe("Invoiced");
  });
});

describe("review link", () => {
  it.each([["g.page/r/abc", "https://g.page/r/abc"], ["http://example.com/x", "https://example.com/x"], [" https://g.page/a ", "https://g.page/a"]])("tidies %s", (typed, link) => expect(tidyLink(typed)).toBe(link));
  it.each(["", "not a link", "localhost", "javascript:alert(1)"])("refuses %s", (typed) => expect(tidyLink(typed)).toBeNull());
});
