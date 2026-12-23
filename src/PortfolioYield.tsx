import { useMoney } from "./Preferences";
import { useCalculationFeedback } from "./Feedback";
import { settings } from "./lib/settings";
import { useEffect, useRef, useState } from "react";
import { WITHDRAWAL_RATES as YIELD_RATES, RATE_COLORS } from "./data/rates";

const STORAGE_KEY = "portfolio-yield-inputs";

function pctColor(p: number) {
  if (p >= 100) return "var(--legacy-00ff87)";
  if (p >= 75) return "var(--legacy-00d4ff)";
  if (p >= 50) return "var(--legacy-ffbe0b)";
  return "var(--legacy-ff6b6b)";
}

function fmtUSD(n: number) {
  return n >= 1_000_000
    ? `$${(n / 1_000_000).toFixed(2)}M`
    : n >= 1_000
    ? `$${(n / 1_000).toFixed(2)}K`
    : `$${n.toFixed(2)}`;
}

function fmtGHS(n: number) {
  return n >= 1_000_000
    ? `₵${(n / 1_000_000).toFixed(2)}M`
    : n >= 1_000
    ? `₵${(n / 1_000).toFixed(2)}K`
    : `₵${n.toFixed(2)}`;
}

function fmtFull(n: number, currency: "USD" | "GHS") {
  const sym = currency === "USD" ? "$" : "₵";
  return `${sym}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

type LastEdited = "usd" | "ghs";

type Calculated = {
  usd: number;
  ghs: number | null;
  rate: number | null;
};

export default function PortfolioYield() {
  const { currency, exchangeRate: rate, fmt, fmtFull: preferredFull, other } = useMoney();
  const calculationUpdated = useCalculationFeedback();
  const [portfolioUSD, setPortfolioUSD] = useState<number | "">(50000);
  const portfolioGHS = portfolioUSD === "" ? "" : portfolioUSD * rate;

  const [withdrawalTargetGHS, setWithdrawalTargetGHS] = useState<number | "">("");
  const lastEdited = useRef<LastEdited>("usd");

  const [calculated, setCalculated] = useState<Calculated | null>(null);

  useEffect(() => {
    try {
      const saved = settings.getItem(STORAGE_KEY);
      if (saved) {
        const p = JSON.parse(saved);
        if (p.portfolioUSD !== undefined) setPortfolioUSD(p.portfolioUSD);


        if (p.withdrawalTargetGHS !== undefined) setWithdrawalTargetGHS(p.withdrawalTargetGHS);
        if (p.lastEdited) lastEdited.current = p.lastEdited;
        if (p.calculated) setCalculated(p.calculated);
      }
    } catch { /* ignore */ }
  }, []);

  const saveToStorage = (usd: number | "", ghs: number | "", r: number | "", le: LastEdited, calc?: Calculated | null, target?: number | "") => {
    try {
      settings.setItem(STORAGE_KEY, JSON.stringify({
        portfolioUSD: usd, portfolioGHS: ghs, rate: r, lastEdited: le,
        withdrawalTargetGHS: target ?? withdrawalTargetGHS,
        calculated: calc ?? calculated,
      }));
    } catch { /* ignore */ }
  };

  const handleUSDChange = (val: string) => {
    const n = val === "" ? "" : parseFloat(val);
    setPortfolioUSD(n);
    lastEdited.current = "usd";
    const r = typeof rate === "number" && rate > 0 ? rate : null;
    const ghsVal = typeof n === "number" && r ? n * r : "";

    saveToStorage(n, ghsVal, rate, "usd");
  };

  const handleGHSChange = (val: string) => {
    const n = val === "" ? "" : parseFloat(val);

    lastEdited.current = "ghs";
    const r = typeof rate === "number" && rate > 0 ? rate : null;
    const usdVal = typeof n === "number" && r ? n / r : "";
    setPortfolioUSD(usdVal);
    saveToStorage(usdVal, n, rate, "ghs");
  };


  const draftUSD = typeof portfolioUSD === "number" && portfolioUSD > 0 ? portfolioUSD : null;
  const draftGHS = typeof portfolioGHS === "number" && portfolioGHS > 0 ? portfolioGHS : null;
  const draftRate = typeof rate === "number" && rate > 0 ? rate : null;

  const canCalculate = draftUSD !== null;

  const isDirty =
    calculated !== null &&
    (calculated.usd !== draftUSD);

  const handleCalculate = () => {
    if (!canCalculate) return;
    const next: Calculated = { usd: draftUSD!, ghs: draftGHS, rate: draftRate };
    setCalculated(next);
    saveToStorage(portfolioUSD, portfolioGHS, rate, lastEdited.current, next);
    calculationUpdated();
  };

  const targetGHS = typeof withdrawalTargetGHS === "number" && withdrawalTargetGHS > 0 ? withdrawalTargetGHS : null;

  const rows = calculated
    ? YIELD_RATES.map((pct) => {
        const annualUSD = calculated.usd * (pct / 100);
        const monthlyUSD = annualUSD / 12;
        const monthlyGHS = monthlyUSD * rate;
                const targetPct = monthlyGHS !== null && targetGHS !== null ? (monthlyGHS / targetGHS) * 100 : null;
        return { pct, annualUSD, monthlyUSD, monthlyGHS, targetPct };
      })
    : [];

  const calcGHSDisplay = calculated ? calculated.usd * rate : null;

  const draftGHSDisplay =
    draftGHS ?? (draftUSD && draftRate ? draftUSD * draftRate : null);

  return (
    <>
      <style>{`
        .yield-input-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
        .yield-sub { font-size: 11px; color: var(--legacy-555); letter-spacing: 0.35px; margin-top: 2px; }
        .yield-table td { text-align: right; }
        .yield-table td:first-child { text-align: left; position: sticky; left: 0; background: var(--legacy-0a0a14); z-index: 1; }
        .yield-table th { text-align: right; }
        .yield-table th:first-child { text-align: left; position: sticky; left: 0; background: var(--legacy-0a0a14); z-index: 2; }
        .yield-table tr:hover td { background: color-mix(in srgb, var(--app-text) 1.57%, transparent); }
        .yield-table tr:hover td:first-child { background: var(--legacy-0e0e1a); }
        .yield-table tr:last-child td { border-bottom: none; }
        .yield-cell-main { color: var(--legacy-fff); font-size: 13px; }
        .yield-cell-sub { color: var(--legacy-555); font-size: 10px; letter-spacing: 0.17px; margin-top: 2px; }
        .yield-summary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        @media (max-width: 480px) { .yield-summary-grid { grid-template-columns: 1fr; } }
        .yield-empty-msg { font-size: 12px; color: var(--legacy-555); letter-spacing: 0.35px; text-align: center; padding: 40px 0; }
        .yield-table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        .yield-table { min-width: 480px; }
      `}</style>

      {/* Input cards */}
      <div className="yield-input-grid" style={{ marginBottom: 0 }}>
        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Portfolio Value (USD)</span>
            <span className="slider-val">
              {draftUSD !== null ? fmtUSD(draftUSD) : "—"}
            </span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={1000}
            placeholder="50000"
            value={typeof portfolioUSD === "number" ? parseFloat(portfolioUSD.toFixed(4)) : ""}
            onChange={(e) => handleUSDChange(e.target.value)}
          />
          <div className="yield-sub">US DOLLARS · editing updates GHS</div>
        </div>

        <div className="stat-card slider-wrap" style={{ order: currency === "GHS" ? -1 : 0 }}>
          <div className="slider-label">
            <span>Portfolio Value (GHS)</span>
            <span className="slider-val">
              {draftGHSDisplay !== null ? fmtGHS(draftGHSDisplay) : "—"}
            </span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={100}
            placeholder="750000"
            value={typeof portfolioGHS === "number" ? parseFloat(portfolioGHS.toFixed(4)) : ""}
            onChange={(e) => handleGHSChange(e.target.value)}
          />
          <div className="yield-sub">GHANAIAN CEDI · editing updates USD</div>
        </div>



        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Withdrawal Target (GHS)</span>
            <span className="slider-val">
              {targetGHS !== null ? fmtGHS(targetGHS) : "—"}
            </span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={100}
            placeholder="optional"
            value={typeof withdrawalTargetGHS === "number" ? withdrawalTargetGHS : ""}
            onChange={(e) => {
              const n = e.target.value === "" ? "" : parseFloat(e.target.value);
              setWithdrawalTargetGHS(n);
              saveToStorage(portfolioUSD, portfolioGHS, rate, lastEdited.current, undefined, n);
            }}
          />
          <div className="yield-sub">MONTHLY GHS GOAL · shows % coverage per rate</div>
        </div>
      </div>

      {/* Calculate button row */}
      <div className="calc-bar">
        <span className="calc-hint">{isDirty ? "Unapplied changes — press Calculate" : ""}</span>
        <button
          type="button"
          className="calc-btn"
          disabled={!canCalculate || (calculated !== null && !isDirty)}
          onClick={handleCalculate}
        >
          CALCULATE
        </button>
      </div>

      {/* Results — only shown after first calculate */}
      {calculated && (
        <>
          <div className="section">
            <p className="section-title">YIELD PROJECTIONS</p>
            <div className="yield-table-scroll">
            <table className="yield-table">
              <thead>
                <tr>
                  <th>RATE</th>
                  <th>MONTHLY ({currency})</th>
                  <th>MONTHLY ({currency === "USD" ? "GHS" : "USD"})</th>
                  <th>ANNUAL ({currency})</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ pct, annualUSD, monthlyUSD, monthlyGHS, targetPct }) => (
                  <tr key={pct}>
                    <td>
                      <span style={{ color: RATE_COLORS[pct], fontWeight: 600, fontSize: 15 }}>
                        {pct}%
                      </span>
                    </td>
                    <td>
                      <div className="yield-cell-main">{fmt(monthlyUSD)}</div>
                      <div className="yield-cell-sub">{preferredFull(monthlyUSD)}/mo</div>
                    </td>
                    <td>
                      {monthlyGHS !== null ? (
                        <>
                          <div style={{ display: "flex", alignItems: "baseline", gap: 8, justifyContent: "flex-end" }}>
                            <div className="yield-cell-main">{other(monthlyUSD)}</div>
                            {targetPct !== null && (
                              <span style={{
                                color: pctColor(targetPct),
                                fontSize: 11,
                                fontFamily: "var(--app-font-ui)",
                                letterSpacing: 0.17,
                                fontWeight: 600,
                                whiteSpace: "nowrap",
                              }}>
                                {targetPct >= 100
                                  ? `✓ ${targetPct.toFixed(2)}% of GHS goal`
                                  : `${targetPct.toFixed(2)}% of GHS goal`}
                              </span>
                            )}
                          </div>
                          <div className="yield-cell-sub">{other(monthlyUSD, false)}/mo</div>
                        </>
                      ) : <span style={{ color: "var(--legacy-444)" }}>—</span>}
                    </td>
                    <td>
                      <div className="yield-cell-main">{fmt(annualUSD)}</div>
                      <div className="yield-cell-sub">{preferredFull(annualUSD)}/yr</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          <div className="yield-summary-grid" style={{ marginTop: 16 }}>
            <div className="stat-card">
              <div style={{ fontSize: 11, color: "var(--legacy-555)", letterSpacing: 0.7, fontFamily: "var(--app-font-ui)", marginBottom: 10 }}>
                TOTAL PORTFOLIO — USD
              </div>
              <div style={{ fontFamily: "var(--app-font-display)", fontWeight: 700, fontSize: 28, color: "var(--legacy-00ff87)", letterSpacing: 0.7 }}>
                {fmtFull(calculated.usd, "USD")}
              </div>
              <div style={{ fontSize: 11, color: "var(--legacy-444)", letterSpacing: 0.35, marginTop: 4 }}>
                US DOLLARS
              </div>
            </div>

            <div className="stat-card" style={{ order: currency === "GHS" ? -1 : 0 }}>
              <div style={{ fontSize: 11, color: "var(--legacy-555)", letterSpacing: 0.7, fontFamily: "var(--app-font-ui)", marginBottom: 10 }}>
                TOTAL PORTFOLIO — GHS
              </div>
              <div style={{ fontFamily: "var(--app-font-display)", fontWeight: 700, fontSize: 28, color: "var(--legacy-00d4ff)", letterSpacing: 0.7 }}>
                {calcGHSDisplay !== null ? fmtFull(calcGHSDisplay, "GHS") : "—"}
              </div>
              <div style={{ fontSize: 11, color: "var(--legacy-444)", letterSpacing: 0.35, marginTop: 4 }}>
                GHANAIAN CEDI
              </div>
            </div>
          </div>
        </>
      )}

      {!calculated && (
        <div className="section">
          <div className="yield-empty-msg">Enter your portfolio value and press CALCULATE to see projections</div>
        </div>
      )}
    </>
  );
}
