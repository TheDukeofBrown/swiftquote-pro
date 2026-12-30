import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { LogoBadge, Wordmark } from "@/components/BrandLogo";
import { platformBrand } from "@/config/brands";

/** Logo and wordmark as one line; its size comes from the font size around it. */
export function Lockup() {
  return (
    <>
      <LogoBadge />
      <Wordmark tone="dark" />
    </>
  );
}

/** Goes to the trade section: a jump on the homepage, /#trades from elsewhere. */
export function TradesLink({ className, children }: { className?: string; children: ReactNode }) {
  const { pathname } = useLocation();
  if (pathname === "/") {
    return (
      <a href="#trades" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link to="/#trades" className={className}>
      {children}
    </Link>
  );
}

export function PublicHeader() {
  return (
    <>
      <header className="site-header ink">
        <div className="wrap">
          <Link to="/" className="lockup" aria-label="QuoteProper home">
            <Lockup />
          </Link>
          <nav>
            <Link to="/auth" className="signin">
              Sign in
            </Link>
            <Link to="/auth?tab=signup" className="btn small">
              Get started
            </Link>
          </nav>
        </div>
      </header>
      <div className="hazard-stripe thin" aria-hidden="true" />
    </>
  );
}

/** The big faint logo behind a dark section. */
export function GhostTick() {
  return <LogoBadge className="ghost" />;
}

export function SectionLabel({ number, children }: { number: string; children: ReactNode }) {
  return (
    <div className="label">
      <b>{number}</b> {children}
    </div>
  );
}

const TAPE = Array(8).fill("Quote it · Send it · Done proper").join(" · ");

/** Tape, closing call to action and the stripe above the footer. */
export function ClosingSection({ primary }: { primary: ReactNode }) {
  return (
    <>
      <div className="tape display" aria-hidden="true">
        {TAPE}
      </div>
      <section className="close ink pad">
        <GhostTick />
        <div className="wrap">
          <h2>
            Get your next quote <span className="y">done proper.</span>
          </h2>
          <div className="row">
            {primary}
            <Link to="/auth" className="btn line">
              Sign in
            </Link>
          </div>
        </div>
      </section>
      <div className="hazard-stripe" aria-hidden="true" />
    </>
  );
}

export function PublicFooter() {
  return (
    <footer className="site-footer ink">
      <div className="wrap">
        <div className="lockup" aria-label="QuoteProper">
          <Lockup />
        </div>
        <div className="foot">
          <span>Quoting for UK trades</span>
          <span>{platformBrand.byline}</span>
          <span>
            © {new Date().getFullYear()} {platformBrand.name}
          </span>
        </div>
      </div>
    </footer>
  );
}
