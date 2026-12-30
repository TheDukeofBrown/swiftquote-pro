import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCompany } from "@/contexts/CompanyContext";
import { useBrand } from "@/contexts/BrandContext";
import { LogoBadge } from "@/components/BrandLogo";
import HeroMockup from "@/components/landing/HeroMockup";
import {
  ClosingSection,
  GhostTick,
  PublicFooter,
  PublicHeader,
  SectionLabel,
} from "@/components/landing/PublicChrome";
import { PLAN, TRIAL_LINE, VAT_LINE } from "@/config/plans";
import type { Database } from "@/integrations/supabase/types";

type TradeType = Database["public"]["Enums"]["trade_type"];

// Only things the app does today.
const features = [
  {
    title: "Your prices, saved once",
    body: "Keep your labour, materials and services in a price list, then tap them into a quote.",
  },
  {
    title: "Sent in your name",
    body: "Your customer gets an email with a PDF and a link, under your business name and logo. Replies come to you.",
  },
  {
    title: "A straight answer",
    body: "They accept or decline online. You can see when the quote's been opened, and you get an email when they answer.",
  },
  {
    title: "Payment terms on the quote",
    body: "On completion, a booking payment, staged payments or on account. It's written on the quote, so you don't have to ask.",
  },
];

const customerPoints = [
  { title: "Clear lines and totals", body: "Your customer can see exactly what they're paying for." },
  { title: "Accept or decline online", body: "They answer from the link. You get an email when they do." },
  {
    title: "VAT worked out for you",
    body: "If you're VAT registered, it's added at your rate and shown on the quote.",
  },
];

const steps = [
  {
    title: "Save your prices",
    body: "Pick your trade and start from a list of example prices. Change them to yours.",
  },
  {
    title: "Build the quote",
    body: "Add items from your price list, set quantities and choose the payment terms.",
  },
  { title: "Send it", body: "Your customer gets an email with a PDF and a link to accept or decline." },
];

const trades: { id: TradeType; name: string; body: string }[] = [
  { id: "plumber", name: "Plumbers", body: "Starter prices for the jobs you do most." },
  { id: "electrician", name: "Electricians", body: "Starter prices for installs and testing." },
  { id: "plasterer", name: "Plasterers", body: "Day rates, skims and repairs." },
  { id: "builder", name: "Builders", body: "Multi-line quotes without a spreadsheet." },
  { id: "painter", name: "Painters", body: "Quotes by the room or by the day." },
  { id: "roofer", name: "Roofers", body: "Repairs, materials and scaffolding lines." },
];

export default function Index() {
  const { loading: authLoading } = useAuth();
  const { loading: companyLoading } = useCompany();
  const { selectBrand } = useBrand();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const loading = authLoading || companyLoading;

  // Arriving from another page at /#trades: go to that section once it exists.
  useEffect(() => {
    if (loading || !hash) return;
    document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, loading]);

  if (loading) {
    return (
      <div className="dark min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const handleSelectTrade = (tradeId: TradeType) => {
    selectBrand(tradeId);
    navigate("/auth?tab=signup");
  };

  return (
    <div className="public-page">
      <PublicHeader />

      <section className="hero ink">
        <GhostTick />
        <div className="wrap">
          <div>
            <h1>
              Quote it.
              <br />
              Send it.
              <br />
              <span className="y">Done proper.</span>
            </h1>
            <p className="lede">
              The quoting app for trades who'd rather be on the tools than stuck doing admin. Price the job,
              send it over, get the nod.
            </p>
            <div className="row">
              <a className="btn" href="#trades">
                Choose your trade →
              </a>
              <a className="btn line" href="#customer">
                See what your customer gets
              </a>
            </div>
            <div className="chips">
              <span className="chip on">For UK trades</span>
              <span className="chip">Plumbers, sparkies, roofers &amp; more</span>
            </div>
          </div>
          <HeroMockup />
        </div>
      </section>
      <div className="hazard-stripe" aria-hidden="true" />

      <section className="paper pad">
        <div className="wrap">
          <SectionLabel number="01">What it does</SectionLabel>
          <h2>Less paperwork. More work.</h2>
          <div className="grid2">
            {features.map((feature) => (
              <div className="card" key={feature.title}>
                <LogoBadge className="tick" />
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="ink pad" id="customer">
        <div className="wrap">
          <SectionLabel number="02">What your customer gets</SectionLabel>
          <h2>
            Your name on it. <span className="y">Not ours.</span>
          </h2>
          <div className="split">
            <div className="doc" aria-hidden="true">
              <div className="doc-head">
                <span>
                  <b>Your Business Name</b>
                  <small>Your phone, your email</small>
                </span>
                <small>QUOTE</small>
              </div>
              <div className="in">
                {[
                  ["Bathroom installation", "£1,200.00"],
                  ["Radiator installation × 2", "£360.00"],
                  ["Materials allowance", "£450.00"],
                  ["VAT (20%)", "£402.00"],
                ].map(([name, amount]) => (
                  <div className="ln" key={name}>
                    <span>{name}</span>
                    <b>{amount}</b>
                  </div>
                ))}
                <div className="ln sum">
                  <span>Total</span>
                  <span>£2,412.00</span>
                </div>
                <div className="ok">Accept quote</div>
                <div className="by">Sent with QuoteProper</div>
              </div>
            </div>
            <ul className="points">
              {customerPoints.map((point) => (
                <li key={point.title}>
                  <LogoBadge />
                  <div>
                    <h3>{point.title}</h3>
                    <p>{point.body}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="yellow pad">
        <div className="wrap">
          <SectionLabel number="03">How it works</SectionLabel>
          <h2>
            Three steps.
            <br />
            No faff.
          </h2>
          <ol className="steps">
            {steps.map((step, index) => (
              <li key={step.title}>
                <span className="display">{index + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="paper pad" id="trades">
        <div className="wrap">
          <SectionLabel number="04">Choose your trade</SectionLabel>
          <h2>What do you do?</h2>
          <p className="lede">Each trade starts with its own example prices and wording.</p>
          <div className="grid3">
            {trades.map((trade) => (
              <button type="button" className="trade" key={trade.id} onClick={() => handleSelectTrade(trade.id)}>
                <span className="display">{trade.name}</span>
                <p>{trade.body}</p>
                <span className="go">Start quoting →</span>
              </button>
            ))}
          </div>
          <p className="trade-links">
            More for <Link to="/plumbers">plumbers</Link> and <Link to="/electricians">electricians</Link>.
          </p>
        </div>
      </section>

      <section className="ink pad" id="pricing">
        <div className="wrap">
          <SectionLabel number="05">Pricing</SectionLabel>
          <h2>
            One price. <span className="y">Everything in it.</span>
          </h2>
          <div className="split">
            <div className="price">
              <p className="amount display">
                £{PLAN.priceMonthly}
                <small>a month</small>
              </p>
              <p className="or">or £{PLAN.priceYearly} a year</p>
              <p className="terms">{TRIAL_LINE}</p>
              <p className="vat">{VAT_LINE}</p>
              <Link to="/auth?tab=signup" className="btn">
                Start free
              </Link>
            </div>
            <ul className="points">
              {PLAN.features.map((feature) => (
                <li key={feature}>
                  <LogoBadge />
                  <div>
                    <h3>{feature}</h3>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <ClosingSection
        primary={
          <a className="btn" href="#trades">
            Choose your trade →
          </a>
        }
      />
      <PublicFooter />
    </div>
  );
}
