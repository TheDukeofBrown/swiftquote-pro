import { ComponentType, CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useCompany } from "@/contexts/CompanyContext";
import { useBrand } from "@/contexts/BrandContext";
import { buttonVariants } from "@/components/ui/button";
import {
  ArrowRight,
  Zap,
  Loader2,
  Droplets,
  HardHat,
  PaintBucket,
  Paintbrush,
  Home,
  Tag,
  Mail,
  CheckCircle2,
  Wallet,
} from "lucide-react";
import { brands, BrandConfig, platformBrand } from "@/config/brands";
import type { Database } from "@/integrations/supabase/types";
import HeroMockup from "@/components/landing/HeroMockup";
import TradeIconStrip from "@/components/landing/TradeIconStrip";
import HowItWorksCards from "@/components/landing/HowItWorksCards";
import QuotePDFPreview from "@/components/landing/QuotePDFPreview";
import {
  FirstFirmsCta,
  PublicFooter,
  PublicHeader,
  TalkToWayne,
} from "@/components/landing/PublicChrome";

type TradeType = Database["public"]["Enums"]["trade_type"];

const tradeCardCopy: Record<TradeType, { tagline: string; cta: string }> = {
  plumber: { tagline: "Plumbing quotes with starter prices for the jobs you do most.", cta: "For plumbers" },
  electrician: { tagline: "Electrical quotes with starter prices for installs and testing.", cta: "For electricians" },
  plasterer: { tagline: "Plain plastering quotes: day rates, skims and repairs.", cta: "For plasterers" },
  builder: { tagline: "Multi-line building quotes without a spreadsheet.", cta: "For builders" },
  painter: { tagline: "Decorating quotes by the room or by the day.", cta: "For painters" },
  roofer: { tagline: "Roofing quotes with repairs, materials and scaffolding lines.", cta: "For roofers" },
};

// Only things the app does today.
const features = [
  {
    icon: Tag,
    title: "Your prices, saved once",
    body: "Keep your labour, materials and services in a price list, then tap them into a quote.",
  },
  {
    icon: Mail,
    title: "Sent in your name",
    body: "Your customer gets an email with a PDF and a link, under your business name and logo. Replies come to you.",
  },
  {
    icon: CheckCircle2,
    title: "A straight answer",
    body: "They accept or decline online. You can see when the quote's been opened, and you get an email when they answer.",
  },
  {
    icon: Wallet,
    title: "Payment terms on the quote",
    body: "On completion, a booking payment, staged payments or on account. It's written on the quote, so you don't have to ask.",
  },
];

export default function Index() {
  const { loading: authLoading } = useAuth();
  const { loading: companyLoading } = useCompany();
  const { selectBrand } = useBrand();
  const navigate = useNavigate();

  if (authLoading || companyLoading) {
    return (
      <div className="dark min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const tradeProducts: (BrandConfig & { Icon: ComponentType<{ className?: string; style?: CSSProperties }> })[] = [
    { ...brands.plumber, Icon: Droplets },
    { ...brands.electrician, Icon: Zap },
    { ...brands.plasterer, Icon: PaintBucket },
    { ...brands.builder, Icon: HardHat },
    { ...brands.painter, Icon: Paintbrush },
    { ...brands.roofer, Icon: Home },
  ];

  const handleSelectTrade = (tradeId: TradeType) => {
    selectBrand(tradeId);
    navigate("/auth");
  };

  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <PublicHeader />

      {/* Hero */}
      <section className="py-14 md:py-20 overflow-hidden">
        <div className="container">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="text-center lg:text-left">
              <p className="inline-block mb-6 px-3 py-1 rounded-sm bg-primary text-primary-foreground text-sm font-semibold">
                We're taking on our first few firms
              </p>
              <h1 className="headline text-4xl sm:text-5xl lg:text-6xl mb-6">
                Quote it. Send it. <span className="text-primary">Done proper.</span>
              </h1>
              <p className="text-lg text-muted-foreground mb-8 max-w-xl mx-auto lg:mx-0">
                {platformBrand.name} is quoting for UK trades. Build a quote from your own saved prices,
                email it with a PDF, and let your customer accept online.
              </p>
              <div className="flex flex-col sm:flex-row gap-3 justify-center lg:justify-start items-center">
                <TalkToWayne showNumber />
                <a href="#trade-selector" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Choose your trade <ArrowRight className="w-4 h-4 ml-2" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="flex justify-center lg:justify-end">
              <HeroMockup />
            </div>
          </div>
        </div>
      </section>

      <TradeIconStrip />

      {/* What it does */}
      <section className="py-16">
        <div className="container">
          <h2 className="headline text-2xl md:text-3xl text-center mb-12">What it does</h2>
          <div className="grid sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {features.map((feature) => (
              <div key={feature.title} className="bg-card border border-border rounded-lg p-6">
                <feature.icon className="w-6 h-6 text-primary mb-4" aria-hidden="true" />
                <h3 className="font-semibold text-lg mb-2">{feature.title}</h3>
                <p className="text-muted-foreground text-sm">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <QuotePDFPreview />

      <HowItWorksCards />

      {/* Trade selector */}
      <section id="trade-selector" className="py-16 bg-card border-y border-border scroll-mt-4">
        <div className="container">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="headline text-2xl md:text-3xl mb-4">Choose your trade</h2>
            <p className="text-muted-foreground">
              Each trade starts with its own example prices and wording. Same {platformBrand.name} underneath.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl mx-auto">
            {tradeProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => handleSelectTrade(product.id)}
                className="group text-left p-5 rounded-lg border border-border bg-background hover:border-primary transition-colors"
              >
                <div className="flex items-center gap-3 mb-3">
                  {/* The trade hue lives on the small icon only */}
                  <product.Icon
                    className="w-5 h-5"
                    style={{ color: `hsl(${product.primaryHue} 75% 65%)` }}
                    aria-hidden="true"
                  />
                  <h3 className="font-bold text-lg">{product.name}</h3>
                </div>
                <p className="text-sm text-muted-foreground mb-4">{tradeCardCopy[product.id].tagline}</p>
                <span className="inline-flex items-center text-sm font-semibold text-primary">
                  {tradeCardCopy[product.id].cta}
                  <ArrowRight className="w-4 h-4 ml-1 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
          <p className="text-center text-sm text-muted-foreground mt-8">
            Plumber or electrician? See the{" "}
            <Link to="/plumbers" className="underline underline-offset-4 hover:text-foreground">plumbers</Link>{" "}
            and{" "}
            <Link to="/electricians" className="underline underline-offset-4 hover:text-foreground">electricians</Link>{" "}
            pages.
          </p>
        </div>
      </section>

      <FirstFirmsCta />
      <PublicFooter />
    </div>
  );
}
