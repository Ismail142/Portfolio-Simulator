import { RETURNS } from "./historicalReturns";
import { BTC_RETURNS } from "./bitcoinReturns";
import { USDGHS_RETURNS } from "./usdghsReturns";

function maxYear(data: Record<number, number>): number {
  const years = Object.keys(data).map(Number);
  return years.length ? Math.max(...years) : 0;
}

export const DATA_FRESHNESS = {
  sp500: { label: "S&P 500", through: maxYear(RETURNS) },
  bitcoin: { label: "Bitcoin", through: maxYear(BTC_RETURNS) },
  usdghs: { label: "USD/GHS", through: maxYear(USDGHS_RETURNS) },
};

export function freshnessSummary(): string {
  const years = [DATA_FRESHNESS.sp500.through, DATA_FRESHNESS.bitcoin.through, DATA_FRESHNESS.usdghs.through];
  const latest = Math.max(...years);
  return `Data through ${latest}`;
}
