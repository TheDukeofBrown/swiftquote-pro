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
  sm: { badge: "w-7 h-7", text: "text-base" },
  md: { badge: "w-8 h-8", text: "text-lg" },
  lg: { badge: "w-10 h-10", text: "text-2xl" },
};

/** The yellow rounded square with a bold black tick. Used alone as the app icon. */
export function LogoBadge({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", className)} aria-hidden="true">
      <rect width="64" height="64" rx="14" className="fill-brand-yellow" />
      <path
        d="M16 33.5 27 44.5 48.5 20.5"
        fill="none"
        className="stroke-brand-ink"
        strokeWidth="9"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

const BrandLogo = forwardRef<HTMLDivElement, BrandLogoProps>(
  ({ size = "md", tone = "light", showText = true, className }, ref) => {
    const sizes = sizeClasses[size];
    return (
      <div ref={ref} className={cn("flex items-center gap-2", className)} aria-label="QuoteProper">
        <LogoBadge className={sizes.badge} />
        {showText && (
          <span
            className={cn(
              "wordmark",
              sizes.text,
              tone === "dark" ? "text-brand-paper" : "text-brand-ink"
            )}
          >
            Quote
            <span className={tone === "dark" ? "text-brand-yellow" : undefined}>Proper</span>
          </span>
        )}
      </div>
    );
  }
);

BrandLogo.displayName = "BrandLogo";

export default BrandLogo;
