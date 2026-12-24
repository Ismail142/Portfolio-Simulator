import { MOTION, useReducedMotion } from "./hooks/use-motion";
import { Component, useEffect, useId, useState, type ReactNode } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, LoaderCircle, RefreshCw } from "lucide-react";
import { Toaster, toast } from "sonner";

export function FeedbackToaster({ theme = "dark" }: { theme?: "dark" | "light" }) {
  return <Toaster theme={theme} position="top-right" offset={{ top: 72, right: 20 }} mobileOffset={{ top: 72, left: 12, right: 12 }} richColors closeButton
    duration={4000} visibleToasts={3} toastOptions={{ className: "finance-toast" }} />;
}

export function Spinner() {
  return <LoaderCircle className="ux-spinner" size={16} aria-hidden="true" />;
}

export function Feedback({ kind, children }: { kind: "error" | "success" | "warning" | "loading"; children: ReactNode }) {
  const Icon = kind === "error" ? AlertCircle : kind === "success" ? CheckCircle2 : AlertTriangle;
  return <div className={`ux-feedback ux-feedback-${kind}`} role={kind === "error" ? "alert" : "status"}>
    {kind === "loading" ? <Spinner /> : <Icon size={17} aria-hidden="true" />}
    <div>{children}</div>
  </div>;
}

function Bone({ className = "" }: { className?: string }) {
  return <div className={`ux-skeleton ${className}`} />;
}

function SkeletonCards() {
  return <div aria-hidden="true">
        <div className="ux-skeleton-grid">{Array.from({ length: 4 }, (_, index) =>
          <div className="ux-skeleton-card" key={index}><Bone /><Bone /><Bone /></div>)}</div>
        <div className="ux-skeleton-chart"><Bone /><Bone /><div className="ux-skeleton-bars">{[36, 55, 42, 64, 72, 60, 84, 94, 83, 100].map((_, index) => <Bone key={index} className={`ux-bar-${index}`} />)}</div></div>
  </div>;
}

export function ToolSkeleton() {
  return <section aria-busy="true" className="ux-tool-loading"><div role="status" className="ux-loading-label"><Spinner /> Loading tool…</div><SkeletonCards /></section>;
}

export function AppSkeleton({ label = "Loading tools and market data…" }: { label?: string }) {
  const heading = useId();
  return <main className="ux-loading-shell" aria-busy="true" aria-labelledby={heading}>
    <div className="ux-loading-top" aria-hidden="true">
      <div className="ux-loading-nav"><Bone className="ux-skeleton-brand" /><div className="ux-loading-links"><Bone /><Bone /><Bone /></div><Bone className="ux-skeleton-avatar" /></div>
    </div>
    <div className="ux-loading-body">
      <div className="ux-loading-label" role="status" id={heading}><Spinner /> {label}</div>
      <div aria-hidden="true">
        <Bone className="ux-skeleton-heading" />
        <Bone className="ux-skeleton-subtitle" />
        <SkeletonCards />
      </div>
    </div>
  </main>;
}

export function ProgressLine() {
  return <div className="ux-progress" aria-hidden="true"><span /></div>;
}

export function useCalculationFeedback() {
  const [revision, setRevision] = useState(0);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (revision) toast.success("Results updated", { id: "calculation-updated", duration: 1800 });
  }, [revision]);
  useEffect(() => {
    if (!revision || reduced) return;
    const selector = ".chart-card, .longevity-result, .req-result, .result-card, .financial-number, .stat-card:not(.slider-wrap)";
    const results = [...document.querySelectorAll<HTMLElement>(".page-content " + selector.split(", ").join(", .page-content "))]
      .filter(element => {
        if (element.parentElement?.closest(selector)) return false;
        const rect = element.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < window.innerHeight;
      });
    const animations: Animation[] = [];
    for (const [i, result] of results.slice(0, 12).entries()) {
      if (typeof result.animate !== "function") continue;
      animations.push(result.animate(
        [{ opacity: .35, transform: "translateY(7px)" }, { opacity: 1, transform: "translateY(0)" }],
        { duration: MOTION.result, easing: MOTION.easing, delay: Math.min(i, 4) * 28, fill: "backwards" },
      ));
    }
    return () => animations.forEach(animation => animation.cancel());
  }, [revision, reduced]);
  return () => setRevision(value => value + 1);
}

export function localStorageWarning() {
  toast.warning("Changes could not be saved on this device", {
    id: "local-storage-warning", description: "Your current inputs are still available on this page, but may be lost after a reload.",
  });
}

export class PageErrorBoundary extends Component<{ children: ReactNode; fullPage?: boolean }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("Finance Tools could not render", error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className={`ux-error-panel ${this.props.fullPage ? "ux-error-full" : ""}`} role="alert">
      <AlertCircle size={28} aria-hidden="true" />
      <h2>Something went wrong</h2>
      <p>{this.props.fullPage ? "The application could not load. Reload the page to try again." : "This tool could not display its results. Try again, reload the app, or choose another tool."}</p>
      <button className="ux-retry-button" type="button" onClick={() => this.props.fullPage ? window.location.reload() : this.setState({ failed: false })}><RefreshCw size={15} aria-hidden="true" /> {this.props.fullPage ? "Reload app" : "Try again"}</button>
      {!this.props.fullPage && <button type="button" className="ux-secondary-retry" onClick={() => window.location.reload()}>Reload app</button>}
    </section>;
  }
}
