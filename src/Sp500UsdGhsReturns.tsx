import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RETURNS as SP500 } from "./data/historicalReturns";
import { USDGHS_RETURNS } from "./data/usdghsReturns";

const USD_YEARS = Object.keys(USDGHS_RETURNS)
  .map(Number)
  .sort((a, b) => a - b);

const MIN_YEAR = USD_YEARS[0];
const MAX_YEAR = Math.min(
  USD_YEARS[USD_YEARS.length - 1],
  Math.max(...Object.keys(SP500).map(Number)),
);

const OVERLAP_YEARS = USD_YEARS.filter((y) => y >= MIN_YEAR && y <= MAX_YEAR && SP500[y] != null);

const STORAGE_KEY = "sp500-usdghs-duration";
const MAX_DURATION = OVERLAP_YEARS.length;

type PeriodStat = {
  start: number;
  end: number;
  spReturns: number[];
  ghsReturns: number[];
  combinedReturns: number[];
  spCagr: number;
  ghsCagr: number;
  combinedCagr: number;
  cumulative: number;
};

function computeCAGR(returns: number[]): number {
  if (returns.length === 0) return 0;
  let wealth = 1;
  for (const r of returns) {
    wealth *= 1 + r / 100;
  }
  return (Math.pow(wealth, 1 / returns.length) - 1) * 100;
}

function computeCumulative(returns: number[]): number {
  let wealth = 1;
  for (const r of returns) {
    wealth *= 1 + r / 100;
  }
  return wealth;
}

function ghsAdjustedReturn(sp: number, usdGhs: number): number {
  return ((1 + sp / 100) * (1 + usdGhs / 100) - 1) * 100;
}

function buildPeriods(window: number): PeriodStat[] {
  const maxStartIdx = OVERLAP_YEARS.length - window;
  const out: PeriodStat[] = [];
  for (let i = 0; i <= maxStartIdx; i++) {
    const years = OVERLAP_YEARS.slice(i, i + window);
    const spReturns = years.map((y) => SP500[y] ?? 0);
    const ghsReturns = years.map((y) => USDGHS_RETURNS[y] ?? 0);
    const combinedReturns = years.map((y) =>
      ghsAdjustedReturn(SP500[y] ?? 0, USDGHS_RETURNS[y] ?? 0),
    );
    out.push({
      start: years[0],
      end: years[years.length - 1],
      spReturns,
      ghsReturns,
      combinedReturns,
      spCagr: computeCAGR(spReturns),
      ghsCagr: computeCAGR(ghsReturns),
      combinedCagr: computeCAGR(combinedReturns),
      cumulative: computeCumulative(combinedReturns),
    });
  }
  return out;
}

const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
const fmtMult = (n: number) => `${n.toFixed(2)}×`;

function buildBins(returns: number[]) {
  const edges = [-40, -20, -10, 0, 10, 20, 30, 50, 80];
  const bins = edges.slice(0, -1).map((lo, i) => {
    const hi = edges[i + 1];
    const count = returns.filter((r) => r >= lo && r < hi).length;
    const label =
      i === 0 ? `<${hi}%` : i === edges.length - 2 ? `≥${lo}%` : `${lo} to ${hi}`;
    return { label, count, lo, hi };
  });
  const lastHi = edges[edges.length - 1];
  const overflow = returns.filter((r) => r >= lastHi).length;
  if (overflow > 0) bins[bins.length - 1].count += overflow;
  return bins;
}

type TipPayload = { name?: string; value?: number; color?: string; payload?: Record<string, unknown> };

const ChartTooltip = ({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TipPayload[];
  label?: number | string;
}) => {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: "#0a0a12",
        border: "1px solid #1a1a28",
        borderRadius: 8,
        padding: "10px 14px",
        fontFamily: "'DM Mono', monospace",
        fontSize: 12,
      }}
    >
      <div style={{ color: "#888", marginBottom: 6, fontSize: 11, letterSpacing: 1 }}>
        {label}
      </div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color ?? "#00ff87", lineHeight: 1.7 }}>
          {p.name}: {typeof p.value === "number" ? fmtPct(p.value) : p.value}
        </div>
      ))}
    </div>
  );
};

export default function Sp500UsdGhsReturns() {

  // Scroll full-history charts to the current (most recent) year on mount
  useEffect(() => {
    const scrollToEnd = () => {
      const scrollers = document.querySelectorAll('[data-full-history-scroll]');
      scrollers.forEach((el) => {
        (el as HTMLElement).scrollLeft = (el as HTMLElement).scrollWidth;
      });
    };
    // Run after layout so scrollWidth is accurate
    const id = requestAnimationFrame(scrollToEnd);
    const t = setTimeout(scrollToEnd, 100);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(t);
    };
  }, []);
  const [draftDuration, setDraftDuration] = useState<number | "">(Math.min(5, MAX_DURATION));
  const [duration, setDuration] = useState(Math.min(5, MAX_DURATION));
  const [selectedStart, setSelectedStart] = useState(OVERLAP_YEARS[0]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const n = Math.floor(Number(raw));
        if (Number.isFinite(n) && n >= 1 && n <= MAX_DURATION) {
          setDraftDuration(n);
          setDuration(n);
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  const allPeriods = useMemo(() => buildPeriods(duration), [duration]);

  const maxStart = OVERLAP_YEARS.length > 0 ? OVERLAP_YEARS[OVERLAP_YEARS.length - duration] : MIN_YEAR;

  useEffect(() => {
    if (allPeriods.length === 0) return;
    const stillValid = allPeriods.some((p) => p.start === selectedStart);
    if (!stillValid) setSelectedStart(allPeriods[0].start);
  }, [duration, allPeriods, selectedStart]);

  const sortedByCagr = useMemo(
    () => [...allPeriods].sort((a, b) => a.combinedCagr - b.combinedCagr),
    [allPeriods],
  );
  const worst = sortedByCagr[0];
  const best = sortedByCagr[sortedByCagr.length - 1];
  const average = useMemo(() => {
    if (allPeriods.length === 0) return null;
    const mean = allPeriods.reduce((s, p) => s + p.combinedCagr, 0) / allPeriods.length;
    return allPeriods.reduce((closest, p) =>
      Math.abs(p.combinedCagr - mean) < Math.abs(closest.combinedCagr - mean) ? p : closest
    );
  }, [allPeriods]);

  const allTime = useMemo(() => {
    const combined = OVERLAP_YEARS.map((y) =>
      ghsAdjustedReturn(SP500[y] ?? 0, USDGHS_RETURNS[y] ?? 0),
    );
    return {
      start: MIN_YEAR,
      end: MAX_YEAR,
      cagr: computeCAGR(combined),
      cumulative: computeCumulative(combined),
    };
  }, []);

  const selected = useMemo(
    () => allPeriods.find((p) => p.start === selectedStart) ?? allPeriods[0],
    [allPeriods, selectedStart],
  );

  const fullLine = useMemo(
    () =>
      OVERLAP_YEARS.map((y) => ({
        year: y,
        sp: SP500[y] ?? 0,
        ghs: USDGHS_RETURNS[y] ?? 0,
        combined: ghsAdjustedReturn(SP500[y] ?? 0, USDGHS_RETURNS[y] ?? 0),
      })),
    [],
  );

  const fullAnnualBars = useMemo(
    () =>
      OVERLAP_YEARS.map((y) => ({
        year: y,
        return: ghsAdjustedReturn(SP500[y] ?? 0, USDGHS_RETURNS[y] ?? 0),
      })),
    [],
  );

  const selectedAnnualBars = useMemo(
    () =>
      selected
        ? selected.combinedReturns.map((r, i) => ({
            year: selected.start + i,
            return: r,
          }))
        : [],
    [selected],
  );

  const selectedBins = useMemo(
    () => (selected ? buildBins(selected.combinedReturns) : []),
    [selected],
  );

  const cagrSeries = useMemo(
    () =>
      allPeriods.map((p) => ({
        start: p.start,
        cagr: +p.combinedCagr.toFixed(2),
        end: p.end,
      })),
    [allPeriods],
  );

  const isDirty = Number(draftDuration) !== duration;

  const handleCalculate = () => {
    let n = Math.floor(Number(draftDuration) || 5);
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > MAX_DURATION) n = MAX_DURATION;
    setDraftDuration(n);
    setDuration(n);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(n));
    } catch {
      /* ignore */
    }
  };

  const windowLabel = `${duration}-YR`;
  const windowLabelLong = `${duration}-year`;

  if (OVERLAP_YEARS.length < 2 || !selected || !best || !worst || !average) {
    return (
      <div style={{ fontFamily: "'DM Mono', monospace", color: "#888", padding: 24 }}>
        Not enough overlapping data between S&P 500 and USD/GHS.
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "'DM Mono', monospace" }}>
      {/* Duration input */}
      <div
        style={{
          background: "#0e0e18",
          border: "1px solid #1a1a28",
          borderRadius: 12,
          padding: "18px 20px",
          marginBottom: 22,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          gap: 16,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 160 }}>
          <label style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
            WINDOW DURATION (YEARS)
          </label>
          <input
            type="number"
            className="num-input"
            min={1}
            max={MAX_DURATION}
            value={draftDuration}
            onChange={(e) => {
              const v = e.target.value;
              if (v === "") {
                setDraftDuration("");
                return;
              }
              const n = Math.floor(Number(v));
              if (!Number.isFinite(n)) return;
              setDraftDuration(n);
            }}
            style={{
              width: 120,
              background: "#07070d",
              border: "1px solid #1a1a28",
              color: "#00ff87",
              fontFamily: "'DM Mono', monospace",
              fontSize: 15,
              padding: "8px 10px",
              borderRadius: 6,
              outline: "none",
              textAlign: "right",
            }}
          />
          <span style={{ fontSize: 11, color: "#555" }}>
            1 – {MAX_DURATION} (overlap {MIN_YEAR}–{MAX_YEAR})
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {isDirty && (
            <span style={{ fontSize: 12, color: "#ffbe0b", letterSpacing: 0.5 }}>
              Inputs changed — click Calculate
            </span>
          )}
          <button
            type="button"
            onClick={handleCalculate}
            disabled={!isDirty}
            style={{
              background: isDirty ? "#00ff87" : "#1a1a28",
              color: isDirty ? "#050510" : "#555",
              border: "none",
              padding: "12px 28px",
              borderRadius: 8,
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 16,
              letterSpacing: 3,
              cursor: isDirty ? "pointer" : "not-allowed",
            }}
          >
            CALCULATE
          </button>
        </div>
      </div>

      {/* Best / Average / Worst / All-time cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 14,
          marginBottom: 22,
        }}
      >
        {[
          {
            title: `BEST ${windowLabel}`,
            startYear: best.start,
            period: `${best.start}–${best.end}`,
            value: fmtPct(best.combinedCagr),
            sub: `${fmtMult(best.cumulative)} cumulative (GHS-adj)`,
            color: "#00ff87",
            isAllTime: false,
          },
          {
            title: `AVERAGE ${windowLabel}`,
            startYear: average.start,
            period: `${average.start}–${average.end}`,
            value: fmtPct(average.combinedCagr),
            sub: `${fmtMult(average.cumulative)} cumulative (GHS-adj)`,
            color: "#00d4ff",
            isAllTime: false,
          },
          {
            title: `WORST ${windowLabel}`,
            startYear: worst.start,
            period: `${worst.start}–${worst.end}`,
            value: fmtPct(worst.combinedCagr),
            sub: `${fmtMult(worst.cumulative)} cumulative (GHS-adj)`,
            color: "#ff6b6b",
            isAllTime: false,
          },
          {
            title: "ALL-TIME",
            startYear: allTime.start,
            period: `${allTime.start}–${allTime.end}`,
            value: fmtPct(allTime.cagr),
            sub: `${fmtMult(allTime.cumulative)} cumulative (GHS-adj)`,
            color: "#ffbe0b",
            isAllTime: true,
          },
        ].map((card) => (
          <div
            key={card.title}
            style={{
              background: "#0e0e18",
              border: "1px solid #1a1a28",
              borderRadius: 12,
              padding: "18px 20px",
              cursor: "pointer",
              transition: "border-color 0.15s",
            }}
            onClick={() => {
              if (card.isAllTime) {
                setDraftDuration(MAX_DURATION);
                setDuration(MAX_DURATION);
                setSelectedStart(MIN_YEAR);
                try {
                  window.localStorage.setItem(STORAGE_KEY, String(MAX_DURATION));
                } catch {
                  /* ignore */
                }
              } else {
                setSelectedStart(card.startYear);
              }
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLDivElement).style.borderColor = card.color;
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLDivElement).style.borderColor = "#1a1a28";
            }}
          >
            <div
              style={{
                fontFamily: "'Bebas Neue', sans-serif",
                fontSize: 12,
                letterSpacing: 2,
                color: "#666",
                marginBottom: 8,
              }}
            >
              {card.title}
            </div>
            <div style={{ fontSize: 22, color: card.color, fontWeight: 500, marginBottom: 4 }}>
              {card.value} <span style={{ fontSize: 13, color: "#888" }}>CAGR</span>
            </div>
            <div style={{ fontSize: 12, color: "#888" }}>
              {card.period} · {card.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Rolling CAGR */}
      <div
        style={{
          background: "#0a0a14",
          border: "1px solid #15151f",
          borderRadius: 14,
          padding: 22,
          marginBottom: 22,
        }}
      >
        <h2
          style={{
            fontFamily: "'Bebas Neue', sans-serif",
            fontSize: 14,
            letterSpacing: 3,
            color: "#888",
            margin: "0 0 6px",
          }}
        >
          ROLLING {duration}-YEAR GHS-ADJUSTED CAGR · ALL START YEARS
        </h2>
        <p style={{ color: "#666", fontSize: 12, margin: "0 0 16px" }}>
          Each point is the annualized GHS-adjusted return of the {windowLabelLong} window beginning that year.
        </p>
        <div style={{ width: "100%", height: 280 }}>
          <ResponsiveContainer>
            <LineChart
              data={cagrSeries}
              margin={{ top: 10, right: 16, bottom: 0, left: 0 }}
              onClick={(state) => {
                if (state?.activePayload?.[0]?.payload?.start) {
                  setSelectedStart(state.activePayload[0].payload.start as number);
                }
              }}
            >
              <CartesianGrid stroke="#1a1a28" strokeDasharray="3 3" />
              <XAxis dataKey="start" stroke="#555" tick={{ fill: "#666", fontSize: 11 }} />
              <YAxis
                stroke="#555"
                tick={{ fill: "#666", fontSize: 11 }}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip content={<ChartTooltip />} position={{ y: 10 }} />
              <ReferenceLine y={average.combinedCagr} stroke="#00d4ff44" strokeDasharray="4 4" />
              <Line
                type="monotone"
                dataKey="cagr"
                name={`${duration}-yr GHS-adj CAGR`}
                stroke="#ffbe0b"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5, fill: "#ffbe0b" }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Period selector */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <span style={{ fontSize: 12, color: "#888", letterSpacing: 1.5 }}>
          SELECT {duration}-YR WINDOW
        </span>
        <select
          value={selectedStart}
          onChange={(e) => setSelectedStart(Number(e.target.value))}
          style={{
            background: "#0e0e18",
            border: "1px solid #1a1a28",
            color: "#00ff87",
            fontFamily: "'DM Mono', monospace",
            fontSize: 14,
            padding: "8px 12px",
            borderRadius: 8,
            outline: "none",
            cursor: "pointer",
          }}
        >
          {allPeriods.map((p) => (
            <option key={p.start} value={p.start}>
              {p.start} – {p.end} · GHS-adj {fmtPct(p.combinedCagr)}
            </option>
          ))}
        </select>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {[
            { label: "Best", start: best.start },
            { label: "Average", start: average.start },
            { label: "Worst", start: worst.start },
          ].map((b) => (
            <button
              key={b.label}
              type="button"
              onClick={() => setSelectedStart(b.start)}
              style={{
                background: selectedStart === b.start ? "#00ff8722" : "transparent",
                border: `1px solid ${selectedStart === b.start ? "#00ff87" : "#333"}`,
                color: selectedStart === b.start ? "#00ff87" : "#888",
                padding: "6px 12px",
                borderRadius: 6,
                fontFamily: "'DM Mono', monospace",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>

      {/* Selected period stats */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 12,
          marginBottom: 22,
        }}
      >
        {[
          { label: "S&P CAGR", value: fmtPct(selected.spCagr), color: "#00ff87" },
          { label: "USD/GHS CAGR", value: fmtPct(selected.ghsCagr), color: "#00d4ff" },
          { label: "GHS-ADJ CAGR", value: fmtPct(selected.combinedCagr), color: "#ffbe0b" },
          { label: "CUMULATIVE", value: fmtMult(selected.cumulative), color: "#ffbe0b" },
        ].map((s) => (
          <div
            key={s.label}
            style={{
              background: "#0e0e18",
              border: "1px solid #1a1a28",
              borderRadius: 10,
              padding: "14px 16px",
            }}
          >
            <div style={{ fontSize: 11, color: "#666", letterSpacing: 1, marginBottom: 4 }}>
              {s.label}
            </div>
            <div style={{ fontSize: 18, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Selected window charts */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 18,
          marginBottom: 22,
        }}
      >
        <div
          style={{
            background: "#0a0a14",
            border: "1px solid #15151f",
            borderRadius: 14,
            padding: 20,
          }}
        >
          <h2
            style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 14,
              letterSpacing: 3,
              color: "#888",
              margin: "0 0 6px",
            }}
          >
            ANNUAL RETURNS · {selected.start}–{selected.end}
          </h2>
          <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
            Year-by-year GHS-adjusted return in this window
          </p>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={selectedAnnualBars} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#1a1a28" strokeDasharray="3 3" />
                <XAxis
                  dataKey="year"
                  stroke="#555"
                  tick={{ fill: "#666", fontSize: 10 }}
                  interval={Math.max(0, Math.floor(duration / 8) - 1)}
                />
                <YAxis
                  stroke="#555"
                  tick={{ fill: "#666", fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip content={<ChartTooltip />} position={{ y: 10 }} />
                <ReferenceLine y={0} stroke="#444" />
                <Bar dataKey="return" name="GHS-adjusted" radius={[2, 2, 0, 0]}>
                  {selectedAnnualBars.map((d, i) => (
                    <Cell key={i} fill={d.return >= 0 ? "#ffbe0b" : "#ff6b6b"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div
          style={{
            background: "#0a0a14",
            border: "1px solid #15151f",
            borderRadius: 14,
            padding: 20,
          }}
        >
          <h2
            style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 14,
              letterSpacing: 3,
              color: "#888",
              margin: "0 0 6px",
            }}
          >
            RETURN DISTRIBUTION · {selected.start}–{selected.end}
          </h2>
          <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
            How many years fell into each GHS-adjusted return bucket
          </p>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={selectedBins} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#1a1a28" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  stroke="#555"
                  tick={{ fill: "#666", fontSize: 10 }}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={50}
                />
                <YAxis
                  stroke="#555"
                  tick={{ fill: "#666", fontSize: 11 }}
                  allowDecimals={false}
                />
                <Tooltip
                  position={{ y: 10 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as { label: string; count: number };
                    return (
                      <div
                        style={{
                          background: "#0a0a12",
                          border: "1px solid #1a1a28",
                          borderRadius: 8,
                          padding: "10px 14px",
                          fontFamily: "'DM Mono', monospace",
                          fontSize: 12,
                        }}
                      >
                        <div style={{ color: "#888", marginBottom: 4 }}>{d.label}</div>
                        <div style={{ color: "#ffbe0b" }}>
                          {d.count} year{d.count !== 1 ? "s" : ""}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" name="Years" radius={[3, 3, 0, 0]}>
                  {selectedBins.map((b, i) => (
                    <Cell
                      key={i}
                      fill={b.hi <= 0 ? "#ff6b6b" : b.lo >= 20 ? "#00ff87" : "#ffbe0b"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full history charts */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 18,
          marginBottom: 22,
        }}
      >
        <div
          style={{
            background: "#0a0a14",
            border: "1px solid #15151f",
            borderRadius: 14,
            padding: 20,
          }}
        >
          <h2
            style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 14,
              letterSpacing: 3,
              color: "#888",
              margin: "0 0 6px",
            }}
          >
            FULL HISTORY ANNUAL RETURNS · {MIN_YEAR}–{MAX_YEAR}
          </h2>
          <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
            Year-by-year GHS-adjusted return for the entire overlapping history
          </p>
          <div data-full-history-scroll style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <div style={{ minWidth: Math.max(640, OVERLAP_YEARS.length * 8), height: 280 }}>
              <ResponsiveContainer>
                <BarChart data={fullAnnualBars} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#1a1a28" strokeDasharray="3 3" />
                <XAxis
                  dataKey="year"
                  stroke="#555"
                  tick={{ fill: "#666", fontSize: 10 }}
                  interval={Math.max(0, Math.floor(OVERLAP_YEARS.length / 8) - 1)}
                />
                <YAxis
                  stroke="#555"
                  tick={{ fill: "#666", fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip content={<ChartTooltip />} position={{ y: 10 }} />
                <ReferenceLine y={0} stroke="#444" />
                <Bar dataKey="return" name="GHS-adjusted" radius={[2, 2, 0, 0]}>
                  {fullAnnualBars.map((d, i) => (
                    <Cell key={i} fill={d.return >= 0 ? "#ffbe0b" : "#ff6b6b"} />
                  ))}
                </Bar>
              </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div
          style={{
            background: "#0a0a14",
            border: "1px solid #15151f",
            borderRadius: 14,
            padding: 20,
          }}
        >
          <h2
            style={{
              fontFamily: "'Bebas Neue', sans-serif",
              fontSize: 14,
              letterSpacing: 3,
              color: "#888",
              margin: "0 0 6px",
            }}
          >
            FULL HISTORY LINE · {MIN_YEAR}–{MAX_YEAR}
          </h2>
          <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
            Year-by-year returns. GHS-adjusted ≈ local-currency return of holding S&P 500.
          </p>
          <div data-full-history-scroll style={{ width: "100%", overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
            <div style={{ minWidth: Math.max(640, OVERLAP_YEARS.length * 8), height: 280 }}>
              <ResponsiveContainer>
              <LineChart data={fullLine} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#1a1a28" strokeDasharray="3 3" />
                <XAxis dataKey="year" stroke="#555" tick={{ fill: "#666", fontSize: 11 }} />
                <YAxis stroke="#555" tick={{ fill: "#666", fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                <Tooltip content={<ChartTooltip />} position={{ y: 10 }} />
                <ReferenceLine y={0} stroke="#444" />
                <Line type="monotone" dataKey="sp" name="S&P 500" stroke="#00ff87" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="ghs" name="USD/GHS" stroke="#00d4ff" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="combined" name="GHS-adjusted" stroke="#ffbe0b" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      <p
        style={{
          textAlign: "center",
          color: "#444",
          fontSize: 11,
          marginTop: 32,
          letterSpacing: 1,
        }}
      >
        Combined S&P 500 + USD/GHS · Overlap {MIN_YEAR}–{MAX_YEAR} · GHS-adjusted for local-currency
        view · For illustrative purposes only · Not financial advice
      </p>
    </div>
  );
}
