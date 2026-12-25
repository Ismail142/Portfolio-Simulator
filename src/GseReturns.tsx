import MarketReturns from "./UsdGhsReturns";
import { GSE_SNAPSHOT, gseHistory, hasGseSnapshot } from "./data/gseReturns";

export default function GseReturns() {
  const snapshot = hasGseSnapshot() ? `GSE-CI year-to-date return as of ${GSE_SNAPSHOT.date}.` : undefined;
  return (
    <MarketReturns
      returnsByYear={gseHistory()}
      storageKey="gse-returns-duration"
      marketLabel="GSE-CI"
      description={snapshot}
    />
  );
}
