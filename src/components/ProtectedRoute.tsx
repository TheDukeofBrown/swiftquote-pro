import { ReactNode, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useCompany } from "@/contexts/CompanyContext";
import { Button } from "@/components/ui/button";
import BrandLogo from "@/components/BrandLogo";
import { AlertTriangle, Loader2 } from "lucide-react";

interface ProtectedRouteProps {
  children: ReactNode;
  requireCompany?: boolean;
}

export default function ProtectedRoute({ children, requireCompany = false }: ProtectedRouteProps) {
  const { user, loading: authLoading, signOut } = useAuth();
  const { company, loading: companyLoading, error: companyError, refetch } = useCompany();
  const [retrying, setRetrying] = useState(false);

  if (authLoading || (user && companyLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // The lookup failed: say so. Never fall through to onboarding.
  if (companyError) {
    const retry = async () => {
      setRetrying(true);
      try {
        await refetch();
      } finally {
        setRetrying(false);
      }
    };
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="w-full max-w-sm bg-card border border-border rounded-lg p-6 text-center space-y-4">
          <BrandLogo size="sm" className="justify-center" />
          <AlertTriangle className="w-8 h-8 mx-auto text-destructive" aria-hidden="true" />
          <h1 className="text-lg font-semibold">We couldn't load your account.</h1>
          <Button className="w-full" onClick={retry} disabled={retrying}>
            {retrying && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Try again
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => signOut()}>
            Sign out
          </Button>
        </div>
      </div>
    );
  }

  if (requireCompany && !company) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
}
