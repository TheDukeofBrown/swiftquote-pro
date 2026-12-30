# Roadmap — Prompt 3 (sign-up, one price, Stripe)

Done: one plan, 14-day trial, access rule and banner, sign-up and password reset, homepage pricing, billing page, signed webhooks, checkout and portal, booking checkout taken from the saved quote, reuse/replace of an open booking checkout, Stripe on QUOTEPROPER_STRIPE_KEY, product and both prices created in the sandbox.

Open
- [ ] STRIPE_WEBHOOK_SECRET not set; STRIPE_CONNECT_WEBHOOK_SECRET still holds the old account's value. Wayne adds both endpoints in the new sandbox and saves the secrets.
- [ ] After the secrets: pay with 4242 monthly and yearly, failed payment, cancellation, repeated webhook; check plan and renewal date on screen.
- [ ] After a sandbox connected account is active: open a booking checkout twice (same and changed amount), pay the first, check the webhook records it; different amount from the browser makes no difference.
- [ ] Confirmation email link (quoteproper.co.uk -> onboarding) not checked in an inbox; the domain is still setting up.
- [ ] Test rows that can't be deleted (quote history is permanent): firm "QPTEST New Firm" (QPT-0001), and Brown Builders quotes BRO-0006, 0007, 0008, 0012, 0013, 0014.
- [ ] Prompt 2 and Prompt 4 not started. Not published, by Wayne's instruction.
