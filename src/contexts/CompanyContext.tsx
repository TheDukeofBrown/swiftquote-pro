import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";
import type { Database } from "@/integrations/supabase/types";

type Company = Database["public"]["Tables"]["companies"]["Row"];

interface CompanyContextType {
  company: Company | null;
  loading: boolean;
  refetch: () => Promise<void>;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

export function CompanyProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [company, setCompany] = useState<Company | null>(null);
  // The user id whose company lookup has settled. Until it matches the
  // current user, the lookup is still pending.
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const fetchCompany = async () => {
    if (!user) {
      setCompany(null);
      setLoadedFor(null);
      return;
    }

    const { data, error } = await supabase
      .from("companies")
      .select("*")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Error fetching company:", error);
    }
    setCompany(data ?? null);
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
    <CompanyContext.Provider value={{ company, loading, refetch: fetchCompany }}>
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
