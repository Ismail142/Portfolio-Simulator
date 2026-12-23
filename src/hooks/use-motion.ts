import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";

export const MOTION = {
  exit: 150,
  result: 240,
  chart: 380,
  layout: 230,
  easing: "cubic-bezier(.2,.75,.25,1)",
} as const;

const query = "(prefers-reduced-motion: reduce)";
function readReducedMotion() {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}
function subscribeReducedMotion(notify: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(query);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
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
