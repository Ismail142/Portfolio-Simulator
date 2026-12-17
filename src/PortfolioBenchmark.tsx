import { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { settings, flushSettings } from './lib/settings';
import { markets } from './lib/market';
import { SP500_GHS_RETURNS } from './data/sp500GhsReturns';
import { annualized, cumulative, periods, range, type AnnualReturns } from './lib/benchmark';

const KEY = 'portfolio-benchmark';
const current = new Date().getFullYear();
type Saved = { returns: AnnualReturns; currency: 'USD' | 'GHS'; benchmark: string };
type Row = { id: number; year: string; ret: string };
let nextId = 0;
const makeRow = (year = '', ret = ''): Row => ({ id: ++nextId, year, ret });
const toRows = (returns: AnnualReturns) => Object.keys(returns).map(Number).sort((a,b) => b-a).map(y => makeRow(String(y), String(returns[y])));
const validYear = (y: number) => Number.isInteger(y) && y >= 1900 && y <= current;
const validReturn = (r: number) => Number.isFinite(r) && r >= -100 && r <= 1000000;
function load(): Saved {
  try {
    const d = JSON.parse(settings.getItem(KEY) || 'null');
    if (d && d.returns && ['USD','GHS'].includes(d.currency)) {
      const returns: AnnualReturns = {};
      for (const [k,v] of Object.entries(d.returns)) {
        if (validYear(Number(k)) && typeof v === 'number' && validReturn(v)) returns[Number(k)] = v;
      }
      return { returns, currency: d.currency, benchmark: typeof d.benchmark === 'string' ? d.benchmark : 'sp500' };
    }
  } catch { /* invalid saved data */ }
  return { returns: {}, currency: 'USD', benchmark: 'sp500' };
}
function validate(rows: Row[]): { returns: AnnualReturns; error: string } {
  const returns: AnnualReturns = {};
  for (const row of rows) {
    const y = Number(row.year), r = Number(row.ret);
    if (!row.year.trim() || !validYear(y)) return { returns, error: `Enter a whole year from 1900 to ${current} in every row.` };
    if (!row.ret.trim() || !validReturn(r)) return { returns, error: 'Enter a valid percentage (−100 to 1,000,000) in every row.' };
    if (Object.prototype.hasOwnProperty.call(returns,y)) return { returns, error: `Duplicate year: ${y}. Keep one return per year.` };
    returns[y] = r;
  }
  return { returns, error: '' };
}
const pct = (n: number | null) => n === null ? 'Insufficient data' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

export default function PortfolioBenchmark() {
  const [saved,setSaved] = useState(load);
  const [rows,setRows] = useState(() => toRows(saved.returns));
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const [failed,setFailed] = useState(false);
  const checked = validate(rows);
  const dirty = !!checked.error || JSON.stringify(checked.returns) !== JSON.stringify(saved.returns);
  const usd = saved.currency === 'USD';
  const btcGhs = Object.fromEntries(Object.keys(markets.bitcoin).map(Number).filter(y => Number.isFinite(markets.usdghs[y])).map(y => [y, ((1+markets.bitcoin[y]/100)*(1+markets.usdghs[y]/100)-1)*100]));
  const options: Record<string,{label:string;data:AnnualReturns}> = usd
    ? {sp500:{label:'S&P 500 (USD)',data:markets.sp500},bitcoin:{label:'Bitcoin (USD)',data:markets.bitcoin}}
    : {sp500:{label:'S&P 500 in GHS',data:SP500_GHS_RETURNS},bitcoin:{label:'Bitcoin in GHS',data:btcGhs},usdghs:{label:'USD/GHS',data:markets.usdghs}};
  const selected = options[saved.benchmark] || options.sp500;
  const update = async (next: Saved, resetRows = false) => {
    setBusy(true); setStatus('Saving…'); setFailed(false);
    try {
      settings.setItem(KEY,JSON.stringify(next));
      await flushSettings();
      setSaved(next);
      if (resetRows) setRows(toRows(next.returns));
      setStatus('Saved.');
    } catch (e) { setFailed(true); setStatus(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  const years = Object.keys(saved.returns).map(Number).sort((a,b) => a-b);
  const chartYears = years.length ? range(years[0],years[years.length-1]) : [];
  const chart = chartYears.map((y,i) => {
    const period = chartYears.slice(0,i+1);
    const portfolio = cumulative(saved.returns,period), benchmark = cumulative(selected.data,period);
    return {year:y,Portfolio:portfolio === null || benchmark === null ? null : portfolio,Benchmark:portfolio === null || benchmark === null ? null : benchmark};
  });
  const changeRow = (id:number, patch:Partial<Row>) => { setRows(old => old.map(r => r.id === id ? {...r,...patch} : r)); setStatus(''); };
  const addRow = () => {
    const used = new Set(rows.map(r => Number(r.year)));
    let y = current; while (y >= 1900 && used.has(y)) y--;
    setRows(old => [...old,makeRow(y >= 1900 ? String(y) : '')]); setStatus('');
  };
  return <section className="cloud-panel">
    <h2>Portfolio Benchmark</h2>
    <p>Enter your calendar-year total returns, including current-year YTD. Use the same currency and return convention as your benchmark; exclude the effect of deposits and withdrawals.</p>
    <div className="cloud-form">
      <label>Portfolio currency<select disabled={busy || dirty || failed} value={saved.currency} onChange={e => {
        const currency = e.target.value as Saved['currency'];
        if (!years.length || window.confirm('Changing currency clears existing returns to avoid mixing USD and GHS. Continue?')) void update({currency,returns:{},benchmark:'sp500'},true);
      }}><option>USD</option><option>GHS</option></select></label>
      <label>Benchmark<select disabled={busy || failed} value={options[saved.benchmark] ? saved.benchmark : 'sp500'} onChange={e => void update({...saved,benchmark:e.target.value})}>{Object.entries(options).map(([id,b]) => <option key={id} value={id}>{b.label}</option>)}</select></label>
    </div>
    <h3>My Portfolio Returns</h3>
    <p>Add one row per year. Save changes to update your performance comparison. Your existing saved returns are retained.</p>
    <div className="cloud-table"><table><thead><tr><th>Year</th><th>Return (%)</th><th>{selected.label}</th><th>Actions</th></tr></thead><tbody>
      {rows.map(r => <tr key={r.id}>
        <td><div className="cloud-form"><input aria-label="Portfolio return year" disabled={busy} type="number" min={1900} max={current} step={1} value={r.year} onChange={e => changeRow(r.id,{year:e.target.value})} /></div>{Number(r.year) === current && <small> YTD</small>}</td>
        <td><div className="cloud-form"><input aria-label={`Return percentage for ${r.year || 'new year'}`} disabled={busy} type="number" min={-100} step="any" value={r.ret} onChange={e => changeRow(r.id,{ret:e.target.value})}/></div></td>
        <td>{pct(selected.data[Number(r.year)] ?? null)}</td>
        <td><button disabled={busy} onClick={() => {setRows(old => old.filter(x => x.id !== r.id));setStatus('');}}>Remove</button></td>
      </tr>)}
      {!rows.length && <tr><td colSpan={4}>No portfolio returns yet. Add a year to get started.</td></tr>}
    </tbody></table></div>
    <div className="cloud-form">
      <button disabled={busy || rows.length >= current-1899} onClick={addRow}>+ Add year</button>
      <button disabled={busy || !!checked.error || (!dirty && !failed)} onClick={() => void update({...saved,returns:checked.returns},true)}>{busy ? 'Saving…' : 'Save returns'}</button>
      <button disabled={busy || !dirty || failed} onClick={() => {setRows(toRows(saved.returns));setStatus('');}}>Discard edits</button>
    </div>
    {checked.error && <p role="alert">{checked.error}</p>}
    {dirty && <p>Unsaved edits. The comparison below uses your last saved returns.</p>}
    <p role={failed ? 'alert' : 'status'}>{status}</p>
    <h3>Performance comparison</h3>
    <p>5YR and 10YR are CAGR over completed calendar years. ALL is cumulative and includes YTD when entered; ALL CAGR excludes the current incomplete year. Missing years are never treated as zero.</p>
    <div className="cloud-table"><table><thead><tr><th>Period</th><th>Portfolio</th><th>{selected.label}</th><th>Difference (pp)</th></tr></thead><tbody>
      {periods(saved.returns,current).map(p => {
        const fn = p.annual ? annualized : cumulative;
        const a = fn(saved.returns,p.years), b = a === null ? null : fn(selected.data,p.years);
        return <tr key={p.label}><td>{p.label}</td><td>{pct(a)}</td><td>{pct(b)}</td><td>{a === null || b === null ? '—' : `${a-b >= 0 ? '+' : ''}${(a-b).toFixed(2)}`}</td></tr>;
      })}
    </tbody></table></div>
    {years.length > 0 && <><h3>Cumulative performance</h3><p>Chart uses matching, uninterrupted years from the first portfolio record.</p><div style={{width:'100%',height:300}}><ResponsiveContainer><LineChart data={chart}><CartesianGrid stroke="#333"/><XAxis dataKey="year"/><YAxis unit="%"/><Tooltip/><Legend/><Line dataKey="Portfolio" stroke="#00ff87" connectNulls={false}/><Line dataKey="Benchmark" stroke="#8da9ff" connectNulls={false}/></LineChart></ResponsiveContainer></div></>}
  </section>;
}
