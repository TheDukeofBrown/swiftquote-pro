import { Link, Navigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { customerLinkUrl, getShareLink } from "@/lib/quoteDelivery";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, Copy, Eye, Link2, Loader2, Plus, Share2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const isUuid = (value: string | undefined): value is string =>
  !!value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" }).format(amount);

export default function QuoteSent() {
  const { id } = useParams();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const validId = isUuid(id);

  const quoteQuery = useQuery({
    queryKey: ["quote-sent", id],
    enabled: validId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("quotes")
        .select("id, reference, customer_name, customer_email, total, status")
        .eq("id", id!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  // "Sent to" is only true if an email really went out for this quote.
  const emailQuery = useQuery({
    queryKey: ["quote-sent-email", id],
    enabled: validId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("email_events")
        .select("to_email, created_at")
        .eq("quote_id", id!)
        .eq("status", "sent")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const linkQuery = useQuery({
    queryKey: ["quote-share-link", id],
    enabled: validId,
    queryFn: () => getShareLink(id!),
  });

  const createLink = useMutation({
    mutationFn: () => getShareLink(id!, true),
    onSuccess: (link) => {
      queryClient.setQueryData(["quote-share-link", id], link);
      queryClient.invalidateQueries({ queryKey: ["quote-sent", id] });
    },
    onError: (err: Error) => {
      toast({ title: "Couldn't get a link", description: err.message, variant: "destructive" });
    },
  });

  if (!validId) return <Navigate to="/dashboard" replace />;

  if (quoteQuery.isLoading || emailQuery.isLoading || linkQuery.isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (quoteQuery.isError) {
    return (
      <main className="container py-12 max-w-lg">
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-sm text-muted-foreground">We couldn't load this quote.</p>
            <Button variant="outline" onClick={() => quoteQuery.refetch()}>Try again</Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const quote = quoteQuery.data;
  if (!quote) return <Navigate to="/dashboard" replace />;

  const sentTo = emailQuery.data?.to_email ?? null;
  const token = linkQuery.data?.token ?? null;
  const customerViewUrl = token ? customerLinkUrl(token) : null;
  const isDraft = (linkQuery.data?.status ?? quote.status) === "draft";

  const handleCopyLink = async () => {
    if (!customerViewUrl) return;
    try {
      await navigator.clipboard.writeText(customerViewUrl);
      toast({ title: "Link copied", description: "Paste it into a text or message to your customer." });
    } catch {
      toast({
        title: "Couldn't copy",
        description: "Select the link and copy it by hand.",
        variant: "destructive",
      });
    }
  };

  return (
    <main className="container py-10 max-w-lg">
      <Card className="text-center">
        <CardContent className="pt-8 pb-8 space-y-6">
          <div
            className={
              sentTo
                ? "w-16 h-16 rounded-full bg-success flex items-center justify-center mx-auto animate-fade-in"
                : "w-16 h-16 rounded-full bg-primary flex items-center justify-center mx-auto animate-fade-in"
            }
          >
            {sentTo ? (
              <CheckCircle2 className="w-8 h-8 text-success-foreground" aria-hidden="true" />
            ) : (
              <Share2 className="w-8 h-8 text-primary-foreground" aria-hidden="true" />
            )}
          </div>

          <div className="space-y-2">
            <h1 className="headline text-2xl text-foreground">{sentTo ? "Quote sent" : "Ready to share"}</h1>
            <p className="text-muted-foreground">
              {quote.reference} for {quote.customer_name}
            </p>
          </div>

          <div className="bg-muted/60 rounded-lg p-4">
            <p className="text-3xl font-bold text-foreground tabular-nums">
              {formatCurrency(Number(quote.total || 0))}
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {sentTo
                ? `Sent to ${sentTo}`
                : isDraft
                  ? "Saved as a draft. Nothing has been emailed."
                  : "Nothing has been emailed. Share the link below."}
            </p>
          </div>

          {customerViewUrl ? (
            <div className="space-y-2 text-left">
              <label htmlFor="customer-link" className="text-sm text-muted-foreground">
                Customer link
              </label>
              <div className="flex gap-2">
                <input
                  id="customer-link"
                  type="text"
                  readOnly
                  value={customerViewUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 px-3 py-2 text-sm bg-background border border-input rounded-md truncate"
                />
                <Button variant="outline" onClick={handleCopyLink}>
                  <Copy className="w-4 h-4 mr-2" />
                  Copy
                </Button>
              </div>
            </div>
          ) : linkQuery.isError ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">We couldn't check for a customer link.</p>
              <Button variant="outline" onClick={() => linkQuery.refetch()}>Try again</Button>
            </div>
          ) : (
            <div className="space-y-2">
              <Button className="w-full" size="lg" onClick={() => createLink.mutate()} disabled={createLink.isPending}>
                {createLink.isPending ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4 mr-2" />
                )}
                Get a link to share
              </Button>
              {isDraft && (
                <p className="text-xs text-muted-foreground">
                  This marks the quote as sent, so your customer can open it.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <Link to={`/quotes/${quote.id}`} className="flex-1">
              <Button variant="outline" className="w-full">
                <Eye className="w-4 h-4 mr-2" />
                View quote
              </Button>
            </Link>
            <Link to="/quotes/new" className="flex-1">
              <Button variant={customerViewUrl ? "default" : "outline"} className="w-full">
                <Plus className="w-4 h-4 mr-2" />
                Create another
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
