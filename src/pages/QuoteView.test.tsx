import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import QuoteView from "./QuoteView";

const quote = (company: Record<string, unknown>, more: Record<string, unknown> = {}) => ({
  reference: "TST-0001",
  customer_name: "Example customer",
  job_address: null,
  notes: null,
  subtotal: 100,
  vat_amount: 0,
  total: 100,
  valid_until: null,
  created_at: "2026-12-30T12:00:00Z",
  status: "sent",
  accepted_at: null,
  declined_at: null,
  payment_mode: "booking",
  payment_terms_days: null,
  booking_payment_type: "percent",
  booking_payment_value: 25,
  booking_payment_amount: 25,
  staged_payments: null,
  company: {
    business_name: "Brown Builders",
    email: null,
    phone: null,
    address: null,
    trade: "builder",
    logo_url: null,
    vat_registered: false,
    vat_rate: 20,
    stripe_connect_status: "not_connected",
    ...company,
  },
  items: [],
  payments: [],
  ...more,
});

function openQuote(company: Record<string, unknown>, more: Record<string, unknown> = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init?: RequestInit) =>
      new Response(
        JSON.stringify(init?.method === "POST" ? { success: true, status: "accepted" } : quote(company, more)),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    )
  );
  render(
    <MemoryRouter initialEntries={["/q/some-token"]}>
      <Routes>
        <Route path="/q/:quoteId" element={<QuoteView />} />
      </Routes>
    </MemoryRouter>
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("customer quote page: paying by bank transfer", () => {
  it("says the firm will send payment details when it has no bank details, with no dashes", async () => {
    openQuote({ bank_sort_code: null, bank_account_number: null });
    fireEvent.click(await screen.findByRole("button", { name: /Accept & pay/ }));

    await screen.findByText("Pay £25.00 by bank transfer");
    expect(screen.getAllByText("Brown Builders will send you their payment details.").length).toBeGreaterThan(0);
    expect(screen.queryByText("Sort code")).toBeNull();
    expect(screen.queryByText("—")).toBeNull();
  });

  it("shows the sort code and account number when the firm has them", async () => {
    openQuote({ bank_sort_code: "12-34-56", bank_account_number: "12345678" });
    fireEvent.click(await screen.findByRole("button", { name: /Accept & pay/ }));

    await screen.findByText("Pay £25.00 by bank transfer");
    expect(screen.getByText("12-34-56")).toBeTruthy();
    expect(screen.getByText("12345678")).toBeTruthy();
    expect(screen.queryByText("Brown Builders will send you their payment details.")).toBeNull();
  });
});

describe("customer quote page: end date", () => {
  it("shows the date and can still be accepted while it's valid", async () => {
    openQuote({}, { valid_until: "2999-01-31" });
    await screen.findByText("31 January 2999");
    expect(screen.getByRole("button", { name: /Accept & pay/ })).toBeTruthy();
  });

  it("can't be accepted after the last day, and says who to ring", async () => {
    openQuote({ phone: "01803 000000" }, { valid_until: "2020-01-31" });
    await screen.findByText("This quote has run out");
    expect(screen.queryByRole("button", { name: /Accept/ })).toBeNull();
    expect(screen.getByText(/Contact Brown Builders on 01803 000000/)).toBeTruthy();
  });

  it("an accepted quote stays accepted after that date", async () => {
    openQuote({}, { valid_until: "2020-01-31", status: "accepted", accepted_at: "2020-01-10T10:00:00Z" });
    await screen.findByText("Quote Accepted");
    expect(screen.queryByText("This quote has run out")).toBeNull();
  });
});
