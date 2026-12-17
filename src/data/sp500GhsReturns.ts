import { RETURNS } from "./historicalReturns";
import { USDGHS_RETURNS } from "./usdghsReturns";

// Nominal GHS total return: compound the USD asset return with the exchange-rate return.
function derive(): Record<number, number> { return Object.fromEntries(
  Object.keys(USDGHS_RETURNS)
    .map(Number)
    .filter((year) => Number.isFinite(RETURNS[year]) && Number.isFinite(USDGHS_RETURNS[year]))
    .map((year) => [year, ((1 + RETURNS[year] / 100) * (1 + USDGHS_RETURNS[year] / 100) - 1) * 100]),
);
}
export let SP500_GHS_RETURNS = derive();
export function refreshGhsReturns() { SP500_GHS_RETURNS = derive(); }
