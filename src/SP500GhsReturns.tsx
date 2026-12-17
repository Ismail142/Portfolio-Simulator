import UsdGhsReturns from "./UsdGhsReturns";
import { SP500_GHS_RETURNS } from "./data/sp500GhsReturns";

export default function SP500GhsReturns() {
  if (!Object.keys(SP500_GHS_RETURNS).length) return <p>No overlapping S&P 500 and exchange-rate data.</p>;
  return (
    <UsdGhsReturns
      returnsByYear={SP500_GHS_RETURNS}
      storageKey="sp500-ghs-returns-duration"
      marketLabel="S&P 500 in GHS"
      description="Nominal cedi returns combine S&P 500 USD total returns and USD/GHS exchange-rate returns: (1 + stock return) × (1 + currency return) − 1. Only matching years are included. Current-year data may be partial; annualized figures including that year are estimates. Fees, taxes and inflation are excluded."
    />
  );
}
