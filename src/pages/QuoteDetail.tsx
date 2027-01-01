import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { JobPanel } from "@/components/jobs/JobPanel";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { useCompany } from "@/contexts/CompanyContext";
import { addDays, isoDate } from "@/lib/jobs";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  ArrowLeft,
  Edit,
  Send,
  Link2,
  Check,
  Download,
  CheckCircle2,
  Clock,
  XCircle,
  Eye,
  Mail,
  MapPin,
  Loader2,
  Trash2,
  FileText,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import type { Database } from "@/integrations/supabase/types";

type Quote = Database["public"]["Tables"]["quotes"]["Row"];
type QuoteItem = Database["public"]["Tables"]["quote_items"]["Row"];
type QuoteStatus = Database["public"]["Enums"]["quote_status"];

const statusConfig: Record<QuoteStatus, { label: string; class: string; icon: typeof Clock }> = {
  draft: { label: "Draft", class: "status-draft", icon: Clock },
  sent: { label: "Sent", class: "status-sent", icon: Send },
  viewed: { label: "Viewed", class: "status-viewed", icon: Eye },
  accepted: { label: "Accepted", class: "status-accepted", icon: CheckCircle2 },
  declined: { label: "Declined", class: "status-declined", icon: XCircle },
};

export default function QuoteDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isReadOnly, refetch: refetchSubscription } = useSubscription();
  const { toast } = useToast();
  const { company } = useCompany();
  
  const [quote, setQuote] = useState<Quote | null>(null);
  const [items, setItems] = useState<QuoteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    if (id) {
      fetchQuote();
    }
  }, [id]);

  const fetchQuote = async (quiet = false) => {
    if (!id) return;
    
    // Quiet: refresh in place, so an open message box stays open.
    if (!quiet) setLoading(true);
    const { data: quoteData, error: quoteError } = await supabase
      .from("quotes")
      .select("*")
      .eq("id", id)
      .single();

    if (quoteError || !quoteData) {
      toast({ title: "Error", description: "Quote not found", variant: "destructive" });
      navigate("/jobs");
      return;
    }

    setQuote(quoteData);

    const { data: itemsData } = await supabase
      .from("quote_items")
      .select("*")
      .eq("quote_id", id)
      .order("sort_order");

    setItems(itemsData || []);
    setLoading(false);
  };

  const updateStatus = async (newStatus: QuoteStatus) => {
    if (!quote) return;
    
    setActionLoading(newStatus);
    const updates: Partial<Quote> = { status: newStatus };
    
    if (newStatus === "sent") updates.sent_at = new Date().toISOString();
    if (newStatus === "accepted") updates.accepted_at = new Date().toISOString();
    if (newStatus === "declined") updates.declined_at = new Date().toISOString();

    const { error } = await supabase
      .from("quotes")
      .update(updates)
      .eq("id", quote.id);

    if (error) {
      toast({ title: "Error", description: "Failed to update status", variant: "destructive" });
    } else {
      setQuote({ ...quote, ...updates });
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      toast({ title: "Status updated", description: `Quote marked as ${newStatus}` });
    }
    setActionLoading(null);
  };

  const moreTime = async () => {
    if (!quote || !company?.quote_valid_days) return;
    setActionLoading("more-time");
    const valid_until = addDays(isoDate(new Date()), company.quote_valid_days);
    const { data, error } = await supabase.from("quotes").update({ valid_until }).eq("id", quote.id).select("id");
    if (error || !data.length) {
      toast({ title: "Couldn't change the date", description: "Try again.", variant: "destructive" });
    } else {
      setQuote({ ...quote, valid_until });
      toast({ title: `Valid until ${formatDate(valid_until)}`, description: "Your customer can accept it from the same link." });
    }
    setActionLoading(null);
  };

  const deleteQuote = async () => {
    if (!quote) return;
    
    setActionLoading("delete");
    const { error } = await supabase.from("quotes").delete().eq("id", quote.id);

    if (error) {
      toast({ title: "Couldn't delete the quote", description: error.message, variant: "destructive" });
      setActionLoading(null);
    } else {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      toast({ title: "Quote deleted" });
      navigate("/jobs");
    }
  };

  const downloadPdf = async () => {
    if (!quote) return;
    

    setPdfLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      
      if (!token) {
        throw new Error("Not authenticated");
      }

      // Use fetch directly since we need binary response
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const response = await fetch(`${supabaseUrl}/functions/v1/generate-pdf`, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
          "apikey": import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ quoteId: quote.id }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to generate PDF");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${quote.reference}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // Refresh usage count
      await refetchSubscription();
      
      toast({
        title: "PDF downloaded",
        description: `${quote.reference}.pdf saved to your device`,
      });
    } catch (error: any) {
      console.error("PDF download error:", error);
      toast({
        title: "Download failed",
        description: error.message || "Failed to generate PDF. Please try again.",
        variant: "destructive",
      });
    } finally {
      setPdfLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: "GBP",
    }).format(amount);
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-muted/30">
        <header className="bg-card border-b border-border h-14" />
        <main className="container py-6 max-w-3xl space-y-6">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </main>
      </div>
    );
  }

  if (!quote) return null;

  const config = statusConfig[quote.status];
  const waiting = quote.status === "sent" || quote.status === "viewed";
  const ranOut = waiting && !!quote.valid_until && quote.valid_until < isoDate(new Date());
  const StatusIcon = config.icon;

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-10">
        <div className="container flex items-center justify-between h-14">
          <div className="flex items-center gap-3">
            <Link to="/jobs" aria-label="Back to Jobs">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div>
              <h1 className="font-semibold">{quote.reference}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={downloadPdf}
              disabled={pdfLoading}
            >
              {pdfLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4 mr-1" />
              )}
              <span className="hidden sm:inline">Download PDF</span>
            </Button>
            {quote.status === "draft" && !isReadOnly && (
              <Link to={`/quotes/${quote.id}/edit`}>
                <Button variant="outline" size="sm">
                  <Edit className="w-4 h-4 mr-1" />
                  <span className="hidden sm:inline">Edit</span>
                </Button>
              </Link>
            )}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="ghost" size="icon" className="text-destructive">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete Quote?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action cannot be undone. This will permanently delete the quote.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={deleteQuote} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    {actionLoading === "delete" ? <Loader2 className="w-4 h-4 animate-spin" /> : "Delete"}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>
      </header>

      <main className="container py-6 max-w-3xl space-y-6">
        {/* Status and Actions */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="outline" className={`${config.class} text-sm px-3 py-1`}>
                  <StatusIcon className="w-4 h-4 mr-1" />
                  {config.label}
                </Badge>
                <span className="text-muted-foreground text-sm">
                  Created {formatDate(quote.created_at)}
                </span>
                {waiting && quote.valid_until && (
                  <span className={`text-sm ${ranOut ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                    {ranOut ? "Ran out on" : "Valid until"} {formatDate(quote.valid_until)}
                  </span>
                )}
                {quote.status === "accepted" && (
                  <span className="stamp" aria-label="Done proper">
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Done proper
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {ranOut && !isReadOnly && company?.quote_valid_days && (
                  <Button size="sm" onClick={moreTime} disabled={!!actionLoading}>
                    Give them {company.quote_valid_days} more {company.quote_valid_days === 1 ? "day" : "days"}
                  </Button>
                )}
                {quote.status === "draft" && !isReadOnly && (
                  <Link to={`/quotes/${quote.id}/sent`}>
                    <Button size="sm">
                      <Link2 className="w-4 h-4 mr-1" />
                      Get a link to share
                    </Button>
                  </Link>
                )}
                {(quote.status === "sent" || quote.status === "viewed") && (
                  <Link to={`/quotes/${quote.id}/sent`}>
                    <Button size="sm" variant="outline">
                      <Link2 className="w-4 h-4 mr-1" />
                      Customer link
                    </Button>
                  </Link>
                )}
                {quote.status === "sent" && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateStatus("viewed")}
                      disabled={!!actionLoading}
                    >
                      <Eye className="w-4 h-4 mr-1" /> Viewed
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => updateStatus("accepted")}
                      disabled={!!actionLoading}
                      className="bg-success hover:bg-success/90"
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1" /> Accepted
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateStatus("declined")}
                      disabled={!!actionLoading}
                      className="text-destructive"
                    >
                      <XCircle className="w-4 h-4 mr-1" /> Declined
                    </Button>
                  </>
                )}
                {quote.status === "viewed" && (
                  <>
                    <Button
                      size="sm"
                      onClick={() => updateStatus("accepted")}
                      disabled={!!actionLoading}
                      className="bg-success hover:bg-success/90"
                    >
                      <CheckCircle2 className="w-4 h-4 mr-1" /> Accepted
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => updateStatus("declined")}
                      disabled={!!actionLoading}
                      className="text-destructive"
                    >
                      <XCircle className="w-4 h-4 mr-1" /> Declined
                    </Button>
                  </>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <JobPanel quoteId={quote.id} onQuoteChanged={() => fetchQuote(true)} />

        {/* Customer Info */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Customer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <p className="font-medium text-lg">{quote.customer_name}</p>
            {quote.customer_email && (
              <p className="text-muted-foreground flex items-center gap-2">
                <Mail className="w-4 h-4" />
                {quote.customer_email}
              </p>
            )}
            {quote.job_address && (
              <p className="text-muted-foreground flex items-center gap-2">
                <MapPin className="w-4 h-4" />
                {quote.job_address}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Quote Items */}
        <Card>
          <CardHeader className="pb-4">
            <CardTitle className="text-base">Items</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between items-start py-2 border-b border-border last:border-0">
                  <div>
                    <p className="font-medium">{item.description}</p>
                    <p className="text-sm text-muted-foreground">
                      {item.quantity} × {formatCurrency(Number(item.unit_price))}
                      {Number(item.markup_percent) > 0 && (
                        <span> (+{item.markup_percent}% markup)</span>
                      )}
                    </p>
                  </div>
                  <p className="font-medium">{formatCurrency(Number(item.line_total))}</p>
                </div>
              ))}
            </div>
            
            <div className="mt-4 pt-4 border-t border-border space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(Number(quote.subtotal))}</span>
              </div>
              {Number(quote.vat_amount) > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">VAT</span>
                  <span>{formatCurrency(Number(quote.vat_amount))}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold pt-2">
                <span>Total</span>
                <span>{formatCurrency(Number(quote.total))}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Notes */}
        {quote.notes && (
          <Card>
            <CardHeader className="pb-4">
              <CardTitle className="text-base">Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground whitespace-pre-wrap">{quote.notes}</p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
