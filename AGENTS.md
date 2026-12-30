# Project rules

- Signed-in working screens are child routes of the one `AppLayout` layout route in `src/App.tsx` (side menu on desktop, bottom bar on phones). Why: one shared menu; pages keep only their own title/action bar. Admin pages keep `AdminLayout`.
- Theme: `:root`/`.light` is the light working theme, `.dark` wraps public pages, sign-in and menus, `.customer-plain` wraps anything the tradesperson's customer sees. Why: one token set, three surfaces, no per-page colours.
- Coloured text goes through `text-primary` / `text-success` / `text-destructive` / `text-warning`, which map to separate `--*-text` tokens in `tailwind.config.ts`. Why: fill colours (yellow, green, orange) fail AA as text on light.
- `applyBrandTheme` may only set `--brand-primary-hue` / `--brand-accent-hue`. Why: trade hues are for small trade icons, never primary controls.
- Edge functions that send email or build links read `FRONTEND_URL` / `FROM_EMAIL` through `supabase/functions/_shared/email.ts` and escape user text with its `escapeHtml`. Why: no fallback addresses in code, no unescaped text in email HTML.
- Customer links are quote tokens, created only in edge functions (`send-quote`, `quote-share-link`) after an ownership check; the browser gets them through `src/lib/quoteDelivery.ts`. `quote-public` accepts a token only and refuses drafts. Why: quote ids are not links, and only the server may mark a quote sent.
- Public marketing pages (homepage, trade pages) are wrapped in `.public-page` and styled by the scoped block at the end of `src/index.css`, shared pieces in `src/components/landing/PublicChrome.tsx`. Why: they follow the owner's supplied design to the pixel, without leaking its class names into working screens.
- Quote PDFs are built only by `supabase/functions/_shared/quote-pdf.ts`. Why: emailed and downloaded PDFs must not drift apart.
- Every new database function revokes EXECUTE from `PUBLIC` and `anon` in its migration and grants it only to the roles that call it; policies that call a function are `TO authenticated`. Why: signed-out visitors may run no function.
- `subscriptions` and `usage_records` are written only by the service role and security-definer functions. Why: users must not be able to change their own plan or usage.
- Every Stripe client comes from `getStripe()` in `supabase/functions/_shared/stripe.ts`, which reads `QUOTEPROPER_STRIPE_KEY` only (never `STRIPE_SECRET_KEY`, never the Stripe connector). Why: one sandbox-only check covers every function, and the Lovable-managed key belongs to another account.
- Browser calls to edge functions use `fetch` with `Authorization`, `apikey` and `Content-Type` only (see `src/lib/quoteDelivery.ts`). Why: the functions' CORS allow-list rejects the extra headers `supabase.functions.invoke` adds.
