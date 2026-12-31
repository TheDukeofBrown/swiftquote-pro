import { supabase } from "@/integrations/supabase/client";

// Calls one of our backend functions as the signed-in user, the same way the
// quote builder does, and surfaces the function's own error message.
export async function callFunction<T>(name: string, body: unknown, fallback: string): Promise<T> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("You're signed out. Sign in and try again.");

  let response: Response;
  try {
    response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(fallback);
  }

  const result = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof result?.error === "string" ? result.error : fallback);
  }
  return result as T;
}

/** Email the quote to the customer. Only the server marks it as sent. */
export async function sendQuoteEmail(quoteId: string): Promise<void> {
  await callFunction("send-quote", { quoteId }, "The quote email didn't send.");
}

export interface ShareLink {
  /** null when the quote has no usable link yet */
  token: string | null;
  status: string;
}

/**
 * Look up the quote's newest working customer link. With create: true the
 * server makes one if needed, which marks a draft as sent.
 */
export async function getShareLink(quoteId: string, create = false): Promise<ShareLink> {
  const data = await callFunction<{ token?: string | null; status?: string }>(
    "quote-share-link",
    { quoteId, create },
    "Couldn't get the share link."
  );
  return { token: data?.token ?? null, status: data?.status ?? "draft" };
}

export function customerLinkUrl(token: string): string {
  return `${window.location.origin}/q/${token}`;
}

/** Like callFunction, for a function that answers with a file. */
export async function fetchFile(name: string, body: unknown, fallback: string): Promise<Blob> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error("You're signed out. Sign in and try again.");
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${name}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new Error(fallback);
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(typeof result?.error === "string" ? result.error : fallback);
  }
  return response.blob();
}
