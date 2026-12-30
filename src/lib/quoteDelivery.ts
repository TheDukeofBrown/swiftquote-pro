import { supabase } from "@/integrations/supabase/client";

async function readFunctionError(error: unknown, fallback: string): Promise<string> {
  // supabase-js hides the function's own message behind a generic one;
  // the real body is on error.context.
  const context = (error as { context?: Response })?.context;
  if (context && typeof context.json === "function") {
    try {
      const body = await context.json();
      if (typeof body?.error === "string") return body.error;
    } catch {
      // fall through
    }
  }
  return fallback;
}

/** Email the quote to the customer. Only the server marks it as sent. */
export async function sendQuoteEmail(quoteId: string): Promise<void> {
  const { error } = await supabase.functions.invoke("send-quote", { body: { quoteId } });
  if (error) throw new Error(await readFunctionError(error, "The quote email didn't send."));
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
  const { data, error } = await supabase.functions.invoke("quote-share-link", {
    body: { quoteId, create },
  });
  if (error) throw new Error(await readFunctionError(error, "Couldn't get the share link."));
  return { token: data?.token ?? null, status: data?.status ?? "draft" };
}

export function customerLinkUrl(token: string): string {
  return `${window.location.origin}/q/${token}`;
}
