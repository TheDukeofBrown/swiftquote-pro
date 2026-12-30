import { Link } from "react-router-dom";
import { Phone } from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import { buttonVariants } from "@/components/ui/button";
import { platformBrand } from "@/config/brands";
import { cn } from "@/lib/utils";

export const WAYNE_PHONE_DISPLAY = "07346 822659";
export const WAYNE_PHONE_HREF = "tel:+447346822659";

export function TalkToWayne({
  size = "lg",
  showNumber = false,
  className,
}: {
  size?: "sm" | "default" | "lg";
  showNumber?: boolean;
  className?: string;
}) {
  return (
    <a href={WAYNE_PHONE_HREF} className={cn(buttonVariants({ size }), className)}>
      <Phone className="w-4 h-4 mr-2" aria-hidden="true" />
      Talk to Wayne
      {showNumber && <span className="ml-2 font-normal tabular-nums">{WAYNE_PHONE_DISPLAY}</span>}
    </a>
  );
}

export function PublicHeader() {
  return (
    <header className="border-b border-border">
      <div className="container flex items-center justify-between h-16 gap-3">
        <Link to="/" className="rounded-sm">
          <BrandLogo size="md" tone="dark" />
        </Link>
        <div className="flex items-center gap-1 sm:gap-3">
          <Link to="/auth" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            Sign in
          </Link>
          <TalkToWayne size="sm" className="hidden sm:inline-flex" />
        </div>
      </div>
    </header>
  );
}

export function FirstFirmsCta() {
  return (
    <section className="py-16 md:py-20">
      <div className="container max-w-2xl text-center">
        <h2 className="headline text-3xl md:text-4xl mb-4">We're taking on our first few firms</h2>
        <p className="text-muted-foreground mb-8">
          Ring Wayne and he'll get you set up. Already with us? Sign in.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <TalkToWayne showNumber />
          <Link to="/auth" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}

export function PublicFooter() {
  return (
    <footer>
      <div className="hazard-stripe" aria-hidden="true" />
      <div className="container py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-baseline gap-2">
          <BrandLogo size="sm" tone="dark" />
          <span className="text-xs text-muted-foreground">{platformBrand.byline}</span>
        </div>
        <p className="text-sm text-muted-foreground text-center">{platformBrand.tagline}</p>
        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} {platformBrand.name}</p>
      </div>
    </footer>
  );
}
