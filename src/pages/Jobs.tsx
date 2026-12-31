import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Library, Plus, Zap } from "lucide-react";
import { DevTestHarness } from "@/components/DevTestHarness";
import { JobCard, PageTitle } from "@/components/jobs/JobCard";
import { PriceLibrarySetupModal } from "@/components/PriceLibrarySetupModal";
import { QuickQuoteModal } from "@/components/QuickQuoteModal";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCompany } from "@/contexts/CompanyContext";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { JobRow, Stage } from "@/lib/jobs";

// Short at first, so a long list of quiet quotes never buries the jobs you've won.
const FIRST = 6;
const PAGE = 20;
const GROUPS: { title: string; stages: Stage[]; order: [string, boolean][] }[] = [
  { title: "Ready to send", stages: ["draft"], order: [["created_at", false]] },
  { title: "Waiting to hear", stages: ["waiting"], order: [["needs_chase", false], ["sent_at", false]] },
  { title: "Won", stages: ["won"], order: [["start_date", true], ["accepted_at", false]] },
  { title: "Finished", stages: ["finished", "invoiced", "paid"], order: [["finished_at", false]] },
];

/** Tells the user when a customer opens or answers a quote. */
function useQuoteAlerts(companyId: string | undefined) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!companyId) return;
    const channel = supabase
      .channel("quote-updates")
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "quotes", filter: `company_id=eq.${companyId}` }, ({ new: now, old }) => {
        queryClient.invalidateQueries({ queryKey: ["jobs"] });
        const who = `${now.customer_name} ${now.reference}`;
        if (now.status === old?.status) return;
        if (now.status === "accepted") toast({ title: "Quote accepted", description: who });
        else if (now.status === "viewed") toast({ title: "Quote opened", description: who });
        else if (now.status === "declined") toast({ title: "Quote declined", description: who, variant: "destructive" });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [companyId, queryClient, toast]);
}

export default function Jobs() {
  const { company } = useCompany();
  const { isReadOnly } = useSubscription();
  const [limits, setLimits] = useState<Record<string, number>>({});
  const [quickQuoteOpen, setQuickQuoteOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupDismissed, setSetupDismissed] = useState(false);
  useQuoteAlerts(company?.id);

  const groups = useQueries({
    queries: GROUPS.map((group) => {
      const limit = limits[group.title] ?? FIRST;
      return {
        queryKey: ["jobs", "group", company?.id, group.title, limit],
        enabled: !!company,
        placeholderData: keepPreviousData,
        queryFn: async () => {
          let query = supabase.from("job_board").select("*", { count: "exact" }).eq("company_id", company!.id).in("stage", group.stages);
          for (const [column, ascending] of group.order) query = query.order(column, { ascending, nullsFirst: column === "start_date" });
          const { data, error, count } = await query.order("quote_id").range(0, limit - 1);
          if (error) throw error;
          return { rows: data as JobRow[], count: count ?? 0 };
        },
      };
    }),
  });
  const { data: priceCount, refetch: refetchPrices } = useQuery({
    queryKey: ["price-count", company?.id],
    enabled: !!company,
    queryFn: async () => {
      const { count, error } = await supabase.from("price_items").select("*", { count: "exact", head: true }).eq("company_id", company!.id);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const loading = groups.some((group) => group.isLoading);
  const failed = groups.some((group) => group.isError);
  const empty = !loading && !failed && groups.every((group) => group.data?.count === 0);
  const newQuote = isReadOnly ? (
    <Button disabled>
      <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
      New quote
    </Button>
  ) : (
    <Button asChild>
      <Link to="/quotes/new">
        <Plus className="mr-1 h-4 w-4" aria-hidden="true" />
        New quote
      </Link>
    </Button>
  );

  return (
    <main className="container max-w-6xl space-y-6 py-6">
      <PageTitle title="Jobs">
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setQuickQuoteOpen(true)} disabled={isReadOnly}>
            <Zap className="mr-1 h-4 w-4" aria-hidden="true" />
            Quick quote
          </Button>
          {newQuote}
        </div>
      </PageTitle>

      {priceCount === 0 && !setupDismissed && !isReadOnly && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
          <p className="flex items-center gap-2 text-sm">
            <Library className="h-4 w-4 shrink-0" aria-hidden="true" />
            Set up your prices once, and quotes take a lot less typing.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setSetupDismissed(true)}>Later</Button>
            <Button size="sm" onClick={() => setSetupOpen(true)}>Set up</Button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Loading jobs">
          {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-16 w-full" />)}
        </div>
      ) : failed ? (
        <div className="space-y-3 rounded-lg border border-border bg-card p-8 text-center">
          <p>We couldn't load your jobs.</p>
          <Button variant="outline" onClick={() => groups.forEach((group) => group.refetch())}>Try again</Button>
        </div>
      ) : empty ? (
        <div className="space-y-4 rounded-lg border border-border bg-card px-6 py-12 text-center">
          <FileText className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">Your jobs will show here, from first quote to paid.</p>
          {newQuote}
        </div>
      ) : (
        <div className="grid items-start gap-x-8 gap-y-7 lg:grid-cols-2">
          {GROUPS.map((group, i) => {
            const data = groups[i].data;
            if (!data?.count) return null;
            return (
              <section key={group.title} aria-labelledby={`group-${i}`} className="min-w-0 space-y-3">
                <h2 id={`group-${i}`} className="font-semibold">
                  {group.title} <span className="font-normal text-muted-foreground">({data.count})</span>
                </h2>
                <ul className="space-y-2">{data.rows.map((job) => <JobCard key={job.quote_id} job={job} />)}</ul>
                {data.rows.length < data.count && (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={groups[i].isFetching}
                    onClick={() => setLimits((old) => ({ ...old, [group.title]: (old[group.title] ?? FIRST) + PAGE }))}
                  >
                    Show more
                  </Button>
                )}
              </section>
            );
          })}
        </div>
      )}

      <QuickQuoteModal open={quickQuoteOpen} onOpenChange={setQuickQuoteOpen} />
      <PriceLibrarySetupModal
        open={setupOpen}
        onOpenChange={setSetupOpen}
        onSkip={() => {
          setSetupOpen(false);
          setSetupDismissed(true);
        }}
        onComplete={() => {
          setSetupOpen(false);
          refetchPrices();
        }}
      />
      <DevTestHarness />
    </main>
  );
}
