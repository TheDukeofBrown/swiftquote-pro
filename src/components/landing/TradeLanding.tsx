import { useNavigate } from "react-router-dom";
import { useBrand } from "@/contexts/BrandContext";
import { LogoBadge } from "@/components/BrandLogo";
import { brands } from "@/config/brands";
import HeroMockup from "@/components/landing/HeroMockup";
import { ClosingSection, GhostTick, PublicFooter, PublicHeader } from "@/components/landing/PublicChrome";
import type { Database } from "@/integrations/supabase/types";

type TradeType = Database["public"]["Enums"]["trade_type"];

interface TradeLandingProps {
  trade: TradeType;
  audience: string;
  headline: string;
  intro: string;
  points: string[];
}

/** Shared page for /plumbers and /electricians. Only claims what the app does. */
export default function TradeLanding({ trade, audience, headline, intro, points }: TradeLandingProps) {
  const { selectBrand } = useBrand();
  const navigate = useNavigate();
  const brand = brands[trade];

  const handleSetUp = () => {
    selectBrand(trade);
    navigate("/auth?tab=signup");
  };

  const setUpButton = (
    <button type="button" className="btn" onClick={handleSetUp}>
      Set up {brand.name}
    </button>
  );

  return (
    <div className="public-page">
      <PublicHeader />

      <section className="hero ink">
        <GhostTick />
        <div className="wrap">
          <div>
            <h1>{headline}</h1>
            <p className="lede">{intro}</p>
            <ul className="points" style={{ marginTop: 30 }}>
              {points.map((point) => (
                <li key={point}>
                  <LogoBadge />
                  <div style={{ alignSelf: "center" }}>{point}</div>
                </li>
              ))}
            </ul>
            <div className="row"><a className="btn line" href={"/demo?trade="+trade}>Try a live demo →</a>{setUpButton}</div>
            <div className="chips">
              <span className="chip on">{brand.name}</span>
              <span className="chip">Built for {audience}</span>
            </div>
          </div>
          <HeroMockup />
        </div>
      </section>

      <ClosingSection primary={setUpButton} />
      <PublicFooter />
    </div>
  );
}
