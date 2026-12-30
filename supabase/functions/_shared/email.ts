// Shared helpers for anything that sends email or builds links.

/** Escape text before it goes into email HTML. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Make a display name safe for a "Name <address>" From header. */
export function safeSenderName(value: unknown): string {
  const cleaned = String(value ?? "")
    .replace(/[\r\n"<>\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "QuoteProper";
}

export class MissingConfigError extends Error {
  constructor(public readonly missing: string[]) {
    super(
      `Email is not set up: ${missing.join(" and ")} ${missing.length > 1 ? "are" : "is"} missing from the project secrets.`
    );
    this.name = "MissingConfigError";
  }
}

/**
 * The public web address and the sender address come from secrets only.
 * There is deliberately no fallback address in the code.
 */
export function getEmailConfig(required: Array<"FRONTEND_URL" | "FROM_EMAIL"> = ["FRONTEND_URL", "FROM_EMAIL"]) {
  const frontendUrl = (Deno.env.get("FRONTEND_URL") || "").trim().replace(/\/+$/, "");
  const fromEmail = (Deno.env.get("FROM_EMAIL") || "").trim();
  const missing: string[] = [];
  if (required.includes("FRONTEND_URL") && !frontendUrl) missing.push("FRONTEND_URL");
  if (required.includes("FROM_EMAIL") && !fromEmail) missing.push("FROM_EMAIL");
  if (missing.length) throw new MissingConfigError(missing);
  return { frontendUrl, fromEmail };
}
