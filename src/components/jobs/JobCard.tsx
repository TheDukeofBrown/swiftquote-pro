import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { formatCurrency, jobTag, type JobRow } from "@/lib/jobs";

const tones = {
  plain: "bg-muted text-foreground",
  alert: "bg-primary text-primary-foreground",
  dark: "bg-foreground text-background",
  good: "bg-success text-success-foreground",
};

export function JobCard({ job, left, under, note }: { job: JobRow; left?: string; under?: string; note?: string }) {
  const tag = jobTag(job);
  return (
    <li>
      <Link
        to={`/quotes/${job.quote_id}`}
        className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-foreground/40"
      >
        <span className="truncate font-semibold">{left ?? job.customer_name}</span>
        <span className="text-right font-semibold tabular-nums">{formatCurrency(job.total)}</span>
        <span className="truncate text-sm text-muted-foreground">{under ?? job.title}</span>
        <span className={cn("justify-self-end whitespace-nowrap rounded px-2 py-0.5 text-xs font-medium", tones[tag.tone])}>{tag.label}</span>
        {note && <span className="col-span-2 text-sm font-medium text-warning">{note}</span>}
      </Link>
    </li>
  );
}

export function PageTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children}
    </div>
  );
}
