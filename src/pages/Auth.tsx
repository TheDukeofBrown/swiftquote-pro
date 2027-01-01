import { useState, type FormEvent, type ReactNode } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { CONFIRM_REDIRECT_URL, useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { platformBrand } from "@/config/brands";
import { TERMS_VERSION } from "@/config/legal";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import BrandLogo from "@/components/BrandLogo";
import { Loader2, MailCheck } from "lucide-react";
import { z } from "zod";

export const MIN_PASSWORD_LENGTH = 8;
const emailSchema = z.string().trim().email("Enter a valid email address");
/** New passwords only. Exported for the test. */
export const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters for your password`);

type View = "tabs" | "check-email" | "forgot" | "reset-sent";

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="dark min-h-screen flex flex-col bg-background text-foreground">
      <header>
        <div className="mx-auto flex h-[76px] max-w-[1240px] items-center px-[clamp(20px,5vw,72px)]">
          <Link to="/" className="rounded-sm">
            <BrandLogo size="lg" tone="dark" />
          </Link>
        </div>
        <div className="hazard-stripe thin" aria-hidden="true" />
      </header>
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md animate-fade-in">{children}</div>
      </div>
    </div>
  );
}

export { Shell as AuthShell };

export default function Auth() {
  const navigate = useNavigate();
  const { signIn, signUp } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") === "signup" ? "signup" : "signin";
  const [view, setView] = useState<View>("tabs");
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);

  const fail = (description: string) => toast({ title: "That didn't work", description, variant: "destructive" });

  const setTab = (value: string) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === "signup") next.set("tab", "signup");
        else next.delete("tab");
        return next;
      },
      { replace: true }
    );

  const handleSignIn = async (e: FormEvent) => {
    e.preventDefault();
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) return fail(parsedEmail.error.errors[0].message);
    if (!password) return fail("Enter your password");
    setLoading(true);
    try {
      const { error } = await signIn(parsedEmail.data, password);
      if (error) {
        if (/not confirmed/i.test(error.message)) {
          setView("check-email");
          return;
        }
        return fail(/invalid login/i.test(error.message) ? "That email or password isn't right." : error.message);
      }
      // No company yet: /jobs sends them on to onboarding.
      navigate("/jobs", { replace: true });
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e: FormEvent) => {
    e.preventDefault();
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) return fail(parsedEmail.error.errors[0].message);
    const parsedPassword = newPasswordSchema.safeParse(password);
    if (!parsedPassword.success) return fail(parsedPassword.error.errors[0].message);
    if (TERMS_VERSION && !agreed) return fail("Tick the box to agree to the terms and privacy policy.");
    setLoading(true);
    try {
      const { error, needsConfirmation } = await signUp(parsedEmail.data, password);
      if (error) {
        return fail(
          /already registered/i.test(error.message)
            ? "This email already has an account. Sign in instead."
            : error.message
        );
      }
      if (needsConfirmation) {
        setPassword("");
        setView("check-email");
      } else {
        navigate("/onboarding", { replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setLoading(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
        options: { emailRedirectTo: CONFIRM_REDIRECT_URL },
      });
      if (error) return fail(error.message);
      toast({ title: "Sent again", description: `Look for an email to ${email.trim()}.` });
    } finally {
      setLoading(false);
    }
  };

  const sendReset = async (e: FormEvent) => {
    e.preventDefault();
    const parsedEmail = emailSchema.safeParse(email);
    if (!parsedEmail.success) return fail(parsedEmail.error.errors[0].message);
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(parsedEmail.data, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) return fail(error.message);
      setView("reset-sent");
    } finally {
      setLoading(false);
    }
  };

  const backToSignIn = (
    <Button
      variant="ghost"
      className="w-full"
      onClick={() => {
        setView("tabs");
        setTab("signin");
      }}
    >
      Back to sign in
    </Button>
  );

  if (view === "check-email") {
    return (
      <Shell>
        <Card>
          <CardHeader className="space-y-3 text-center">
            <MailCheck className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
            <CardTitle className="text-2xl">Check your email to confirm your account</CardTitle>
            <CardDescription>
              We've sent a link to <strong className="text-foreground">{email.trim()}</strong>. Open it to finish setting
              up.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button className="w-full" onClick={resend} disabled={loading}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Send it again
            </Button>
            {backToSignIn}
          </CardContent>
        </Card>
      </Shell>
    );
  }

  if (view === "forgot" || view === "reset-sent") {
    return (
      <Shell>
        <Card>
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl">Forgotten password?</CardTitle>
            <CardDescription>
              {view === "reset-sent"
                ? `If ${email.trim()} has an account, we've sent it a link to set a new password.`
                : "Enter your email and we'll send you a link to set a new one."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {view === "forgot" && (
              <form onSubmit={sendReset} className="space-y-4 pb-2">
                <div className="space-y-2">
                  <Label htmlFor="reset-email">Email</Label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Send reset link
                </Button>
              </form>
            )}
            {backToSignIn}
          </CardContent>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <p className="mb-6 text-center text-muted-foreground">{platformBrand.tagline}</p>

      <Card>
        <CardHeader className="space-y-1">
          <CardTitle className="headline text-3xl text-center">Welcome to {platformBrand.name}</CardTitle>
          <CardDescription className="text-center">
            Sign in, or create your {platformBrand.name} account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={setTab} className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="signin">Sign In</TabsTrigger>
              <TabsTrigger value="signup">Sign Up</TabsTrigger>
            </TabsList>

            <TabsContent value="signin">
              <form onSubmit={handleSignIn} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signin-email">Email</Label>
                  <Input
                    id="signin-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signin-password">Password</Label>
                  <Input
                    id="signin-password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    "Sign In"
                  )}
                </Button>
                <button
                  type="button"
                  onClick={() => setView("forgot")}
                  className="block w-full text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  Forgotten password?
                </button>
              </form>
            </TabsContent>

            <TabsContent value="signup">
              <form onSubmit={handleSignUp} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signup-email">Email</Label>
                  <Input
                    id="signup-email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="signup-password">Password</Label>
                  <Input
                    id="signup-password"
                    type="password"
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    aria-describedby="signup-password-hint"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <p id="signup-password-hint" className="text-xs text-muted-foreground">
                    At least {MIN_PASSWORD_LENGTH} characters.
                  </p>
                </div>
                {TERMS_VERSION && (
                  <div className="flex items-start gap-3">
                    <Checkbox
                      id="signup-agree"
                      className="mt-0.5"
                      checked={agreed}
                      onCheckedChange={(value) => setAgreed(value === true)}
                    />
                    <Label htmlFor="signup-agree" className="text-sm font-normal leading-snug">
                      I agree to the{" "}
                      <a href="/terms" target="_blank" rel="noopener" className="underline underline-offset-4">terms of service</a>{" "}
                      and{" "}
                      <a href="/privacy" target="_blank" rel="noopener" className="underline underline-offset-4">privacy policy</a>
                    </Label>
                  </div>
                )}
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating account...
                    </>
                  ) : (
                    "Create Account"
                  )}
                </Button>
                <p className="text-center text-xs text-muted-foreground">14 days free. No card needed.</p>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </Shell>
  );
}
