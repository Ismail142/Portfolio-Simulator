import { useExitPresence } from "./hooks/use-motion";
import appLogo from "./asset/favicon/favicon-32x32.png";
import { PreferenceControls, usePreferences } from "./Preferences";
import { PageErrorBoundary, ToolSkeleton } from "./Feedback";
import { useSession, AccountMenu, ConnectionNotice } from "./CloudSession";
import { lazy, Suspense, useEffect, useRef, useState, type ComponentType } from "react";
import { ArrowLeftRight, Bitcoin, Calculator, ChartLine, Check, ChevronDown, Database, Globe, Landmark, Menu, Percent, PiggyBank, Repeat, ShieldCheck, Target, TrendingUp, Wallet, X, type LucideIcon } from "lucide-react";
import DynamicWithdrawal from "./DynamicWithdrawal";
import SafeWithdrawalRate from "./SafeWithdrawalRate";
import SP500Returns from "./SP500Returns";
import CryptoReturns from "./CryptoReturns";
import { freshnessSummary, DATA_FRESHNESS } from "./data/freshness";

const AdminReturns = lazy(() => import("./AdminReturns"));
const PortfolioLongevity = lazy(() => import("./PortfolioLongevity"));
const CompoundGrowth = lazy(() => import("./CompoundGrowth"));
const RetirementDrawdown = lazy(() => import("./RetirementDrawdown"));
const PortfolioYield = lazy(() => import("./PortfolioYield"));
const GseReturns = lazy(() => import("./GseReturns"));
const UsdGhsReturns = lazy(() => import("./UsdGhsReturns"));
const SP500GhsReturns = lazy(() => import("./SP500GhsReturns"));
const RequiredCapital = lazy(() => import("./RequiredCapital"));

type PageId =
  | "portfolio-longevity"
  | "compound-growth"
  | "retirement-planner"
  | "yield-calculator"
  | "dynamic-withdrawal"
  | "safe-withdrawal-rate"
  | "required-capital"
  | "sp500-returns"
  | "crypto-returns"
  | "gse-returns"
  | "usdghs-returns"
  | "sp500-ghs-returns"
  | "admin-returns";

const PAGE_ICONS: Record<PageId, LucideIcon> = {
  "portfolio-longevity": Wallet,
  "compound-growth": TrendingUp,
  "retirement-planner": PiggyBank,
  "yield-calculator": Percent,
  "dynamic-withdrawal": Repeat,
  "safe-withdrawal-rate": ShieldCheck,
  "required-capital": Target,
  "sp500-returns": ChartLine,
  "crypto-returns": Bitcoin,
  "gse-returns": Landmark,
  "usdghs-returns": ArrowLeftRight,
  "sp500-ghs-returns": Globe,
  "admin-returns": Database,
};

const PAGE_STORAGE_KEY = "finance-tools-active-page";
const SCROLL_STORAGE_KEY = "finance-tools-scroll-positions";

const NAV_GROUPS: {
  label: string;
  items: { id: PageId; label: string; short: string }[];
}[] = [
  {
    label: "Planners",
    items: [
      { id: "portfolio-longevity", label: "Portfolio Longevity", short: "Longevity" },
      { id: "compound-growth", label: "Compound Growth", short: "Compound" },
      { id: "retirement-planner", label: "Retirement Planner", short: "Retirement" },
      { id: "yield-calculator", label: "Yield Calculator", short: "Yield" },
      { id: "dynamic-withdrawal", label: "Dynamic Withdrawal", short: "Dynamic" },
      { id: "safe-withdrawal-rate", label: "Safe Withdrawal Rate", short: "SWR" },
      { id: "required-capital", label: "Required Capital", short: "Capital" },
    ],
  },
  {
    label: "Markets",
    items: [
      { id: "sp500-returns", label: "S&P 500 Returns", short: "S&P 500" },
      { id: "gse-returns", label: "GSE Returns", short: "GSE" },
      { id: "crypto-returns", label: "Crypto Returns", short: "Crypto" },
      { id: "usdghs-returns", label: "USD/GHS Returns", short: "USD/GHS" },
      { id: "sp500-ghs-returns", label: "S&P 500 + USD/GHS Returns", short: "S&P 500 GHS" },
      { id: "admin-returns", label: "Historical Data", short: "History" },
    ],
  },
];


const PAGE_META: Record<PageId, { title: string; subtitle: string; group: string }> = {
  "admin-returns": {title:"Historical Data",subtitle:"Explore historical market returns",group:"Markets"},
  "portfolio-longevity": {
    title: "Portfolio Longevity",
    subtitle: "See how long your portfolio will last with a fixed monthly withdrawal",
    group: "Planners",
  },
  "compound-growth": {
    title: "Compound Growth",
    subtitle: "Project investment growth with regular contributions over time",
    group: "Planners",
  },
  "retirement-planner": {
    title: "Retirement Drawdown",
    subtitle: "Solve for the monthly withdrawal that depletes the portfolio at life expectancy",
    group: "Planners",
  },
  "yield-calculator": {
    title: "Yield Calculator",
    subtitle: "Estimate monthly and annual income at 4–10% · USD & GHS",
    group: "Planners",
  },
  "dynamic-withdrawal": {
    title: "Dynamic Withdrawal",
    subtitle: `Backtest withdrawal rates against S&P 500 returns · 1926–${new Date().getFullYear()}`,
    group: "Planners",
  },
  "safe-withdrawal-rate": {
    title: "Safe Withdrawal Rate",
    subtitle: "Historical success rates of dynamic annual withdrawals · success = ending value ≥ starting value",
    group: "Planners",
  },
  "required-capital": {
    title: "Required Capital",
    subtitle: "How much to invest to support a fixed monthly withdrawal (forever or for N years)",
    group: "Planners",
  },
  "sp500-returns": {
    title: "S&P 500 Returns",
    subtitle: "Rolling CAGRs, annual returns, and best / latest / worst windows",
    group: "Markets",
  },
  "gse-returns": {
    title: "GSE Returns",
    subtitle: "Ghana Stock Exchange Composite Index (GSE-CI) · Ghana cedis (GHS)",
    group: "Markets",
  },
  "crypto-returns": {
    title: "Crypto Returns",
    subtitle: "Bitcoin annual returns · rolling windows and extreme periods",
    group: "Markets",
  },
  "usdghs-returns": {
    title: "USD / GHS Returns",
    subtitle: "Exchange-rate annual returns · rolling windows and extremes",
    group: "Markets",
  },
  "sp500-ghs-returns": {
    title: "S&P 500 + USD/GHS Returns",
    subtitle: "S&P 500 total returns in Ghana cedis · rolling windows and extremes",
    group: "Markets",
  },
};

const PAGE_COMPONENTS: Record<PageId, ComponentType> = {
  "admin-returns": AdminReturns,
  "portfolio-longevity": PortfolioLongevity,
  "compound-growth": CompoundGrowth,
  "retirement-planner": RetirementDrawdown,
  "yield-calculator": PortfolioYield,
  "dynamic-withdrawal": DynamicWithdrawal,
  "safe-withdrawal-rate": SafeWithdrawalRate,
  "required-capital": RequiredCapital,
  "sp500-returns": SP500Returns,
  "crypto-returns": CryptoReturns,
  "gse-returns": GseReturns,
  "usdghs-returns": UsdGhsReturns,
  "sp500-ghs-returns": SP500GhsReturns,
};

function isPageId(value: unknown): value is PageId {
  return typeof value === "string" && value in PAGE_META;
}

function loadInitialPage(): PageId {
  if (typeof window === "undefined") return "portfolio-longevity";
  try {
    const raw = window.localStorage.getItem(PAGE_STORAGE_KEY);
    if (raw === "admin-portal") return "admin-returns";
    if (isPageId(raw)) return raw;
  } catch {
    /* ignore */
  }
  return "portfolio-longevity";
}

function loadScrollPositions(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(SCROLL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default function App() {
  const { revision } = useSession();
  const { currency, exchangeRate } = usePreferences();
  const navGroups = NAV_GROUPS;
  const [page, setPage] = useState<PageId>(loadInitialPage);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const mobilePresent = useExitPresence(menuOpen);
  const plannersPresent = useExitPresence(openGroup === "Planners");
  const marketsPresent = useExitPresence(openGroup === "Markets");
  const desktopNav = useRef<HTMLElement>(null);
  const desktopTrigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!openGroup) return;
    const outside = (e: PointerEvent) => {
      if (!desktopNav.current?.contains(e.target as Node)) setOpenGroup(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenGroup(null);
        desktopTrigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [openGroup]);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const menuClose = useRef<HTMLButtonElement>(null);
  const menuDialog = useRef<HTMLDivElement>(null);
  const scrollPositions = useRef<Record<string, number>>(loadScrollPositions());
  const prevPageRef = useRef<PageId>(page);
  const visiblePage = page;
  const meta = PAGE_META[visiblePage];
  const ActivePage = PAGE_COMPONENTS[visiblePage];


  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.history.scrollRestoration = "manual";
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PAGE_STORAGE_KEY, page);
    } catch {
      /* ignore */
    }
  }, [page]);

  useEffect(() => {
    const prev = prevPageRef.current;
    if (prev !== page) {
      scrollPositions.current[prev] = window.scrollY;
      try {
        window.localStorage.setItem(
          SCROLL_STORAGE_KEY,
          JSON.stringify(scrollPositions.current),
        );
      } catch {
        /* ignore */
      }
      prevPageRef.current = page;
    }
    const y = scrollPositions.current[page] ?? 0;
    const id = window.requestAnimationFrame(() => {
      window.scrollTo(0, y);
    });
    return () => window.cancelAnimationFrame(id);
  }, [page]);

  useEffect(() => {
    const persist = () => {
      scrollPositions.current[prevPageRef.current] = window.scrollY;
      try {
        window.localStorage.setItem(PAGE_STORAGE_KEY, prevPageRef.current);
        window.localStorage.setItem(
          SCROLL_STORAGE_KEY,
          JSON.stringify(scrollPositions.current),
        );
      } catch {
        /* ignore */
      }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") persist();
    };
    window.addEventListener("pagehide", persist);
    window.addEventListener("beforeunload", persist);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("pagehide", persist);
      window.removeEventListener("beforeunload", persist);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  // Reset the mobile menu when resizing into desktop navigation.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 960px)");
    const onChange = () => {
      if (desktop.matches) setMenuOpen(false);
    };
    desktop.addEventListener("change", onChange);
    return () => desktop.removeEventListener("change", onChange);
  }, []);

  // Keep keyboard focus inside the full-screen dialog and return it to the trigger.
  useEffect(() => {
    if (!menuOpen) return;
    menuClose.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); setMenuOpen(false); return; }
      if (e.key !== "Tab") return;
      const focusable = menuDialog.current?.querySelectorAll<HTMLElement>("button:not(:disabled)");
      if (!focusable?.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.requestAnimationFrame(() => menuTrigger.current?.focus({preventScroll:true}));
    };
  }, [menuOpen]);

  // Keep the selected page visible inside the menu without scrolling the document.
  useEffect(() => {
    if (!menuOpen) return;
    const menu = mobileMenuRef.current;
    const active = menu?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!menu || !active) return;
    const menuRect = menu.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    menu.scrollTop += activeRect.top - menuRect.top - (menu.clientHeight - activeRect.height) / 2;
  }, [menuOpen, page]);

  // Lock body scroll when mobile menu open
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    const rootOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      document.documentElement.style.overflow = rootOverflow;
    };
  }, [menuOpen]);

  const goTo = (id: PageId) => {
    setPage(id);
    setMenuOpen(false);
    setOpenGroup(null);
  };

  return (
    <div className="app-shell">
      <style>{`
        .app-shell {
          min-height: 100vh;
          background:
            radial-gradient(ellipse 80% 50% at 50% -20%, var(--legacy-0a1a14) 0%, transparent 55%),
            var(--app-bg);
          color: var(--app-text);
          font-family: var(--app-font-ui);
        }

        .topbar {
          position: sticky;
          top: 0;
          z-index: 50;
          height: var(--app-topbar-h);
          background: color-mix(in srgb, var(--app-bg) 92%, transparent);
          backdrop-filter: blur(18px) saturate(1.2);
          -webkit-backdrop-filter: blur(18px) saturate(1.2);
          border-bottom: 1px solid var(--app-border);
        }
        .topbar-inner {
          max-width: var(--app-max);
          margin: 0 auto;
          padding: 0 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          height: 100%;
          gap: 10px;
        }
        .topbar-brand {
          font-family: var(--app-font-display);
          font-size: 14px;
          font-weight: 650;
          letter-spacing: -0.02em;
          color: var(--legacy-fff);
          white-space: nowrap;
          flex-shrink: 0;
          background: none;
          border: none;
          cursor: pointer;
          padding: 6px 0;
          display: flex;
          align-items: center;
          gap: 10px;
          transition: color 0.15s ease;
        }
        .topbar-brand:hover { color: var(--app-accent); }
        .brand-mark {
          display: block;
          width: 30px;
          height: 30px;
          object-fit: contain;
          flex-shrink: 0;
        }
        .nav-pills {
          display: none;
          align-items: center;
          gap: 5px;
          min-width: 0;
        }
        .nav-group { position: relative; }
        .nav-trigger {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 7px 10px;
          min-height: 34px;
          border: 1px solid transparent;
          border-radius: 7px;
          background: transparent;
          color: var(--app-text-muted);
          font-size: 12px;
          font-weight: 550;
          white-space: nowrap;
          cursor: pointer;
          transition: background .15s, color .15s;
        }
        .nav-trigger:hover, .nav-trigger[aria-expanded="true"] {
          color: var(--app-text);
          background: var(--app-surface-hover);
        }
        .nav-trigger.current {
          color: var(--app-accent);
          background: var(--app-accent-dim);
          border-color: color-mix(in srgb, var(--app-accent) 22%, transparent);
        }
        .nav-chevron { opacity: .75; transition: transform .15s; }
        .nav-trigger[aria-expanded="true"] .nav-chevron { transform: rotate(180deg); }
        .nav-current-tool {
          font-size: 11px;
          color: var(--app-text-muted);
          padding-left: 7px;
          border-left: 1px solid var(--app-border-strong);
        }
        .nav-dropdown {
          position: absolute;
          top: calc(100% + 9px);
          left: 0;
          z-index: 55;
          width: 270px;
          max-height: calc(100dvh - var(--app-topbar-h) - 16px);
          overflow-y: auto;
          overscroll-behavior: contain;
          background: var(--app-bg-elevated);
          border: 1px solid var(--app-border-strong);
          box-shadow: 0 12px 36px #0004;
          border-radius: 11px;
          padding: 5px;
          display: grid;
          gap: 2px;
        }
        .nav-option {
          display: flex;
          align-items: center;
          gap: 9px;
          width: 100%;
          min-height: 36px;
          padding: 8px 10px;
          border: 0;
          border-radius: 6px;
          background: transparent;
          color: var(--app-text-muted);
          text-align: left;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
        }
        .nav-option:hover { background: var(--app-surface-hover); color: var(--app-text); }
        .nav-option.active { background: var(--app-accent-dim); color: var(--app-accent); font-weight: 600; }
        .nav-option span { flex: 1; min-width: 0; }
        .nav-option svg, .nav-trigger svg { flex-shrink: 0; }
        .hamburger {
          display: grid;
          place-items: center;
          width: 42px;
          height: 42px;
          color: var(--app-text-muted);
          background: var(--app-surface);
          border: 1px solid var(--app-border);
          border-radius: 8px;
          cursor: pointer;
          flex-shrink: 0;
        }
        .hamburger:hover { color: var(--app-accent); border-color: var(--app-border-strong); }

        .mobile-menu {
          position: fixed;
          inset: 0;
          width: 100%;
          height: 100vh;
          height: 100dvh;
          display: flex;
          flex-direction: column;
          background: var(--app-bg-elevated);
          z-index: 100;
          padding-top: env(safe-area-inset-top, 0px);
          padding-bottom: env(safe-area-inset-bottom, 0px);
          overscroll-behavior: contain;
        }
        .mobile-menu-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 8px 16px;
          flex: 0 0 auto;
          border-bottom: 1px solid var(--app-border);
        }
        .mobile-menu-title {
          font-family: var(--app-font-display);
          font-size: 16px;
          font-weight: 700;
          letter-spacing: -0.02em;
          color: var(--legacy-fff);
        }
        .mobile-menu-close {
          display: flex;
          align-items: center;
          gap: 7px;
          min-height: 44px;
          padding: 8px 13px;
          border: 1px solid var(--app-border);
          border-radius: 8px;
          background: transparent;
          color: var(--app-accent);
          font: inherit;
          font-size: 13px;
          cursor: pointer;
        }
        .mobile-menu-close:focus-visible,.mobile-menu-item:focus-visible {
          outline: 2px solid var(--app-accent);
          outline-offset: -2px;
        }
        .mobile-menu-scroll {
          flex: 1;
          min-height: 0;
          overflow-y: auto;
          overscroll-behavior: contain;
          padding: 8px 12px 24px;
        }
        .mobile-group-label {
          font-size: 12px;
          letter-spacing: 0.7px;
          color: var(--app-text-dim);
          text-transform: uppercase;
          padding: 12px 12px 5px;
        }
        .mobile-menu-item {
          display: flex;
          align-items: center;
          width: 100%;
          background: transparent;
          border: none;
          color: var(--legacy-888);
          padding: 9px 12px;
          min-height: 44px;
          gap: 10px;
          border-radius: 7px;
          font-family: var(--app-font-ui);
          font-size: 13px;
          font-weight: 500;
          letter-spacing: 0;
          cursor: pointer;
          text-align: left;
          transition: all 0.15s;
        }
        .mobile-menu-item.active {
          color: var(--app-accent);
          background: var(--app-accent-dim);
        }
        .mobile-menu-item:hover:not(.active) {
          color: var(--legacy-ccc);
          background: color-mix(in srgb, var(--app-text) 2.35%, transparent);
        }
        .mobile-menu-item svg { flex-shrink: 0; }
        .mobile-menu-item span { flex: 1; }
        .mobile-menu-scroll > div + div {
          margin-top: 8px;
          border-top: 1px solid var(--app-border);
        }

        .page-wrap {
          padding: 16px 16px 64px;
        }
        .page-header {
          max-width: var(--app-max);
          margin: 0 auto 16px;
        }
        .page-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          letter-spacing: 0.7px;
          color: var(--app-text-dim);
          text-transform: uppercase;
          margin-bottom: 6px;
        }
        .page-eyebrow-dot {
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: var(--app-accent);
          opacity: 0.8;
        }
        .page-title {
          font-family: var(--app-font-display);
          font-size: clamp(21px, 2.6vw, 27px);
          letter-spacing: -0.035em;
          margin: 0;
          color: var(--legacy-fff);
          line-height: 1.18;
          font-weight: 700;
        }
        .page-subtitle {
          color: var(--app-text-muted);
          margin: 5px 0 0;
          font-size: 12px;
          line-height: 1.5;
          max-width: 54ch;
        }
        .page-content {
          max-width: var(--app-max);
          margin: 0 auto;
        }

        .topbar-account { margin-left:auto; flex-shrink:0; }
        @media (max-width: 500px) {
          .topbar-inner { padding:0 12px; gap:8px; }
          .topbar-brand { font-size:13px; gap:7px; }
        }
        @media (min-width: 960px) {
          .topbar-inner { max-width: calc(var(--app-max) + 40px); padding: 0 20px; display:grid; grid-template-columns:minmax(0,1fr) auto minmax(0,1fr); gap: 16px; }
          .topbar-brand { justify-self:start; }
          .nav-pills { display:flex; justify-self:center; }
          .topbar-account { margin-left:0; justify-self:end; }
          .hamburger { display:none; }
          .mobile-menu { display:none!important; }
          .page-wrap { padding:18px 20px 72px; }
        }
      `}</style>

      <header className="topbar" inert={menuOpen}>
        <div className="topbar-inner">
          <button
            type="button"
            className="topbar-brand"
            onClick={() => goTo("portfolio-longevity")}
            aria-label="Finance Tools home"
          >
            <img className="brand-mark" src={appLogo} alt="" width={30} height={30} />
            Finance Tools
          </button>

          <nav ref={desktopNav} className="nav-pills" aria-label="Main navigation"
            onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpenGroup(null); }}>
            {navGroups.map(group => {
              const selected = group.items.find(item => item.id === page);
              const expanded = openGroup === group.label;
              const present = group.label === "Planners" ? plannersPresent : marketsPresent;
              const GroupIcon = group.label === "Planners" ? Calculator : ChartLine;
              const dropdownId = `nav-dropdown-${group.label.toLowerCase()}`;
              return <div className="nav-group" key={group.label}>
                <button type="button" className={`nav-trigger ${selected ? "current" : ""}`}
                  aria-expanded={expanded} aria-controls={present ? dropdownId : undefined}
                  onClick={e => {
                    desktopTrigger.current = e.currentTarget;
                    setOpenGroup(expanded ? null : group.label);
                  }}>
                  <GroupIcon size={15} aria-hidden="true" />
                  {group.label}
                  {selected && <span className="nav-current-tool">{selected.short}</span>}
                  <ChevronDown className="nav-chevron" size={13} aria-hidden="true" />
                </button>
                {present && <div className="nav-dropdown" id={dropdownId} data-motion={expanded ? "enter" : "exit"} inert={!expanded} aria-hidden={!expanded || undefined}>
                  {group.items.map(({id, label}) => {
                    const PageIcon = PAGE_ICONS[id];
                    return <button key={id} type="button" className={`nav-option ${page === id ? "active" : ""}`}
                      aria-current={page === id ? "page" : undefined}
                      onClick={() => { goTo(id); desktopTrigger.current?.focus(); }}>
                      <PageIcon size={15} aria-hidden="true" /><span>{label}</span>
                      {page === id && <Check size={15} aria-hidden="true" />}
                    </button>;
                  })}
                </div>}
              </div>;
            })}
          </nav>
          <div className="topbar-account"><AccountMenu preferences={<PreferenceControls />} /></div>
          <button
            type="button"
            ref={menuTrigger}
            className={`hamburger ${menuOpen ? "open" : ""}`}
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            aria-controls={mobilePresent ? "mobile-tools-menu" : undefined}
          >
            {menuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>

      </header>

      {mobilePresent && (
        <div ref={menuDialog} id="mobile-tools-menu" className="mobile-menu" role="dialog" aria-modal={menuOpen || undefined} aria-labelledby="mobile-menu-title" data-motion={menuOpen ? "enter" : "exit"} inert={!menuOpen} aria-hidden={!menuOpen || undefined}>
          <div className="mobile-menu-header">
            <span id="mobile-menu-title" className="mobile-menu-title">Navigation</span>
            <button ref={menuClose} className="mobile-menu-close" type="button" onClick={() => setMenuOpen(false)} aria-label="Close menu">
              <X size={16} aria-hidden="true" /> Close
            </button>
          </div>
          <div ref={mobileMenuRef} className="mobile-menu-scroll" role="navigation" aria-label="Tools">
            {navGroups.map((group) => (
              <div key={group.label}>
                <div className="mobile-group-label">{group.label}</div>
                {group.items.map(({ id, label }) => {
                  const PageIcon = PAGE_ICONS[id];
                  return (
                  <button
                    key={id}
                    type="button"
                    className={`mobile-menu-item ${page === id ? "active" : ""}`}
                    onClick={() => goTo(id)}
                    aria-current={page === id ? "page" : undefined}
                  >
                    <PageIcon size={16} aria-hidden="true" />
                    <span>{label}</span>
                    {page === id && <Check size={15} aria-hidden="true" />}
                  </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      <main className="page-wrap" inert={menuOpen}>
        <ConnectionNotice />
        <header className="page-header motion-page-heading" key={visiblePage}>
          <div className="page-eyebrow">
            <span className="page-eyebrow-dot" aria-hidden />
            {meta.group}
          </div>
          <h1 className="page-title">{meta.title}</h1>
          <p className="page-subtitle">{meta.subtitle}</p>
          {meta.group === "Planners" && <p className="page-currency-note">Inputs: {currency} · Results: USD &amp; GHS · 1 USD = {exchangeRate} GHS (Profile settings)</p>}
          <div
            style={{
              marginTop: 9,
              display: "flex",
              flexWrap: "wrap",
              gap: 8,
              alignItems: "center",
            }}
          >
            <span
              style={{
                fontSize: 11,
                letterSpacing: 0.15,
                color: "var(--legacy-888)",
                background: "rgba(0,255,135,0.08)",
                border: "1px solid rgba(0,255,135,0.25)",
                borderRadius: 20,
                padding: "3px 8px",
                fontFamily: "var(--app-font-ui)",
              }}
              title="Latest year present in the loaded historical datasets"
            >
              {freshnessSummary()}
            </span>
            <span style={{ fontSize: 11, color: "var(--legacy-555)", fontFamily: "var(--app-font-ui)" }}>
              S&P {DATA_FRESHNESS.sp500.through} · BTC {DATA_FRESHNESS.bitcoin.through} · GHS{" "}
              {DATA_FRESHNESS.usdghs.through} · GSE {DATA_FRESHNESS.gse.through}
            </span>
          </div>
        </header>

        <div className="page-content page-enter" key={`${visiblePage}-${(visiblePage === "admin-returns") ? 0 : revision}`}>
          <PageErrorBoundary><Suspense fallback={<ToolSkeleton />}><ActivePage /></Suspense></PageErrorBoundary>
        </div>
      </main>
    </div>
  );
}
