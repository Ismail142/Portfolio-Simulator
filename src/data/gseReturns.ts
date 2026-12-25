// GSE Composite Index percentage changes in cedis. The pre-2011 All-Share Index is a different series.
// https://gse.com.gh/wp-content/uploads/2026/03/GSE-Equities-Market-Report-February-2026.pdf#page=4
// https://gse.com.gh/wp-content/uploads/2026/10/GSE-2025-FACTBOOK-.pdf#page=26
export const GSE_RETURNS: Record<number, number> = {
  2011: -3.10, 2012: 23.81, 2013: 78.81, 2014: 5.40, 2015: -11.77,
  2016: -15.33, 2017: 52.73, 2018: -0.29, 2019: -12.25, 2020: -13.98,
  2021: 43.66, 2022: -12.38, 2023: 28.08, 2024: 56.17, 2025: 79.40,
};

// Keep the dated snapshot out of Firestore seeds and completed-year calculations after rollover.
// Dec 24 close: https://ghanastockmarket.com/gse-market-data
// Dec 2025 close: https://www.bog.gov.gh/wp-content/uploads/2026/06/BoG-2025-Annual-Report-and-Financial-Statements.pdf#page=26
export const GSE_SNAPSHOT = { year: 2026, date: "24 Dec 2026", value: (14064.69 / 8770.3 - 1) * 100 };

export function hasGseSnapshot() {
  const { year } = GSE_SNAPSHOT;
  return new Date().getFullYear() === year && GSE_RETURNS[year] == null && GSE_RETURNS[year - 1] != null;
}

export function gseHistory() {
  return hasGseSnapshot()
    ? { ...GSE_RETURNS, [GSE_SNAPSHOT.year]: GSE_SNAPSHOT.value }
    : GSE_RETURNS;
}
