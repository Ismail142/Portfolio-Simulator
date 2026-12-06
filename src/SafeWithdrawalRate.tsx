import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RETURNS } from "./data/historicalReturns";
import { WITHDRAWAL_RATES as RATES } from "./data/rates";

const YEARS = Object.keys(RETURNS)
  .map(Number)
  .sort((a, b) => a - b);

const MIN_YEAR = YEARS[0];
const MAX_YEAR = YEARS[YEARS.length - 1];

const MAX_DURATION = MAX_YEAR - MIN_YEAR + 1;
const isValidDuration = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_DURATION;
const SUCCESS_THRESHOLDS = [90, 95, 99, 100];
const STORAGE_KEY = "swr-explorer-inputs";

const fmt = (n: number) =>
  n >= 1_000_000
    ? `$${(n / 1_000_000).toFixed(2)}M`
    : n >= 1000
      ? `$${(n / 1000).toFixed(2)}K`
      : `$${n.toFixed(2)}`;

const fmtGHS = (n: number, er: number | null): string | null => {
  if (!er || er <= 0) return null;
  const v = n * er;
  return v >= 1_000_000
    ? `₵${(v / 1_000_000).toFixed(2)}M`
    : v >= 1000
      ? `₵${(v / 1000).toFixed(2)}K`
      : `₵${v.toFixed(2)}`;
};

type PeriodResult = {
  startYear: number;
  success: boolean;
  endBalance: number; // normalized multiple (starting = 1)
  totalWithdrawn: number; // normalized total withdrawn over the period
  failedYear: number | null;
};

function simulatePeriod(
  startYear: number,
  duration: number,
  withdrawalRate: number,
): PeriodResult {
  let portfolio = 1; // normalized starting value
  let totalWithdrawn = 0;
  const withdrawalFraction = withdrawalRate / 100;

  for (let y = 0; y < duration; y++) {
    const calYear = startYear + y;
    const ret = RETURNS[calYear] ?? 0;
    // Withdraw a percentage of the current balance before applying the annual return.
    const withdrawal = portfolio * withdrawalFraction;
    totalWithdrawn += withdrawal;
    portfolio = (portfolio - withdrawal) * (1 + ret / 100);
    if (portfolio <= 0) {
      return { startYear, success: false, endBalance: 0, totalWithdrawn, failedYear: calYear };
    }
  }
  return { startYear, success: portfolio >= 1, endBalance: portfolio, totalWithdrawn, failedYear: null };
}

function computeSuccessRate(duration: number, withdrawalRate: number) {
  const maxStart = MAX_YEAR - duration + 1;
  const results: PeriodResult[] = [];
  for (let start = MIN_YEAR; start <= maxStart; start++) {
    results.push(simulatePeriod(start, duration, withdrawalRate));
  }
  const successes = results.filter((r) => r.success).length;
  return {
    rate: withdrawalRate,
    successPct: results.length ? (successes / results.length) * 100 : 0,
    total: results.length,
    successes,
    failures: results.length - successes,
    results,
  };
}

type SavedInputs = {
  duration: number;
  selectedRate: number;
  minimumSuccessRate: number;
  startingAmount: number | "";
  startingAmountGHS: number | "";
  exchangeRate: number | "";
  lastEdited: "usd" | "ghs";
};

function loadInputs(): SavedInputs {
  const defaults: SavedInputs = {
    duration: 30,
    selectedRate: 4,
    minimumSuccessRate: 95,
    startingAmount: 500000,
    startingAmountGHS: "",
    exchangeRate: 15,
    lastEdited: "usd",
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const saved = JSON.parse(raw) as Partial<SavedInputs> | null;
    if (!saved || typeof saved !== "object") return defaults;
    const validInput = (value: unknown): value is number | "" =>
      value === "" || (typeof value === "number" && Number.isFinite(value) && value >= 0);
    return {
      duration: isValidDuration(saved.duration) ? saved.duration : defaults.duration,
      selectedRate: RATES.some((r) => r === saved.selectedRate) ? saved.selectedRate! : defaults.selectedRate,
      minimumSuccessRate: SUCCESS_THRESHOLDS.some((t) => t === saved.minimumSuccessRate) ? saved.minimumSuccessRate! : defaults.minimumSuccessRate,
      startingAmount: validInput(saved.startingAmount) ? saved.startingAmount : defaults.startingAmount,
      startingAmountGHS: validInput(saved.startingAmountGHS) ? saved.startingAmountGHS : defaults.startingAmountGHS,
      exchangeRate: validInput(saved.exchangeRate) ? saved.exchangeRate : defaults.exchangeRate,
      lastEdited: saved.lastEdited === "ghs" ? "ghs" : "usd",
    };
  } catch {
    return defaults;
  }
}

export default function SafeWithdrawalRate() {
  // Restore before the first render so the persistence effect never saves
  // default values over existing inputs during Strict Mode initialization.
  const [initialInputs] = useState(loadInputs);
  const [draftDuration, setDuration] = useState<number | "">(initialInputs.duration);
  const [draftSelectedRate, setSelectedRate] = useState(initialInputs.selectedRate);
  const [draftMinimumSuccessRate, setMinimumSuccessRate] = useState(initialInputs.minimumSuccessRate);
  const [startingAmount, setStartingAmount] = useState(initialInputs.startingAmount);
  const [startingAmountGHS, setStartingAmountGHS] = useState(initialInputs.startingAmountGHS);
  const [exchangeRate, setExchangeRate] = useState(initialInputs.exchangeRate);
  const [lastEdited, setLastEdited] = useState(initialInputs.lastEdited);

  // Keep results tied to the last explicit calculation, like the other planners.
  const [applied, setApplied] = useState<SavedInputs>(initialInputs);
  const { duration, selectedRate, minimumSuccessRate } = applied;
  const validDuration = isValidDuration(draftDuration);
  const draftEr = typeof exchangeRate === "number" && exchangeRate > 0 ? exchangeRate : null;
  const isDirty = draftDuration !== duration || draftSelectedRate !== selectedRate ||
    draftMinimumSuccessRate !== minimumSuccessRate || startingAmount !== applied.startingAmount ||
    startingAmountGHS !== applied.startingAmountGHS || exchangeRate !== applied.exchangeRate ||
    lastEdited !== applied.lastEdited;

  const handleCalculate = () => {
    if (!isValidDuration(draftDuration)) return;
    setApplied({ duration: draftDuration, selectedRate: draftSelectedRate,
      minimumSuccessRate: draftMinimumSuccessRate, startingAmount, startingAmountGHS,
      exchangeRate, lastEdited });
  };

  // Save only applied inputs so restored results match the last calculation.
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(applied));
    } catch {
      /* ignore */
    }
  }, [applied]);

  const startValue = typeof applied.startingAmount === "number" && applied.startingAmount > 0 ? applied.startingAmount : 0;
  const er = typeof applied.exchangeRate === "number" && applied.exchangeRate > 0 ? applied.exchangeRate : null;

  const summary = useMemo(
    () => RATES.map((r) => computeSuccessRate(duration, r)),
    [duration],
  );

  const detail = useMemo(
    () => computeSuccessRate(duration, selectedRate),
    [duration, selectedRate],
  );

  const recommended = summary.reduce<(typeof summary)[number] | undefined>(
    (best, result) =>
      result.total > 0 && result.successes * 100 >= minimumSuccessRate * result.total &&
      (!best || result.rate > best.rate) ? result : best,
    undefined,
  );

  const chartData = summary.map((s) => ({
    rate: `${s.rate}%`,
    success: +s.successPct.toFixed(1),
    failures: s.failures,
    total: s.total,
  }));

  const colorFor = (pct: number) =>
    pct >= 95 ? "#00ff87" : pct >= 85 ? "#00d4ff" : pct >= 70 ? "#ffbe0b" : "#ff6b6b";

  return (
    <div style={{ fontFamily: "'DM Mono', monospace" }}>
      <style>{`
        .swr-field-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr)); gap: 16px; align-items: start; }
        .swr-field { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
        .swr-field label { display: flex; min-height: 36px; align-items: flex-end; line-height: 1.4; }
        .swr-field label span:last-child { white-space: nowrap; }
        .swr-number { width: 100%; min-width: 0; min-height: 44px; box-sizing: border-box; }
        .swr-choice-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 18px; border-top: 1px solid #1a1a28; padding-top: 16px; }
        .swr-options { display: flex; flex-wrap: wrap; gap: 6px; }
        .swr-option { flex: 1 1 44px; min-height: 44px; transition: filter .15s ease; }
        .swr-option:hover { filter: brightness(1.15); }
        .swr-option:focus-visible, .swr-actions button:focus-visible { outline: 2px solid #00d4ff; outline-offset: 3px; }
        .swr-help { font-size: 11px; color: #888; line-height: 1.5; }
        .swr-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-top: 1px solid #1a1a28; padding-top: 16px; }
        @media (max-width: 540px) { .swr-field label { min-height: 0; } .swr-number { font-size: 16px; } .swr-actions .calc-btn { width: 100%; } }
      `}</style>
      {/* Controls */}
      <div
        style={{
          background: "#0e0e18",
          border: "1px solid #1a1a28",
          borderRadius: 12,
          padding: "18px 20px",
          marginBottom: 22,
          display: "grid",
          gap: 18,
        }}
      >
        <div className="swr-field-grid">
        <div className="swr-field">
          <label htmlFor="swr-usd" style={{ fontSize: 12, color: "#888", letterSpacing: 0.5, display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span>STARTING PORTFOLIO (USD)</span>
            <span style={{ color: "#00ff87" }}>
              {typeof startingAmount === "number" && startingAmount >= 0 ? fmt(startingAmount) : "—"}
            </span>
          </label>
          <input
            id="swr-usd"
            className="num-input swr-number"
            type="number"
            min={0}
            step={10000}
            value={startingAmount === "" ? "" : startingAmount}
            onChange={(e) => {
              const v = e.target.value === "" ? "" : Number(e.target.value);
              setStartingAmount(v);
              setLastEdited("usd");
              if (typeof v === "number" && draftEr) {
                setStartingAmountGHS(Math.round(v * draftEr * 100) / 100);
              }
            }}
            style={{ color: "#00ff87" }}
          />
        </div>

        <div className="swr-field">
          <label htmlFor="swr-ghs" style={{ fontSize: 12, color: "#888", letterSpacing: 0.5, display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span>STARTING PORTFOLIO (GHS)</span>
            <span style={{ color: "#00d4ff" }}>
              {typeof startingAmountGHS === "number" && startingAmountGHS >= 0
                ? fmtGHS(startingAmountGHS, 1)
                : "—"}
            </span>
          </label>
          <input
            id="swr-ghs"
            className="num-input swr-number"
            type="number"
            min={0}
            step={10000}
            value={startingAmountGHS === "" ? "" : startingAmountGHS}
            onChange={(e) => {
              const v = e.target.value === "" ? "" : Number(e.target.value);
              setStartingAmountGHS(v);
              setLastEdited("ghs");
              if (typeof v === "number" && draftEr) {
                setStartingAmount(Math.round((v / draftEr) * 100) / 100);
              }
            }}
            style={{ color: "#00d4ff" }}
          />
        </div>

        <div className="swr-field">
          <label htmlFor="swr-exchange" style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
            USD/GHS RATE
          </label>
          <input
            id="swr-exchange"
            className="num-input swr-number"
            type="number"
            min={0}
            step={0.1}
            value={exchangeRate === "" ? "" : exchangeRate}
            onChange={(e) => {
              const v = e.target.value === "" ? "" : Number(e.target.value);
              setExchangeRate(v);
              const rate = typeof v === "number" && v > 0 ? v : null;
              if (rate) {
                if (lastEdited === "usd" && typeof startingAmount === "number") {
                  setStartingAmountGHS(Math.round(startingAmount * rate * 100) / 100);
                } else if (lastEdited === "ghs" && typeof startingAmountGHS === "number") {
                  setStartingAmount(Math.round((startingAmountGHS / rate) * 100) / 100);
                }
              }
            }}
            style={{ color: "#fff" }}
          />
        </div>

        <div className="swr-field">
          <label htmlFor="swr-duration" style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
            RETIREMENT DURATION (YEARS)
          </label>
          <input
            id="swr-duration"
            className="num-input swr-number"
            type="number"
            min={1}
            max={MAX_DURATION}
            step={1}
            value={draftDuration}
            aria-invalid={!validDuration}
            aria-describedby="swr-duration-help"
            onChange={(e) => setDuration(e.target.value === "" ? "" : Number(e.target.value))}
            style={{ color: "#fff", borderColor: validDuration ? undefined : "#ff6b6b" }}
          />
          <span id="swr-duration-help" style={{ fontSize: 11, color: validDuration ? "#888" : "#ff6b6b" }}>
            Enter a whole number from 1 to {MAX_DURATION}.
          </span>
        </div>

        </div>
        <div className="swr-choice-grid">
        <div className="swr-field">
          <span id="swr-rate-label" style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
            ANNUAL WITHDRAWAL RATE
          </span>
          <div className="swr-options" role="group" aria-labelledby="swr-rate-label">
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                className="swr-option"
                aria-pressed={draftSelectedRate === r}
                onClick={() => setSelectedRate(r)}
                style={{
                  background: draftSelectedRate === r ? "#00d4ff" : "#1a1a28",
                  color: draftSelectedRate === r ? "#050510" : "#aaa",
                  border: "none",
                  padding: "8px 12px",
                  borderRadius: 6,
                  fontFamily: "'DM Mono', monospace",
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                {r}%
              </button>
            ))}
          </div>
          <span className="swr-help">Percentage of current portfolio each year.</span>
        </div>
          <div className="swr-field">
            <span style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
              MINIMUM ACCEPTABLE SUCCESS RATE
            </span>
            <div role="group" aria-label="Minimum acceptable success rate" className="swr-options">
              {SUCCESS_THRESHOLDS.map((threshold) => (
                <button
                  key={threshold}
                  type="button"
                  className="swr-option"
                  aria-pressed={draftMinimumSuccessRate === threshold}
                  onClick={() => setMinimumSuccessRate(threshold)}
                  style={{
                    background: draftMinimumSuccessRate === threshold ? "#00ff87" : "#1a1a28",
                    color: draftMinimumSuccessRate === threshold ? "#050510" : "#aaa",
                    border: "none",
                    padding: "8px 12px",
                    borderRadius: 6,
                    fontFamily: "'DM Mono', monospace",
                    fontSize: 13,
                    cursor: "pointer",
                  }}
                >
                  {threshold}%
                </button>
              ))}
            </div>
            <span className="swr-help">Minimum historical success for the recommended rate.</span>
          </div>
        </div>
      <div className="swr-actions">
        <span role="status" style={{ fontSize: 12, color: !validDuration ? "#ff6b6b" : isDirty ? "#ffbe0b" : "#888" }}>
          {!validDuration ? "Enter a valid retirement duration." : isDirty ? "Unapplied changes — press Calculate" : "Results are up to date"}
        </span>
        <button type="button" className="calc-btn" onClick={handleCalculate} disabled={!validDuration || !isDirty}>
          Calculate
        </button>
      </div>
      </div>

      {/* Success rate overview */}
      <div
        style={{
          background: "#0a0a14",
          border: "1px solid #15151f",
          borderRadius: 14,
          padding: 20,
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
          HISTORICAL SUCCESS RATE · {duration}-YEAR PERIODS
        </h2>
        <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
          Percentage of historical starting years ({MIN_YEAR}–{MAX_YEAR - duration + 1}) where each tested
          withdrawal rate preserved or grew the starting portfolio over {duration} years. Withdrawals are
          recalculated from the current portfolio at the beginning of each year, before applying S&P 500 total returns.
          Capital preservation is nominal (not inflation-adjusted).
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center", marginBottom: 18, padding: 14, border: "1px solid #1a1a28", borderRadius: 8 }}>
          <div aria-live="polite" style={{ flex: "1 1 200px" }}>
            <div style={{ fontSize: 12, color: "#888", marginBottom: 5 }}>HIGHEST QUALIFYING WITHDRAWAL RATE</div>
            {recommended ? (
              <>
                <div style={{ fontSize: 24, color: "#00ff87" }}>{recommended.rate}%</div>
                <div style={{ fontSize: 12, color: "#aaa" }}>
                  {recommended.successPct.toFixed(1)}% historical success · {recommended.successes}/{recommended.total} periods
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "#ffbe0b" }}>No tested withdrawal rate meets the {minimumSuccessRate}% target.</div>
            )}
            <div style={{ fontSize: 11, color: "#888", marginTop: 6 }}>Based on historical results, not a guarantee of future success.</div>
          </div>
        </div>
        <div style={{ width: "100%", height: 280 }}>
          <ResponsiveContainer>
            <BarChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#1a1a28" strokeDasharray="3 3" />
              <XAxis dataKey="rate" stroke="#555" tick={{ fill: "#888", fontSize: 12 }} />
              <YAxis
                stroke="#555"
                tick={{ fill: "#666", fontSize: 11 }}
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload;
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
                      <div style={{ color: "#888", marginBottom: 4 }}>{d.rate} dynamic annual withdrawal</div>
                      <div style={{ color: "#00ff87" }}>{d.success}% success</div>
                      <div style={{ color: "#666", fontSize: 11 }}>
                        {d.total - d.failures} / {d.total} periods
                      </div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="success" radius={[4, 4, 0, 0]}>
                {chartData.map((d, i) => (
                  <Cell key={i} fill={colorFor(d.success)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* All-rate withdrawal comparison */}
      <section
        aria-labelledby="swr-comparison-heading"
        style={{ background: "#0a0a14", border: "1px solid #15151f", borderRadius: 14, padding: 20, marginBottom: 22 }}
      >
        <h2 id="swr-comparison-heading" style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 14, letterSpacing: 3, color: "#888", margin: "0 0 6px" }}>
          WITHDRAWAL RATE COMPARISON
        </h2>
        <p className="swr-help" style={{ margin: "0 0 14px" }}>
          {duration}-year periods{startValue > 0 && ` · Starting portfolio: ${fmt(startValue)}`}.
          Average monthly withdrawal across all historical periods (including unsuccessful periods).
          Annual withdrawals are expressed as a monthly equivalent.
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, tableLayout: "fixed" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid #1a1a28" }}>
              <th scope="col" style={{ textAlign: "left", padding: "8px 4px", color: "#888", width: "20%" }}>Rate</th>
              <th scope="col" title="Average monthly withdrawal" style={{ textAlign: "right", padding: "8px 4px", color: "#888", width: "45%" }}>Avg. Monthly W/D</th>
              <th scope="col" style={{ textAlign: "right", padding: "8px 4px", color: "#888", width: "35%" }}>Success Rate</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => {
              const avgMonthly = s.total > 0
                ? s.results.reduce((sum, r) => sum + r.totalWithdrawn, 0) * startValue / (s.total * duration * 12)
                : 0;
              return (
                <tr key={s.rate} style={{ borderBottom: "1px solid #111" }}>
                  <th scope="row" style={{ textAlign: "left", padding: "10px 4px", color: "#aaa", fontWeight: 500 }}>{s.rate}%</th>
                  <td style={{ textAlign: "right", padding: "10px 4px", color: "#ccc", overflowWrap: "anywhere" }}>
                    {startValue > 0 ? (
                      <>
                        {fmt(avgMonthly)}
                        {er && <div style={{ fontSize: 10, color: "#888" }}>{fmtGHS(avgMonthly, er)}</div>}
                      </>
                    ) : "—"}
                  </td>
                  <td style={{ textAlign: "right", padding: "10px 4px", color: colorFor(s.successPct) }}>{s.successPct.toFixed(1)}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Selected rate detail */}
      <div
        style={{
          background: "#0a0a14",
          border: "1px solid #15151f",
          borderRadius: 14,
          padding: 20,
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
          {selectedRate}% DYNAMIC ANNUAL WITHDRAWAL · {duration} YEARS ·{" "}
          {detail.successPct.toFixed(1)}% SUCCESS
        </h2>
        <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
          {detail.successes} successes · {detail.failures} failures out of {detail.total} historical
          periods
          {startValue > 0 && ` · Starting amount: ${fmt(startValue)}`}
          <br />
          Average monthly withdrawal = total annual withdrawals ÷ {duration * 12} months; not actual monthly withdrawals.
        </p>

        <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 640 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #1a1a28" }}>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "#666" }}>Start Year</th>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "#666" }}>End Year</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>Result</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>
                  Ending Value
                </th>
                <th title="Average monthly withdrawal" style={{ textAlign: "right", padding: "8px 6px", color: "#666", width: 100 }}>
                  Avg. Monthly W/D
                </th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>
                  Multiple
                </th>
              </tr>
            </thead>
            <tbody>
              {detail.results.map((r) => {
                const ending = startValue > 0 ? r.endBalance * startValue : 0;
                const grew = r.success && startValue > 0 && ending > startValue;
                const totalWd = startValue > 0 ? r.totalWithdrawn * startValue : 0;
                const avgMonthly = duration > 0 ? totalWd / (duration * 12) : 0;
                return (
                  <tr key={r.startYear} style={{ borderBottom: "1px solid #111" }}>
                    <td style={{ padding: "7px 10px", color: "#aaa" }}>{r.startYear}</td>
                    <td style={{ padding: "7px 10px", color: "#666" }}>
                      {r.startYear + duration - 1}
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        textAlign: "right",
                        color: r.success ? "#00ff87" : "#ff6b6b",
                        fontWeight: 500,
                      }}
                    >
                      {r.success
                        ? "SUCCESS"
                        : r.failedYear
                          ? `FAILED ${r.failedYear}`
                          : "BELOW START"}
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        textAlign: "right",
                        color: grew ? "#00ff87" : "#ccc",
                        fontWeight: grew ? 600 : 400,
                      }}
                    >
                      {startValue > 0 ? (
                        <>
                          {fmt(ending)}
                          {er && (
                            <div style={{ fontSize: 10, color: "#666" }}>{fmtGHS(ending, er)}</div>
                          )}
                          {grew && (
                            <span style={{ color: "#00ff87", marginLeft: 6, fontSize: 11 }}>
                              ↑
                            </span>
                          )}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ padding: "7px 6px", textAlign: "right", color: "#aaa", whiteSpace: "nowrap" }}>
                      {startValue > 0 ? (
                        <>
                          {fmt(avgMonthly)}/mo
                          {er && (
                            <div style={{ fontSize: 10, color: "#666" }}>
                              {fmtGHS(avgMonthly, er)}/mo
                            </div>
                          )}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ padding: "7px 10px", textAlign: "right", color: "#888" }}>
                      {`${r.endBalance.toFixed(2)}×`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p style={{ textAlign: "center", color: "#444", fontSize: 11, marginTop: 12, letterSpacing: 1 }}>
        S&P 500 total returns {MIN_YEAR}–{MAX_YEAR} · Dynamic % of current portfolio each year ·
        Success = ending portfolio value ≥ starting value · Illustrative only · Not financial advice
      </p>
    </div>
  );
}
