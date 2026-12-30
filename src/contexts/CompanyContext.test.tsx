import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, act, waitFor, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { useState, type ReactNode } from "react";

const h = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const authState: { user: { id: string } | null; loading: boolean } = {
    user: null,
    loading: true,
  };
  const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }));
  const records: string[] = [];
  return { maybeSingle, authState, from, records };
});

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: h.from } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => h.authState }));

import { CompanyProvider, useCompany } from "@/contexts/CompanyContext";
import ProtectedRoute from "@/components/ProtectedRoute";

let setUser: (u: { id: string } | null) => void;

// Holds the auth state above the provider so the provider sees the new user
// on the same render it is set.
function AuthHarness({ children }: { children: ReactNode }) {
  const [u, setU] = useState<{ id: string } | null>(null);
  setUser = setU;
  h.authState.user = u;
  return <CompanyProvider>{children}</CompanyProvider>;
}

// Records what the context reports on every render, including the render that
// happens before effects run — that is the render a route guard acts on.
function Consumer() {
  const { loading, company } = useCompany();
  h.records.push(
    `${h.authState.user ? "user" : "anon"}:${loading ? "loading" : "ready"}:${company ? "company" : "none"}`
  );
  return <div data-testid="out">{h.records[h.records.length - 1]}</div>;
}

const companyRow = { business_name: "Brown Builders" } as any;

describe("CompanyContext", () => {
  beforeEach(() => {
    h.maybeSingle.mockReset();
    h.records.length = 0;
    h.authState.user = null;
    h.authState.loading = true;
  });

  it("never reports ready on the first render that has a signed-in user", async () => {
    let resolveLookup: (v: { data: unknown }) => void;
    h.maybeSingle.mockImplementation(
      () => new Promise((r) => { resolveLookup = r; })
    );

    render(
      <AuthHarness>
        <Consumer />
      </AuthHarness>
    );

    await act(async () => {
      setUser({ id: "u1" });
    });

    const withUser = h.records.filter((r) => r.startsWith("user:"));
    expect(withUser.length).toBeGreaterThan(0);
    // A route guard reading the context on this render must not redirect to
    // onboarding while the company lookup is still in flight.
    expect(withUser[0]).toBe("user:loading:none");

    await act(async () => {
      resolveLookup!({ data: companyRow });
    });

    await waitFor(() => {
      expect(h.records[h.records.length - 1]).toBe("user:ready:company");
    });
  });

  it("reports not loading when nobody is signed in", () => {
    h.maybeSingle.mockResolvedValue({ data: null });
    render(
      <AuthHarness>
        <Consumer />
      </AuthHarness>
    );
    expect(h.records[h.records.length - 1]).toBe("anon:ready:none");
  });

  it("shows the couldn't-load message, never onboarding, when the lookup fails", async () => {
    h.maybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } });
    h.authState.loading = false;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AuthHarness>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute requireCompany>
                  <div>DASHBOARD</div>
                </ProtectedRoute>
              }
            />
            <Route path="/onboarding" element={<div>ONBOARDING</div>} />
          </Routes>
        </AuthHarness>
      </MemoryRouter>
    );

    await act(async () => {
      setUser({ id: "u1" });
    });

    expect(await screen.findByText("We couldn't load your account.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.queryByText("ONBOARDING")).not.toBeInTheDocument();
    expect(screen.queryByText("DASHBOARD")).not.toBeInTheDocument();
  });

  it("still sends a user with no company to onboarding when the lookup succeeds", async () => {
    h.maybeSingle.mockResolvedValue({ data: null, error: null });
    h.authState.loading = false;

    render(
      <MemoryRouter initialEntries={["/dashboard"]}>
        <AuthHarness>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute requireCompany>
                  <div>DASHBOARD</div>
                </ProtectedRoute>
              }
            />
            <Route path="/onboarding" element={<div>ONBOARDING</div>} />
          </Routes>
        </AuthHarness>
      </MemoryRouter>
    );

    await act(async () => {
      setUser({ id: "u1" });
    });

    expect(await screen.findByText("ONBOARDING")).toBeInTheDocument();
  });
});
