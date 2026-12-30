import { FileText, Send, Plus } from "lucide-react";

/** An illustration of the quote builder on a phone. Example data only. */
export default function HeroMockup() {
  return (
    <div className="relative" aria-hidden="true">
      <div className="mx-auto w-[280px] md:w-[310px] h-[560px] md:h-[610px] bg-brand-panel border border-brand-line rounded-[2.5rem] p-3 shadow-2xl">
        {/* The working screen is the light theme */}
        <div className="light w-full h-full bg-background text-foreground rounded-[2rem] overflow-hidden">
          <div className="px-4 py-3 bg-brand-ink flex items-center justify-between">
            <div className="flex items-center gap-2 text-brand-paper">
              <FileText className="w-4 h-4" />
              <span className="font-semibold text-sm">New quote</span>
            </div>
            <span className="text-xs text-brand-paper/70">THO-0047</span>
          </div>

          <div className="p-4 space-y-4">
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground font-medium">Customer</p>
              <div className="bg-card rounded-md p-3 border border-border">
                <p className="text-sm font-medium">Example customer</p>
                <p className="text-xs text-muted-foreground">12 Oak Lane, Bristol</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground font-medium">Items</p>
                <span className="text-xs font-medium flex items-center gap-1">
                  <Plus className="w-3 h-3" /> Add
                </span>
              </div>
              {[
                ["Bathroom installation", "Labour", "£1,200"],
                ["Radiator installation", "Labour × 2", "£360"],
                ["Materials allowance", "Materials", "£450"],
              ].map(([name, type, price]) => (
                <div key={name} className="bg-card rounded-md p-3 border border-border flex justify-between items-start">
                  <div>
                    <p className="text-sm font-medium">{name}</p>
                    <p className="text-xs text-muted-foreground">{type}</p>
                  </div>
                  <p className="text-sm font-semibold tabular-nums">{price}</p>
                </div>
              ))}
            </div>

            <div className="bg-card rounded-md p-3 border border-border flex justify-between items-center">
              <span className="text-sm font-medium">Total</span>
              <span className="text-lg font-bold tabular-nums">£2,010.00</span>
            </div>

            <div className="w-full bg-primary text-primary-foreground py-3 rounded-md font-semibold text-sm flex items-center justify-center gap-2">
              <Send className="w-4 h-4" />
              Send quote
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
