import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { useCompany } from "@/contexts/CompanyContext";
import { useBrand } from "@/contexts/BrandContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { LogoUpload } from "@/components/LogoUpload";
import { callFunction } from "@/lib/quoteDelivery";
import { PriceLibrarySettings } from "@/components/PriceLibrarySettings";
import { PLAN, VAT_LINE } from "@/config/plans";
import { ArrowLeft, Loader2, Save, LogOut, Check, Crown, Zap, Clock, Library, Wallet, Landmark, ExternalLink, Download } from "lucide-react";
import { tidyLink } from "@/lib/jobs";
import { customersCsv, quotesAndInvoicesCsv, saveFile } from "@/lib/records";
import { CloseAccountDialog } from "@/components/CloseAccountDialog";
import { cn } from "@/lib/utils";


export default function Settings() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { signOut } = useAuth();
  const { company, refetch } = useCompany();
  const { brand } = useBrand();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState(searchParams.get("tab") || "business");
  const [saving, setSaving] = useState(false);
  const [businessName, setBusinessName] = useState(company?.business_name || "");
  const [email, setEmail] = useState(company?.email || "");
  const [phone, setPhone] = useState(company?.phone || "");
  const [address, setAddress] = useState(company?.address || "");
  const [labourRate, setLabourRate] = useState(String(company?.default_labour_rate || 45));
  const [vatRegistered, setVatRegistered] = useState(company?.vat_registered || false);
  const [vatNumber, setVatNumber] = useState(company?.vat_number || "");
  const [reviewUrl, setReviewUrl] = useState(company?.review_url || "");
  const [validDays, setValidDays] = useState(company ? String(company.quote_valid_days ?? "") : "30");
  const [vatRate, setVatRate] = useState(String(company?.vat_rate || 20));
  const [materialsThreshold, setMaterialsThreshold] = useState(String(company?.materials_threshold ?? 500));
  const [bankSortCode, setBankSortCode] = useState(company?.bank_sort_code || "");
  const [bankAccountNumber, setBankAccountNumber] = useState(company?.bank_account_number || "");
  const [connecting, setConnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [downloading, setDownloading] = useState<"quotes" | "customers" | null>(null);
  const queryClient = useQueryClient();


  useEffect(() => {
    const tab = searchParams.get("tab");
    if (tab) setActiveTab(tab);
  }, [searchParams]);

  const handleSave = async () => {
    if (!company) return;
    const reviewLink = tidyLink(reviewUrl);
    if (reviewUrl.trim() && !reviewLink) {
      toast({ title: "Check your review link", description: "It should look like a web address.", variant: "destructive" });
      return;
    }
    const days = validDays.trim() ? Number(validDays) : null;
    if (days !== null && !(Number.isInteger(days) && days >= 1 && days <= 365)) {
      toast({ title: "Check how long quotes are valid", description: "Use a whole number from 1 to 365, or leave it empty.", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from("companies")
        .update({
          quote_valid_days: days,
          business_name: businessName.trim(),
          email: email.trim() || null,
          phone: phone.trim() || null,
          address: address.trim() || null,
          default_labour_rate: parseFloat(labourRate) || 45,
          vat_registered: vatRegistered,
          vat_number: vatNumber.trim() || null,
          review_url: reviewLink,
          vat_rate: parseFloat(vatRate) || 20,
        })
        .eq("id", company.id);

      if (error) throw error;

      await refetch();
      toast({ title: "Settings saved", description: "Your business details have been updated." });
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Failed to save settings", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handlePaymentsSave = async () => {
    if (!company) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("companies")
        .update({
          materials_threshold: parseFloat(materialsThreshold) || 500,
          bank_sort_code: bankSortCode.trim() || null,
          bank_account_number: bankAccountNumber.trim() || null,
        })
        .eq("id", company.id);
      if (error) throw error;
      await refetch();
      toast({ title: "Payment settings saved" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message || "Failed to save", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleConnectStripe = async () => {
    setConnecting(true);
    try {
      const data = await callFunction<{ url?: string }>(
        "stripe-connect-onboard",
        { return_url: `${window.location.origin}/settings?tab=payments&stripe=return` },
        "Couldn't reach Stripe. Try again."
      );
      if (!data?.url) throw new Error("Couldn't reach Stripe. Try again.");
      window.location.href = data.url;
    } catch (err: any) {
      toast({ title: "Could not start Stripe onboarding", description: err.message, variant: "destructive" });
      setConnecting(false);
    }
  };

  const handleRefreshStripeStatus = async (quiet = false) => {
    setRefreshing(true);
    try {
      await callFunction("stripe-connect-status", {}, "Couldn't check your Stripe status. Try again.");
      await refetch();
      if (!quiet) toast({ title: "Status refreshed" });
    } catch (err: any) {
      toast({ title: "Couldn't refresh your Stripe status", description: err.message, variant: "destructive" });
    } finally {
      setRefreshing(false);
    }
  };

  // Back from Stripe's onboarding: ask Stripe for the latest status straight away.
  useEffect(() => {
    if (searchParams.get("stripe") !== "return") return;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("stripe");
        return next;
      },
      { replace: true }
    );
    void handleRefreshStripeStatus(true);
  }, [searchParams]);


  const download = async (what: "quotes" | "customers") => {
    if (!company) return;
    setDownloading(what);
    try {
      if (what === "quotes") saveFile("Quotes and invoices.csv", await quotesAndInvoicesCsv(company.id));
      else saveFile("Customers.csv", await customersCsv(company.id));
    } catch (err) {
      toast({ title: "Couldn't download your records", description: (err as Error).message, variant: "destructive" });
    } finally {
      setDownloading(null);
    }
  };

  const handleClosed = async () => {
    // The sign-in no longer exists, so only this device needs clearing.
    await supabase.auth.signOut({ scope: "local" });
    queryClient.clear();
    navigate("/", { replace: true });
    toast({ title: "Your account is closed", description: "Everything in it has been deleted." });
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/auth");
  };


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
            <h1 className="font-semibold">Settings</h1>
          </div>
          {activeTab === "business" && (
            <Button size="sm" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
              Save
            </Button>
          )}
          {activeTab === "payments" && (
            <Button size="sm" onClick={handlePaymentsSave} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Save className="w-4 h-4 mr-1" />}
              Save
            </Button>
          )}
        </div>
      </header>

      <main className="container py-6 max-w-3xl">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-6 flex-wrap h-auto">
            <TabsTrigger value="business">Business</TabsTrigger>
            <TabsTrigger value="library" className="gap-1">
              <Library className="w-4 h-4" />
              Price Library
            </TabsTrigger>
            <TabsTrigger value="payments" className="gap-1">
              <Wallet className="w-4 h-4" />
              Payments
            </TabsTrigger>
            <TabsTrigger value="billing">Billing</TabsTrigger>
            <TabsTrigger value="account">Account</TabsTrigger>
          </TabsList>


          {/* Business Settings Tab */}
          <TabsContent value="business" className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Business Details</CardTitle>
                    <CardDescription>This information appears on your quotes and invoices</CardDescription>
                  </div>
                  <Badge 
                    variant="outline" 
                    className="text-sm"
                    style={{ 
                      borderColor: `hsl(${brand.primaryHue} 70% 45%)`,
                      color: `hsl(${brand.primaryHue} 70% 45%)`
                    }}
                  >
                    {brand.name}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Logo Upload */}
                <LogoUpload />
                
                <div className="border-t border-border pt-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="businessName">Business Name</Label>
                    <Input
                      id="businessName"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input
                      id="phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Input
                    id="address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Your business address"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reviewUrl">Review link (optional)</Label>
                  <Input
                    id="reviewUrl"
                    inputMode="url"
                    autoCapitalize="none"
                    value={reviewUrl}
                    onChange={(e) => setReviewUrl(e.target.value)}
                  />
                  <p className="text-sm text-muted-foreground">Where customers leave you a review, such as Google.</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pricing Defaults</CardTitle>
                <CardDescription>Default values for new quotes</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="labourRate">Default Labour Rate (£/hour)</Label>
                  <Input
                    id="labourRate"
                    type="number"
                    min="0"
                    step="0.50"
                    value={labourRate}
                    onChange={(e) => setLabourRate(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="validDays">Quotes are valid for (days)</Label>
                  <Input
                    id="validDays"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    max="365"
                    value={validDays}
                    onChange={(e) => setValidDays(e.target.value)}
                    aria-describedby="validDays-help"
                  />
                  <p id="validDays-help" className="text-sm text-muted-foreground">
                    Counted from the day you send a quote. After that the customer can't accept the old price. Leave it empty for no end date.
                  </p>
                </div>
                <div className="flex items-center justify-between py-2">
                  <div>
                    <Label>VAT Registered</Label>
                    <p className="text-sm text-muted-foreground">Add VAT to your quotes</p>
                  </div>
                  <Switch checked={vatRegistered} onCheckedChange={setVatRegistered} />
                </div>
                {vatRegistered && (
                  <div className="space-y-2">
                    <Label htmlFor="vatNumber">VAT number</Label>
                    <Input
                      id="vatNumber"
                      value={vatNumber}
                      maxLength={20}
                      autoCapitalize="characters"
                      onChange={(e) => setVatNumber(e.target.value)}
                    />
                    <p className="text-sm text-muted-foreground">Printed on your invoices.</p>
                  </div>
                )}
                {vatRegistered && (
                  <div className="space-y-2">
                    <Label htmlFor="vatRate">VAT Rate (%)</Label>
                    <Input
                      id="vatRate"
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      value={vatRate}
                      onChange={(e) => setVatRate(e.target.value)}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Price Library Tab */}
          <TabsContent value="library">
            <PriceLibrarySettings />
          </TabsContent>

          {/* Payments Tab */}
          <TabsContent value="payments" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="w-5 h-5" />
                  Stripe Connect
                </CardTitle>
                <CardDescription>
                  Take booking payments and staged payments straight into your bank account.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between rounded-md border border-border p-3">
                  <div>
                    <div className="text-sm font-medium">Status</div>
                    <div className="text-xs text-muted-foreground">
                      {company?.stripe_connect_status === "active"
                        ? "Connected and ready to accept payments"
                        : company?.stripe_connect_status === "pending"
                        ? "Onboarding in progress — finish on Stripe to activate"
                        : "Not connected"}
                    </div>
                  </div>
                  <Badge
                    variant={
                      company?.stripe_connect_status === "active"
                        ? "default"
                        : company?.stripe_connect_status === "pending"
                        ? "secondary"
                        : "outline"
                    }
                    className="capitalize"
                  >
                    {company?.stripe_connect_status || "not_connected"}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button onClick={handleConnectStripe} disabled={connecting}>
                    {connecting ? (
                      <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                    ) : (
                      <ExternalLink className="w-4 h-4 mr-1" />
                    )}
                    {company?.stripe_connect_status === "active"
                      ? "Manage Stripe account"
                      : company?.stripe_connect_status === "pending"
                      ? "Continue onboarding"
                      : "Connect Stripe"}
                  </Button>
                  {company?.stripe_account_id && (
                    <Button variant="outline" onClick={() => handleRefreshStripeStatus()} disabled={refreshing}>
                      {refreshing && <Loader2 className="w-4 h-4 mr-1 animate-spin" />}
                      Refresh status
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Smart booking suggestion</CardTitle>
                <CardDescription>
                  When materials on a quote exceed this amount, we'll suggest taking a
                  booking payment.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Label htmlFor="materialsThreshold">Suggest booking payment when materials exceed (£)</Label>
                <Input
                  id="materialsThreshold"
                  type="number"
                  min="0"
                  step="50"
                  value={materialsThreshold}
                  onChange={(e) => setMaterialsThreshold(e.target.value)}
                  className="max-w-[200px] mt-2"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Landmark className="w-5 h-5" />
                  Bank transfer fallback
                </CardTitle>
                <CardDescription>
                  Shown to customers when Stripe is not connected and they accept a
                  quote with a booking payment.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="sortCode">Sort code</Label>
                    <Input
                      id="sortCode"
                      placeholder="00-00-00"
                      value={bankSortCode}
                      onChange={(e) => setBankSortCode(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="accountNumber">Account number</Label>
                    <Input
                      id="accountNumber"
                      placeholder="12345678"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>


          <TabsContent value="billing" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{PLAN.name}</CardTitle>
                <CardDescription>
                  £{PLAN.priceMonthly} a month or £{PLAN.priceYearly} a year. {VAT_LINE}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Link to="/billing" className="font-medium text-foreground underline underline-offset-4">
                  See your plan and billing
                </Link>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Account Tab */}
          <TabsContent value="account" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Account</CardTitle>
                <CardDescription>Manage your account settings</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Button variant="outline" onClick={handleSignOut} className="w-full sm:w-auto">
                  <LogOut className="w-4 h-4 mr-2" />
                  Sign Out
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Your records</CardTitle>
                <CardDescription>Download a copy to open in Excel or any spreadsheet.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {([["quotes", "Quotes and invoices"], ["customers", "Customers"]] as const).map(([what, label]) => (
                  <Button key={what} variant="outline" onClick={() => download(what)} disabled={downloading !== null}>
                    {downloading === what ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="w-4 h-4 mr-2" aria-hidden="true" />
                    )}
                    {label}
                  </Button>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Close your account</CardTitle>
                <CardDescription>
                  Cancels your plan and deletes your business, customers, quotes, jobs and invoices for good.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  variant="outline"
                  onClick={() => setCloseOpen(true)}
                  className="w-full sm:w-auto border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
                >
                  Close my account
                </Button>
              </CardContent>
            </Card>
            {company && (
              <CloseAccountDialog open={closeOpen} onOpenChange={setCloseOpen} businessName={company.business_name} onClosed={handleClosed}>
                <p>
                  Your plan stops straight away, with no refund for unused time. Your customers, quotes, jobs, invoices and sign-in
                  are deleted, and links you've sent to customers stop working.
                </p>
                <p>
                  <strong>Keep your invoices first.</strong> You need them for your tax records. Download your records, and the PDF
                  of each invoice you've sent.
                </p>
                {company.stripe_account_id && <p>Your own Stripe account isn't touched.</p>}
              </CloseAccountDialog>
            )}
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
