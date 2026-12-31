import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CheckCircle2, FileText, Loader2, MessageCircle, Star, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MessageDialog } from "@/components/jobs/MessageDialog";
import { useCompany } from "@/contexts/CompanyContext";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { calendarFile, formatCurrency, googleCalendarUrl, isoDate, jobEnd, addDays, messages, niceDate, tidyLink, type JobRow, type Stage } from "@/lib/jobs";
import { customerLinkUrl, getShareLink } from "@/lib/quoteDelivery";

type JobChange = Partial<Omit<Database["public"]["Tables"]["jobs"]["Insert"], "quote_id" | "company_id">>;
type Open = { kind: "quote" | "nudge" | "booking" | "review"; message: string } | null;

/** What to do next on a job: send, chase, book, finish, invoice, ask for a review. */
export function JobPanel({ quoteId, onQuoteChanged }: { quoteId: string; onQuoteChanged: () => void }) {
  const { company, refetch: refetchCompany } = useCompany();
  const { isReadOnly } = useSubscription();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState<Open>(null);
  const firm = company?.business_name ?? "";

  const { data: job, isLoading, isError, refetch } = useQuery({
    queryKey: ["jobs", "one", quoteId],
    queryFn: async () => {
      const { data, error } = await supabase.from("job_board").select("*").eq("quote_id", quoteId).maybeSingle();
      if (error) throw error;
      return data as JobRow | null;
    },
  });

  const fail = (title: string) => (err: Error) => toast({ title, description: err.message, variant: "destructive" });
  const save = useMutation({
    mutationFn: async (change: JobChange) => {
      const { error } = await supabase
        .from("jobs")
        .upsert({ quote_id: quoteId, company_id: job!.company_id!, ...change }, { onConflict: "quote_id" });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["jobs"] }),
    onError: fail("Couldn't save that"),
  });
  const book = useMutation({
    mutationFn: async ({ job_address, ...dates }: Booking) => {
      if (job_address !== (job!.job_address?.trim() || null)) {
        // One address for the quote, the calendar and the invoice.
        const { data, error } = await supabase.from("quotes").update({ job_address }).eq("id", quoteId).select("id");
        if (error) throw error;
        if (!data.length) throw new Error("The address didn't save. Try again.");
      }
      await save.mutateAsync(dates);
    },
    onSuccess: onQuoteChanged,
    onError: (err) => {
      // The date's own save reports its own failure.
      if (!save.isError) fail("Couldn't save the booking")(err as Error);
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
    },
  });
  const prepare = useMutation({
    mutationFn: async (kind: "quote" | "nudge") => {
      const link = await getShareLink(quoteId, true);
      if (!link.token) throw new Error("There's no customer link for this quote yet.");
      const url = customerLinkUrl(link.token);
      return {
        kind,
        message:
          kind === "quote"
            ? messages.quote(job!.customer_name!, firm, job!.title!, Number(job!.total), url)
            : messages.nudge(job!.customer_name!, firm, job!.title!, url),
      };
    },
    onSuccess: (ready) => {
      setOpen(ready);
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      if (job?.stage === "draft") onQuoteChanged();
    },
    onError: fail("Couldn't get the customer link"),
  });
  const invoice = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("make_invoice", { p_quote_id: quoteId });
      if (error) throw error;
      return data;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      navigate(`/invoices/${id}`);
    },
    onError: fail("Couldn't make the invoice"),
  });

  if (isLoading) return null;
  if (isError || !job) {
    return isError ? (
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
          <p className="text-sm text-muted-foreground">We couldn't load this job's dates and invoice.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>Try again</Button>
        </CardContent>
      </Card>
    ) : null;
  }

  const stage = job.stage as Stage;
  if (stage === "declined") return null;
  const busy = save.isPending || book.isPending || prepare.isPending || invoice.isPending;
  const off = busy || isReadOnly;
  const spinner = <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />;

  const askForReview = async () => {
    if (!company?.review_url) return;
    setOpen({ kind: "review", message: messages.review(job.customer_name!, firm, company.review_url) });
  };
  const confirmBooking = () =>
    setOpen({
      kind: "booking",
      message: messages.booking(job.customer_name!, firm, job.title!, job.start_date!, job.days ?? 1, job.job_address),
    });
  const downloadCalendar = () => {
    const url = URL.createObjectURL(new Blob([calendarFile(calendarJob())], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${job.reference}.ics`;
    link.click();
    URL.revokeObjectURL(url);
  };
  const calendarJob = () => ({
    quote_id: quoteId,
    title: job.title!,
    customer: job.customer_name!,
    address: job.job_address,
    start: job.start_date!,
    days: job.days ?? 1,
    reference: job.reference,
    phone: job.customer_phone,
  });

  return (
    <>
      <Card>
        {stage === "draft" && (
          <CardContent className="space-y-2 pt-6">
            <Button size="lg" className="w-full sm:w-auto" disabled={off} onClick={() => prepare.mutate("quote")}>
              {prepare.isPending ? spinner : <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />}
              Send on WhatsApp
            </Button>
            <p className="text-sm text-muted-foreground">This marks the quote as sent, so your customer can open it.</p>
          </CardContent>
        )}

        {stage === "waiting" && (
          <>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{job.needs_chase ? "Time for a nudge" : "Waiting to hear"}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {job.last_chased_at
                  ? `Last chased ${niceDate(job.last_chased_at)}.`
                  : job.sent_at
                    ? `Sent ${niceDate(job.sent_at)}.`
                    : "Not chased yet."}
              </p>
              <Button disabled={off} onClick={() => prepare.mutate("nudge")} variant={job.needs_chase ? "default" : "outline"}>
                {prepare.isPending ? spinner : <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />}
                Chase on WhatsApp
              </Button>
            </CardContent>
          </>
        )}

        {stage === "won" && (
          <>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Book it in</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <BookingFields key={`${job.start_date}-${job.days}-${job.job_address}`} job={job} disabled={off} onSave={(booking) => book.mutate(booking)} />
              {job.start_date && (
                <div className="space-y-3">
                  <p className="font-medium">
                    Booked for {niceDate(job.start_date)}
                    {(job.days ?? 1) > 1 && ` to ${niceDate(addDays(jobEnd(job)!, -1))}`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {job.start_date >= isoDate(new Date()) && (
                      <Button variant="outline" onClick={confirmBooking} disabled={off}>
                        <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                        Confirm on WhatsApp
                      </Button>
                    )}
                    <Button asChild variant="outline">
                      <a href={googleCalendarUrl(calendarJob())} target="_blank" rel="noopener noreferrer">
                        <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" />
                        Add to Google Calendar
                      </a>
                    </Button>
                    <Button variant="outline" onClick={downloadCalendar}>Outlook or Apple</Button>
                  </div>
                </div>
              )}
              <div className="border-t border-border pt-4">
                <Button size="lg" className="w-full sm:w-auto" disabled={off} onClick={() => save.mutate({ finished_at: new Date().toISOString() })}>
                  {save.isPending ? spinner : <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden="true" />}
                  Job finished
                </Button>
              </div>
            </CardContent>
          </>
        )}

        {(stage === "finished" || stage === "invoiced" || stage === "paid") && (
          <>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                {stage === "paid" ? "Paid" : stage === "invoiced" ? "Invoiced" : "Job finished"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {stage !== "finished" && (
                <p className="text-sm text-muted-foreground">
                  {job.invoice_reference}
                  {stage === "invoiced" && `: ${formatCurrency(job.invoice_balance)} to pay by ${niceDate(job.invoice_due_date!, true)}`}
                  {stage === "paid" && job.invoice_paid_at && `, paid ${niceDate(job.invoice_paid_at)}`}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {job.invoice_id ? (
                  <Button asChild size="lg">
                    <Link to={`/invoices/${job.invoice_id}`}>
                      <FileText className="mr-2 h-4 w-4" aria-hidden="true" />
                      {stage === "finished" ? "Finish the invoice" : "See the invoice"}
                    </Link>
                  </Button>
                ) : (
                  <Button size="lg" disabled={off} onClick={() => invoice.mutate()}>
                    {invoice.isPending ? spinner : <FileText className="mr-2 h-4 w-4" aria-hidden="true" />}
                    Make the invoice
                  </Button>
                )}
                {stage === "finished" && !job.invoice_id && (
                  <Button variant="outline" size="lg" disabled={off} onClick={() => save.mutate({ finished_at: null })}>
                    <Undo2 className="mr-2 h-4 w-4" aria-hidden="true" />
                    Not finished yet
                  </Button>
                )}
              </div>
              <div className="space-y-2 border-t border-border pt-4">
                <p className="font-medium">Ask for a review</p>
                {company?.review_url ? (
                  <Button variant="outline" onClick={askForReview} disabled={isReadOnly}>
                    <Star className="mr-2 h-4 w-4" aria-hidden="true" />
                    Ask on WhatsApp
                  </Button>
                ) : (
                  <ReviewLink companyId={job.company_id!} disabled={off} onSaved={refetchCompany} />
                )}
              </div>
            </CardContent>
          </>
        )}
      </Card>

      <MessageDialog
        open={open !== null}
        onOpenChange={(next) => !next && setOpen(null)}
        title={{ quote: "Send the quote", nudge: "Chase this quote", booking: "Confirm the booking", review: "Ask for a review" }[open?.kind ?? "quote"]}
        message={open?.message ?? ""}
        phone={job.customer_phone}
        onPhone={isReadOnly ? undefined : (customer_phone) => save.mutate({ customer_phone })}
        confirm={
          open?.kind === "nudge"
            ? { label: "Yes, sent", onConfirm: () => save.mutate({ last_chased_at: new Date().toISOString() }) }
            : undefined
        }
      />
    </>
  );
}

type Booking = { start_date: string | null; days: number; job_address: string | null };

function BookingFields({ job, disabled, onSave }: { job: JobRow; disabled: boolean; onSave: (booking: Booking) => void }) {
  const [start, setStart] = useState(job.start_date ?? "");
  const [days, setDays] = useState(String(job.days ?? 1));
  const [address, setAddress] = useState(job.job_address ?? "");
  const length = Number(days);
  const valid = Number.isInteger(length) && length >= 1 && length <= 365;
  const changed =
    start !== (job.start_date ?? "") || (valid && length !== (job.days ?? 1)) || address.trim() !== (job.job_address ?? "").trim();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ start_date: start || null, days: length, job_address: address.trim() || null });
      }}
    >
      <div className="flex flex-wrap gap-3">
        <div className="space-y-2">
          <Label htmlFor="job-start">Start date</Label>
          <Input id="job-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} disabled={disabled} className="w-44" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="job-days">Days</Label>
          <Input id="job-days" type="number" inputMode="numeric" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} disabled={disabled} className="w-20" />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="job-address">Job address</Label>
        <Input
          id="job-address"
          value={address}
          maxLength={500}
          autoComplete="off"
          onChange={(e) => setAddress(e.target.value)}
          disabled={disabled}
          aria-describedby="job-address-help"
        />
        <p id="job-address-help" className="text-sm text-muted-foreground">Goes into your calendar with the date. Include the postcode for directions.</p>
      </div>
      <Button type="submit" disabled={disabled || !valid || !changed}>Save booking</Button>
    </form>
  );
}

function ReviewLink({ companyId, disabled, onSaved }: { companyId: string; disabled: boolean; onSaved: () => Promise<void> }) {
  const { toast } = useToast();
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const review_url = tidyLink(value);
    if (!review_url) {
      toast({ title: "Check the link", description: "Paste the link customers use to leave you a review.", variant: "destructive" });
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("companies").update({ review_url }).eq("id", companyId);
    setSaving(false);
    if (error) toast({ title: "Couldn't save the link", description: error.message, variant: "destructive" });
    else await onSaved();
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 space-y-2">
        <Label htmlFor="review-link">Your review link, such as Google</Label>
        <Input id="review-link" value={value} onChange={(e) => setValue(e.target.value)} inputMode="url" autoCapitalize="none" disabled={disabled} />
      </div>
      <Button type="submit" variant="outline" disabled={disabled || saving || !value.trim()}>Save link</Button>
    </form>
  );
}
