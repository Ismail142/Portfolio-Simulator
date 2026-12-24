import { useId, useLayoutEffect, useRef, useState } from "react";
import { MOTION, useReducedMotion } from "../hooks/use-motion";
type AnnualReturn = { year: number; return: number };
function band(value: number) {
  if (value === 0) return "neutral";
  return (value < 0 ? "negative" : "positive") + (Math.abs(value) >= 20 ? "-strong" : Math.abs(value) >= 10 ? "-medium" : "-soft");
}
export default function AnnualReturnsHeatmap({ data }: { data: AnnualReturn[] }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const reduced = useReducedMotion();
  const grid = useRef<HTMLDivElement>(null);
  const previousHeight = useRef<number | null>(null);
  const running = useRef<Animation | null>(null);
  const toggleHistory = () => {
    previousHeight.current = grid.current?.getBoundingClientRect().height ?? null;
    setExpanded(value => !value);
  };
  useLayoutEffect(() => {
    const element = grid.current;
    const from = previousHeight.current;
    previousHeight.current = null;
    running.current?.cancel();
    running.current = null;
    if (!element || from === null || reduced || typeof element.animate !== "function") return;
    const to = element.getBoundingClientRect().height;
    if (Math.abs(from - to) < 1) return;
    running.current = element.animate(
      [{ height: `${from}px` }, { height: `${to}px` }],
      { duration: MOTION.layout, easing: MOTION.easing },
    );
    return () => running.current?.cancel();
  }, [expanded, reduced]);
  const sorted = data.filter(d => Number.isFinite(d.return) && Number.isFinite(d.year)).sort((a, b) => a.year - b.year);
  const visible = expanded ? sorted : sorted.slice(-10);
  return <section className="annual-heatmap" aria-labelledby={id}>
    <h2 id={id}>FULL HISTORY ANNUAL RETURNS {sorted.length > 0 && <span>· {sorted[0].year}–{sorted.at(-1)?.year}</span>}</h2>
    <p className="heatmap-summary">{visible.length ? `Showing ${visible[0].year}–${visible.at(-1)?.year} · ${visible.length} of ${sorted.length} available years` : "No annual returns available."}</p>
    <div ref={grid} className="heatmap-motion"><div className="heatmap-grid" role="list">
      {visible.map(d => <div role="listitem" key={d.year} className={`heatmap-cell ${band(d.return)}`}>
        <span>{d.year}{d.year === new Date().getFullYear() ? " YTD" : ""}</span><strong>{d.return > 0 ? "+" : ""}{d.return.toFixed(2)}%</strong>
      </div>)}
    </div></div>
    <div className="heatmap-footer">
      <div className="heatmap-legend" aria-label="Color scale: negative to positive; stronger color means larger magnitude">
        <span>Negative</span>{["negative-strong","negative-medium","negative-soft","neutral","positive-soft","positive-medium","positive-strong"].map(b => <i key={b} className={b} aria-hidden="true" />)}<span>Positive</span>
      </div>
      {sorted.length > 10 && <button type="button" aria-expanded={expanded} onClick={toggleHistory}>{expanded ? "Show Recent Years" : "View All History"} {expanded ? "↑" : "↓"}</button>}
    </div>
  </section>;
}
