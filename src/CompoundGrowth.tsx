import { useMoney } from "./Preferences";
import { useCalculationFeedback } from "./Feedback";
import { settings } from "./lib/settings";
import { useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type Frequency = "monthly" | "quarterly" | "annually" | "weekly";

const FREQ_OPTIONS: { label: string; value: Frequency; perYear: number }[] = [
  { label: "Monthly", value: "monthly", perYear: 12 },
  { label: "Quarterly", value: "quarterly", perYear: 4 },
  { label: "Annually", value: "annually", perYear: 1 },
  { label: "Weekly", value: "weekly", perYear: 52 },
];

const MILESTONE_COLORS = ["var(--legacy-00d4ff)", "var(--legacy-ffbe0b)", "var(--legacy-ff6b6b)", "var(--legacy-8338ec)"];


function monthlyWithdrawal(value: number, withdrawalRate: number) {
  return (value * (withdrawalRate / 100)) / 12;
}

function computeGrowth(
  principal: number,
  annualRate: number,
  contributionPerPeriod: number,
  periodsPerYear: number,
  years: number,
): { year: number; value: number; contributed: number }[] {
  const ratePerPeriod = annualRate / 100 / periodsPerYear;
  const data: { year: number; value: number; contributed: number }[] = [];

  for (let y = 0; y <= years; y++) {
    const n = y * periodsPerYear;
    let value: number;
    if (ratePerPeriod === 0) {
      value = principal + contributionPerPeriod * n;
    } else {
      value =
        principal * Math.pow(1 + ratePerPeriod, n) +
        contributionPerPeriod * ((Math.pow(1 + ratePerPeriod, n) - 1) / ratePerPeriod);
    }
    const contributed = principal + contributionPerPeriod * n;
    data.push({ year: y, value, contributed });
  }
  return data;
}

type TooltipPayload = { name?: string; value?: number; color?: string };
const CustomTooltip = ({
  active,
  payload,
  label,
  currentAge,
  withdrawalRate,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: number | string;
  currentAge: number;
  withdrawalRate: number;
}) => {
  const { fmt } = useMoney();
  if (!active || !payload?.length) return null;
  const year = Number(label ?? 0);
  const futureAge = currentAge + year;
  const valuePoint = payload.find((p) => p.name === "Total Value");
  const totalValue = Number(valuePoint?.value ?? 0);
  const monthly = monthlyWithdrawal(totalValue, withdrawalRate);

  return (
    <div
      style={{
        background: "var(--legacy-0a0a12)",
        border: "1px solid var(--legacy-1a1a28)",
        borderRadius: 8,
        padding: "10px 14px",
        fontFamily: "var(--app-font-ui)",
        fontSize: 12,
      }}
    >
      <div style={{ color: "var(--legacy-888)", marginBottom: 6, fontSize: 11, letterSpacing: 0.35 }}>
        YEAR {label} · AGE {futureAge}
      </div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color, lineHeight: 1.7 }}>
          {p.name}: {fmt(Number(p.value ?? 0))}
        </div>
      ))}
      {withdrawalRate > 0 && (
        <div style={{ color: "var(--legacy-ffbe0b)", lineHeight: 1.7, marginTop: 4 }}>
          Monthly @ {withdrawalRate}%: {fmt(monthly)}
        </div>
      )}
    </div>
  );
};

const CG_STORAGE_KEY = "compound-growth-inputs";

export default function CompoundGrowth() {
  const { fmt, currency, input, parse } = useMoney();
  const calculationUpdated = useCalculationFeedback();
  const [draftPrincipal, setDraftPrincipal] = useState<number | "">(10000);
  const [draftRate, setDraftRate] = useState<number | "">(8);
  const [draftContribution, setDraftContribution] = useState<number | "">(500);
  const [draftFrequency, setDraftFrequency] = useState<Frequency>("monthly");
  const [draftYears, setDraftYears] = useState<number | "">(20);
  const [draftAge, setDraftAge] = useState<number | "">(30);
  const [draftWithdrawalRate, setDraftWithdrawalRate] = useState<number | "">(4);

  const [principal, setPrincipal] = useState(10000);
  const [rate, setRate] = useState(8);
  const [contribution, setContribution] = useState(500);
  const [frequency, setFrequency] = useState<Frequency>("monthly");
  const [years, setYears] = useState(20);
  const [age, setAge] = useState(30);
  const [withdrawalRate, setWithdrawalRate] = useState(4);
  const [calculated, setCalculated] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = settings.getItem(CG_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        principal?: number;
        rate?: number;
        contribution?: number;
        frequency?: Frequency;
        years?: number;
        age?: number;
        withdrawalRate?: number;
      };
      const p = Math.max(0, Number(saved.principal) || 0);
      const r = Math.max(0, Number(saved.rate) || 0);
      const c = Math.max(0, Number(saved.contribution) || 0);
      const y = Math.max(1, Math.floor(Number(saved.years) || 1));
      const a = Math.max(0, Math.floor(Number(saved.age) || 0));
      const wr = Math.max(0, Number(saved.withdrawalRate) || 0);
      const freq: Frequency =
        FREQ_OPTIONS.find((f) => f.value === saved.frequency)?.value ?? "monthly";
      setDraftPrincipal(p);
      setDraftRate(r);
      setDraftContribution(c);
      setDraftFrequency(freq);
      setDraftYears(y);
      setDraftAge(a);
      setDraftWithdrawalRate(wr);
      setPrincipal(p);
      setRate(r);
      setContribution(c);
      setFrequency(freq);
      setYears(y);
      setAge(a);
      setWithdrawalRate(wr);
      setCalculated(true);
    } catch {
      /* ignore corrupt storage */
    }
  }, []);

  const isDirty =
    Number(draftPrincipal) !== principal ||
    Number(draftRate) !== rate ||
    Number(draftContribution) !== contribution ||
    draftFrequency !== frequency ||
    Number(draftYears) !== years ||
    Number(draftAge) !== age ||
    Number(draftWithdrawalRate) !== withdrawalRate;

  const freqInfo = FREQ_OPTIONS.find((f) => f.value === frequency)!;
  const draftFreqInfo = FREQ_OPTIONS.find((f) => f.value === draftFrequency)!;

  const handleCalculate = () => {
    const p = Math.max(0, Number(draftPrincipal) || 0);
    const r = Math.max(0, Number(draftRate) || 0);
    const c = Math.max(0, Number(draftContribution) || 0);
    const y = Math.max(1, Math.floor(Number(draftYears) || 1));
    const a = Math.max(0, Math.floor(Number(draftAge) || 0));
    const wr = Math.max(0, Number(draftWithdrawalRate) || 0);
    setDraftPrincipal(p);
    setDraftRate(r);
    setDraftContribution(c);
    setDraftYears(y);
    setDraftAge(a);
    setDraftWithdrawalRate(wr);
    setPrincipal(p);
    setRate(r);
    setContribution(c);
    setFrequency(draftFrequency);
    setYears(y);
    setAge(a);
    setWithdrawalRate(wr);
    setCalculated(true);
    if (typeof window !== "undefined") {
      try {
        settings.setItem(
          CG_STORAGE_KEY,
          JSON.stringify({
            principal: p,
            rate: r,
            contribution: c,
            frequency: draftFrequency,
            years: y,
            age: a,
            withdrawalRate: wr,
          }),
        );
      } catch {
        /* storage may be unavailable */
      }
    }
    calculationUpdated();
  };

  const growthData = useMemo(() => {
    return computeGrowth(principal, rate, contribution, freqInfo.perYear, years);
  }, [principal, rate, contribution, freqInfo.perYear, years]);

  const milestoneData = useMemo(() => {
    return growthData.filter((point) => point.year > 0 && (age + point.year) % 10 === 0).map((point) => ({
      ...point,
      age: age + point.year,
      interest: point.value - point.contributed,
      monthly: monthlyWithdrawal(point.value, withdrawalRate),
    }));
  }, [growthData, age, withdrawalRate]);

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto" }}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
        }}
      >
        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Starting Amount ({currency})</span>
            <span className="slider-val">{fmt(Number(draftPrincipal) || 0)}</span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={input(1000)}
            value={input(draftPrincipal)}
            onChange={(e) => setDraftPrincipal(parse(e.target.value))}
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Annual Interest Rate (%)</span>
            <span className="slider-val">{Number(draftRate) || 0}%</span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={0.1}
            value={draftRate}
            onChange={(e) => setDraftRate(e.target.value === "" ? "" : +e.target.value)}
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Contribution ({draftFreqInfo.label}) ({currency})</span>
            <span className="slider-val">{fmt(Number(draftContribution) || 0)}</span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={input(50)}
            value={input(draftContribution)}
            onChange={(e) => setDraftContribution(parse(e.target.value))}
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Contribution Frequency</span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
            {FREQ_OPTIONS.map((f) => (
              <button
                key={f.value}
                type="button"
                className={`rate-btn ${draftFrequency === f.value ? "active" : ""}`}
                style={{
                  color: draftFrequency === f.value ? "var(--legacy-00ff87)" : undefined,
                  fontSize: 11,
                  padding: "5px 10px",
                }}
                onClick={() => setDraftFrequency(f.value)}
              >
                {f.label.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Duration (Years)</span>
            <span className="slider-val">{Number(draftYears) || 0} yrs</span>
          </div>
          <input
            className="num-input"
            type="number"
            min={1}
            step={1}
            value={draftYears}
            onChange={(e) => setDraftYears(e.target.value === "" ? "" : +e.target.value)}
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Current Age</span>
            <span className="slider-val">{Number(draftAge) || 0}</span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={1}
            value={draftAge}
            onChange={(e) => setDraftAge(e.target.value === "" ? "" : +e.target.value)}
          />
        </div>

        <div className="stat-card slider-wrap">
          <div className="slider-label">
            <span>Withdrawal Rate (%)</span>
            <span className="slider-val">{Number(draftWithdrawalRate) || 0}%</span>
          </div>
          <input
            className="num-input"
            type="number"
            min={0}
            step={0.1}
            value={draftWithdrawalRate}
            onChange={(e) =>
              setDraftWithdrawalRate(e.target.value === "" ? "" : +e.target.value)
            }
          />
        </div>
      </div>

      <div className="calc-bar">
        <span className="calc-hint">{isDirty ? "Unapplied changes — press Calculate" : ""}</span>
        <button
          className="calc-btn"
          onClick={handleCalculate}
          disabled={!isDirty && calculated}
          type="button"
        >
          CALCULATE
        </button>
      </div>

      {(calculated || !isDirty) && (
        <>
          <div className="section">
            <h2 className="section-title">GROWTH MILESTONES</h2>
            <p style={{ color: "var(--legacy-666)", fontSize: 12, marginTop: -8, marginBottom: 16 }}>
              Portfolio value at ages divisible by 10 · starting age {age} · ending age {age + years} ·{" "}
              {freqInfo.label.toLowerCase()} contributions of {fmt(contribution)} · {rate}% annual
              rate
              {withdrawalRate > 0 ? ` · ${withdrawalRate}% withdrawal` : ""}
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 12,
              }}
            >
              {milestoneData.length === 0 && (
                <p style={{ color: "var(--legacy-888)", fontSize: 12 }}>No decade-age milestones within this duration.</p>
              )}
              {milestoneData.map((m, i) => {
                const color = MILESTONE_COLORS[i % MILESTONE_COLORS.length];
                return (
                  <div
                    key={m.year}
                    style={{
                      background: "var(--legacy-0e0e18)",
                      border: `1px solid color-mix(in srgb, ${color} 20%, transparent)`,
                      borderRadius: 12,
                      padding: "16px 18px",
                    }}
                  >
                    <div
                      style={{
                        fontFamily: "var(--app-font-display)", fontWeight: 700,
                        fontSize: 28,
                        color,
                        lineHeight: 1,
                      }}
                    >
                      {fmt(m.value)}
                    </div>
                    <div
                      style={{
                        fontSize: 11,
                        color: "var(--legacy-888)",
                        letterSpacing: 0.52,
                        marginTop: 4,
                        marginBottom: 10,
                      }}
                    >
                      YEAR {m.year}
                      {" "}· AGE {m.age}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--legacy-555)", lineHeight: 1.8 }}>
                      <div>
                        Invested:{" "}
                        <span style={{ color: "var(--legacy-aaa)" }}>{fmt(m.contributed)}</span>
                      </div>
                      <div>
                        Growth:{" "}
                        <span style={{ color: "var(--legacy-00ff87)" }}>+{fmt(Math.max(0, m.interest))}</span>
                      </div>
                      <div>
                        Return:{" "}
                        <span style={{ color }}>
                          {m.contributed > 0
                            ? `${(((m.value - m.contributed) / m.contributed) * 100).toFixed(2)}%`
                            : "—"}
                        </span>
                      </div>
                      {withdrawalRate > 0 && (
                        <div>
                          Monthly @ {withdrawalRate}%:{" "}
                          <span style={{ color: "var(--legacy-ffbe0b)" }}>{fmt(m.monthly)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="section">
            <h2 className="section-title">PORTFOLIO VALUE OVER TIME</h2>
            <div style={{ width: "100%", height: 360 }}>
              <ResponsiveContainer>
                <LineChart data={growthData} margin={{ top: 10, right: 20, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke="var(--legacy-1a1a28)" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="year"
                    stroke="var(--legacy-555)"
                    tick={{ fill: "var(--legacy-666)", fontSize: 11 }}
                    label={{ value: "Year", position: "insideBottom", offset: -5, fill: "var(--legacy-555)" }}
                  />
                  <YAxis
                    stroke="var(--legacy-555)"
                    tick={{ fill: "var(--legacy-666)", fontSize: 11 }}
                    tickFormatter={(v) => fmt(Number(v))}
                  />
                  <Tooltip
                    position={{ y: 10 }}
                    content={
                      <CustomTooltip currentAge={age} withdrawalRate={withdrawalRate} />
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: 12, color: "var(--legacy-888)" }} />
                  {milestoneData.map((m, i) => (
                    <ReferenceLine
                      key={m.year}
                      x={m.year}
                      stroke={MILESTONE_COLORS[i % MILESTONE_COLORS.length]}
                      strokeDasharray="4 4"
                      strokeOpacity={0.5}
                    />
                  ))}
                  <Line
                    type="monotone"
                    dataKey="value"
                    name="Total Value"
                    stroke="var(--legacy-00ff87)"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="contributed"
                    name="Amount Invested"
                    stroke="var(--legacy-444)"
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                    dot={false}
                    activeDot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="section">
            <h2 className="section-title">YEAR-BY-YEAR BREAKDOWN</h2>
            <div style={{ overflowX: "auto" }}>
              <table>
                <thead>
                  <tr>
                    {[
                      "Year",
                      "Age",
                      "Total Value",
                      "Amount Invested",
                      "Interest Earned",
                      "Return",
                      ...(withdrawalRate > 0 ? [`Monthly @ ${withdrawalRate}%`] : []),
                    ].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {growthData
                    .filter((d) => d.year === 0 || d.year === years || (age + d.year) % 10 === 0)
                    .map((d) => {
                      const interest = d.value - d.contributed;
                      const pct =
                        d.contributed > 0
                          ? (((d.value - d.contributed) / d.contributed) * 100).toFixed(2)
                          : "0.00";
                      const isCustom = d.year === years && (age + d.year) % 10 !== 0;
                      const milestoneIdx = milestoneData.findIndex((m) => m.year === d.year);
                      const color = d.year === 0 ? "var(--legacy-888)" : isCustom ? "var(--legacy-00ff87)" : MILESTONE_COLORS[milestoneIdx % MILESTONE_COLORS.length];
                      const futureAge = age + d.year;
                      const monthly = monthlyWithdrawal(d.value, withdrawalRate);
                      return (
                        <tr key={d.year}>
                          <td style={{ color, fontWeight: 500 }}>
                            {d.year === 0 ? "Start" : `Year ${d.year}${isCustom ? " ★" : ""}`}
                          </td>
                          <td style={{ color: "var(--legacy-00d4ff)" }}>{futureAge}</td>
                          <td style={{ color: "var(--legacy-00ff87)" }}>{fmt(d.value)}</td>
                          <td style={{ color: "var(--legacy-aaa)" }}>{fmt(d.contributed)}</td>
                          <td style={{ color: interest >= 0 ? "var(--legacy-00ff87)" : "var(--legacy-ff6b6b)" }}>
                            {interest >= 0 ? "+" : ""}
                            {fmt(interest)}
                          </td>
                          <td style={{ color: "var(--legacy-ffbe0b)" }}>{pct}%</td>
                          {withdrawalRate > 0 && (
                            <td style={{ color: "var(--legacy-ffbe0b)" }}>{fmt(monthly)}</td>
                          )}
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {!calculated && isDirty && (
        <div
          className="section"
          style={{ textAlign: "center", padding: "40px 22px", color: "var(--legacy-444)" }}
        >
          <div style={{ fontSize: 36, marginBottom: 12 }}>📈</div>
          <div style={{ fontSize: 14, letterSpacing: 0.35 }}>
            Enter your values above and press CALCULATE to see your compound growth projection
          </div>
        </div>
      )}
    </div>
  );
}
