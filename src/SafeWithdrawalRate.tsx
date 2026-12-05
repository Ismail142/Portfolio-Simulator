import { useMemo, useState } from "react";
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

const YEARS = Object.keys(RETURNS)
  .map(Number)
  .sort((a, b) => a - b);

const MIN_YEAR = YEARS[0];
const MAX_YEAR = YEARS[YEARS.length - 1];

const RATES = [3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0];
const DURATIONS = [20, 25, 30, 35, 40];

type PeriodResult = {
  startYear: number;
  success: boolean;
  endBalance: number;
  failedYear: number | null;
};

function simulatePeriod(
  startYear: number,
  duration: number,
  withdrawalRate: number,
): PeriodResult {
  let portfolio = 1; // normalized starting value
  const annualWithdrawal = withdrawalRate / 100;

  for (let y = 0; y < duration; y++) {
    const calYear = startYear + y;
    const ret = RETURNS[calYear] ?? 0;
    // Classic Trinity-style: withdraw at start of year, then apply market return
    portfolio = (portfolio - portfolio * annualWithdrawal) * (1 + ret / 100);
    if (portfolio <= 0) {
      return { startYear, success: false, endBalance: 0, failedYear: calYear };
    }
  }
  return { startYear, success: true, endBalance: portfolio, failedYear: null };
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
  const [selectedRate, setSelectedRate] = useState(4.0);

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
            WITHDRAWAL RATE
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
          fixed {selectedRate}% withdrawal survived the full {duration} years. Uses S&P 500 total
          returns. Withdrawal taken at the start of each year, then market return applied.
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
                      <div style={{ color: "#888", marginBottom: 4 }}>{d.rate} withdrawal</div>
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
          {selectedRate}% WITHDRAWAL · {duration} YEARS ·{" "}
          {detail.successPct.toFixed(1)}% SUCCESS
        </h2>
        <p style={{ color: "#666", fontSize: 12, margin: "0 0 14px" }}>
          {detail.successes} successes · {detail.failures} failures out of {detail.total} historical
          periods
        </p>

        <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 480 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid #1a1a28" }}>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "#666" }}>Start Year</th>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "#666" }}>End Year</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>Result</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "#666" }}>
                  Ending Multiple
                </th>
              </tr>
            </thead>
            <tbody>
              {detail.results.map((r) => (
                <tr key={r.startYear} style={{ borderBottom: "1px solid #111" }}>
                  <td style={{ padding: "7px 10px", color: "#aaa" }}>{r.startYear}</td>
                  <td style={{ padding: "7px 10px", color: "#666" }}>{r.startYear + duration - 1}</td>
                  <td
                    style={{
                      padding: "7px 10px",
                      textAlign: "right",
                      color: r.success ? "#00ff87" : "#ff6b6b",
                      fontWeight: 500,
                    }}
                  >
                    {r.success ? "SUCCESS" : `FAILED ${r.failedYear}`}
                  </td>
                  <td style={{ padding: "7px 10px", textAlign: "right", color: "#ccc" }}>
                    {r.success ? `${r.endBalance.toFixed(2)}×` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <p style={{ textAlign: "center", color: "#444", fontSize: 11, marginTop: 12, letterSpacing: 1 }}>
        S&P 500 total returns {MIN_YEAR}–{MAX_YEAR} · Fixed percentage of current portfolio each year
        · Illustrative only · Not financial advice
      </p>
    </div>
  );
}
