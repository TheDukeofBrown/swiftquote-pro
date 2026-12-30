import { forwardRef } from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  /** "dark": on ink — Quote is off-white, Proper is yellow. "light": on light — both ink. */
  tone?: "dark" | "light";
  showText?: boolean;
  className?: string;
}

const sizeClasses = {
  sm: "text-[17px]",
  md: "text-[21px]",
  lg: "text-[25px]",
};

/** The yellow rounded square with a bold black tick. Used alone as the app icon. */
export function LogoBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("shrink-0", className)} aria-hidden="true">
      <rect width="100" height="100" rx="24" fill="hsl(var(--brand-yellow))" />
      <path
        d="M24 53 42 71 77 30"
        fill="none"
        stroke="hsl(var(--brand-black))"
        strokeWidth="13"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Quote + Proper. Takes its size from the surrounding font size. */
export function Wordmark({ tone = "light" }: { tone?: "dark" | "light" }) {
  return (
    <span className={tone === "dark" ? "text-brand-paper" : "text-brand-ink"}>
      Quote
      <span className={tone === "dark" ? "text-brand-yellow" : undefined}>Proper</span>
    </span>
  );
}

const BrandLogo = forwardRef<HTMLDivElement, BrandLogoProps>(
  ({ size = "md", tone = "light", showText = true, className }, ref) => (
    <div
      ref={ref}
      className={cn("wordmark inline-flex items-center gap-[0.42em] whitespace-nowrap", sizeClasses[size], className)}
      aria-label="QuoteProper"
    >
      <LogoBadge className="h-[1.3em] w-[1.3em]" />
      {showText && <Wordmark tone={tone} />}
    </div>
  )
);

BrandLogo.displayName = "BrandLogo";

export default BrandLogo;
