import { useNavigate } from "react-router-dom";
import { CheckCircle2, type LucideIcon } from "lucide-react";
import { useBrand } from "@/contexts/BrandContext";
import { Button } from "@/components/ui/button";
import { brands } from "@/config/brands";
import HeroMockup from "@/components/landing/HeroMockup";
import {
  FirstFirmsCta,
  PublicFooter,
  PublicHeader,
  TalkToWayne,
} from "@/components/landing/PublicChrome";
import type { Database } from "@/integrations/supabase/types";

type TradeType = Database["public"]["Enums"]["trade_type"];

interface TradeLandingProps {
  trade: TradeType;
  Icon: LucideIcon;
  audience: string;
  headline: string;
  intro: string;
  points: string[];
}

/** Shared page for /plumbers and /electricians. Only claims what the app does. */
export default function TradeLanding({ trade, Icon, audience, headline, intro, points }: TradeLandingProps) {
  const { selectBrand } = useBrand();
  const navigate = useNavigate();
  const brand = brands[trade];

  const handleSetUp = () => {
    selectBrand(trade);
    navigate("/auth");
  };

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <PublicHeader />

      <section className="py-14 md:py-20 overflow-hidden">
        <div className="container">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="text-center lg:text-left">
              <p className="inline-flex items-center gap-2 mb-6 text-sm font-medium text-muted-foreground">
                {/* The trade hue lives on the small icon only */}
                <Icon className="w-4 h-4" style={{ color: `hsl(${brand.primaryHue} 75% 65%)` }} aria-hidden="true" />
                {brand.name} — built for {audience}
              </p>

              <h1 className="headline text-4xl sm:text-5xl lg:text-6xl mb-6">{headline}</h1>

              <p className="text-lg text-muted-foreground mb-8 max-w-lg mx-auto lg:mx-0">{intro}</p>

              <ul className="space-y-3 mb-8 text-left max-w-lg mx-auto lg:mx-0">
                {points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>

              <p className="mb-4 text-sm font-semibold">We're taking on our first few firms</p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start items-center">
                <TalkToWayne showNumber />
                <Button variant="outline" size="lg" onClick={handleSetUp}>
                  Set up {brand.name}
                </Button>
              </div>
            </div>

            <div className="flex justify-center lg:justify-end">
              <HeroMockup />
            </div>
          </div>
        </div>
      </section>

      <div className="border-t border-border">
        <FirstFirmsCta />
      </div>
      <PublicFooter />
    </div>
  );
}
