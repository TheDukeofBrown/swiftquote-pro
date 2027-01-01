import { supabase } from "@/integrations/supabase/client";

type Cell = string | number | null | undefined;

/** A spreadsheet file. Text that a spreadsheet would run as a formula is made harmless. */
export function csv(rows: Cell[][]): string {
  const cell = (value: Cell) => {
    if (typeof value === "number") return String(value);
    const text = String(value ?? "");
    const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  // The mark at the front makes Excel read £ signs and accents properly.
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

const PAGE = 500;
/** Every row, a page at a time, or an error. Never a silent part of them. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error("We couldn't fetch your records. Try again.");
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

const day = (value: string | null) => (value ? value.slice(0, 10) : "");
const work = (lines: { description: string; quantity: number; unit_price: number }[]) =>
  lines.map((line) => `${Number(line.quantity)} x ${line.description} at £${Number(line.unit_price).toFixed(2)}`).join("; ");

export async function quotesAndInvoicesCsv(companyId: string): Promise<string> {
  const [quotes, invoices] = await Promise.all([
    all((from, to) =>
      supabase
        .from("quotes")
        .select("reference, status, created_at, sent_at, accepted_at, customer_name, customer_email, job_address, subtotal, vat_amount, total, notes, quote_items(description, quantity, unit_price)")
        .eq("company_id", companyId)
        .order("created_at")
        .order("id")
        .range(from, to)
    ),
    all((from, to) =>
      supabase
        .from("invoices")
        .select("reference, status, issue_date, due_date, paid_at, customer_name, customer_email, customer_address, job_address, subtotal, vat_amount, total, amount_paid, balance, notes, invoice_items(description, quantity, unit_price)")
        .eq("company_id", companyId)
        .order("created_at")
        .order("id")
        .range(from, to)
    ),
  ]);
  return csv([
    ["Type", "Number", "Status", "Date", "Sent or due", "Accepted or paid", "Customer", "Email", "Customer address", "Job address", "Work", "Before VAT", "VAT", "Total", "Already paid", "To pay", "Notes"],
    ...quotes.map((q): Cell[] => ["Quote", q.reference, q.status, day(q.created_at), day(q.sent_at), day(q.accepted_at), q.customer_name, q.customer_email, "", q.job_address, work(q.quote_items), Number(q.subtotal), Number(q.vat_amount), Number(q.total), "", "", q.notes]),
    ...invoices.map((i): Cell[] => ["Invoice", i.reference, i.status, day(i.issue_date), day(i.due_date), day(i.paid_at), i.customer_name, i.customer_email, i.customer_address, i.job_address, work(i.invoice_items), Number(i.subtotal), Number(i.vat_amount), Number(i.total), Number(i.amount_paid), Number(i.balance), i.notes]),
  ]);
}

export async function customersCsv(companyId: string): Promise<string> {
  const customers = await all((from, to) =>
    supabase.from("customers").select("name, email, phone, address").eq("company_id", companyId).order("name").order("id").range(from, to)
  );
  return csv([["Name", "Email", "Phone", "Address"], ...customers.map((c): Cell[] => [c.name, c.email, c.phone, c.address])]);
}

export function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
