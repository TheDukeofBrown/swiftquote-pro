import { useQuery } from "@tanstack/react-query";
import { JobCard, PageTitle } from "@/components/jobs/JobCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCompany } from "@/contexts/CompanyContext";
import { supabase } from "@/integrations/supabase/client";
import { addDays, isoDate, jobEnd, niceDate, overlapping, weekLabel, weekOf, type JobRow } from "@/lib/jobs";

const LIMIT = 500;

export default function Diary() {
  const { company } = useCompany();
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["jobs", "diary", company?.id],
    enabled: !!company,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("job_board")
        .select("*")
        .eq("company_id", company!.id)
        .eq("stage", "won")
        .order("start_date", { ascending: true, nullsFirst: false })
        .order("accepted_at", { ascending: true })
        .limit(LIMIT);
      if (error) throw error;
      return data as JobRow[];
    },
  });

  const today = isoDate(new Date());
  const booked = (data ?? []).filter((job) => job.start_date);
  const undated = (data ?? []).filter((job) => !job.start_date);
  const past = booked.filter((job) => jobEnd(job)! <= today);
  const clash = overlapping(booked);
  const weeks = new Map<string, JobRow[]>();
  for (const job of booked) {
    if (past.includes(job)) continue;
    // A job already under way belongs to this week, not the week it began.
    const week = weekOf(job.start_date! < today ? today : job.start_date!);
    weeks.set(week, [...(weeks.get(week) ?? []), job]);
  }
  const card = (job: JobRow) => {
    const last = addDays(jobEnd(job)!, -1);
    return (
      <JobCard
        key={job.quote_id}
        job={job}
        left={last === job.start_date ? niceDate(job.start_date!) : `${niceDate(job.start_date!)} to ${niceDate(last)}`}
        under={[job.customer_name, job.title, job.job_address].filter((part, i, all) => part && all.indexOf(part) === i).join(", ")}
        note={clash.has(job.quote_id!) ? "Overlaps another job" : undefined}
      />
    );
  };

  return (
    <main className="container max-w-3xl space-y-6 py-6">
      <PageTitle title="Diary" />
      {isLoading ? (
        <div className="space-y-3" aria-label="Loading diary">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 w-full" />)}</div>
      ) : isError ? (
        <div className="space-y-3 rounded-lg border border-border bg-card p-8 text-center">
          <p>We couldn't load your diary.</p>
          <Button variant="outline" onClick={() => refetch()}>Try again</Button>
        </div>
      ) : (
        <>
          {past.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-semibold">Finished? Mark them off</h2>
              <ul className="space-y-2">{past.map(card)}</ul>
            </section>
          )}
          {weeks.size === 0 && <p className="text-muted-foreground">Nothing booked in yet.</p>}
          {[...weeks].sort(([a], [b]) => (a < b ? -1 : 1)).map(([week, jobs]) => (
            <section key={week} className="space-y-3">
              <h2 className="font-semibold">{weekLabel(week, today)}</h2>
              <ul className="space-y-2">{jobs.map(card)}</ul>
            </section>
          ))}
          {undated.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-semibold">Won, needs a date</h2>
              <ul className="space-y-2">{undated.map((job) => <JobCard key={job.quote_id} job={job} />)}</ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
