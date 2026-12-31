import { Link, Outlet, useLocation } from "react-router-dom";
import {
  CalendarDays,
  FileText,
  Hammer,
  Menu,
  PoundSterling,
  Plus,
  Users,
  Tag,
  Settings,
  LogOut,
  Shield,
  Droplets,
  Zap,
  PaintBucket,
  HardHat,
  Paintbrush,
  Home,
  type LucideIcon,
} from "lucide-react";
import BrandLogo from "@/components/BrandLogo";
import AccessBanner from "@/components/AccessBanner";
import { useAuth } from "@/contexts/AuthContext";
import { useCompany } from "@/contexts/CompanyContext";
import { useBrand } from "@/contexts/BrandContext";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  isActive: (path: string) => boolean;
  highlight?: boolean;
}

const onJob = (p: string) => p === "/jobs" || p.startsWith("/invoices/") || (p.startsWith("/quotes/") && p !== "/quotes/new");
const mainItems: NavItem[] = [
  { to: "/jobs", label: "Jobs", icon: Hammer, isActive: onJob },
  { to: "/diary", label: "Diary", icon: CalendarDays, isActive: (p) => p === "/diary" },
  { to: "/quotes/new", label: "New quote", icon: Plus, isActive: (p) => p === "/quotes/new", highlight: true },
  { to: "/money", label: "Money", icon: PoundSterling, isActive: (p) => p === "/money" },
];
/** Behind "More" on a phone, listed in full on a computer. */
export const moreItems: NavItem[] = [
  { to: "/quotes", label: "All quotes", icon: FileText, isActive: (p) => p === "/quotes" },
  { to: "/customers", label: "Customers", icon: Users, isActive: (p) => p.startsWith("/customers") },
  { to: "/price-list", label: "Price list", icon: Tag, isActive: (p) => p.startsWith("/price-list") },
  {
    to: "/settings",
    label: "Settings",
    icon: Settings,
    isActive: (p) => p.startsWith("/settings") || p.startsWith("/billing"),
  },
];
const sideItems = [...mainItems, ...moreItems];
const barItems: NavItem[] = [
  ...mainItems,
  { to: "/more", label: "More", icon: Menu, isActive: (p) => p === "/more" || moreItems.some((item) => item.isActive(p)) },
];

const tradeIcons: Record<string, LucideIcon> = {
  Droplets,
  Zap,
  PaintBucket,
  HardHat,
  Paintbrush,
  Home,
};

/** The one place a trade's own hue is allowed: its small icon. */
function TradeTag() {
  const { brand, isTradeSpecific } = useBrand();
  if (!isTradeSpecific) return null;
  const Icon = tradeIcons[brand.icon] || FileText;
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Icon className="w-3.5 h-3.5" style={{ color: `hsl(${brand.primaryHue} 75% 65%)` }} aria-hidden="true" />
      <span>{brand.name}</span>
    </div>
  );
}

export default function AppLayout() {
  const { pathname } = useLocation();
  const { user, signOut } = useAuth();
  const { company } = useCompany();
  const isOwnerAdmin = user?.email === "lordbrown@me.com";

  return (
    <div className="min-h-screen bg-background md:pl-60">
      {/* Desktop: left side menu */}
      <aside className="dark hidden md:flex fixed inset-y-0 left-0 z-30 w-60 flex-col bg-background text-foreground border-r border-border">
        <div className="px-5 pt-5 pb-4 space-y-3">
          <Link to="/jobs" className="inline-flex rounded-sm">
            <BrandLogo size="sm" tone="dark" />
          </Link>
          <TradeTag />
        </div>
        <div className="hazard-stripe opacity-90" aria-hidden="true" />

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Main menu">
          {sideItems.map((item) => {
            const active = item.isActive(pathname);
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors",
                  item.highlight
                    ? "bg-primary text-primary-foreground hover:bg-primary-hover my-2"
                    : active
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <item.icon
                  className={cn("w-4 h-4", active && !item.highlight && "text-primary")}
                  aria-hidden="true"
                />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="px-3 py-4 border-t border-border space-y-1">
          {company?.business_name && (
            <p className="px-3 pb-2 text-xs text-muted-foreground truncate">{company.business_name}</p>
          )}
          {isOwnerAdmin && (
            <Link
              to="/admin"
              className="flex items-center gap-3 px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Shield className="w-4 h-4" aria-hidden="true" />
              Admin console
            </Link>
          )}
          <button
            type="button"
            onClick={() => signOut()}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      {/* Phone: slim top bar */}
      <header className="dark md:hidden flex items-center justify-between h-14 px-4 bg-background text-foreground">
        <Link to="/jobs" className="rounded-sm">
          <BrandLogo size="sm" tone="dark" />
        </Link>
        <div className="flex items-center gap-1">
          {isOwnerAdmin && (
            <Link
              to="/admin"
              aria-label="Admin console"
              className="p-2 rounded-md text-muted-foreground hover:text-foreground"
            >
              <Shield className="w-5 h-5" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => signOut()}
            aria-label="Sign out"
            className="p-2 rounded-md text-muted-foreground hover:text-foreground"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <AccessBanner />
        <Outlet />
      </div>

      {/* Phone: bottom bar */}
      <nav
        aria-label="Main menu"
        className="dark md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 bg-background text-foreground border-t border-border pb-[env(safe-area-inset-bottom)]"
      >
        {barItems.map((item) => {
          const active = item.isActive(pathname);
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-1 h-16 min-w-0 text-xs leading-none font-medium",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "flex items-center justify-center w-9 h-7 rounded-md",
                  item.highlight && "bg-primary text-primary-foreground"
                )}
              >
                <item.icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="truncate max-w-full px-0.5">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
