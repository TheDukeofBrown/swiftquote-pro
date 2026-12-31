import { useEffect } from "react";
import { matchPath, useLocation } from "react-router-dom";

const SITE_URL = "https://quoteproper.co.uk";

const publicPages: Record<string, { title: string; description: string; url: string }> = {
  "/": {
    title: "QuoteProper — Quote it. Send it. Done proper.",
    description:
      "QuoteProper is quoting for UK trades. Build a quote from your saved prices, email it with a PDF, and let your customer accept online.",
    url: `${SITE_URL}/`,
  },
  "/plumbers": {
    title: "Plumbing quotes, done proper. — QuoteProper",
    description:
      "Build a plumbing quote from your own prices, email it with a PDF, and let your customer accept online. It works on your phone, so you can do it on site.",
    url: `${SITE_URL}/plumbers`,
  },
  "/electricians": {
    title: "Electrical quotes, done proper. — QuoteProper",
    description:
      "Build an electrical quote from your own prices, email it with a PDF, and let your customer accept online. It works on your phone, so you can do it on site.",
    url: `${SITE_URL}/electricians`,
  },
};

const pageTitles: [string, string][] = [
  ["/auth", "Sign in — QuoteProper"],
  ["/reset-password", "Set a new password — QuoteProper"],
  ["/onboarding", "Set up your business — QuoteProper"],
  ["/dashboard", "Jobs — QuoteProper"],
  ["/jobs", "Jobs — QuoteProper"],
  ["/diary", "Diary — QuoteProper"],
  ["/money", "Money — QuoteProper"],
  ["/more", "More — QuoteProper"],
  ["/invoices/:id", "Invoice — QuoteProper"],
  ["/quotes", "Quotes — QuoteProper"],
  ["/quotes/new", "New quote — QuoteProper"],
  ["/quotes/:id/sent", "Quote sent — QuoteProper"],
  ["/quotes/:id/edit", "Edit quote — QuoteProper"],
  ["/quotes/:id", "Quote details — QuoteProper"],
  ["/customers", "Customers — QuoteProper"],
  ["/price-list", "Price list — QuoteProper"],
  ["/settings", "Settings — QuoteProper"],
  ["/billing", "Billing — QuoteProper"],
  ["/q/:quoteId", "Customer quote — QuoteProper"],
  ["/admin", "Admin overview — QuoteProper"],
  ["/admin/companies", "Companies — QuoteProper admin"],
  ["/admin/companies/:id", "Company details — QuoteProper admin"],
  ["/admin/users", "Users — QuoteProper admin"],
  ["/admin/quotes", "Quotes — QuoteProper admin"],
  ["/admin/quotes/:id", "Quote details — QuoteProper admin"],
  ["/admin/events", "Events — QuoteProper admin"],
  ["/admin/audit", "Audit — QuoteProper admin"],
  ["/admin/security", "Security — QuoteProper admin"],
];

function setMeta(attribute: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.content = content;
}

function removeMeta(attribute: "name" | "property", key: string) {
  document.head.querySelector(`meta[${attribute}="${key}"]`)?.remove();
}

function setCanonical(url: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  link.href = url;
}

export default function RouteMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const publicPage = publicPages[pathname];
    const pageTitle = pageTitles.find(([pattern]) =>
      matchPath({ path: pattern, end: true }, pathname)
    )?.[1];

    document.title = publicPage?.title ?? pageTitle ?? "Page not found — QuoteProper";

    if (publicPage) {
      setMeta("name", "description", publicPage.description);
      setCanonical(publicPage.url);
      setMeta("property", "og:url", publicPage.url);
      removeMeta("name", "robots");
    } else {
      setMeta("name", "robots", "noindex");
      document.head.querySelector('link[rel="canonical"]')?.remove();
      removeMeta("property", "og:url");
    }
  }, [pathname]);

  return null;
}
