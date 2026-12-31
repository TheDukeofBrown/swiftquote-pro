import { useState, useEffect } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { useCompany } from "@/contexts/CompanyContext";
import { useSubscription } from "@/contexts/SubscriptionContext";
import { ReadOnlyNotice } from "@/components/AccessBanner";
import { useBrand } from "@/contexts/BrandContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useToast } from "@/hooks/use-toast";
import { PriceLibraryPanel } from "@/components/PriceLibraryPanel";
import { NotesToQuoteDialog, type SuggestedLine } from "@/components/NotesToQuoteDialog";
import {
  PaymentScheduleSection,
  type PaymentScheduleValue,
} from "@/components/PaymentScheduleSection";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Loader2,
  Save,
  Send,
  ChevronDown,
  Zap,
} from "lucide-react";
import type { Database } from "@/integrations/supabase/types";


type QuoteItem = {
  id?: string;
  description: string;
  item_type: "labour" | "materials";
  quantity: number;
  unit_price: number;
  markup_percent: number;
  line_total: number;
  sort_order: number;
  is_uplift?: boolean;
  uplift_percent?: number;
  /** Suggested from notes, not in the price list: no price until the user types one. */
  needs_price?: boolean;
};

export default function QuoteBuilder() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { company } = useCompany();
  const { isReadOnly } = useSubscription();
  const { brand } = useBrand();
  const { toast } = useToast();
  
  const isEditing = !!id;
  const [isQuickMode, setIsQuickMode] = useState(!isEditing);
  
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [savedPhone, setSavedPhone] = useState("");
  const [jobAddress, setJobAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [items, setItems] = useState<QuoteItem[]>([]);
  const [quoteId, setQuoteId] = useState<string | null>(id || null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [paymentSchedule, setPaymentSchedule] = useState<PaymentScheduleValue>({
    payment_mode: "completion",
    payment_terms_days: null,
    booking_payment_type: null,
    booking_payment_value: null,
    booking_payment_amount: null,
    staged_payments: null,
  });


  // Calculate totals
  const regularItems = items.filter(item => !item.is_uplift);
  const upliftItems = items.filter(item => item.is_uplift);
  
  const subtotal = regularItems.reduce((sum, item) => sum + item.line_total, 0);
  
  // Calculate uplift amount
  const upliftAmount = upliftItems.reduce((sum, item) => {
    return sum + (subtotal * (item.uplift_percent || 0) / 100);
  }, 0);
  
  const subtotalWithUplift = subtotal + upliftAmount;
  const vatRate = company?.vat_registered ? Number(company.vat_rate) : 0;
  const vatAmount = subtotalWithUplift * (vatRate / 100);
  const total = subtotalWithUplift + vatAmount;
  const materialsTotal = regularItems
    .filter((it) => it.item_type === "materials")
    .reduce((s, it) => s + it.line_total, 0);
  const materialsThreshold = Number(company?.materials_threshold || 500);


  // Load existing quote if editing
  useEffect(() => {
    if (id) {
      loadQuote(id);
      setIsQuickMode(false);
    } else {
      // Start with one empty item for new quotes. When the company loads late
      // this runs again, so anything already typed or added is kept.
      setItems((prev) => {
        const untouched = prev.length === 0 || (prev.length === 1 && !prev[0].is_uplift && !prev[0].description.trim());
        return untouched ? [createEmptyItem(0)] : prev;
      });
    }
  }, [id, company]);

  const loadQuote = async (quoteId: string) => {
    setLoading(true);
    const { data: quote, error: quoteError } = await supabase
      .from("quotes")
      .select("*")
      .eq("id", quoteId)
      .single();

    if (quoteError || !quote) {
      toast({ title: "Error", description: "Quote not found", variant: "destructive" });
      navigate("/jobs");
      return;
    }

    setCustomerName(quote.customer_name);
    setCustomerEmail(quote.customer_email || "");
    setJobAddress(quote.job_address || "");
    setNotes(quote.notes || "");

    setPaymentSchedule({
      payment_mode: (quote.payment_mode as PaymentScheduleValue["payment_mode"]) || "completion",
      payment_terms_days: quote.payment_terms_days,
      booking_payment_type: quote.booking_payment_type as PaymentScheduleValue["booking_payment_type"],
      booking_payment_value: quote.booking_payment_value ? Number(quote.booking_payment_value) : null,
      booking_payment_amount: quote.booking_payment_amount ? Number(quote.booking_payment_amount) : null,
      staged_payments: (quote.staged_payments as unknown as PaymentScheduleValue["staged_payments"]) || null,
    });

    const { data: job } = await supabase.from("job_board").select("customer_phone").eq("quote_id", quoteId).maybeSingle();
    setCustomerPhone(job?.customer_phone || "");
    setSavedPhone(job?.customer_phone || "");

    const { data: quoteItems } = await supabase
      .from("quote_items")
      .select("*")
      .eq("quote_id", quoteId)
      .order("sort_order");

    if (quoteItems && quoteItems.length > 0) {
      setItems(quoteItems.map(item => ({
        id: item.id,
        description: item.description,
        item_type: item.item_type as "labour" | "materials",
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        markup_percent: Number(item.markup_percent) || 0,
        line_total: Number(item.line_total),
        sort_order: item.sort_order,
        needs_price: item.needs_price === true,
      })));
    } else {
      setItems([createEmptyItem(0)]);
    }

    setLoading(false);
  };


  const createEmptyItem = (sortOrder: number): QuoteItem => ({
    description: "",
    item_type: "labour",
    quantity: 1,
    unit_price: Number(company?.default_labour_rate) || 45,
    markup_percent: 0,
    line_total: Number(company?.default_labour_rate) || 45,
    sort_order: sortOrder,
  });

  const updateItem = (index: number, updates: Partial<QuoteItem>) => {
    setItems(prev => {
      const newItems = [...prev];
      const item = { ...newItems[index], ...updates };
      
      // Recalculate line total (skip for uplift items)
      if (!item.is_uplift) {
        const baseTotal = item.quantity * item.unit_price;
        const markup = baseTotal * (item.markup_percent / 100);
        item.line_total = baseTotal + markup;
      }
      
      newItems[index] = item;
      return newItems;
    });
  };

  const addItem = () => {
    setItems(prev => [...prev, createEmptyItem(prev.length)]);
  };

  const addFromLibrary = (libraryItem: {
    description: string;
    item_type: "labour" | "materials";
    quantity: number;
    unit_price: number;
    is_uplift?: boolean;
    uplift_percent?: number;
  }) => {
    const newItem: QuoteItem = {
      description: libraryItem.description,
      item_type: libraryItem.item_type,
      quantity: libraryItem.quantity,
      unit_price: libraryItem.unit_price,
      markup_percent: 0,
      line_total: libraryItem.quantity * libraryItem.unit_price,
      sort_order: items.length,
      is_uplift: libraryItem.is_uplift,
      uplift_percent: libraryItem.uplift_percent,
    };
    setItems(prev => [...prev, newItem]);
    toast({
      title: "Item added",
      description: libraryItem.description,
    });
  };

  // Lines suggested from the user's notes. Nothing is saved until they save.
  const addFromNotes = (lines: SuggestedLine[]) => {
    setItems((prev) => {
      const kept = prev.filter((item) => item.is_uplift || item.description.trim() !== "");
      const added: QuoteItem[] = lines.map((line, i) => ({
        description: line.description,
        item_type: line.item_type,
        quantity: line.quantity,
        unit_price: line.unit_price ?? 0,
        markup_percent: 0,
        line_total: line.needs_price ? 0 : line.quantity * (line.unit_price ?? 0),
        sort_order: kept.length + i,
        is_uplift: line.is_uplift,
        uplift_percent: line.uplift_percent,
        needs_price: line.needs_price,
      }));
      return [...kept, ...added];
    });
    const unpriced = lines.filter((line) => line.needs_price).length;
    toast({
      title: `${lines.length} ${lines.length === 1 ? "line" : "lines"} added from your notes`,
      description:
        unpriced > 0
          ? `${unpriced} ${unpriced === 1 ? "needs" : "need"} your price. Check every line before you send.`
          : "Check every line before you send.",
    });
  };

  const removeItem = (index: number) => {
    if (items.length === 1 && !items[0].is_uplift) return;
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const saveQuote = async (sendAfterSave = false) => {
    if (!company || !customerName.trim()) {
      toast({
        title: "Missing information",
        description: "Please enter a customer name",
        variant: "destructive",
      });
      return;
    }

    const validItems = items.filter(item => item.description.trim() || item.is_uplift);
    if (validItems.length === 0) {
      toast({
        title: "Missing items",
        description: "Please add at least one line item",
        variant: "destructive",
      });
      return;
    }

    if (sendAfterSave && validItems.some((item) => item.needs_price)) {
      toast({
        title: "Add your price",
        description: "Every line needs a price before the quote can be sent.",
        variant: "destructive",
      });
      return;
    }

    // Validate email for sending
    if (sendAfterSave && !customerEmail.trim()) {
      toast({
        title: "Customer email required",
        description: "Please enter the customer's email to send the quote",
        variant: "destructive",
      });
      return;
    }

    // Validate staged payment totals
    if (paymentSchedule.payment_mode === "staged") {
      const sum = (paymentSchedule.staged_payments || []).reduce(
        (s, x) => s + (Number(x.percent) || 0),
        0
      );
      if (Math.abs(sum - 100) > 0.01) {
        toast({
          title: "Staged payments don't balance",
          description: `Stages must add up to 100%. Currently ${sum.toFixed(0)}%.`,
          variant: "destructive",
        });
        return;
      }
    }

    setSaving(true);
    try {
      let currentQuoteId = quoteId;

      // Prepare totals including uplift
      const finalSubtotal = subtotalWithUplift;
      const finalVat = vatAmount;
      const finalTotal = total;

      // Recalculate booking amount against final total
      const finalSchedule: PaymentScheduleValue = { ...paymentSchedule };
      if (finalSchedule.payment_mode === "booking") {
        const v = Number(finalSchedule.booking_payment_value || 0);
        finalSchedule.booking_payment_amount =
          finalSchedule.booking_payment_type === "fixed"
            ? Math.min(v, finalTotal)
            : Math.round(((finalTotal * v) / 100) * 100) / 100;
      }
      if (finalSchedule.payment_mode === "staged" && finalSchedule.staged_payments) {
        finalSchedule.staged_payments = finalSchedule.staged_payments.map((s) => ({
          ...s,
          amount: Math.round(((finalTotal * (Number(s.percent) || 0)) / 100) * 100) / 100,
        }));
      }

      const paymentFields = {
        payment_mode: finalSchedule.payment_mode,
        payment_terms_days:
          finalSchedule.payment_mode === "account"
            ? finalSchedule.payment_terms_days || 14
            : null,
        booking_payment_type:
          finalSchedule.payment_mode === "booking"
            ? finalSchedule.booking_payment_type || "percent"
            : null,
        booking_payment_value:
          finalSchedule.payment_mode === "booking"
            ? finalSchedule.booking_payment_value || 0
            : null,
        booking_payment_amount:
          finalSchedule.payment_mode === "booking"
            ? finalSchedule.booking_payment_amount || 0
            : null,
        staged_payments:
          finalSchedule.payment_mode === "staged"
            ? (finalSchedule.staged_payments as unknown as never)
            : null,
      };

      if (currentQuoteId) {
        const { error } = await supabase
          .from("quotes")
          .update({
            customer_name: customerName.trim(),
            customer_email: customerEmail.trim() || null,
            job_address: jobAddress.trim() || null,
            notes: notes.trim() || null,
            subtotal: finalSubtotal,
            vat_amount: finalVat,
            total: finalTotal,
            ...paymentFields,
          })
          .eq("id", currentQuoteId);

        if (error) throw error;
        await supabase.from("quote_items").delete().eq("quote_id", currentQuoteId);
      } else {
        const { data: newQuote, error } = await supabase
          .from("quotes")
          .insert({
            company_id: company.id,
            customer_name: customerName.trim(),
            customer_email: customerEmail.trim() || null,
            job_address: jobAddress.trim() || null,
            notes: notes.trim() || null,
            subtotal: finalSubtotal,
            vat_amount: finalVat,
            total: finalTotal,
            reference: "",
            status: "draft",
            ...paymentFields,
          })
          .select()
          .single();

        if (error || !newQuote) throw error || new Error("Failed to create quote");
        currentQuoteId = newQuote.id;
        setQuoteId(currentQuoteId);
      }


      // The phone number lives with the job, for WhatsApp and the calendar.
      const phone = customerPhone.trim();
      if (phone !== savedPhone) {
        const { error: phoneError } = await supabase
          .from("jobs")
          .upsert({ quote_id: currentQuoteId!, company_id: company.id, customer_phone: phone || null }, { onConflict: "quote_id" });
        if (phoneError) toast({ title: "The phone number didn't save", description: "Add it again from the job.", variant: "destructive" });
        else setSavedPhone(phone);
      }

      // Insert items (convert uplift items to regular line items with calculated amount)
      const itemsToInsert = validItems.map((item, index) => {
        if (item.is_uplift) {
          const calculatedAmount = subtotal * (item.uplift_percent || 0) / 100;
          return {
            quote_id: currentQuoteId!,
            description: item.description,
            item_type: "labour",
            quantity: 1,
            unit_price: calculatedAmount,
            markup_percent: 0,
            line_total: calculatedAmount,
            sort_order: index,
          };
        }
        return {
          quote_id: currentQuoteId!,
          description: item.description.trim(),
          item_type: item.item_type,
          quantity: item.quantity,
          unit_price: item.unit_price,
          markup_percent: item.markup_percent,
          line_total: item.line_total,
          sort_order: index,
          needs_price: item.needs_price === true,
        };
      });

      const { error: itemsError } = await supabase.from("quote_items").insert(itemsToInsert);
      if (itemsError) throw itemsError;

      // If sending, use the send-quote edge function
      if (sendAfterSave) {
        toast({
          title: "Sending quote...",
          description: "Generating PDF and sending email",
        });

        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;

        if (!token) {
          throw new Error("Not authenticated");
        }

        const sendResponse = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-quote`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
            },
            body: JSON.stringify({ quoteId: currentQuoteId }),
          }
        );

        const sendResult = await sendResponse.json();

        if (!sendResponse.ok) {
          throw new Error(sendResult.error || "Failed to send quote");
        }

        toast({
          title: "Quote sent!",
          description: `Email delivered to ${customerEmail}`,
        });

        navigate(`/quotes/${currentQuoteId}/sent`);
      } else {
        toast({
          title: "Quote saved!",
          description: "Your quote has been saved as a draft",
        });
      }
    } catch (err: unknown) {
      console.error("Save error:", err);
      const errorMessage = err instanceof Error ? err.message : "Failed to save quote";
      toast({
        title: sendAfterSave ? "Failed to send quote" : "Error",
        description: errorMessage,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-GB", {
      style: "currency",
      currency: "GBP",
    }).format(amount);
  };

  if (isReadOnly) return <ReadOnlyNotice />;

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30">
      {/* Header */}
      <header className="bg-card border-b border-border sticky top-0 z-10">
        <div className="container flex items-center justify-between h-14">
          <div className="flex items-center gap-3">
            <Link to="/jobs">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div>
              <h1 className="font-semibold text-sm sm:text-base">
                {isEditing ? "Edit Quote" : "New Quote"}
              </h1>
              {isQuickMode && (
                <span className="text-xs text-primary flex items-center gap-1">
                  <Zap className="w-3 h-3" /> Quick mode
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <PriceLibraryPanel onAddItem={addFromLibrary} />
            <Button
              variant="outline"
              size="sm"
              onClick={() => saveQuote(false)}
              disabled={saving}
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4 mr-1" />}
              <span className="hidden sm:inline">Save</span>
            </Button>
            <Button
              size="sm"
              onClick={() => saveQuote(true)}
              disabled={saving}
            >
              <Send className="w-4 h-4 mr-1" />
              Send
            </Button>
          </div>
        </div>
      </header>

      <main className="container py-6 space-y-4 max-w-3xl">
        {/* Customer Details - Compact */}
        <Card className="animate-fade-in">
          <CardContent className="pt-4 pb-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="customerName" className="text-xs">Customer Name *</Label>
                <Input
                  id="customerName"
                  placeholder="e.g. John Smith"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="customerEmail" className="text-xs">Email *</Label>
                <Input
                  id="customerEmail"
                  type="email"
                  placeholder="customer@example.com"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="customerPhone" className="text-xs">Phone</Label>
                <Input
                  id="customerPhone"
                  type="tel"
                  placeholder="e.g. 07700 900123"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  maxLength={40}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="jobAddress" className="text-xs">Job address</Label>
                <Input
                  id="jobAddress"
                  placeholder="e.g. 4 Cliff Road, Torquay TQ1 2AB"
                  value={jobAddress}
                  maxLength={500}
                  autoComplete="off"
                  onChange={(e) => setJobAddress(e.target.value)}
                />
              </div>
            </div>
            
            {/* Collapsible advanced fields */}
            <Collapsible open={showAdvanced} onOpenChange={setShowAdvanced}>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" className="w-full justify-between text-muted-foreground">
                  <span>{showAdvanced ? "Hide" : "Show"} notes</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`} />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-3 pt-2">
                <div className="space-y-1">
                  <Label htmlFor="notes" className="text-xs">Notes</Label>
                  <Textarea
                    id="notes"
                    placeholder="Any additional notes or terms..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                  />
                </div>
              </CollapsibleContent>
            </Collapsible>
          </CardContent>
        </Card>

        {/* Line Items */}
        <Card className="animate-fade-in" style={{ animationDelay: "0.1s" }}>
          <CardHeader className="pb-3 pt-4">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Items</CardTitle>
              <div className="flex items-center gap-2">
                <NotesToQuoteDialog onLines={addFromNotes} />
                <PriceLibraryPanel onAddItem={addFromLibrary} />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {items.map((item, index) => (
              <div key={index} className="quote-item-row grid-cols-1 sm:grid-cols-12">
                <div className="sm:col-span-4 space-y-1">
                  <Label className="text-xs text-muted-foreground">Description</Label>
                  <Input
                    placeholder="What's the work?"
                    value={item.description}
                    onChange={(e) => updateItem(index, { description: e.target.value })}
                    disabled={item.is_uplift}
                  />
                </div>
                {!item.is_uplift && (
                  <>
                    <div className="sm:col-span-2 space-y-1">
                      <Label className="text-xs text-muted-foreground">Type</Label>
                      <Select
                        value={item.item_type}
                        onValueChange={(v) => updateItem(index, { item_type: v as "labour" | "materials" })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="labour">Labour</SelectItem>
                          <SelectItem value="materials">Materials</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-[minmax(4.5rem,1fr)_1.5fr_1.5fr] gap-2 sm:col-span-5">
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Qty</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.5"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, { quantity: parseFloat(e.target.value) || 0 })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className={item.needs_price ? "text-xs font-semibold text-warning" : "text-xs text-muted-foreground"}>
                          {item.needs_price ? "Add your price" : "£/unit"}
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          className="min-w-[100px]"
                          aria-label={item.needs_price ? `Add your price for ${item.description}` : undefined}
                          placeholder={item.needs_price ? "£" : undefined}
                          value={item.needs_price ? "" : item.unit_price}
                          onChange={(e) => {
                            const typed = parseFloat(e.target.value);
                            if (Number.isNaN(typed)) {
                              if (!item.needs_price) updateItem(index, { unit_price: 0 });
                              return;
                            }
                            updateItem(index, { unit_price: typed, needs_price: false });
                          }}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs text-muted-foreground">Total</Label>
                        <div className="h-9 px-3 flex items-center bg-muted rounded-md font-medium text-sm whitespace-nowrap">
                          {item.needs_price ? "No price" : formatCurrency(item.line_total)}
                        </div>
                      </div>
                    </div>
                  </>
                )}
                {item.is_uplift && (
                  <div className="sm:col-span-6 flex items-end">
                    <div className="h-9 px-3 flex items-center bg-secondary text-secondary-foreground rounded-md font-medium text-sm">
                      +{item.uplift_percent}% on subtotal = {formatCurrency(subtotal * (item.uplift_percent || 0) / 100)}
                    </div>
                  </div>
                )}
                <div className="sm:col-span-1 flex items-end justify-end">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => removeItem(index)}
                    disabled={items.length === 1 && !item.is_uplift}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addItem} className="mt-2">
              <Plus className="w-4 h-4 mr-1" /> Add Item
            </Button>
          </CardContent>
        </Card>

        {/* Payment schedule */}
        <PaymentScheduleSection
          value={paymentSchedule}
          onChange={setPaymentSchedule}
          total={total}
          materialsTotal={materialsTotal}
          materialsThreshold={materialsThreshold}
        />

        {/* Totals */}

        <Card className="animate-fade-in" style={{ animationDelay: "0.2s" }}>
          <CardContent className="pt-4 pb-4">
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {upliftAmount > 0 && (
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>Uplift</span>
                  <span>+{formatCurrency(upliftAmount)}</span>
                </div>
              )}
              {company?.vat_registered && (
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">VAT ({vatRate}%)</span>
                  <span>{formatCurrency(vatAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-bold pt-2 border-t border-border">
                <span>Total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Send Button - Mobile */}
        <div className="sm:hidden fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-0 right-0 z-20 p-3 bg-card border-t border-border">
          <Button
            size="lg"
            className="w-full"
            onClick={() => saveQuote(true)}
            disabled={saving || !customerName.trim()}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Send className="w-4 h-4 mr-2" />}
            Send Quote ({formatCurrency(total)})
          </Button>
        </div>
        
        {/* Spacer for fixed bottom button on mobile */}
        <div className="h-20 sm:hidden" />
      </main>
    </div>
  );
}
