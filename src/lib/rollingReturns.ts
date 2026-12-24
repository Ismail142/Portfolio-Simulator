export type PeriodStat = {
  start: number;
  end: number;
  returns: number[];
  cagr: number;
  cumulative: number;
  avgAnnual: number;
};

/** Current-year observations are YTD, not complete calendar-year returns. */
export function getCompletedYears(data: Record<number, number>, currentYear = new Date().getFullYear()): number[] {
  return Object.keys(data).map(Number)
    .filter(year => Number.isInteger(year) && year < currentYear && Number.isFinite(data[year]) && data[year] >= -100)
    .sort((a, b) => a - b);
}

export function longestConsecutiveRun(years: number[]): number {
  let longest = 0, run = 0;
  years.forEach((year, i) => {
    run = i > 0 && year === years[i - 1] + 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  return longest;
}

/** Returns are percentage-valued. Compute geometric, not arithmetic, growth. */
export function summarizePeriod(start: number, returns: number[]): PeriodStat {
  const cumulative = returns.reduce((wealth, annualReturn) => wealth * (1 + annualReturn / 100), 1);
  return {
    start,
    end: start + returns.length - 1,
    returns,
    cumulative,
    cagr: (Math.pow(cumulative, 1 / returns.length) - 1) * 100,
    avgAnnual: returns.reduce((sum, annualReturn) => sum + annualReturn, 0) / returns.length,
  };
}

/** Accept only full, uninterrupted n-year windows, ordered by starting year. */
export function buildCompletePeriods(duration: number, years: number[], data: Record<number, number>): PeriodStat[] {
  if (!Number.isInteger(duration) || duration < 1) return [];
  const periods: PeriodStat[] = [];
  for (let i = 0; i + duration <= years.length; i++) {
    const start = years[i];
    const end = years[i + duration - 1];
    if (end - start + 1 !== duration) continue;
    const returns = years.slice(i, i + duration).map(year => data[year]);
    if (!returns.every(r => Number.isFinite(r) && r >= -100)) continue;
    periods.push(summarizePeriod(start, returns));
  }
  return periods;
}
