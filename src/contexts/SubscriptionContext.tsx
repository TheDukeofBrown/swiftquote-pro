import { createContext, useContext, ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCompany } from "./CompanyContext";
import type { SubscriptionPlan, SubscriptionStatus } from "@/config/plans";

export type AccessReason =
  | "free_access"
  | "active"
  | "trial"
  | "payment_failed"
  | "cancelled_paid_up"
  | "payment_overdue"
  | "cancelled"
  | "trial_ended"
  | "expired"
  | "no_subscription";

/** What the database's one access rule says about this company. */
export interface CompanyAccess {
  full_access: boolean;
  reason: AccessReason;
  access_until: string | null;
  days_left: number | null;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  billing_interval: "month" | "year" | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  has_subscription: boolean;
  free_access: boolean;
  free_access_until: string | null;
}

interface SubscriptionContextType {
  access: CompanyAccess | null;
  loading: boolean;
  /** True only once we know the account is read-only. */
  isReadOnly: boolean;
  /** Full access, or not known yet. The server has the final say. */
  isActive: boolean;
  isTrialing: boolean;
  trialDaysRemaining: number;
  hasStripeSubscription: boolean;
  refetch: () => Promise<unknown>;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

export function SubscriptionProvider({ children }: { children: ReactNode }) {
  const { company } = useCompany();

  const query = useQuery({
    queryKey: ["company-access", company?.id ?? null],
    enabled: !!company,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_company_access");
      if (error) throw error;
      return (data as unknown as CompanyAccess | null) ?? null;
    },
  });

  const access = company ? query.data ?? null : null;
  const isReadOnly = !!access && access.full_access === false;
  const isTrialing = access?.reason === "trial";

  return (
    <SubscriptionContext.Provider
      value={{
        access,
        loading: !!company && query.isLoading,
        isReadOnly,
        isActive: !isReadOnly,
        isTrialing,
        trialDaysRemaining: isTrialing ? access?.days_left ?? 0 : 0,
        hasStripeSubscription: !!access?.has_subscription,
        refetch: () => query.refetch(),
      }}
    >
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  const context = useContext(SubscriptionContext);
  if (context === undefined) {
    throw new Error("useSubscription must be used within a SubscriptionProvider");
  }
  return context;
}
