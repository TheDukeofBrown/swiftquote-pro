import { Check, Building2 } from "lucide-react";

const points = [
  {
    title: "Clear line items and totals",
    body: "Each line, the subtotal and the total, so your customer can see what they're paying for.",
  },
  {
    title: "Your name on it, not ours",
    body: "Your business name, logo and contact details. Replies to the email come to you.",
  },
  {
    title: "Accept or decline online",
    body: "Your customer answers from the link. You get an email when they do.",
  },
  {
    title: "VAT worked out for you",
    body: "If you're VAT registered, it's added at your rate and shown on the quote.",
  },
];

export default function QuotePDFPreview() {
  return (
    <section className="py-16 bg-card border-y border-border">
      <div className="container">
        <div className="max-w-2xl mx-auto text-center mb-12">
          <h2 className="headline text-2xl md:text-3xl mb-4">What your customer gets</h2>
          <p className="text-muted-foreground">
            A plain, professional quote in your business's name.
          </p>
        </div>

        <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-10 items-center">
          {/* The customer's document is plain: no yellow, no stripes */}
          <div className="light customer-plain" aria-hidden="true">
            <div className="bg-card text-foreground rounded-lg shadow-2xl overflow-hidden border border-border">
              <div className="bg-brand-ink text-white h-16 px-5 flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 bg-white/15 rounded-md flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold truncate">Your Business Name</p>
                    <p className="text-white/75 text-xs truncate">Your phone • your email</p>
                  </div>
                </div>
                <p className="text-white/85 text-xs font-medium">QUOTE</p>
              </div>

              <div className="p-5 space-y-4">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">Quote for</p>
                  <p className="font-semibold">Example customer</p>
                  <p className="text-muted-foreground text-sm">12 Oak Lane, Bristol</p>
                </div>

                <div className="border border-border rounded-md overflow-hidden">
                  <div className="bg-muted px-4 py-2 grid grid-cols-4 text-[10px] text-muted-foreground uppercase tracking-wider font-semibold">
                    <span className="col-span-2">Description</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Amount</span>
                  </div>
                  {[
                    ["Bathroom installation", "1", "£1,200"],
                    ["Radiator installation", "2", "£360"],
                    ["Materials allowance", "1", "£450"],
                  ].map(([name, qty, amount]) => (
                    <div key={name} className="px-4 py-2.5 grid grid-cols-4 text-sm border-t border-border">
                      <span className="col-span-2">{name}</span>
                      <span className="text-right text-muted-foreground">{qty}</span>
                      <span className="text-right font-medium tabular-nums">{amount}</span>
                    </div>
                  ))}
                </div>

                <div className="flex justify-end">
                  <div className="w-48 space-y-1 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="tabular-nums">£2,010.00</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">VAT (20%)</span>
                      <span className="tabular-nums">£402.00</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-border font-bold">
                      <span>Total</span>
                      <span className="tabular-nums">£2,412.00</span>
                    </div>
                  </div>
                </div>

                <div className="bg-success text-success-foreground text-center py-3 rounded-md font-semibold text-sm flex items-center justify-center gap-2">
                  <Check className="w-4 h-4" />
                  Accept quote
                </div>
              </div>

              <div className="px-5 py-3 bg-muted border-t border-border">
                <p className="text-[10px] text-muted-foreground text-center">Sent with QuoteProper</p>
              </div>
            </div>
          </div>

          <ul className="space-y-6">
            {points.map((point) => (
              <li key={point.title} className="flex gap-4">
                <span className="w-8 h-8 rounded-md bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  <Check className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-semibold mb-1">{point.title}</h3>
                  <p className="text-sm text-muted-foreground">{point.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
