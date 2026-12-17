import { useState } from 'react';
import { useSession } from './CloudSession';
import { markets, labels, cloudMarkets, seedMarkets, editMarket, type MarketId } from './lib/market';
import { SP500_GHS_RETURNS } from './data/sp500GhsReturns';
import { validYear, validReturn, type PortfolioData } from './lib/portfolioReturns';

type Dataset = MarketId | 'personal' | 'sp500ghs';
const allLabels:Record<Dataset,string>={...labels,sp500ghs:'S&P 500 in GHS',personal:'Personal Portfolio'};
export default function AdminReturns(){
 const {admin,user,portfolio,savePortfolio,refresh}=useSession();
 const [market,setMarket]=useState<Dataset>('personal'),[year,setYear]=useState(String(new Date().getFullYear())),[value,setValue]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[failed,setFailed]=useState(false);
 const canManageMarket=admin&&!!user;
 const datasetOptions=Object.keys(allLabels) as Dataset[];
 const personal=market==='personal', derived=market==='sp500ghs';
 const data=personal?portfolio.returns:derived?SP500_GHS_RETURNS:markets[market as MarketId];
 const writable=personal||(!personal&&!derived&&canManageMarket&&cloudMarkets.has(market as MarketId));
 const run=async(fn:()=>Promise<void>,success:string)=>{setBusy(true);setStatus('');setFailed(false);try{await fn();setStatus(success);}catch(e){setFailed(true);setStatus(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 const save=async(y:number,r:number|null)=>{if(!writable) throw new Error("This dataset is read-only here.");if(personal) await savePortfolio({year:y,value:r});else{await editMarket(market as MarketId,y,r);await refresh();}};
 const source=(id:Dataset)=>id==='personal'?(user?'Firestore · private':'Browser only'):id==='sp500ghs'?(cloudMarkets.has('sp500')&&cloudMarkets.has('usdghs')?'Derived from Firestore':'Derived using bundled fallback'):cloudMarkets.has(id)?'Firestore':'Bundled fallback';
 return <section className="cloud-panel"><h2>Historical Data</h2><p>Manage your annual portfolio returns here. The benchmark automatically uses your saved records. {canManageMarket?"As an administrator, you can also manage shared market returns.":"Shared market returns are read-only."}</p>
 <div className="cloud-table"><table><thead><tr><th>Dataset</th><th>Source (last successful load)</th></tr></thead><tbody>{datasetOptions.map(id=><tr key={id}><td>{allLabels[id]}</td><td>{source(id)}</td></tr>)}</tbody></table></div>
 {cloudMarkets.size<3&&<p role="status">Some market datasets are not yet stored in Firestore. {canManageMarket?'Initialize missing datasets below; existing cloud records will not be overwritten.':user?'An administrator must initialize them.':'Configure Firebase and sign in as an administrator to initialize them.'}</p>}
 <div className="cloud-form">{canManageMarket&&cloudMarkets.size<3&&<button disabled={busy} onClick={()=>void run(async()=>{await seedMarkets();await refresh();},'Historical datasets initialized and refreshed from Firestore.')}>Initialize missing datasets</button>}<button disabled={busy} onClick={()=>void run(refresh,user?'Historical data refreshed from Firestore.':'Local data refreshed.')}>Refresh historical data</button></div>
 <div className="cloud-form"><label>Dataset<select disabled={busy} value={market} onChange={e=>{setMarket(e.target.value as Dataset);setValue('');setStatus('');setFailed(false);}}>{datasetOptions.map(id=><option key={id} value={id}>{allLabels[id]}</option>)}</select></label>{personal&&<label>Portfolio currency<select disabled={busy||Object.keys(data).length>0} value={portfolio.currency} onChange={e=>void run(()=>savePortfolio({currency:e.target.value as PortfolioData['currency']}),user?'Currency saved to Firestore.':'Currency saved locally.')}><option>USD</option><option>GHS</option></select></label>}</div>
 <p>{personal?'Enter cash-flow-adjusted calendar-year returns. Current year is YTD. Currency can only be changed when the portfolio has no records.':derived?'Calculated automatically from S&P 500 and USD/GHS returns.': 'Market datasets must remain continuous; only the first or last year can be deleted.'}</p>
 {writable&&<div className="cloud-form"><label>Year<input disabled={busy} type="number" min="1900" max={new Date().getFullYear()} step="1" value={year} onChange={e=>setYear(e.target.value)}/></label><label>Return (%)<input disabled={busy} type="number" step="any" min="-100" value={value} onChange={e=>setValue(e.target.value)}/></label><button disabled={busy||!year.trim()||!value.trim()||!validYear(Number(year))||!validReturn(Number(value))} onClick={()=>void run(()=>save(Number(year),Number(value)),user?'Return saved to Firestore.':'Return saved locally.')}>Save return</button></div>}
 <p role={failed?'alert':'status'}>{busy?'Working…':status}</p><div className="cloud-table"><table><thead><tr><th>Year</th><th>Return</th>{writable&&<th>Actions</th>}</tr></thead><tbody>{Object.keys(data).map(Number).sort((a,b)=>b-a).map(y=><tr key={y}><td>{y}{y===new Date().getFullYear()?' (YTD)':''}</td><td>{data[y].toFixed(2)}%</td>{writable&&<td><button disabled={busy} onClick={()=>{setYear(String(y));setValue(String(data[y]));}}>Edit</button> <button disabled={busy} onClick={()=>{if(window.confirm(`Delete ${allLabels[market]} return for ${y}?`)) void run(()=>save(y,null),user?'Return deleted from Firestore.':'Return deleted locally.');}}>Delete</button></td>}</tr>)}{!Object.keys(data).length&&<tr><td colSpan={writable?3:2}>No returns saved yet.</td></tr>}</tbody></table></div></section>;
}
