import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";
import type { Database } from "@/integrations/supabase/types";

type Company = Database["public"]["Tables"]["companies"]["Row"];

interface CompanyContextType {
  company: Company | null;
  loading: boolean;
  /** True when the lookup itself failed. Not the same as "has no company". */
  error: boolean;
  refetch: () => Promise<void>;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

export function CompanyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [company, setCompany] = useState<Company | null>(null);
  // The user id whose company lookup has settled. Until it matches the
  // current user, the lookup is still pending.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const fetchCompany = async () => {
    if (!user) {
      setCompany(null);
      setLoadedFor(null);
      setError(false);
      return;
    }

    let data: Company | null = null;
    let failed = false;
    try {
      const result = await supabase
        .from("companies")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      data = result.data ?? null;
      failed = !!result.error;
      if (result.error) console.error("Error fetching company:", result.error);
    } catch (err) {
      failed = true;
      console.error("Error fetching company:", err);
    }

    // A failed lookup must never look like "this user has no company",
    // or they'd be sent through onboarding again.
    if (failed) {
      setError(true);
    } else {
      setError(false);
      setCompany(data);
    }
    setLoadedFor(user.id);
  };

  useEffect(() => {
    fetchCompany();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // "Not yet loaded for this user" must count as loading, otherwise a
  // protected route can redirect to onboarding before the lookup settles.
  const loading = user ? loadedFor !== user.id : false;

  return (
    <CompanyContext.Provider value={{ company, loading, error: user ? error : false, refetch: fetchCompany }}>
      {children}
    </CompanyContext.Provider>
  );
}

export function useCompany() {
  const context = useContext(CompanyContext);
  if (context === undefined) {
    throw new Error("useCompany must be used within a CompanyProvider");
  }
  return context;
}
