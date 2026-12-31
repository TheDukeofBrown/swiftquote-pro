import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, Download, Loader2, Mail, Share2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { MessageDialog } from "@/components/jobs/MessageDialog";
import { useCompany } from "@/contexts/CompanyContext";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { formatCurrency, isoDate, messages, niceDate } from "@/lib/jobs";
import { callFunction, fetchFile } from "@/lib/quoteDelivery";

type InvoiceRow = Database["public"]["Tables"]["invoices"]["Row"];
type InvoiceItem = Database["public"]["Tables"]["invoice_items"]["Row"];
type FullInvoice = InvoiceRow & { items: InvoiceItem[]; phone: string | null };
type Ask = "issue" | "issue-email" | "delete" | "cancel" | null;

const STATUS: Record<InvoiceRow["status"], { label: string; className: string }> = {
  draft: { label: "Not sent", className: "bg-muted text-foreground" },
  sent: { label: "Waiting to be paid", className: "bg-primary text-primary-foreground" },
  paid: { label: "Paid", className: "bg-success text-success-foreground" },
  cancelled: { label: "Cancelled", className: "bg-destructive/15 text-destructive" },
};

export default function Invoice() {
  const { id = "" } = useParams();
  const query = useQuery({
    queryKey: ["jobs", "invoice", id],
    queryFn: async () => {
      const { data: invoice, error } = await supabase.from("invoices").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!invoice) return null;
      const [items, job] = await Promise.all([
        supabase.from("invoice_items").select("*").eq("invoice_id", id).order("sort_order"),
        supabase.from("job_board").select("customer_phone").eq("quote_id", invoice.quote_id).maybeSingle(),
      ]);
      if (items.error) throw items.error;
      return { ...invoice, items: items.data, phone: job.data?.customer_phone ?? null } as FullInvoice;
    },
  });

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-10 border-b border-border bg-card">
        <div className="container flex h-14 items-center gap-3">
          <Button asChild variant="ghost" size="icon">
            <Link to={query.data ? `/quotes/${query.data.quote_id}` : "/jobs"} aria-label="Back to the job">
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
          <h1 className="font-semibold">{query.data?.reference ?? "Invoice"}</h1>
          {query.data && <Badge variant="outline" className={STATUS[query.data.status].className}>{STATUS[query.data.status].label}</Badge>}
        </div>
      </header>
      <main className="container max-w-3xl space-y-6 py-6">
        {query.isLoading ? (
          <Skeleton className="h-72 w-full" aria-label="Loading invoice" />
        ) : query.isError ? (
          <div className="space-y-3 rounded-lg border border-border bg-card p-8 text-center">
            <p>We couldn't load this invoice.</p>
            <Button variant="outline" onClick={() => query.refetch()}>Try again</Button>
          </div>
        ) : !query.data ? (
          <div className="space-y-3 rounded-lg border border-border bg-card p-8 text-center">
            <p>We couldn't find that invoice.</p>
            <Button asChild variant="outline"><Link to="/jobs">Back to Jobs</Link></Button>
          </div>
        ) : (
          <InvoiceBody key={`${query.data.id}-${query.data.status}`} invoice={query.data} />
        )}
      </main>
    </div>
  );
}

function InvoiceBody({ invoice }: { invoice: FullInvoice }) {
  const { company } = useCompany();
  const { isReadOnly } = useSubscription();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const draft = invoice.status === "draft";
  const [ask, setAsk] = useState<Ask>(null);
  const [sharing, setSharing] = useState(false);
  const [form, setForm] = useState({
    name: invoice.customer_name,
    email: invoice.customer_email ?? "",
    address: invoice.customer_address ?? "",
    due: invoice.due_date,
    notes: invoice.notes ?? "",
  });
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((old) => ({ ...old, [key]: e.target.value }));

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["jobs"] });
  const fail = (title: string) => (err: Error) => toast({ title, description: err.message, variant: "destructive" });
  const email = async () => {
    const { to } = await callFunction<{ to: string }>("invoice-document", { invoiceId: invoice.id, email: true }, "The invoice email didn't send. Try again.");
    toast({ title: "Invoice emailed", description: `Sent to ${to}` });
  };

  const saveDraft = async () => {
    const { error } = await supabase.rpc("update_invoice_draft", {
      p_invoice_id: invoice.id,
      p_customer_name: form.name,
      p_customer_email: form.email,
      p_customer_address: form.address,
      p_due_date: form.due,
      p_notes: form.notes,
    });
    if (error) throw error;
  };
  const save = useMutation({
    mutationFn: saveDraft,
    onSuccess: () => {
      refresh();
      toast({ title: "Invoice saved" });
    },
    onError: fail("Couldn't save the invoice"),
  });
  const issue = useMutation({
    mutationFn: async (andEmail: boolean) => {
      await saveDraft();
      const { data, error } = await supabase.rpc("issue_invoice", { p_invoice_id: invoice.id });
      if (error) throw error;
      // It has its number now, whatever happens to the email.
      if (!andEmail) {
        toast({ title: `${data} is ready`, description: "Download or share it below." });
        return;
      }
      try {
        await email();
      } catch (err) {
        toast({ title: `${data} is saved, but the email didn't send`, description: (err as Error).message, variant: "destructive" });
      }
    },
    onSuccess: refresh,
    onError: fail("Couldn't finish the invoice"),
  });
  const again = useMutation({ mutationFn: email, onError: fail("The email didn't send") });
  const paid = useMutation({
    mutationFn: async (isPaid: boolean) => {
      const { error } = await supabase.rpc("set_invoice_paid", { p_invoice_id: invoice.id, p_paid: isPaid });
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: fail("Couldn't change that"),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("cancel_invoice", { p_invoice_id: invoice.id });
      if (error) throw error;
    },
    onSuccess: () => {
      navigate(`/quotes/${invoice.quote_id}`, { replace: true });
      refresh();
    },
    onError: fail(draft ? "Couldn't delete the invoice" : "Couldn't cancel the invoice"),
  });
  const file = useMutation({
    mutationFn: async (share: boolean) => {
      const blob = await fetchFile("invoice-document", { invoiceId: invoice.id }, "Couldn't make the PDF. Try again.");
      const pdf = new File([blob], `${invoice.reference}.pdf`, { type: "application/pdf" });
      if (share && navigator.canShare?.({ files: [pdf] })) {
        try {
          await navigator.share({ files: [pdf], title: pdf.name });
          return;
        } catch (err) {
          // Closing the share sheet isn't a fault. Anything else falls back to a download.
          if ((err as Error).name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      link.href = url;
      link.download = pdf.name;
      link.click();
      URL.revokeObjectURL(url);
      if (share) setSharing(true);
    },
    onError: fail("Couldn't get the PDF"),
  });

  const busy = save.isPending || issue.isPending || paid.isPending || remove.isPending || file.isPending || again.isPending;
  const missing = draft
    ? [
        !company?.address?.trim() && "your business address",
        company?.vat_registered && !company.vat_number?.trim() && "your VAT number",
      ].filter(Boolean)
    : [];
  const vatClash = draft && invoice.vat_amount > 0 && !company?.vat_registered;
  const ready = !missing.length && !vatClash && form.name.trim() !== "" && form.address.trim() !== "" && form.due !== "";
  const spinner = <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />;

  return (
    <>
      {(missing.length > 0 || vatClash) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/50 bg-warning/15 p-4">
          <p className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-1 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            {missing.length > 0
              ? `An invoice needs ${missing.join(" and ")}.`
              : "This job has VAT on it, but Settings says you're not VAT registered."}
          </p>
          <Button asChild size="sm"><Link to="/settings">Open Settings</Link></Button>
        </div>
      )}

      {draft ? (
        <Card>
          <CardHeader className="pb-4"><CardTitle className="text-base">Check the details</CardTitle></CardHeader>
          <CardContent>
            <fieldset disabled={isReadOnly || busy} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="inv-name">Customer</Label>
                  <Input id="inv-name" value={form.name} onChange={set("name")} maxLength={120} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="inv-email">Email (optional)</Label>
                  <Input id="inv-email" type="email" value={form.email} onChange={set("email")} maxLength={255} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="inv-address">Customer's address</Label>
                <Textarea id="inv-address" rows={3} value={form.address} onChange={set("address")} maxLength={500} className="text-base" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="inv-due">Pay by</Label>
                <Input id="inv-due" type="date" min={isoDate(new Date())} value={form.due} onChange={set("due")} className="w-44" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="inv-notes">Notes (optional)</Label>
                <Textarea id="inv-notes" rows={2} value={form.notes} onChange={set("notes")} maxLength={1000} className="text-base" />
              </div>
            </fieldset>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="grid gap-5 pt-6 sm:grid-cols-2">
            <div>
              <p className="text-sm text-muted-foreground">Invoice to</p>
              <p className="font-medium">{invoice.customer_name}</p>
              <p className="whitespace-pre-line text-sm">{invoice.customer_address}</p>
              {invoice.customer_email && <p className="break-words text-sm">{invoice.customer_email}</p>}
            </div>
            <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Invoice date</dt><dd>{niceDate(invoice.issue_date!, true)}</dd>
              <dt className="text-muted-foreground">Work finished</dt><dd>{niceDate(invoice.supply_date, true)}</dd>
              <dt className="text-muted-foreground">Pay by</dt><dd>{niceDate(invoice.due_date, true)}</dd>
              {invoice.paid_at && (<><dt className="text-muted-foreground">Paid</dt><dd>{niceDate(isoDate(new Date(invoice.paid_at)), true)}</dd></>)}
            </dl>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">What it's for</CardTitle></CardHeader>
        <CardContent>
          <ul>
            {invoice.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-4 border-b border-border py-3">
                <div className="min-w-0">
                  <p className="break-words font-medium">{item.description}</p>
                  <p className="text-sm text-muted-foreground">{Number(item.quantity)} × {formatCurrency(item.unit_price)}</p>
                </div>
                <p className="font-medium tabular-nums">{formatCurrency(item.line_total)}</p>
              </li>
            ))}
          </ul>
          <dl className="ml-auto mt-4 grid max-w-xs grid-cols-[1fr_auto] gap-x-6 gap-y-2 tabular-nums">
            {invoice.vat_amount > 0 && (
              <>
                <dt>Subtotal</dt><dd className="text-right">{formatCurrency(invoice.subtotal)}</dd>
                <dt>VAT ({Number(invoice.vat_rate ?? 20)}%)</dt><dd className="text-right">{formatCurrency(invoice.vat_amount)}</dd>
              </>
            )}
            <dt className="font-semibold">Total</dt><dd className="text-right font-semibold">{formatCurrency(invoice.total)}</dd>
            {invoice.amount_paid > 0 && (<><dt>Already paid</dt><dd className="text-right">{formatCurrency(-invoice.amount_paid)}</dd></>)}
            <dt className="text-lg font-bold">{invoice.status === "paid" ? "Left to pay" : "To pay"}</dt>
            <dd className="text-right text-lg font-bold">{formatCurrency(invoice.status === "paid" ? 0 : invoice.balance)}</dd>
          </dl>
        </CardContent>
      </Card>

      {invoice.status === "cancelled" ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">This invoice is cancelled. It keeps its number, and you can make a new one from the job.</p>
          <Button variant="outline" disabled={busy} onClick={() => file.mutate(false)}><Download className="mr-2 h-4 w-4" aria-hidden="true" />Download PDF</Button>
        </div>
      ) : draft ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {form.email.trim() && (
              <Button size="lg" disabled={busy || isReadOnly || !ready} onClick={() => setAsk("issue-email")}>
                {issue.isPending ? spinner : <Mail className="mr-2 h-4 w-4" aria-hidden="true" />}
                Finish and email it
              </Button>
            )}
            <Button size="lg" variant={form.email.trim() ? "outline" : "default"} disabled={busy || isReadOnly || !ready} onClick={() => setAsk("issue")}>
              {form.email.trim() ? "Finish without emailing" : "Finish the invoice"}
            </Button>
          </div>
          {!form.address.trim() && <p className="text-sm text-muted-foreground">Add the customer's address to finish it.</p>}
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button variant="outline" disabled={busy || isReadOnly} onClick={() => save.mutate()}>Save for later</Button>
            <Button variant="ghost" className="text-destructive" disabled={busy || isReadOnly} onClick={() => setAsk("delete")}>Delete</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {invoice.status === "sent" ? (
              <Button size="lg" disabled={busy || isReadOnly} onClick={() => paid.mutate(true)}>{paid.isPending && spinner}Mark as paid</Button>
            ) : (
              invoice.balance > 0 && <Button size="lg" variant="outline" disabled={busy || isReadOnly} onClick={() => paid.mutate(false)}>Not paid after all</Button>
            )}
            {invoice.customer_email && (
              <Button size="lg" variant="outline" disabled={busy || isReadOnly} onClick={() => again.mutate()}>
                {again.isPending ? spinner : <Mail className="mr-2 h-4 w-4" aria-hidden="true" />}Email it
              </Button>
            )}
            <Button size="lg" variant="outline" disabled={busy} onClick={() => file.mutate(true)}><Share2 className="mr-2 h-4 w-4" aria-hidden="true" />Share</Button>
            <Button size="lg" variant="outline" disabled={busy} onClick={() => file.mutate(false)}><Download className="mr-2 h-4 w-4" aria-hidden="true" />Download PDF</Button>
          </div>
          {invoice.status === "sent" && (
            <div className="border-t border-border pt-4">
              <Button variant="ghost" className="text-destructive" disabled={busy || isReadOnly} onClick={() => setAsk("cancel")}>Something's wrong with it</Button>
            </div>
          )}
        </div>
      )}

      <AlertDialog open={ask !== null} onOpenChange={(open) => !open && setAsk(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {ask === "delete" ? "Delete this invoice?" : ask === "cancel" ? `Cancel ${invoice.reference}?` : ask === "issue-email" ? `Email it to ${form.email.trim()}?` : "Finish this invoice?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {ask === "delete"
                ? "It hasn't been sent and has no number. You can make it again from the job."
                : ask === "cancel"
                  ? "A sent invoice can't be edited. Cancelling keeps it on file under its number, and you can make a new one. If your customer already has it, let them know. If you're VAT registered, ask your accountant whether you need a credit note."
                  : "It gets your next invoice number. After that, it can't be changed, and neither can the quote behind it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction
              className={ask === "delete" || ask === "cancel" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
              onClick={() => (ask === "issue" ? issue.mutate(false) : ask === "issue-email" ? issue.mutate(true) : remove.mutate())}
            >
              {ask === "delete" ? "Delete" : ask === "cancel" ? "Cancel the invoice" : ask === "issue-email" ? "Finish and email" : "Finish it"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <MessageDialog
        open={sharing}
        onOpenChange={setSharing}
        title="Attach the PDF you just downloaded"
        message={draft ? "" : messages.invoice(invoice.customer_name, invoice.business_name ?? "", invoice.reference!, invoice.balance, invoice.due_date)}
        phone={invoice.phone}
      />
    </>
  );
}
