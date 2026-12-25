import { gseHistory } from "./gseReturns";
import { RETURNS } from "./historicalReturns";
import { BTC_RETURNS } from "./bitcoinReturns";
import { USDGHS_RETURNS } from "./usdghsReturns";

function maxYear(data: Record<number, number>): number {
  const years = Object.keys(data).map(Number);
  return years.length ? Math.max(...years) : 0;
}

function deriveFreshness() { return {
  sp500: { label: "S&P 500", through: maxYear(RETURNS) },
  gse: { label: "GSE-CI", through: maxYear(gseHistory()) },
  bitcoin: { label: "Bitcoin", through: maxYear(BTC_RETURNS) },
  usdghs: { label: "USD/GHS", through: maxYear(USDGHS_RETURNS) },
}; }
export let DATA_FRESHNESS = deriveFreshness();
export function refreshFreshness() { DATA_FRESHNESS = deriveFreshness(); }

export function freshnessSummary(): string {
  const years = Object.values(DATA_FRESHNESS).map(entry => entry.through);
  const latest = Math.max(...years);
  return `Data through ${latest}`;
}
