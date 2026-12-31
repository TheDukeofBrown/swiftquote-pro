import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { JobCard, PageTitle } from "@/components/jobs/JobCard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCompany } from "@/contexts/CompanyContext";
import { supabase } from "@/integrations/supabase/client";
import { formatCurrency, type JobRow, type Stage } from "@/lib/jobs";
import { cn } from "@/lib/utils";

type Key = "waiting" | "won" | "finished" | "invoiced" | "paid_this_month";
const FIGURES: { key: Key; title: string; stage: Stage }[] = [
  { key: "waiting", title: "Waiting to hear", stage: "waiting" },
  { key: "won", title: "Won, not finished", stage: "won" },
  { key: "finished", title: "Finished, not invoiced", stage: "finished" },
  { key: "invoiced", title: "Invoiced, not paid", stage: "invoiced" },
  { key: "paid_this_month", title: "Paid this month", stage: "paid" },
];
const PAGE = 20;

export default function Money() {
  const { company } = useCompany();
  const [params, setParams] = useSearchParams();
  const [limit, setLimit] = useState(PAGE);
  const shown = FIGURES.find((figure) => figure.key === params.get("show"));

  const summary = useQuery({
    queryKey: ["jobs", "money", company?.id],
    enabled: !!company,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("money_summary");
      if (error) throw error;
      return data as unknown as Record<Key, number>;
    },
  });
  const list = useQuery({
    queryKey: ["jobs", "money-list", company?.id, shown?.key, limit],
    enabled: !!company && !!shown,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      let query = supabase.from("job_board").select("*", { count: "exact" }).eq("company_id", company!.id).eq("stage", shown!.stage);
      if (shown!.key === "paid_this_month") {
        const now = new Date();
        query = query.gte("invoice_paid_at", new Date(now.getFullYear(), now.getMonth(), 1).toISOString());
      }
      const { data, error, count } = await query.order("created_at", { ascending: false }).order("quote_id").range(0, limit - 1);
      if (error) throw error;
      return { rows: data as JobRow[], count: count ?? 0 };
    },
  });

  return (
    <main className="container max-w-3xl space-y-6 py-6">
      <PageTitle title="Money" />
      {summary.isError ? (
        <div className="space-y-3 rounded-lg border border-border bg-card p-8 text-center">
          <p>We couldn't add up your figures.</p>
          <Button variant="outline" onClick={() => summary.refetch()}>Try again</Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {FIGURES.map((figure) => (
            <button
              key={figure.key}
              type="button"
              aria-pressed={shown?.key === figure.key}
              onClick={() => {
                setLimit(PAGE);
                setParams(shown?.key === figure.key ? {} : { show: figure.key }, { replace: true });
              }}
              className={cn(
                "rounded-lg border bg-card px-5 py-4 text-left transition-colors hover:border-foreground/40",
                shown?.key === figure.key ? "border-foreground" : "border-border"
              )}
            >
              <span className="block text-sm text-muted-foreground">{figure.title}</span>
              {summary.data ? (
                <span className="mt-1 block text-3xl font-bold tabular-nums">{formatCurrency(summary.data[figure.key])}</span>
              ) : (
                <Skeleton className="mt-2 h-8 w-32" />
              )}
            </button>
          ))}
        </div>
      )}

      {shown && (
        <section className="space-y-3" aria-live="polite">
          <h2 className="font-semibold">{shown.title}</h2>
          {list.isError ? (
            <p>We couldn't load these jobs. <button type="button" className="underline" onClick={() => list.refetch()}>Try again</button></p>
          ) : !list.data ? (
            <Skeleton className="h-16 w-full" />
          ) : list.data.count === 0 ? (
            <p className="text-muted-foreground">Nothing here at the moment.</p>
          ) : (
            <>
              {shown.key === "invoiced" && <p className="text-sm text-muted-foreground">Cards show the job's full total. The figure above takes off anything already paid.</p>}
              <ul className="space-y-2">{list.data.rows.map((job) => <JobCard key={job.quote_id} job={job} />)}</ul>
              {list.data.rows.length < list.data.count && (
                <Button variant="outline" className="w-full" disabled={list.isFetching} onClick={() => setLimit(limit + PAGE)}>Show more</Button>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}
