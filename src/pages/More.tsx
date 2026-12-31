import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { PageTitle } from "@/components/jobs/JobCard";
import { moreItems } from "@/components/AppLayout";

export default function More() {
  return (
    <main className="container max-w-3xl space-y-6 py-6">
      <PageTitle title="More" />
      <ul className="space-y-2">
        {moreItems.map((item) => (
          <li key={item.to}>
            <Link to={item.to} className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-card px-4 font-medium">
              <item.icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              {item.label}
              <ChevronRight className="ml-auto h-5 w-5 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
