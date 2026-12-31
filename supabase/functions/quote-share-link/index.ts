// Gives the signed-in owner of a quote its customer link.
// Tokens are only ever created here or in send-quote, after an ownership check.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://esm.sh/zod@3.23.8";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BodySchema = z.object({
  quoteId: z.string().uuid(),
  // false: only look up an existing link. true: make one if needed (marks a draft as sent).
  create: z.boolean().optional().default(false),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: { user }, error: userError } = await userClient.auth.getUser();
    if (userError || !user) return json({ error: "Unauthorized" }, 401);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { quoteId, create } = parsed.data;

    // Ownership: the quote must belong to a company this user owns.
    const { data: quote } = await admin
      .from("quotes")
      .select("id, status, company_id")
      .eq("id", quoteId)
      .maybeSingle();
    if (!quote) return json({ error: "Quote not found" }, 404);

    const { data: company } = await admin
      .from("companies")
      .select("id")
      .eq("id", quote.company_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!company) return json({ error: "Quote not found" }, 404);

    // Newest link that is neither expired nor revoked.
    const { data: existing } = await admin
      .from("quote_tokens")
      .select("token, expires_at")
      .eq("quote_id", quoteId)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let token: string | null = existing?.token ?? null;
    let expiresAt: string | null = existing?.expires_at ?? null;
    let status: string = quote.status;

    if (!create) return json({ token, expires_at: expiresAt, status });

    const { data: flags } = await admin
      .from("company_flags")
      .select("is_locked")
      .eq("company_id", company.id)
      .maybeSingle();
    if (flags?.is_locked === true) {
      return json({ error: "Account locked – contact support", code: "COMPANY_LOCKED" }, 403);
    }

    // Read-only accounts (trial over, not subscribed) can't share.
    const { data: access, error: accessError } = await admin.rpc("company_access", {
      _company_id: company.id,
    });
    if (accessError) {
      console.error("Access check failed:", accessError);
      return json({ error: "Couldn't check your plan. Try again." }, 500);
    }
    if (access?.full_access !== true) {
      return json({ error: "Your account is read-only. Subscribe to share quotes.", code: "READ_ONLY" }, 403);
    }

    // Lines suggested from notes with no price yet: a draft can't go out.
    if (quote.status === "draft") {
      const { data: unpriced, error: unpricedError } = await admin
        .from("quote_items")
        .select("id")
        .eq("quote_id", quoteId)
        .eq("needs_price", true)
        .limit(1);
      if (unpricedError) {
        console.error("Line check failed:", unpricedError);
        return json({ error: "Couldn't check the quote's lines. Try again." }, 500);
      }
      if (unpriced && unpriced.length > 0) {
        return json({ error: "Add a price to every line before sharing.", code: "NEEDS_PRICE" }, 400);
      }
    }

    if (!token) {
      const { data: created, error: tokenError } = await admin
        .from("quote_tokens")
        .insert({ quote_id: quoteId })
        .select("token, expires_at")
        .single();
      if (tokenError || !created) {
        console.error("Token creation failed:", tokenError);
        return json({ error: "Couldn't create the share link. Try again." }, 500);
      }
      token = created.token;
      expiresAt = created.expires_at;
    }

    // A draft can't be opened by a customer, so sharing its link sends it.
    if (quote.status === "draft") {
      const { data: updated, error: updateError } = await admin
        .from("quotes")
        .update({ status: "sent", sent_at: new Date().toISOString() })
        .eq("id", quoteId)
        .eq("status", "draft")
        .select("id");
      if (updateError) {
        console.error("Status update failed:", updateError);
        return json({ error: "Couldn't mark the quote as sent. Try again." }, 500);
      }
      status = "sent";
      if (updated && updated.length > 0) {
        await admin.from("quote_events").insert({
          company_id: company.id,
          quote_id: quoteId,
          event_type: "status_changed",
          payload: { from: "draft", to: "sent", via: "share_link" },
        });
        await userClient.rpc("increment_usage", {
          p_company_id: company.id,
          p_metric: "quotes_sent",
        });
      }
    }

    return json({ token, expires_at: expiresAt, status });
  } catch (error) {
    console.error("quote-share-link error:", error);
    return json({ error: "Internal server error" }, 500);
  }
});
