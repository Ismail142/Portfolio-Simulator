import AnnualReturnsHeatmap from "./components/AnnualReturnsHeatmap";
import { useCalculationFeedback } from "./Feedback";
import { settings } from "./lib/settings";
import { useEffect, useMemo, useState } from "react";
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
import { USDGHS_RETURNS as RETURNS } from "./data/usdghsReturns";

type PeriodStat = {
  start: number;
  end: number;
  returns: number[];
  cagr: number;
  cumulative: number;
  avgAnnual: number;
};

function computeCAGR(returns: number[]): number {
  // returns are in percent, e.g. 17.88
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
  return wealth; // multiple of starting capital
}

function buildPeriods(window: number, years: number[], returnsByYear: Record<number, number>): PeriodStat[] {
  const out: PeriodStat[] = [];
  for (const start of years) {
    const returns: number[] = [];
    for (let y = start; y < start + window; y++) {
      if (!Number.isFinite(returnsByYear[y])) break;
      returns.push(returnsByYear[y]);
    }
    if (returns.length !== window) continue;
    const cagr = computeCAGR(returns);
    const cumulative = computeCumulative(returns);
    const avgAnnual = returns.reduce((s, r) => s + r, 0) / returns.length;
    out.push({ start, end: start + window - 1, returns, cagr, cumulative, avgAnnual });
  }
  return out;
}

const fmtPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
const fmtMult = (n: number) => `${n.toFixed(2)}×`;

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
        background: "var(--legacy-0a0a12)",
        border: "1px solid var(--legacy-1a1a28)",
        borderRadius: 8,
        padding: "8px 12px",
        fontFamily: "var(--app-font-ui)",
        fontSize: 12,
      }}
    >
      <div style={{ color: "var(--legacy-888)", marginBottom: 6, fontSize: 12, letterSpacing: 0.35 }}>
        {label}
      </div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color ?? "var(--legacy-00ff87)", lineHeight: 1.7 }}>
          {p.name}: {typeof p.value === "number" ? fmtPct(p.value) : p.value}
        </div>
      ))}
    </div>
  );
};

function buildBins(returns: number[]) {
  const edges = [-50, -30, -20, -10, 0, 10, 20, 30, 50, 80];
  const bins = edges.slice(0, -1).map((lo, i) => {
    const hi = edges[i + 1];
    const count = returns.filter((r) => r >= lo && r < hi).length;
    const label =
      i === 0
        ? `<${hi}%`
        : i === edges.length - 2
          ? `≥${lo}%`
          : `${lo} to ${hi}`;
    return { label, count, lo, hi };
  });
  bins[0].count += returns.filter((r) => r < edges[0]).length;
  // catch anything above last edge
  const lastHi = edges[edges.length - 1];
  const overflow = returns.filter((r) => r >= lastHi).length;
  if (overflow > 0) {
    bins[bins.length - 1].count += overflow;
  }
  return bins;
}

type MarketReturnsProps = {
  returnsByYear?: Record<number, number>;
  storageKey?: string;
  marketLabel?: string;
  description?: string;
};

export default function UsdGhsReturns({
  returnsByYear = RETURNS,
  storageKey = "usdghs-returns-duration",
  marketLabel = "USD/GHS",
  description,
}: MarketReturnsProps = {}) {
  const calculationUpdated = useCalculationFeedback();
  const YEARS = useMemo(() => Object.keys(returnsByYear).map(Number).sort((a, b) => a - b), [returnsByYear]);
  const MIN_YEAR = YEARS[0];
  const MAX_YEAR = YEARS[YEARS.length - 1];
  // A rolling window cannot cross a missing calendar year.
  const MAX_DURATION = useMemo(() => {
    let longest = 0;
    let run = 0;
    YEARS.forEach((year, index) => {
      run = index > 0 && year === YEARS[index - 1] + 1 ? run + 1 : 1;
      longest = Math.max(longest, run);
    });
    return longest;
  }, [YEARS]);

  // Cap default to available history
  const defaultDuration = Math.max(1, Math.min(5, MAX_DURATION));
  const [draftDuration, setDraftDuration] = useState<number | "">(defaultDuration);
  const [duration, setDuration] = useState(defaultDuration);
  const [selectedStart, setSelectedStart] = useState(MIN_YEAR);

  // Restore saved duration on mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = settings.getItem(storageKey);
      if (!raw) return;
      const n = Math.floor(Number(raw));
      if (!Number.isFinite(n) || n < 1 || n > MAX_DURATION) return;
      setDraftDuration(n);
      setDuration(n);
    } catch {
      /* ignore */
    }
  }, [storageKey, MAX_DURATION]);

  const allPeriods = useMemo(() => buildPeriods(duration, YEARS, returnsByYear), [duration, YEARS, returnsByYear]);

  const maxStart = MAX_YEAR - duration + 1;

  // Keep selectedStart valid when duration changes
  useEffect(() => {
    if (allPeriods.length === 0) return;
    const stillValid = allPeriods.some((p) => p.start === selectedStart);
    if (!stillValid) {
      const preferred = allPeriods[0];
      setSelectedStart(preferred.start);
    }
  }, [duration, allPeriods, selectedStart]);

  const sortedByCagr = useMemo(
    () => [...allPeriods].sort((a, b) => a.cagr - b.cagr),
    [allPeriods],
  );
  const worst = sortedByCagr[0];
  const best = sortedByCagr[sortedByCagr.length - 1];
  const average = useMemo(() => {
    if (allPeriods.length === 0) return null;
    const mean = allPeriods.reduce((s, p) => s + p.cagr, 0) / allPeriods.length;
    return allPeriods.reduce((closest, p) =>
      Math.abs(p.cagr - mean) < Math.abs(closest.cagr - mean) ? p : closest
    );
  }, [allPeriods]);

  // Full-history (all-time) stats — independent of the selected window duration
  const allTime = useMemo(() => {
    const returns = YEARS.map((y) => returnsByYear[y]);
    return {
      start: MIN_YEAR,
      end: MAX_YEAR,
      returns,
      cagr: computeCAGR(returns),
      cumulative: computeCumulative(returns),
      avgAnnual: returns.reduce((s, r) => s + r, 0) / returns.length,
    };
  }, [YEARS, MIN_YEAR, MAX_YEAR, returnsByYear]);

  const selected = useMemo(
    () => allPeriods.find((p) => p.start === selectedStart) ?? allPeriods[0],
    [allPeriods, selectedStart],
  );

  const annualBars = useMemo(
    () =>
      selected
        ? selected.returns.map((r, i) => ({
            year: selected.start + i,
            return: r,
          }))
        : [],
    [selected],
  );

  const bins = useMemo(
    () => (selected ? buildBins(selected.returns) : []),
    [selected],
  );

  const fullAnnualBars = useMemo(
    () => YEARS.map((y) => ({ year: y, return: returnsByYear[y] })),
    [YEARS, returnsByYear],
  );

  const cagrSeries = useMemo(
    () =>
      allPeriods.map((p) => ({
        start: p.start,
        cagr: +p.cagr.toFixed(2),
        end: p.end,
        cumulative: +p.cumulative.toFixed(2),
      })),
    [allPeriods],
  );

  const positiveCount = selected ? selected.returns.filter((r) => r >= 0).length : 0;
  const negativeCount = selected ? selected.returns.length - positiveCount : 0;

  const isDirty = Number(draftDuration) !== duration;

  const handleCalculate = () => {
    let n = Math.floor(Number(draftDuration) || defaultDuration);
    if (!Number.isFinite(n) || n < 1) n = 1;
    if (n > MAX_DURATION) n = MAX_DURATION;
    setDraftDuration(n);
    setDuration(n);
    try {
      settings.setItem(storageKey, String(n));
    } catch {
      /* ignore */
    }
    calculationUpdated();
  };

  const windowLabel = `${duration}-YR`;
  const windowLabelLong = `${duration}-year`;

  if (!selected || !best || !worst || !average) {
    return (
      <div style={{ fontFamily: "var(--app-font-ui)", color: "var(--legacy-888)", padding: 18 }}>
        Not enough historical data for a {duration}-year window.
      </div>
    );
  }

  return (
    <div style={{ fontFamily: "var(--app-font-ui)" }}>
      {description && <p style={{ color: "var(--legacy-888)", fontSize: 12, lineHeight: 1.6, margin: "0 0 18px" }}>{description}</p>}
      {/* Duration input + Calculate */}
      <div
        style={{
          background: "var(--legacy-0e0e18)",
          border: "1px solid var(--legacy-1a1a28)",
          borderRadius: 12,
          padding: "12px 14px",
          marginBottom: 18,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "flex-end",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 160 }}>
          <label
            style={{
              fontSize: 12,
              color: "var(--legacy-888)",
              letterSpacing: 0.17,
            }}
          >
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
              background: "var(--legacy-07070d)",
              border: "1px solid var(--legacy-1a1a28)",
              color: "var(--legacy-00ff87)",
              fontFamily: "var(--app-font-ui)",
              fontSize: 12,
              padding: "8px 10px",
              borderRadius: 6,
              outline: "none",
              textAlign: "right",
            }}
            onFocus={(e) => {
              e.currentTarget.style.borderColor = "var(--legacy-00ff87)";
              e.currentTarget.style.boxShadow = "0 0 0 2px color-mix(in srgb, var(--legacy-00ff87) 13.33%, transparent)";
            }}
            onBlur={(e) => {
              e.currentTarget.style.borderColor = "var(--legacy-1a1a28)";
              e.currentTarget.style.boxShadow = "none";
            }}
          />
          <span style={{ fontSize: 12, color: "var(--legacy-555)" }}>
            1 – {MAX_DURATION} (data {MIN_YEAR}–{MAX_YEAR})
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          {isDirty && (
            <span style={{ fontSize: 12, color: "var(--legacy-ffbe0b)", letterSpacing: 0.17 }}>
              Inputs changed — click Calculate
            </span>
          )}
          <button
            type="button"
            onClick={handleCalculate}
            disabled={!isDirty}
            style={{
              background: isDirty ? "var(--legacy-00ff87)" : "var(--legacy-1a1a28)",
              color: isDirty ? "var(--on-accent)" : "var(--legacy-555)",
              border: "none",
              padding: "10px 22px",
              borderRadius: 8,
              fontFamily: "var(--app-font-display)", fontWeight: 700,
              fontSize: 13,
              letterSpacing: 1.05,
              cursor: isDirty ? "pointer" : "not-allowed",
              boxShadow: isDirty ? "0 0 20px color-mix(in srgb, var(--legacy-00ff87) 26.67%, transparent)" : "none",
              transition: "all 0.15s",
            }}
          >
            CALCULATE
          </button>
        </div>
      </div>

      {/* Full history annual returns */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr)",
          gap: 14,
          marginBottom: 18,
        }}
      >
        <AnnualReturnsHeatmap data={fullAnnualBars} />

      </div>

      {/* Summary cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
          gap: 14,
          marginBottom: 18,
        }}
      >
        {[
          {
            title: `BEST ${windowLabel}`,
            startYear: best.start,
            period: `${best.start}–${best.end}`,
            value: fmtPct(best.cagr),
            sub: `${fmtMult(best.cumulative)} cumulative`,
            color: "var(--legacy-00ff87)",
            isAllTime: false,
          },
          {
            title: `AVERAGE ${windowLabel}`,
            startYear: average.start,
            period: `${average.start}–${average.end}`,
            value: fmtPct(average.cagr),
            sub: `${fmtMult(average.cumulative)} cumulative`,
            color: "var(--legacy-00d4ff)",
            isAllTime: false,
          },
          {
            title: `WORST ${windowLabel}`,
            startYear: worst.start,
            period: `${worst.start}–${worst.end}`,
            value: fmtPct(worst.cagr),
            sub: `${fmtMult(worst.cumulative)} cumulative`,
            color: "var(--legacy-ff6b6b)",
            isAllTime: false,
          },
          {
            title: "ALL-TIME",
            startYear: allTime.start,
            period: `${allTime.start}–${allTime.end}`,
            value: fmtPct(allTime.cagr),
            sub: `${fmtMult(allTime.cumulative)} cumulative`,
            color: "var(--legacy-ffbe0b)",
            isAllTime: true,
          },
        ].map((card) => (
          <div
            key={card.title}
            className="stat-card"
            style={{
              background: "var(--legacy-0e0e18)",
              border: "1px solid var(--legacy-1a1a28)",
              borderRadius: 12,
              padding: "12px 14px",
              cursor: "pointer",
              transition: "border-color 0.15s",
            }}
            onClick={() => {
              if (card.isAllTime) {
                setDraftDuration(MAX_DURATION);
                setDuration(MAX_DURATION);
                setSelectedStart(MIN_YEAR);
                try {
                  settings.setItem(storageKey, String(MAX_DURATION));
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
              (e.currentTarget as HTMLDivElement).style.borderColor = "var(--legacy-1a1a28)";
            }}
          >
            <div
              style={{
                fontFamily: "var(--app-font-display)", fontWeight: 700,
                fontSize: 12,
                letterSpacing: 0.7,
                color: "var(--legacy-666)",
                marginBottom: 8,
              }}
            >
              {card.title}
            </div>
            <div className="financial-number" style={{ fontSize: 17, color: card.color, fontWeight: 500, marginBottom: 4 }}>
              {card.value} <span className="financial-unit" style={{ fontSize: 12, color: "var(--legacy-888)" }}>CAGR</span>
            </div>
            <div style={{ fontSize: 12, color: "var(--legacy-888)" }}>
              {card.period} · {card.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Rolling CAGR overview */}
      <div
        className="section"
        style={{
          background: "var(--legacy-0a0a14)",
          border: "1px solid var(--legacy-15151f)",
          borderRadius: 14,
          padding: 18,
          marginBottom: 18,
        }}
      >
        <h2
          style={{
            fontFamily: "var(--app-font-display)", fontWeight: 700,
            fontSize: 13,
            letterSpacing: 1.05,
            color: "var(--legacy-888)",
            margin: "0 0 6px",
          }}
        >
          ROLLING {duration}-YEAR CAGR · ALL START YEARS
        </h2>
        <p style={{ color: "var(--legacy-666)", fontSize: 12, margin: "0 0 16px" }}>
          Each point is the annualized return of the {windowLabelLong} window beginning that year
          ({MIN_YEAR}–{maxStart}). Click a point or use the selector below to inspect a period.
        </p>
        <div style={{ width: "100%", height: 280 }}>
          <ResponsiveContainer>
            <LineChart
              data={cagrSeries}
              margin={{ top: 10, right: 16, bottom: 0, left: 0 }}
              onClick={(state) => {
                const start = Number(state.activeLabel);
                if (state.isTooltipActive && cagrSeries.some(point => point.start === start)) {
                  setSelectedStart(start);
                }
              }}
            >
              <CartesianGrid stroke="var(--legacy-1a1a28)" strokeDasharray="3 3" />
              <XAxis
                dataKey="start"
                stroke="var(--legacy-555)"
                tick={{ fill: "var(--legacy-666)", fontSize: 11 }}
                tickFormatter={(v) => String(v)}
              />
              <YAxis
                stroke="var(--legacy-555)"
                tick={{ fill: "var(--legacy-666)", fontSize: 11 }}
                tickFormatter={(v) => `${v}%`}
                domain={["auto", "auto"]}
              />
              <Tooltip content={<ChartTooltip />} position={{ y: 10 }} />
              <ReferenceLine y={average.cagr} stroke="color-mix(in srgb, var(--legacy-00d4ff) 26.67%, transparent)" strokeDasharray="4 4" />
              <Line
                type="monotone"
                dataKey="cagr"
                name={`${duration}-yr CAGR`}
                stroke="var(--legacy-00ff87)"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 5, fill: "var(--legacy-00ff87)" }}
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
          marginBottom: 14,
        }}
      >
        <span style={{ fontSize: 12, color: "var(--legacy-888)", letterSpacing: 0.52 }}>
          SELECT {duration}-YR WINDOW
        </span>
        <select
          value={selectedStart}
          onChange={(e) => setSelectedStart(Number(e.target.value))}
          style={{
            background: "var(--legacy-0e0e18)",
            border: "1px solid var(--legacy-1a1a28)",
            color: "var(--legacy-00ff87)",
            fontFamily: "var(--app-font-ui)",
            fontSize: 13,
            padding: "8px 12px",
            borderRadius: 8,
            outline: "none",
            cursor: "pointer",
          }}
        >
          {allPeriods.map((p) => (
            <option key={p.start} value={p.start}>
              {p.start} – {p.end} · CAGR {fmtPct(p.cagr)}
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
                background: selectedStart === b.start ? "color-mix(in srgb, var(--legacy-00ff87) 13.33%, transparent)" : "transparent",
                border: `1px solid ${selectedStart === b.start ? "var(--legacy-00ff87)" : "var(--legacy-333)"}`,
                color: selectedStart === b.start ? "var(--legacy-00ff87)" : "var(--legacy-888)",
                padding: "6px 12px",
                borderRadius: 6,
                fontFamily: "var(--app-font-ui)",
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
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 140px), 1fr))",
          gap: 12,
          marginBottom: 18,
        }}
      >
        {[
          { label: "CAGR", value: fmtPct(selected.cagr), color: "var(--legacy-00ff87)" },
          { label: "CUMULATIVE", value: fmtMult(selected.cumulative), color: "var(--legacy-00d4ff)" },
          { label: "AVG ANNUAL", value: fmtPct(selected.avgAnnual), color: "var(--legacy-ffbe0b)" },
          {
            label: "UP YEARS",
            value: `${positiveCount}/${duration}`,
            color: positiveCount >= Math.ceil(duration * 0.67) ? "var(--legacy-00ff87)" : "var(--legacy-ff6b6b)",
          },
        ].map((s) => (
          <div
            key={s.label}
            style={{
              background: "var(--legacy-0e0e18)",
              border: "1px solid var(--legacy-1a1a28)",
              borderRadius: 10,
              padding: "12px 14px",
            }}
          >
            <div style={{ fontSize: 12, color: "var(--legacy-666)", letterSpacing: 0.35, marginBottom: 4 }}>
              {s.label}
            </div>
            <div className="financial-number" style={{ fontSize: 14, color: s.color }}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Two histograms / charts side by side */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
          gap: 14,
        }}
      >
        {/* Annual returns bar chart (year by year) */}
        <div
          style={{
            background: "var(--legacy-0a0a14)",
            border: "1px solid var(--legacy-15151f)",
            borderRadius: 14,
            padding: 16,
          }}
        >
          <h2
            style={{
              fontFamily: "var(--app-font-display)", fontWeight: 700,
              fontSize: 13,
              letterSpacing: 1.05,
              color: "var(--legacy-888)",
              margin: "0 0 6px",
            }}
          >
            ANNUAL RETURNS · {selected.start}–{selected.end}
          </h2>
          <p style={{ color: "var(--legacy-666)", fontSize: 12, margin: "0 0 14px" }}>
            Year-by-year {marketLabel} return in this window
          </p>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={annualBars} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--legacy-1a1a28)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="year"
                  stroke="var(--legacy-555)"
                  tick={{ fill: "var(--legacy-666)", fontSize: 10 }}
                  interval={Math.max(0, Math.floor(duration / 8) - 1)}
                />
                <YAxis
                  stroke="var(--legacy-555)"
                  tick={{ fill: "var(--legacy-666)", fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip content={<ChartTooltip />} position={{ y: 10 }} />
                <ReferenceLine y={0} stroke="var(--legacy-444)" />
                <Bar dataKey="return" name="Return" radius={[2, 2, 0, 0]}>
                  {annualBars.map((d, i) => (
                    <Cell key={i} fill={d.return >= 0 ? "var(--legacy-00ff87)" : "var(--legacy-ff6b6b)"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Distribution histogram */}
        <div
          style={{
            background: "var(--legacy-0a0a14)",
            border: "1px solid var(--legacy-15151f)",
            borderRadius: 14,
            padding: 16,
          }}
        >
          <h2
            style={{
              fontFamily: "var(--app-font-display)", fontWeight: 700,
              fontSize: 13,
              letterSpacing: 1.05,
              color: "var(--legacy-888)",
              margin: "0 0 6px",
            }}
          >
            RETURN DISTRIBUTION · {selected.start}–{selected.end}
          </h2>
          <p style={{ color: "var(--legacy-666)", fontSize: 12, margin: "0 0 14px" }}>
            How many years fell into each return bucket
          </p>
          <div style={{ width: "100%", height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={bins} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--legacy-1a1a28)" strokeDasharray="3 3" />
                <XAxis
                  dataKey="label"
                  stroke="var(--legacy-555)"
                  tick={{ fill: "var(--legacy-666)", fontSize: 10 }}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={50}
                />
                <YAxis
                  stroke="var(--legacy-555)"
                  tick={{ fill: "var(--legacy-666)", fontSize: 11 }}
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
                          background: "var(--legacy-0a0a12)",
                          border: "1px solid var(--legacy-1a1a28)",
                          borderRadius: 8,
                          padding: "8px 12px",
                          fontFamily: "var(--app-font-ui)",
                          fontSize: 12,
                        }}
                      >
                        <div style={{ color: "var(--legacy-888)", marginBottom: 4 }}>{d.label}</div>
                        <div style={{ color: "var(--legacy-00ff87)" }}>
                          {d.count} year{d.count !== 1 ? "s" : ""}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" name="Years" radius={[3, 3, 0, 0]}>
                  {bins.map((b, i) => (
                    <Cell
                      key={i}
                      fill={b.hi <= 0 ? "var(--legacy-ff6b6b)" : b.lo >= 20 ? "var(--legacy-00ff87)" : "var(--legacy-00d4ff)"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <p
        style={{
          textAlign: "center",
          color: "var(--legacy-444)",
          fontSize: 12,
          marginTop: 32,
          letterSpacing: 0.35,
        }}
      >
        {marketLabel} annual returns {MIN_YEAR}–{MAX_YEAR} · {duration}-year rolling windows · For
        illustrative purposes only · Not financial advice
      </p>
    </div>
  );
}
