import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";

export const MOTION = {
  exit: 280,
  result: 420,
  chart: 700,
  layout: 430,
  easing: "cubic-bezier(.2,.65,.25,1)",
} as const;

const query = "(prefers-reduced-motion: reduce)";
function readReducedMotion() {
  if (typeof window === "undefined") return true;
  const preference = document.documentElement.dataset.motionPreference;
  if (preference === "full") return false;
  if (preference === "reduced") return true;
  return typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}
function subscribeReducedMotion(notify: () => void) {
  if (typeof window === "undefined") return () => {};
  const media = typeof window.matchMedia === "function" ? window.matchMedia(query) : null;
  media?.addEventListener("change", notify);
  window.addEventListener("finance-motion-change", notify);
  return () => {
    media?.removeEventListener("change", notify);
    window.removeEventListener("finance-motion-change", notify);
  };
}

export function useReducedMotion() {
  return useSyncExternalStore(subscribeReducedMotion, readReducedMotion, () => true);
}

/** Retain only the visual exit. The caller must make closing UI inert immediately. */
export function useExitPresence(open: boolean) {
  const reduced = useReducedMotion();
  const [retained, setRetained] = useState(open);
  useLayoutEffect(() => {
    if (open) setRetained(true);
    else if (reduced) setRetained(false);
  }, [open, reduced]);
  useEffect(() => {
    if (open || reduced || !retained) return;
    const timer = window.setTimeout(() => setRetained(false), MOTION.exit);
    return () => window.clearTimeout(timer);
  }, [open, reduced, retained]);
  return open || (!reduced && retained);
}

/** Recharts must opt out explicitly: CSS alone cannot stop JS animations. */
export function useChartMotion() {
  const reduced = useReducedMotion();
  return {
    isAnimationActive: !reduced,
    animationBegin: 0,
    animationDuration: MOTION.chart,
    animationEasing: "ease-out" as const,
  };
}
