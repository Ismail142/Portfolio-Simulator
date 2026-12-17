import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { settings, flushSettings } from './lib/settings';
import { markets, cloudMarkets } from './lib/market';
import { useSession } from './CloudSession';
import { SP500_GHS_RETURNS } from './data/sp500GhsReturns';
import { annualized, cumulative, periods, range, type AnnualReturns } from './lib/benchmark';

const KEY = 'portfolio-benchmark-preference';
const current = new Date().getFullYear();
function loadPreference():string {
 try {const d=JSON.parse(settings.getItem(KEY)||settings.getItem('portfolio-benchmark')||'null');return typeof d?.benchmark==='string'?d.benchmark:'sp500';}catch{return 'sp500';}
}
const pct = (n: number | null) => n === null ? 'Insufficient data' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

export default function PortfolioBenchmark() {
  const {portfolio,user} = useSession();
  const [benchmark,setBenchmark] = useState(loadPreference);
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const usd = portfolio.currency === 'USD';
  const btcGhs = Object.fromEntries(Object.keys(markets.bitcoin).map(Number).filter(y => Number.isFinite(markets.usdghs[y])).map(y => [y, ((1+markets.bitcoin[y]/100)*(1+markets.usdghs[y]/100)-1)*100]));
  const options: Record<string,{label:string;data:AnnualReturns}> = usd
    ? {sp500:{label:'S&P 500 (USD)',data:markets.sp500},bitcoin:{label:'Bitcoin (USD)',data:markets.bitcoin}}
    : {sp500:{label:'S&P 500 in GHS',data:SP500_GHS_RETURNS},bitcoin:{label:'Bitcoin in GHS',data:btcGhs},usdghs:{label:'USD/GHS',data:markets.usdghs}};
  const selected = options[benchmark] || options.sp500;
  const update = async (next:string) => {
    setBusy(true);setStatus('');
    try { settings.setItem(KEY,JSON.stringify({benchmark:next})); await flushSettings();setBenchmark(next); }
    catch(e){setStatus(e instanceof Error?e.message:String(e));}
    finally{setBusy(false);}
  };
  const years = Object.keys(portfolio.returns).map(Number).sort((a,b) => a-b);
  const chartYears = years.length ? range(years[0],years[years.length-1]) : [];
  const chart = chartYears.map((y,i) => {
    const period = chartYears.slice(0,i+1);
    const portfolioGrowth = cumulative(portfolio.returns,period), benchmarkGrowth = cumulative(selected.data,period);
    return {year:y,Portfolio:portfolioGrowth === null || benchmarkGrowth === null ? null : portfolioGrowth,Benchmark:portfolioGrowth === null || benchmarkGrowth === null ? null : benchmarkGrowth};
  });
  return <section className="cloud-panel">
    <h2>Portfolio Benchmark</h2>
    <p>Portfolio returns are read from Historical Data ({user?'your private Firestore dataset':'local browser data'}). Add or edit yearly records there. Compare cash-flow-adjusted returns in the same currency and with matching YTD dates.</p>
    <p>Portfolio currency: {portfolio.currency} · {years.length} saved years</p>
    {cloudMarkets.size<3&&<p role="status">Some market data is using bundled fallback values. Check Historical Data for each source.</p>}
    <div className="cloud-form"><label>Benchmark<select disabled={busy} value={options[benchmark]?benchmark:'sp500'} onChange={e=>void update(e.target.value)}>{Object.entries(options).map(([id,b])=><option key={id} value={id}>{b.label}</option>)}</select></label></div>
    {status&&<p role="alert">{status}</p>}
    {!years.length&&<p>No portfolio returns yet. Add them in Historical Data.</p>}
    <h3>Performance comparison</h3>
    <p>5YR and 10YR are CAGR over completed calendar years. ALL is cumulative and includes YTD when entered; ALL CAGR excludes the current incomplete year. Missing years are never treated as zero.</p>
    <div className="cloud-table"><table><thead><tr><th>Period</th><th>Portfolio</th><th>{selected.label}</th><th>Difference (pp)</th></tr></thead><tbody>
      {periods(portfolio.returns,current).map(p => {
        const fn = p.annual ? annualized : cumulative;
        const a = fn(portfolio.returns,p.years), b = a === null ? null : fn(selected.data,p.years);
        return <tr key={p.label}><td>{p.label}</td><td>{pct(a)}</td><td>{pct(b)}</td><td>{a === null || b === null ? '—' : `${a-b >= 0 ? '+' : ''}${(a-b).toFixed(2)}`}</td></tr>;
      })}
    </tbody></table></div>
    {years.length > 0 && <><h3>Cumulative performance</h3><p>Chart uses matching, uninterrupted years from the first portfolio record.</p><div style={{width:'100%',height:300}}><ResponsiveContainer><LineChart data={chart}><CartesianGrid stroke="#333"/><XAxis dataKey="year"/><YAxis unit="%"/><Tooltip/><Legend/><Line dataKey="Portfolio" stroke="#00ff87" connectNulls={false}/><Line dataKey="Benchmark" stroke="#8da9ff" connectNulls={false}/></LineChart></ResponsiveContainer></div></>}
    <h3>Year-by-year comparison</h3>
    <div className="cloud-table"><table><thead><tr><th>Year</th><th>Portfolio</th><th>{selected.label}</th><th>Difference (pp)</th></tr></thead><tbody>{[...years].reverse().map(y=>{const a=portfolio.returns[y],b=selected.data[y];return <tr key={y}><td>{y}{y===current?' (YTD)':''}</td><td>{pct(a)}</td><td>{pct(b??null)}</td><td>{Number.isFinite(b)?`${a-b>=0?'+':''}${(a-b).toFixed(2)}`:'—'}</td></tr>;})}</tbody></table></div>
  </section>;
}
