import { useEffect, useMemo, useRef, useState } from "react";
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

const DURATIONS = [20, 25, 30, 35, 40];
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
  const annualWithdrawal = withdrawalRate / 100; // fixed fraction of *initial* portfolio

  for (let y = 0; y < duration; y++) {
    const calYear = startYear + y;
    const ret = RETURNS[calYear] ?? 0;
    // Fixed withdrawal: take constant amount based on starting value, then apply market return
    const withdrawal = Math.min(annualWithdrawal, portfolio);
    totalWithdrawn += withdrawal;
    portfolio = (portfolio - withdrawal) * (1 + ret / 100);
    if (portfolio <= 0) {
      return { startYear, success: false, endBalance: 0, totalWithdrawn, failedYear: calYear };
    }
  }
  return { startYear, success: true, endBalance: portfolio, totalWithdrawn, failedYear: null };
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

export default function SafeWithdrawalRate() {
  const [duration, setDuration] = useState(30);
  const [selectedRate, setSelectedRate] = useState(4);
  const [startingAmount, setStartingAmount] = useState<number | "">(500000);
  const [startingAmountGHS, setStartingAmountGHS] = useState<number | "">("");
  const [exchangeRate, setExchangeRate] = useState<number | "">(15);
  const lastEdited = useRef<"usd" | "ghs">("usd");

  // Load persisted inputs
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        duration?: number;
        selectedRate?: number;
        startingAmount?: number | "";
        startingAmountGHS?: number | "";
        exchangeRate?: number | "";
      };
      if (typeof saved.duration === "number" && DURATIONS.includes(saved.duration)) {
        setDuration(saved.duration);
      }
      if (typeof saved.selectedRate === "number" && RATES.includes(saved.selectedRate as any)) {
        setSelectedRate(saved.selectedRate);
      }
      if (saved.startingAmount !== undefined) setStartingAmount(saved.startingAmount);
      if (saved.startingAmountGHS !== undefined) setStartingAmountGHS(saved.startingAmountGHS);
      if (saved.exchangeRate !== undefined) setExchangeRate(saved.exchangeRate);
    } catch {
      /* ignore */
    }
  }, []);

  // Persist inputs
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          duration,
          selectedRate,
          startingAmount,
          startingAmountGHS,
          exchangeRate,
        }),
      );
    } catch {
      /* ignore */
    }
  }, [duration, selectedRate, startingAmount, startingAmountGHS, exchangeRate]);

  const startValue = typeof startingAmount === "number" && startingAmount > 0 ? startingAmount : 0;
  const er = typeof exchangeRate === "number" && exchangeRate > 0 ? exchangeRate : null;

  const summary = useMemo(
    () => RATES.map((r) => computeSuccessRate(duration, r)),
    [duration],
  );

  const detail = useMemo(
    () => computeSuccessRate(duration, selectedRate),
    [duration, selectedRate],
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
      {/* Controls */}
      <div
        style={{
          background: "#0e0e18",
          border: "1px solid #1a1a28",
          borderRadius: 12,
          padding: "18px 20px",
          marginBottom: 22,
          display: "flex",
          flexWrap: "wrap",
          gap: 20,
          alignItems: "flex-end",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: 12, color: "#888", letterSpacing: 0.5, display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span>STARTING PORTFOLIO (USD)</span>
            <span style={{ color: "#00ff87" }}>
              {typeof startingAmount === "number" && startingAmount >= 0 ? fmt(startingAmount) : "—"}
            </span>
          </label>
          <input
            type="number"
            min={0}
            step={10000}
            value={startingAmount === "" ? "" : startingAmount}
            onChange={(e) => {
              const v = e.target.value === "" ? "" : Number(e.target.value);
              setStartingAmount(v);
              lastEdited.current = "usd";
              if (typeof v === "number" && er) {
                setStartingAmountGHS(Math.round(v * er * 100) / 100);
              }
            }}
            style={{
              width: 160,
              background: "#07070d",
              border: "1px solid #1a1a28",
              color: "#00ff87",
              fontFamily: "'DM Mono', monospace",
              fontSize: 15,
              padding: "8px 10px",
              borderRadius: 6,
              outline: "none",
            }}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: 12, color: "#888", letterSpacing: 0.5, display: "flex", justifyContent: "space-between", gap: 12 }}>
            <span>STARTING PORTFOLIO (GHS)</span>
            <span style={{ color: "#00d4ff" }}>
              {typeof startingAmountGHS === "number" && startingAmountGHS >= 0
                ? fmtGHS(startingAmountGHS, 1)
                : "—"}
            </span>
          </label>
          <input
            type="number"
            min={0}
            step={10000}
            value={startingAmountGHS === "" ? "" : startingAmountGHS}
            onChange={(e) => {
              const v = e.target.value === "" ? "" : Number(e.target.value);
              setStartingAmountGHS(v);
              lastEdited.current = "ghs";
              if (typeof v === "number" && er && er > 0) {
                setStartingAmount(Math.round((v / er) * 100) / 100);
              }
            }}
            style={{
              width: 160,
              background: "#07070d",
              border: "1px solid #1a1a28",
              color: "#00d4ff",
              fontFamily: "'DM Mono', monospace",
              fontSize: 15,
              padding: "8px 10px",
              borderRadius: 6,
              outline: "none",
            }}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
            USD/GHS RATE
          </label>
          <input
            type="number"
            min={0}
            step={0.1}
            value={exchangeRate === "" ? "" : exchangeRate}
            onChange={(e) => {
              const v = e.target.value === "" ? "" : Number(e.target.value);
              setExchangeRate(v);
              const rate = typeof v === "number" && v > 0 ? v : null;
              if (rate) {
                if (lastEdited.current === "usd" && typeof startingAmount === "number") {
                  setStartingAmountGHS(Math.round(startingAmount * rate * 100) / 100);
                } else if (lastEdited.current === "ghs" && typeof startingAmountGHS === "number") {
                  setStartingAmount(Math.round((startingAmountGHS / rate) * 100) / 100);
                }
              }
            }}
            style={{
              width: 100,
              background: "#07070d",
              border: "1px solid #1a1a28",
              color: "#fff",
              fontFamily: "'DM Mono', monospace",
              fontSize: 15,
              padding: "8px 10px",
              borderRadius: 6,
              outline: "none",
            }}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
            RETIREMENT DURATION (YEARS)
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDuration(d)}
                style={{
                  background: duration === d ? "#00ff87" : "#1a1a28",
                  color: duration === d ? "#050510" : "#aaa",
                  border: "none",
                  padding: "8px 14px",
                  borderRadius: 6,
                  fontFamily: "'DM Mono', monospace",
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <label style={{ fontSize: 12, color: "#888", letterSpacing: 0.5 }}>
            WITHDRAWAL RATE (fixed % of starting value)
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setSelectedRate(r)}
                style={{
                  background: selectedRate === r ? "#00d4ff" : "#1a1a28",
                  color: selectedRate === r ? "#050510" : "#aaa",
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
          Percentage of all historical starting years ({MIN_YEAR}–{MAX_YEAR - duration + 1}) where a
          fixed {selectedRate}% withdrawal (constant amount based on the starting portfolio each year)
          survived the full {duration} years. Uses S&P 500 total returns.
        </p>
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
                      <div style={{ color: "#888", marginBottom: 4 }}>{d.rate} fixed withdrawal</div>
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
          {selectedRate}% FIXED WITHDRAWAL · {duration} YEARS ·{" "}
          {detail.successPct.toFixed(1)}% SUCCESS
        </h2>
        <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
          {detail.successes} successes · {detail.failures} failures out of {detail.total} historical
          periods
          {startValue > 0 && ` · Starting amount: ${fmt(startValue)}`}
        </p>

        <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 720 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #1a1a28" }}>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "#666" }}>Start Year</th>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "#666" }}>End Year</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>Result</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>
                  Ending Value
                </th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>
                  Avg Monthly Withdrawal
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
                const avgMonthly = r.success && duration > 0 ? totalWd / duration / 12 : 0;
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
                      {r.success && startValue > 0 ? (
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
                    <td style={{ padding: "7px 10px", textAlign: "right", color: "#aaa" }}>
                      {r.success && startValue > 0 ? (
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
                      {r.success ? `${r.endBalance.toFixed(2)}×` : "—"}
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
        Success = ending value &gt; starting value · Illustrative only · Not financial advice
      </p>
    </div>
  );
}
