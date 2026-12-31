import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { CompanyProvider } from "@/contexts/CompanyContext";
import { BrandProvider } from "@/contexts/BrandContext";
import { SubscriptionProvider } from "@/contexts/SubscriptionContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AppLayout from "@/components/AppLayout";
import AdminProtectedRoute from "@/components/AdminProtectedRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import ResetPassword from "./pages/ResetPassword";
import Onboarding from "./pages/Onboarding";
import Jobs from "./pages/Jobs";
import Diary from "./pages/Diary";
import Money from "./pages/Money";
import More from "./pages/More";
import Invoice from "./pages/Invoice";
import QuoteBuilder from "./pages/QuoteBuilder";
import QuotesList from "./pages/QuotesList";
import QuoteDetail from "./pages/QuoteDetail";
import QuoteSent from "./pages/QuoteSent";
import Settings from "./pages/Settings";
import Billing from "./pages/Billing";
import Customers from "./pages/Customers";
import PriceList from "./pages/PriceList";
import QuoteView from "./pages/QuoteView";
import PlumbersLanding from "./pages/PlumbersLanding";
import ElectriciansLanding from "./pages/ElectriciansLanding";
import NotFound from "./pages/NotFound";
import RouteMetadata from "@/components/RouteMetadata";

// Admin pages
import AdminOverview from "./pages/admin/AdminOverview";
import AdminCompanies from "./pages/admin/AdminCompanies";
import AdminCompanyDetail from "./pages/admin/AdminCompanyDetail";
import AdminUsers from "./pages/admin/AdminUsers";
import AdminQuotes from "./pages/admin/AdminQuotes";
import AdminQuoteDetail from "./pages/admin/AdminQuoteDetail";
import AdminEvents from "./pages/admin/AdminEvents";
import AdminAudit from "./pages/admin/AdminAudit";
import AdminSecurity from "./pages/admin/AdminSecurity";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <RouteMetadata />
        <AuthProvider>
          <CompanyProvider>
            <BrandProvider>
              <SubscriptionProvider>
                <Routes>
                  <Route path="/" element={<Index />} />
                  <Route path="/plumbers" element={<PlumbersLanding />} />
                  <Route path="/electricians" element={<ElectriciansLanding />} />
                  <Route path="/auth" element={<Auth />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                  <Route
                    path="/onboarding"
                    element={
                      <ProtectedRoute>
                        <Onboarding />
                      </ProtectedRoute>
                    }
                  />
                  {/* Signed-in working screens share one menu */}
                  <Route
                    element={
                      <ProtectedRoute requireCompany>
                        <AppLayout />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/jobs" element={<Jobs />} />
                    <Route path="/diary" element={<Diary />} />
                    <Route path="/money" element={<Money />} />
                    <Route path="/more" element={<More />} />
                    <Route path="/invoices/:id" element={<Invoice />} />
                    {/* The old first screen: saved links still work */}
                    <Route path="/dashboard" element={<Navigate to="/jobs" replace />} />
                    <Route path="/quotes" element={<QuotesList />} />
                    <Route path="/quotes/new" element={<QuoteBuilder />} />
                    <Route path="/quotes/:id" element={<QuoteDetail />} />
                    <Route path="/quotes/:id/sent" element={<QuoteSent />} />
                    <Route path="/quotes/:id/edit" element={<QuoteBuilder />} />
                    <Route path="/customers" element={<Customers />} />
                    <Route path="/price-list" element={<PriceList />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/billing" element={<Billing />} />
                  </Route>
                  {/* Public quote view - no auth required */}
                  <Route path="/q/:quoteId" element={<QuoteView />} />
                  
                  {/* Admin routes */}
                  <Route
                    path="/admin"
                    element={
                      <AdminProtectedRoute>
                        <AdminOverview />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/companies"
                    element={
                      <AdminProtectedRoute>
                        <AdminCompanies />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/companies/:id"
                    element={
                      <AdminProtectedRoute>
                        <AdminCompanyDetail />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/users"
                    element={
                      <AdminProtectedRoute>
                        <AdminUsers />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/quotes"
                    element={
                      <AdminProtectedRoute>
                        <AdminQuotes />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/quotes/:id"
                    element={
                      <AdminProtectedRoute>
                        <AdminQuoteDetail />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/events"
                    element={
                      <AdminProtectedRoute>
                        <AdminEvents />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/audit"
                    element={
                      <AdminProtectedRoute>
                        <AdminAudit />
                      </AdminProtectedRoute>
                    }
                  />
                  <Route
                    path="/admin/security"
                    element={
                      <AdminProtectedRoute>
                        <AdminSecurity />
                      </AdminProtectedRoute>
                    }
                  />
                  
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </SubscriptionProvider>
            </BrandProvider>
          </CompanyProvider>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
