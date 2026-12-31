# Roadmap — Prompt 3 (sign-up, one price, Stripe)

Done: one plan, 14-day trial, access rule and banner, sign-up and password reset, homepage pricing, billing page, signed webhooks, checkout and portal, booking checkout taken from the saved quote, reuse/replace of an open booking checkout, Stripe on QUOTEPROPER_STRIPE_KEY, product and both prices created in the sandbox, both webhook secrets saved, subscription tests passed (4242 monthly and yearly, declined card, failed renewal, cancellation, repeated webhook).

Done 30 Dec (later): Settings and admin resend calls moved to callFunction, Stripe status refreshed on return from onboarding, admin resend proved on the server and working for another firm's quote, "Start from my notes", billing wording, full test run with temporary firm "QPTEST Flow Firm".

Done 31 Dec: Jobs, Diary, Money and invoices, built outside Lovable and pushed through GitHub. Database changes are in db/pending/jobs_invoices_money.sql; its tests are in db/tests (run on a throwaway copy only).

Open
- [ ] Booking payment through Stripe not tested: Stripe's sandbox onboarding shows a picture puzzle only a person can pass. Needs Wayne: sign up with a second email (not Brown Builders), finish Connect Stripe with Stripe's test details, then say which email. Then test: paid and recorded once, opening checkout twice, changed amount from the browser makes no difference.
- [ ] Confirmation and password-reset emails not checked in an inbox (new password and sign-in with it were checked).
- [ ] Customer quote page: white text on the trade-colour header and button is 2.9:1 contrast (below AA). Design left alone; Wayne decides.
- [ ] Test rows that can't be deleted (quote history is permanent): firms "QPTEST New Firm" (QPT-0001) and "QPTEST Flow Firm" (QPT-0001 to 0003, pending sandbox Stripe account), and Brown Builders quotes BRO-0006, 0007, 0008, 0012, 0013, 0014.
- [ ] Prompt 2 and Prompt 4 not started. Not published, by Wayne's instruction.
