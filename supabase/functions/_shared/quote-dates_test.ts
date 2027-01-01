import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { endDateFromToday, hasRunOut, ukDay } from "./quote-dates.ts";

Deno.test("the day is the UK's, not the server's", () => {
  assertEquals(ukDay(new Date("2027-06-30T23:30:00Z")), "2027-07-01");
  assertEquals(ukDay(new Date("2027-01-01T23:30:00Z")), "2027-01-01");
});

Deno.test("the end date counts from today, over a month end and a clock change", () => {
  assertEquals(endDateFromToday(30, "2027-01-01"), "2027-01-31");
  assertEquals(endDateFromToday(30, "2027-03-10"), "2027-04-09");
  assertEquals(endDateFromToday(null), null);
});

Deno.test("a quote is good for the whole of its last day", () => {
  assertEquals(hasRunOut("2027-01-31", "2027-01-31"), false);
  assertEquals(hasRunOut("2027-01-31", "2027-02-01"), true);
  assertEquals(hasRunOut(null, "2027-02-01"), false);
});
