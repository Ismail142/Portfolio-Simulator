import { RETURNS } from "./historicalReturns";
import { USDGHS_RETURNS } from "./usdghsReturns";

// Nominal GHS total return: compound the USD asset return with the exchange-rate return.
export const SP500_GHS_RETURNS: Record<number, number> = Object.fromEntries(
  Object.keys(USDGHS_RETURNS)
    .map(Number)
    .filter((year) => Number.isFinite(RETURNS[year]) && Number.isFinite(USDGHS_RETURNS[year]))
    .map((year) => [year, ((1 + RETURNS[year] / 100) * (1 + USDGHS_RETURNS[year] / 100) - 1) * 100]),
);
