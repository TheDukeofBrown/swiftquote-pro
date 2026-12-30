import { Droplets, Zap, PaintBucket, HardHat, Paintbrush, Home } from "lucide-react";

const trades = [
  { name: "Plumbers", Icon: Droplets, hue: 200 },
  { name: "Electricians", Icon: Zap, hue: 220 },
  { name: "Plasterers", Icon: PaintBucket, hue: 240 },
  { name: "Builders", Icon: HardHat, hue: 215 },
  { name: "Painters", Icon: Paintbrush, hue: 160 },
  { name: "Roofers", Icon: Home, hue: 220 },
];

export default function TradeIconStrip() {
  return (
    <div className="py-8 border-y border-border">
      <div className="container">
        <ul className="flex flex-wrap justify-center gap-x-8 gap-y-4">
          {trades.map((trade) => (
            <li key={trade.name} className="flex items-center gap-2 text-sm text-muted-foreground">
              {/* The trade hue lives on the small icon only */}
              <trade.Icon className="w-4 h-4" style={{ color: `hsl(${trade.hue} 75% 65%)` }} aria-hidden="true" />
              {trade.name}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
