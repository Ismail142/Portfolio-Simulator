import { useMoney } from "../Preferences";

/** Values passed to these components are canonical USD; conversion is presentation only. */
export function MoneyPair({ value, compact = true, suffix = "", signed = false }: {
  value: number; compact?: boolean; suffix?: string; signed?: boolean;
}) {
  const { fmt, fmtFull, other } = useMoney();
  if (!Number.isFinite(value)) return <span>—</span>;
  const sign = signed && value > 0 ? "+" : "";
  // Animate the exact formatted value; never display interpolated financial amounts.
  const primary = sign + (compact ? fmt(value) : fmtFull(value)) + suffix;
  const secondary = sign + other(value, compact) + suffix;
  return <span className="money-pair">
    <span className="money-primary motion-value" key={primary}>{primary}</span>
    <span className="money-secondary motion-value" key={secondary}>{secondary}</span>
  </span>;
}

const compactAmount = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});

/** One editable field in the selected display currency; state stays in USD. */
export function MoneyInput({ label, value, onChange, optional = false, minUSD = 0, bare = false }: {
  label: string; value: number | ""; onChange: (value: number | "") => void; optional?: boolean;
  minUSD?: number; bare?: boolean;
}) {
  const { currency, exchangeRate, input, parse } = useMoney();
  const factor = currency === "GHS" ? exchangeRate : 1;
  const displayAmount = input(value);
  const preview = displayAmount === "" || !Number.isFinite(displayAmount)
    ? "" : compactAmount.format(displayAmount);
  return <div className={bare ? "money-input money-input-bare" : "stat-card slider-wrap money-input"}>
    <label className="money-input-label">
      <span className="money-input-heading">
        <span>{label} ({currency}){optional ? " (optional)" : ""}</span>
        {preview !== "" && <span className="money-input-preview" aria-hidden="true">{preview}</span>}
      </span>
      <span className="money-input-field">
        <span className="money-input-symbol" aria-hidden="true">{currency === "USD" ? "$" : "₵"}</span>
        <input aria-label={`${label} (${currency})`} className="num-input" type="number" inputMode="decimal" min={minUSD * factor} step="any" placeholder={optional ? "Optional" : undefined}
          value={displayAmount}
          onChange={event => {
            const usd = parse(event.target.value);
            onChange(usd === "" || !Number.isFinite(usd) ? "" : usd);
          }} />
      </span>
    </label>
  </div>;
}

/** One numeric axis, with the two equivalent units stacked at each tick. */
export function MoneyAxisTick({ x = 0, y = 0, payload }: {
  x?: number; y?: number; payload?: { value?: number | string };
}) {
  const { fmt, other } = useMoney();
  const value = Number(payload?.value);
  if (!Number.isFinite(value)) return null;
  return <g transform={`translate(${x},${y})`} className="money-axis-tick">
    <text textAnchor="end" fill="var(--app-text-muted)" fontSize={10}>
      <tspan x={0} y={-1}>{fmt(value)}</tspan>
      <tspan x={0} dy={12} fill="var(--app-text-muted)">{other(value)}</tspan>
    </text>
  </g>;
}
