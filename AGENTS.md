# Project rules

- Signed-in working screens are child routes of the one `AppLayout` layout route in `src/App.tsx` (side menu on desktop, bottom bar on phones). Why: one shared menu; pages keep only their own title/action bar. Admin pages keep `AdminLayout`.
- Theme: `:root`/`.light` is the light working theme, `.dark` wraps public pages, sign-in and menus, `.customer-plain` wraps anything the tradesperson's customer sees. Why: one token set, three surfaces, no per-page colours.
- Coloured text goes through `text-primary` / `text-success` / `text-destructive` / `text-warning`, which map to separate `--*-text` tokens in `tailwind.config.ts`. Why: fill colours (yellow, green, orange) fail AA as text on light.
- `applyBrandTheme` may only set `--brand-primary-hue` / `--brand-accent-hue`. Why: trade hues are for small trade icons, never primary controls.
- Edge functions that send email or build links read `FRONTEND_URL` / `FROM_EMAIL` through `supabase/functions/_shared/email.ts` and escape user text with its `escapeHtml`. Why: no fallback addresses in code, no unescaped text in email HTML.
- Customer links are quote tokens, created only in edge functions (`send-quote`, `quote-share-link`) after an ownership check; the browser gets them through `src/lib/quoteDelivery.ts`. Why: quote ids are not links, and only the server may mark a quote sent.
- Browser calls to edge functions use `fetch` with `Authorization`, `apikey` and `Content-Type` only (see `src/lib/quoteDelivery.ts`). Why: the functions' CORS allow-list rejects the extra headers `supabase.functions.invoke` adds.
