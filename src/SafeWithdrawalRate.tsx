import { MoneyInput } from "./components/Money";
import { useMoney } from "./Preferences";
import { useCalculationFeedback } from "./Feedback";
import { settings } from "./lib/settings";
import { useEffect, useMemo, useState } from "react";
import { RETURNS } from "./data/historicalReturns";
import { WITHDRAWAL_RATES as RATES } from "./data/rates";

let YEARS = Object.keys(RETURNS)
  .map(Number)
  .sort((a, b) => a - b);

let MIN_YEAR = YEARS[0];
let MAX_YEAR = YEARS[YEARS.length - 1];

let MAX_DURATION = MAX_YEAR - MIN_YEAR + 1;
const isValidDuration = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_DURATION;
const SUCCESS_THRESHOLDS = [90, 95, 99, 100];
const STORAGE_KEY = "swr-explorer-inputs";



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
    duration: Math.min(30, MAX_DURATION),
    selectedRate: 4,
    minimumSuccessRate: 95,
    startingAmount: 500000,
    startingAmountGHS: "",
    exchangeRate: 15,
    lastEdited: "usd",
  };
  try {
    const raw = settings.getItem(STORAGE_KEY);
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
  const { fmt, other, currency, exchangeRate, pairText } = useMoney();
  const calculationUpdated = useCalculationFeedback();
  // Restore before the first render so the persistence effect never saves
  // default values over existing inputs during Strict Mode initialization.
  const [initialInputs] = useState(loadInputs);
  const [draftDuration, setDuration] = useState<number | "">(initialInputs.duration);
  const [draftSelectedRate, setSelectedRate] = useState(initialInputs.selectedRate);
  const [draftMinimumSuccessRate, setMinimumSuccessRate] = useState(initialInputs.minimumSuccessRate);
  const [startingAmount, setStartingAmount] = useState(initialInputs.startingAmount);
  const startingAmountGHS = startingAmount === "" ? "" : startingAmount * exchangeRate;


  // Keep results tied to the last explicit calculation, like the other planners.
  const [applied, setApplied] = useState<SavedInputs>(initialInputs);
  const { duration, selectedRate, minimumSuccessRate } = applied;
  const validDuration = isValidDuration(draftDuration);
  const isDirty = draftDuration !== duration || draftSelectedRate !== selectedRate ||
    draftMinimumSuccessRate !== minimumSuccessRate || startingAmount !== applied.startingAmount;

  const handleCalculate = () => {
    if (!isValidDuration(draftDuration)) return;
    setApplied({ duration: draftDuration, selectedRate: draftSelectedRate,
      minimumSuccessRate: draftMinimumSuccessRate, startingAmount, startingAmountGHS,
      exchangeRate, lastEdited: currency === "GHS" ? "ghs" : "usd" });
    calculationUpdated();
  };

  // Save only applied inputs so restored results match the last calculation.
  useEffect(() => {
    try {
      settings.setItem(STORAGE_KEY, JSON.stringify(applied));
    } catch {
      /* ignore */
    }
  }, [applied]);

  const startValue = typeof applied.startingAmount === "number" && applied.startingAmount > 0 ? applied.startingAmount : 0;
  const er = exchangeRate;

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

  const colorFor = (pct: number) =>
    pct >= 95 ? "var(--legacy-00ff87)" : pct >= 85 ? "var(--legacy-00d4ff)" : pct >= 70 ? "var(--legacy-ffbe0b)" : "var(--legacy-ff6b6b)";

  return (
    <div style={{ fontFamily: "var(--app-font-ui)" }}>
      <style>{`
        .swr-field-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 205px), 1fr)); gap: 12px; align-items: start; }
        .swr-field { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
        .swr-field label { display: flex; min-height: 36px; align-items: flex-end; line-height: 1.4; }
        .swr-field label span:last-child { white-space: nowrap; }
        .swr-number { width: 100%; min-width: 0; min-height: 44px; box-sizing: border-box; }
        .swr-choice-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 14px; border-top: 1px solid var(--legacy-1a1a28); padding-top: 16px; }
        .swr-options { display: flex; flex-wrap: wrap; gap: 6px; }
        .swr-option { flex: 1 1 44px; min-height: 44px; transition: filter .15s ease; }
        .swr-option:hover { filter: brightness(1.15); }
        .swr-option:focus-visible, .swr-actions button:focus-visible { outline: 2px solid var(--legacy-00d4ff); outline-offset: 3px; }
        .swr-help { font-size: 12px; color: var(--legacy-888); line-height: 1.5; }
        .swr-actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-top: 1px solid var(--legacy-1a1a28); padding-top: 16px; }
        @media (max-width: 540px) { .swr-field label { min-height: 0; } .swr-number { font-size: 16px; } .swr-actions .calc-btn { width: 100%; } }
      `}</style>
      {/* Controls */}
      <div
        style={{
          background: "var(--legacy-0e0e18)",
          border: "1px solid var(--legacy-1a1a28)",
          borderRadius: 12,
          padding: "12px 14px",
          marginBottom: 18,
          display: "grid",
          gap: 14,
        }}
      >
        <div className="swr-field-grid">
        <MoneyInput label="Starting portfolio" value={startingAmount} onChange={setStartingAmount} bare />

        <div className="swr-field">
          <label htmlFor="swr-duration" style={{ fontSize: 13, color: "var(--legacy-888)", letterSpacing: 0.17 }}>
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
            style={{ color: "var(--legacy-fff)", borderColor: validDuration ? undefined : "var(--legacy-ff6b6b)" }}
          />
          <span id="swr-duration-help" style={{ fontSize: 12, color: validDuration ? "var(--legacy-888)" : "var(--legacy-ff6b6b)" }}>
            Enter a whole number from 1 to {MAX_DURATION}.
          </span>
        </div>

        </div>
        <div className="swr-choice-grid">
        <div className="swr-field">
          <span id="swr-rate-label" style={{ fontSize: 13, color: "var(--legacy-888)", letterSpacing: 0.17 }}>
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
                  background: draftSelectedRate === r ? "var(--legacy-00d4ff)" : "var(--legacy-1a1a28)",
                  color: draftSelectedRate === r ? "var(--on-accent)" : "var(--legacy-aaa)",
                  border: "none",
                  padding: "8px 12px",
                  borderRadius: 6,
                  fontFamily: "var(--app-font-ui)",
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
            <span style={{ fontSize: 13, color: "var(--legacy-888)", letterSpacing: 0.17 }}>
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
                    background: draftMinimumSuccessRate === threshold ? "var(--legacy-00ff87)" : "var(--legacy-1a1a28)",
                    color: draftMinimumSuccessRate === threshold ? "var(--on-accent)" : "var(--legacy-aaa)",
                    border: "none",
                    padding: "8px 12px",
                    borderRadius: 6,
                    fontFamily: "var(--app-font-ui)",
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
        <span role="status" style={{ fontSize: 13, color: !validDuration ? "var(--legacy-ff6b6b)" : isDirty ? "var(--legacy-ffbe0b)" : "var(--legacy-888)" }}>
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
          background: "var(--legacy-0a0a14)",
          border: "1px solid var(--legacy-15151f)",
          borderRadius: 14,
          padding: 16,
          marginBottom: 18,
        }}
      >
        <h2
          style={{
            fontFamily: "var(--app-font-display)", fontWeight: 700,
            fontSize: 14,
            letterSpacing: 1.05,
            color: "var(--legacy-888)",
            margin: "0 0 6px",
          }}
        >
          HISTORICAL SUCCESS RATE · {duration}-YEAR PERIODS
        </h2>
        <p style={{ color: "var(--legacy-666)", fontSize: 13, margin: "0 0 14px" }}>
          Percentage of historical starting years ({MIN_YEAR}–{MAX_YEAR - duration + 1}) where each tested
          withdrawal rate preserved or grew the starting portfolio over {duration} years. Withdrawals are
          recalculated from the current portfolio at the beginning of each year, before applying S&P 500 total returns.
          Capital preservation is nominal (not inflation-adjusted).
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center", marginBottom: 14, padding: 14, border: "1px solid var(--legacy-1a1a28)", borderRadius: 8 }}>
          <div aria-live="polite" style={{ flex: "1 1 200px" }}>
            <div style={{ fontSize: 13, color: "var(--legacy-888)", marginBottom: 5 }}>HIGHEST QUALIFYING WITHDRAWAL RATE</div>
            {recommended ? (
              <>
                <div className="financial-number" style={{ fontSize: 22, color: "var(--legacy-00ff87)" }}>{recommended.rate}%</div>
                <div style={{ fontSize: 13, color: "var(--legacy-aaa)" }}>
                  {recommended.successPct.toFixed(1)}% historical success · {recommended.successes}/{recommended.total} periods
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13, color: "var(--legacy-ffbe0b)" }}>No tested withdrawal rate meets the {minimumSuccessRate}% target.</div>
            )}
            <div style={{ fontSize: 12, color: "var(--legacy-888)", marginTop: 6 }}>Based on historical results, not a guarantee of future success.</div>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 140px), 1fr))", gap: 10 }}>
          {summary.map((s) => (
            <div key={s.rate} style={{ background: "var(--legacy-0e0e18)", border: "1px solid var(--legacy-1a1a28)", borderRadius: 10, padding: "14px 12px", textAlign: "center" }}>
              <div style={{ color: "var(--legacy-888)", fontSize: 13 }}>{s.rate}% withdrawal</div>
              <div className="financial-number" style={{ color: colorFor(s.successPct), fontSize: 23, margin: "6px 0", fontVariantNumeric: "tabular-nums" }}>{s.successPct.toFixed(1)}%</div>
              <div style={{ color: "var(--legacy-888)", fontSize: 12 }}>{s.successes}/{s.total} periods</div>
            </div>
          ))}
        </div>
      </div>

      {/* All-rate withdrawal comparison */}
      <section
        aria-labelledby="swr-comparison-heading"
        style={{ background: "var(--legacy-0a0a14)", border: "1px solid var(--legacy-15151f)", borderRadius: 14, padding: 16, marginBottom: 18 }}
      >
        <h2 id="swr-comparison-heading" style={{ fontFamily: "var(--app-font-display)", fontWeight: 700, fontSize: 14, letterSpacing: 1.05, color: "var(--legacy-888)", margin: "0 0 6px" }}>
          WITHDRAWAL RATE COMPARISON
        </h2>
        <p className="swr-help" style={{ margin: "0 0 14px" }}>
          {duration}-year periods{startValue > 0 && ` · Starting portfolio: ${pairText(startValue)}`}.
          Average monthly withdrawal across all historical periods (including unsuccessful periods).
          Annual withdrawals are expressed as a monthly equivalent.
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, tableLayout: "fixed" }} className="swr-comparison-table">
          <thead>
            <tr style={{ borderBottom: "1px solid var(--legacy-1a1a28)" }}>
              <th scope="col" style={{ textAlign: "left", padding: "8px 4px", color: "var(--legacy-888)", width: "20%" }}>Rate</th>
              <th scope="col" title="Average monthly withdrawal" style={{ textAlign: "right", padding: "8px 4px", color: "var(--legacy-888)", width: "45%" }}>Avg. Monthly W/D</th>
              <th scope="col" style={{ textAlign: "right", padding: "8px 4px", color: "var(--legacy-888)", width: "35%" }}>Success Rate</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => {
              const avgMonthly = s.total > 0
                ? s.results.reduce((sum, r) => sum + r.totalWithdrawn, 0) * startValue / (s.total * duration * 12)
                : 0;
              return (
                <tr key={s.rate} style={{ borderBottom: "1px solid var(--legacy-111)" }}>
                  <th scope="row" style={{ textAlign: "left", padding: "10px 4px", color: "var(--legacy-aaa)", fontWeight: 500 }}>{s.rate}%</th>
                  <td style={{ textAlign: "right", padding: "10px 4px", color: "var(--legacy-ccc)", overflowWrap: "anywhere" }}>
                    {startValue > 0 ? (
                      <>
                        {fmt(avgMonthly)}
                        {er && <div style={{ fontSize: 12, color: "var(--legacy-888)" }}>{other(avgMonthly)}</div>}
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
          background: "var(--legacy-0a0a14)",
          border: "1px solid var(--legacy-15151f)",
          borderRadius: 14,
          padding: 16,
          marginBottom: 18,
        }}
      >
        <h2
          style={{
            fontFamily: "var(--app-font-display)", fontWeight: 700,
            fontSize: 14,
            letterSpacing: 1.05,
            color: "var(--legacy-888)",
            margin: "0 0 6px",
          }}
        >
          {selectedRate}% DYNAMIC ANNUAL WITHDRAWAL · {duration} YEARS ·{" "}
          {detail.successPct.toFixed(1)}% SUCCESS
        </h2>
        <p style={{ color: "var(--legacy-666)", fontSize: 13, margin: "0 0 14px" }}>
          {detail.successes} successes · {detail.failures} failures out of {detail.total} historical
          periods
          {startValue > 0 && ` · Starting amount: ${pairText(startValue)}`}
          <br />
          Average monthly withdrawal = total annual withdrawals ÷ {duration * 12} months; not actual monthly withdrawals.
        </p>

        <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 640 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--legacy-1a1a28)" }}>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "var(--legacy-666)" }}>Start Year</th>
                <th style={{ textAlign: "left", padding: "8px 10px", color: "var(--legacy-666)" }}>End Year</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--legacy-666)" }}>Result</th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--legacy-666)" }}>
                  Ending Value
                </th>
                <th title="Average monthly withdrawal" style={{ textAlign: "right", padding: "8px 6px", color: "var(--legacy-666)", width: 100 }}>
                  Avg. Monthly W/D
                </th>
                <th style={{ textAlign: "right", padding: "8px 10px", color: "var(--legacy-666)" }}>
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
                  <tr key={r.startYear} style={{ borderBottom: "1px solid var(--legacy-111)" }}>
                    <td style={{ padding: "7px 10px", color: "var(--legacy-aaa)" }}>{r.startYear}</td>
                    <td style={{ padding: "7px 10px", color: "var(--legacy-666)" }}>
                      {r.startYear + duration - 1}
                    </td>
                    <td
                      style={{
                        padding: "7px 10px",
                        textAlign: "right",
                        color: r.success ? "var(--legacy-00ff87)" : "var(--legacy-ff6b6b)",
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
                        color: grew ? "var(--legacy-00ff87)" : "var(--legacy-ccc)",
                        fontWeight: grew ? 600 : 400,
                      }}
                    >
                      {startValue > 0 ? (
                        <>
                          {fmt(ending)}
                          {er && (
                            <div style={{ fontSize: 12, color: "var(--legacy-666)" }}>{other(ending)}</div>
                          )}
                          {grew && (
                            <span style={{ color: "var(--legacy-00ff87)", marginLeft: 6, fontSize: 12 }}>
                              ↑
                            </span>
                          )}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ padding: "7px 6px", textAlign: "right", color: "var(--legacy-aaa)", whiteSpace: "nowrap" }}>
                      {startValue > 0 ? (
                        <>
                          {fmt(avgMonthly)}/mo
                          {er && (
                            <div style={{ fontSize: 12, color: "var(--legacy-666)" }}>
                              {other(avgMonthly)}/mo
                            </div>
                          )}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={{ padding: "7px 10px", textAlign: "right", color: "var(--legacy-888)" }}>
                      {`${r.endBalance.toFixed(2)}×`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <p style={{ textAlign: "center", color: "var(--legacy-444)", fontSize: 12, marginTop: 12, letterSpacing: 0.35 }}>
        S&P 500 total returns {MIN_YEAR}–{MAX_YEAR} · Dynamic % of current portfolio each year ·
        Success = ending portfolio value ≥ starting value · Illustrative only · Not financial advice
      </p>
    </div>
  );
}

export function refreshHistoricalData() {
  YEARS = Object.keys(RETURNS)
  .map(Number)
  .sort((a, b) => a - b);
  MIN_YEAR = YEARS[0];
  MAX_YEAR = YEARS[YEARS.length - 1];
  MAX_DURATION = MAX_YEAR - MIN_YEAR + 1;
}
