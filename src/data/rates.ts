/** Single source of truth for withdrawal / yield rate percentages used across tools. */
export const WITHDRAWAL_RATES = [4, 5, 6, 7, 8, 10] as const;

export type WithdrawalRate = (typeof WITHDRAWAL_RATES)[number];

export const RATE_COLORS: Record<number, string> = {
  4: "var(--legacy-00ff87)",
  5: "var(--legacy-00d4ff)",
  6: "var(--legacy-ffbe0b)",
  7: "var(--legacy-ff6b6b)",
  8: "var(--legacy-8338ec)",
  10: "var(--legacy-ff006e)",
};

/** Human-readable list for copy, e.g. "4 / 5 / 6 / 7 / 8 / 10%" */
export const RATES_LABEL = WITHDRAWAL_RATES.map((r) => `${r}`).join(" / ") + "%";
