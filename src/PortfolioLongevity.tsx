import { useMoney } from "./Preferences";
import { useCalculationFeedback } from "./Feedback";
import { settings } from "./lib/settings";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const STORAGE_KEY = "portfolio-longevity-inputs";
const MAX_MONTHS = 1200; // 100 years safety cap



type SimPoint = { year: number; value: number };

type SimResult = {
  months: number;
  years: number;
  remainingMonths: number;
  depleted: boolean;
  sustainable: boolean;
  data: SimPoint[];
  totalWithdrawn: number;
};

function simulateLongevity(
  startValue: number,
  annualReturn: number,
  monthlyWithdrawal: number,
): SimResult {
  if (startValue <= 0) {
    return {
      months: 0,
      years: 0,
      remainingMonths: 0,
      depleted: true,
      sustainable: false,
      data: [{ year: 0, value: 0 }],
      totalWithdrawn: 0,
    };
  }

  if (monthlyWithdrawal <= 0) {
    // No withdrawals → portfolio grows forever
    const data: SimPoint[] = [];
    let value = startValue;
    const monthlyRate = annualReturn / 100 / 12;
    for (let m = 0; m <= 360; m++) {
      if (m % 12 === 0) {
        data.push({ year: m / 12, value: Math.round(value * 100) / 100 });
      }
      value *= 1 + monthlyRate;
    }
    return {
      months: Infinity,
      years: Infinity,
      remainingMonths: 0,
      depleted: false,
      sustainable: true,
      data,
      totalWithdrawn: 0,
    };
  }

  const monthlyRate = annualReturn / 100 / 12;
  let value = startValue;
  let months = 0;
  let totalWithdrawn = 0;
  const monthlyData: { month: number; value: number }[] = [{ month: 0, value }];

  // Monthly simulation: grow then withdraw
  while (value > 0 && months < MAX_MONTHS) {
    value = value * (1 + monthlyRate) - monthlyWithdrawal;
    months += 1;
    if (value < 0) {
      totalWithdrawn += monthlyWithdrawal + value; // partial last withdrawal
      value = 0;
    } else {
      totalWithdrawn += monthlyWithdrawal;
    }
    monthlyData.push({ month: months, value: Math.max(0, value) });
    if (value <= 0) break;
  }

  const depleted = value <= 0;
  const sustainable = !depleted && months >= MAX_MONTHS;

  // Downsample to yearly points for the chart (plus final point)
  const data: SimPoint[] = [];
  for (let i = 0; i < monthlyData.length; i += 12) {
    data.push({
      year: monthlyData[i].month / 12,
      value: Math.round(monthlyData[i].value * 100) / 100,
    });
  }
  // Ensure the final point is included
  const last = monthlyData[monthlyData.length - 1];
  if (data.length === 0 || data[data.length - 1].year !== last.month / 12) {
    data.push({
      year: last.month / 12,
      value: Math.round(last.value * 100) / 100,
    });
  }

  return {
    months,
    years: Math.floor(months / 12),
    remainingMonths: months % 12,
    depleted,
    sustainable,
    data,
    totalWithdrawn: Math.round(totalWithdrawn * 100) / 100,
  };
}

function ChartTooltip({ active, payload, label }: any) {
  const { fmtFull } = useMoney();
  if (!active || !payload?.length) return null;
  const value = Number(payload[0].value);
  return (
    <div
      style={{
        background: "color-mix(in srgb, var(--app-surface) 95%, transparent)",
        border: "1px solid color-mix(in srgb, var(--app-text) 12.0%, transparent)",
        borderRadius: 8,
        padding: "10px 14px",
        fontSize: 13,
        fontFamily: "DM Mono, monospace",
      }}
    >
      <div style={{ color: "color-mix(in srgb, var(--app-text) 50.0%, transparent)", marginBottom: 4 }}>
        Age {Number(label).toFixed(0)}
      </div>
      <div style={{ color: "var(--legacy-00ff87)" }}>
        Portfolio: {fmtFull(value)}
      </div>
    </div>
  );
}

export default function PortfolioLongevity() {
  const { fmt, fmtFull, currency, input, parse } = useMoney();
  const calculationUpdated = useCalculationFeedback();
  const [draftPortfolio, setDraftPortfolio] = useState<number | "">(500000);
  const [draftReturn, setDraftReturn] = useState<number | "">(7);
  const [draftWithdrawal, setDraftWithdrawal] = useState<number | "">(2500);
  const [draftAge, setDraftAge] = useState<number | "">(40);

  const [portfolio, setPortfolio] = useState(500000);
  const [annualReturn, setAnnualReturn] = useState(7);
  const [monthlyWithdrawal, setMonthlyWithdrawal] = useState(2500);
  const [currentAge, setCurrentAge] = useState(40);

  // Load saved inputs
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = settings.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        portfolio?: number;
        annualReturn?: number;
        monthlyWithdrawal?: number;
        currentAge?: number;
      };
      const p = Math.max(0, Number(saved.portfolio) || 0);
      const r = Number(saved.annualReturn) ?? 7;
      const w = Math.max(0, Number(saved.monthlyWithdrawal) || 0);
      const a = Math.max(0, Math.min(120, Number(saved.currentAge) || 40));

      setDraftPortfolio(p);
      setDraftReturn(r);
      setDraftWithdrawal(w);
      setDraftAge(a);
      setPortfolio(p);
      setAnnualReturn(r);
      setMonthlyWithdrawal(w);
      setCurrentAge(a);
    } catch {
      /* ignore */
    }
  }, []);

  const handleCalculate = () => {
    const p = Math.max(0, Number(draftPortfolio) || 0);
    const r = Number(draftReturn) || 0;
    const w = Math.max(0, Number(draftWithdrawal) || 0);
    const a = Math.max(0, Math.min(120, Number(draftAge) || 0));

    setDraftPortfolio(p);
    setDraftReturn(r);
    setDraftWithdrawal(w);
    setDraftAge(a);
    setPortfolio(p);
    setAnnualReturn(r);
    setMonthlyWithdrawal(w);
    setCurrentAge(a);

    try {
      settings.setItem(
        STORAGE_KEY,
        JSON.stringify({
          portfolio: p,
          annualReturn: r,
          monthlyWithdrawal: w,
          currentAge: a,
        }),
      );
    } catch {
      /* ignore */
    }
    calculationUpdated();
  };

  const result = useMemo(
    () => simulateLongevity(portfolio, annualReturn, monthlyWithdrawal),
    [portfolio, annualReturn, monthlyWithdrawal],
  );

  const chartData = useMemo(
    () =>
      result.data.map((d) => ({
        ...d,
        age: Math.round((currentAge + d.year) * 10) / 10,
      })),
    [result.data, currentAge],
  );

  // Max monthly withdrawal that preserves principal forever (grow-then-withdraw)
  const sustainableMonthly = useMemo(() => {
    if (portfolio <= 0) return 0;
    const monthlyRate = annualReturn / 100 / 12;
    if (monthlyRate <= 0) return 0;
    return Math.round(portfolio * monthlyRate * 100) / 100;
  }, [portfolio, annualReturn]);

  const durationLabel = result.sustainable
    ? "100+ years"
    : result.months === 0
      ? "0 months"
      : result.years === 0
        ? `${result.remainingMonths} month${result.remainingMonths !== 1 ? "s" : ""}`
        : result.remainingMonths === 0
          ? `${result.years} year${result.years !== 1 ? "s" : ""}`
          : `${result.years} year${result.years !== 1 ? "s" : ""} ${result.remainingMonths} mo`;

  const depletionAge =
    result.sustainable || !result.depleted
      ? null
      : Math.round((currentAge + result.months / 12) * 10) / 10;

  const statusText = result.sustainable
    ? "Sustainable — withdrawals covered by returns"
    : result.depleted
      ? `Depleted after ${durationLabel}${depletionAge != null ? ` (age ${depletionAge})` : ""}`
      : durationLabel;

  const isDirty =
    Number(draftPortfolio) !== portfolio ||
    Number(draftReturn) !== annualReturn ||
    Number(draftWithdrawal) !== monthlyWithdrawal ||
    Number(draftAge) !== currentAge;

  return (
    <>
      <style>{`
        .longevity-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 16px;
          margin-bottom: 24px;
        }
        .longevity-result {
          background: linear-gradient(135deg, rgba(0,255,135,0.08), rgba(0,212,255,0.06));
          border: 1px solid rgba(0,255,135,0.25);
          border-radius: 12px;
          padding: 28px 32px;
          margin-bottom: 28px;
          text-align: center;
        }
        .longevity-result-label {
          font-size: 13px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: color-mix(in srgb, var(--app-text) 45.0%, transparent);
          margin-bottom: 8px;
          font-family: "DM Mono", monospace;
        }
        .longevity-result-value {
          font-size: clamp(2rem, 5vw, 3.2rem);
          font-weight: 500;
          color: var(--legacy-00ff87);
          font-family: "Bebas Neue", sans-serif;
          letter-spacing: 0.02em;
          line-height: 1.1;
        }
        .longevity-result-sub {
          margin-top: 10px;
          font-size: 14px;
          color: color-mix(in srgb, var(--app-text) 55.00000000000001%, transparent);
          font-family: "DM Mono", monospace;
        }
        .longevity-forever {
          background: rgba(0, 212, 255, 0.06);
          border: 1px solid rgba(0, 212, 255, 0.22);
          border-radius: 12px;
          padding: 20px 28px;
          margin-bottom: 28px;
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 12px 24px;
        }
        .longevity-forever-label {
          font-size: 12px;
          letter-spacing: 0.07em;
          text-transform: uppercase;
          color: color-mix(in srgb, var(--app-text) 45.0%, transparent);
          font-family: "DM Mono", monospace;
          margin-bottom: 4px;
        }
        .longevity-forever-value {
          font-size: 1.5rem;
          color: var(--legacy-00d4ff);
          font-family: "DM Mono", monospace;
          font-weight: 500;
        }
        .longevity-forever-hint {
          font-size: 13px;
          color: color-mix(in srgb, var(--app-text) 45.0%, transparent);
          font-family: "DM Mono", monospace;
          max-width: 320px;
          line-height: 1.45;
        }
        .longevity-stats {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
          gap: 12px;
          margin-bottom: 28px;
        }
        .longevity-stat {
          background: color-mix(in srgb, var(--app-text) 3.0%, transparent);
          border: 1px solid color-mix(in srgb, var(--app-text) 8.0%, transparent);
          border-radius: 10px;
          padding: 16px 18px;
        }
        .longevity-stat-label {
          font-size: 11px;
          letter-spacing: 0.07em;
          text-transform: uppercase;
          color: color-mix(in srgb, var(--app-text) 40.0%, transparent);
          font-family: "DM Mono", monospace;
          margin-bottom: 6px;
        }
        .longevity-stat-value {
          font-size: 1.15rem;
          color: var(--legacy-fff);
          font-family: "DM Mono", monospace;
          font-weight: 500;
        }
        .longevity-chart-wrap {
          background: color-mix(in srgb, var(--app-text) 2.0%, transparent);
          border: 1px solid color-mix(in srgb, var(--app-text) 6.0%, transparent);
          border-radius: 12px;
          padding: 18px 16px 8px;
          height: 380px;
        }
        .longevity-chart-title {
          font-size: 12px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: color-mix(in srgb, var(--app-text) 45.0%, transparent);
          font-family: "DM Mono", monospace;
          margin-bottom: 8px;
          padding-left: 4px;
        }
        .stat-card {
          background: color-mix(in srgb, var(--app-text) 3.0%, transparent);
          border: 1px solid color-mix(in srgb, var(--app-text) 8.0%, transparent);
          border-radius: 10px;
          padding: 16px 18px;
        }
        .slider-wrap .slider-label {
          display: flex;
          justify-content: space-between;
          font-size: 12px;
          color: color-mix(in srgb, var(--app-text) 55.00000000000001%, transparent);
          margin-bottom: 8px;
          font-family: "DM Mono", monospace;
        }
        .slider-val {
          color: var(--legacy-00ff87);
          font-weight: 500;
        }
        .num-input {
          width: 100%;
          background: rgba(0,0,0,0.3);
          border: 1px solid color-mix(in srgb, var(--app-text) 10.0%, transparent);
          border-radius: 6px;
          padding: 10px 12px;
          color: var(--legacy-fff);
          font-family: "DM Mono", monospace;
          font-size: 14px;
          outline: none;
        }
        .num-input:focus {
          border-color: var(--legacy-00ff87);
        }
        .calc-btn {
          background: linear-gradient(135deg, var(--legacy-00ff87), var(--legacy-00d4ff));
          color: var(--on-accent);
          border: none;
          border-radius: 8px;
          padding: 12px 28px;
          font-family: "DM Mono", monospace;
          font-weight: 600;
          font-size: 14px;
          letter-spacing: 0.5px;
          cursor: pointer;
          transition: opacity 0.15s;
        }
        .calc-btn:disabled {
          opacity: 0.4;
          cursor: default;
        }
        .calc-btn:not(:disabled):hover {
          opacity: 0.9;
        }
      `}</style>

      <p style={{ color: "var(--legacy-888)", fontSize: 12, marginBottom: 12 }}>All amounts use your preferred currency ({currency}).</p>
      <div className="longevity-grid">
        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Starting Portfolio ({currency})</span>
            <span className="slider-val">
              {typeof draftPortfolio === "number" ? fmt(draftPortfolio) : "—"}
            </span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={input(1000)}
            value={input(draftPortfolio)}
            onChange={(e) => {
              setDraftPortfolio(parse(e.target.value));
            }}
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Annual Market Return</span>
            <span className="slider-val">
              {typeof draftReturn === "number" ? `${draftReturn}%` : "—"}
            </span>
          </div>
          <input
            className="num-input"
            type="number"
            step={0.1}
            placeholder="7"
            value={draftReturn === "" ? "" : draftReturn}
            onChange={(e) =>
              setDraftReturn(e.target.value === "" ? "" : Number(e.target.value))
            }
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Monthly Withdrawal ({currency})</span>
            <span className="slider-val">
              {typeof draftWithdrawal === "number" && draftWithdrawal >= 0
                ? fmt(draftWithdrawal)
                : "—"}
            </span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={input(100)}
            value={input(draftWithdrawal)}
            onChange={(e) => {
              setDraftWithdrawal(parse(e.target.value));
            }}
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Current Age</span>
            <span className="slider-val">
              {typeof draftAge === "number" ? draftAge : "—"}
            </span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            max={120}
            step={1}
            placeholder="40"
            value={draftAge === "" ? "" : draftAge}
            onChange={(e) =>
              setDraftAge(e.target.value === "" ? "" : Number(e.target.value))
            }
          />
        </div>
      </div>

      <div style={{ marginBottom: 28 }}>
        <button
          type="button"
          className="calc-btn"
          onClick={handleCalculate}
          disabled={!isDirty}
        >
          {isDirty ? "Calculate" : "Up to date"}
        </button>
      </div>

      {/* Primary result */}
      <div className="longevity-result">
        <div className="longevity-result-label">Portfolio will last</div>
        <div className="longevity-result-value">{durationLabel}</div>
        <div className="longevity-result-sub">{statusText}</div>
        {depletionAge != null && (
          <div className="longevity-result-sub" style={{ marginTop: 6, color: "var(--legacy-00ff87)" }}>
            Runs out at age {depletionAge}
          </div>
        )}
      </div>

      {/* Forever / sustainable withdrawal */}
      <div className="longevity-forever">
        <div>
          <div className="longevity-forever-label">Survives forever at</div>
          <div className="longevity-forever-value">
            {sustainableMonthly > 0 ? `${fmtFull(sustainableMonthly)} / mo` : "—"}
          </div>
        </div>
        <div className="longevity-forever-hint">
          {sustainableMonthly > 0
            ? "Max monthly withdrawal that preserves your principal at the assumed return."
            : "Enter a positive portfolio value and return to see the forever amount."}
        </div>
      </div>

      {/* Summary stats */}
      <div className="longevity-stats">
        <div className="longevity-stat">
          <div className="longevity-stat-label">Starting Value</div>
          <div className="longevity-stat-value">
            {fmtFull(portfolio)}
          </div>
        </div>
        <div className="longevity-stat">
          <div className="longevity-stat-label">Monthly Withdrawal</div>
          <div className="longevity-stat-value">
            {fmtFull(monthlyWithdrawal)}
          </div>
        </div>
        <div className="longevity-stat">
          <div className="longevity-stat-label">Annual Return</div>
          <div className="longevity-stat-value">{annualReturn}%</div>
        </div>
        <div className="longevity-stat">
          <div className="longevity-stat-label">Total Withdrawn</div>
          <div className="longevity-stat-value">
            {result.sustainable ? "—" : fmtFull(result.totalWithdrawn)}
          </div>
        </div>
      </div>

      {/* Chart */}
      {result.data.length > 1 && (
        <div className="longevity-chart-wrap">
          <div className="longevity-chart-title">Portfolio Value Over Time (by Age)</div>
          <ResponsiveContainer width="100%" height="90%">
            <AreaChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="longevityGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--legacy-00ff87)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--legacy-00ff87)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="color-mix(in srgb, var(--app-text) 6.0%, transparent)" strokeDasharray="3 3" />
              <XAxis
                dataKey="age"
                stroke="var(--legacy-555)"
                tick={{ fill: "var(--legacy-888)", fontSize: 11 }}
                tickFormatter={(v) => `${v}`}
              />
              <YAxis
                stroke="var(--legacy-555)"
                tick={{ fill: "var(--legacy-888)", fontSize: 11 }}
                tickFormatter={(v) => fmt(v)}
                width={72}
              />
              <Tooltip position={{ y: 10 }} content={<ChartTooltip />} />
              <Area
                type="monotone"
                dataKey="value"
                stroke="var(--legacy-00ff87)"
                strokeWidth={2}
                fill="url(#longevityGrad)"
                dot={false}
                activeDot={{ r: 4, strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </>
  );
}