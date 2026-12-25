import { useConfirmation } from './components/Confirmation';
import { GSE_SNAPSHOT, gseHistory, hasGseSnapshot } from './data/gseReturns';
import { toast } from 'sonner';
import { Feedback, ProgressLine, Spinner } from './Feedback';
import { useEffect, useRef, useState } from 'react';
import { errorMessage, isConnectionError, withDeadline } from './lib/connectivity';
import { useSession } from './CloudSession';
import { markets, labels, cloudMarkets, seedMarkets, editMarket, validYear, validReturn, type MarketId } from './lib/market';
import { SP500_GHS_RETURNS } from './data/sp500GhsReturns';

type Dataset = MarketId | 'sp500ghs';
const RECORDS_PER_PAGE = 20;
const allLabels:Record<Dataset,string>={...labels,sp500ghs:'S&P 500 in GHS'};
export default function AdminReturns(){
 const ask=useConfirmation();
 const {admin,user,refresh,online,cached,cloudEnabled}=useSession();
 const [market,setMarket]=useState<Dataset>('sp500'),[year,setYear]=useState(String(new Date().getFullYear())),[value,setValue]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[failed,setFailed]=useState(false),[needsRefresh,setNeedsRefresh]=useState(false);
 const [page,setPage]=useState(1);
 const operationLock=useRef(false);
 const cloudWritable=!!user&&online&&!cached&&!needsRefresh;
 const canManageMarket=admin&&cloudWritable;
 const datasetOptions=Object.keys(allLabels) as Dataset[];
 const derived=market==='sp500ghs';
 const snapshot=market==='gse'&&hasGseSnapshot();
 const minYear=market==='gse'?2011:1900;
 const missingMarkets=cloudMarkets.size<Object.keys(markets).length;
 const data=market==='gse'?gseHistory():derived?SP500_GHS_RETURNS:markets[market as MarketId];
 const sortedYears=Object.keys(data).map(Number).sort((a,b)=>b-a);
 const totalRecords=sortedYears.length;
 const totalPages=Math.max(1,Math.ceil(totalRecords/RECORDS_PER_PAGE));
 const currentPage=Math.min(page,totalPages);
 const startIndex=(currentPage-1)*RECORDS_PER_PAGE;
 const visibleYears=sortedYears.slice(startIndex,startIndex+RECORDS_PER_PAGE);
 useEffect(()=>{setPage(current=>Math.min(current,totalPages));},[totalPages]);
 const writable=!derived&&canManageMarket&&cloudMarkets.has(market as MarketId);
 const run=async(fn:()=>Promise<void>,success:string,loading='Saving historical data…')=>{
  if(operationLock.current)return;operationLock.current=true;setBusy(true);setStatus('');setFailed(false);const notice=toast.loading(loading);
  try{await withDeadline(fn(),20000);setNeedsRefresh(false);setStatus(success);toast.success(success,{id:notice});}
  catch(e){setFailed(true);const message=errorMessage(e)+(user&&isConnectionError(e)?' Refresh historical data before retrying; the previous request may still complete.':'');if(user&&isConnectionError(e))setNeedsRefresh(true);setStatus(message);toast.error(message,{id:notice});}
  finally{operationLock.current=false;setBusy(false);}
 };
 const save=async(y:number,r:number|null)=>{if(!writable) throw new Error("This dataset is read-only here.");await editMarket(market as MarketId,y,r);await refresh();};
 const source=(id:Dataset)=>id==='sp500ghs'?(cloudMarkets.has('sp500')&&cloudMarkets.has('usdghs')?(cached||!online?'Derived from cached Firestore':'Derived from Firestore'):'Derived using bundled fallback'):cloudMarkets.has(id)?(cached||!online?'Cached Firestore':'Firestore'):'Bundled fallback';
 return <section className="cloud-panel" aria-busy={busy}><h2>Historical Data</h2><p>Explore annual market returns. {canManageMarket?"As an administrator, you can edit shared market returns.":"Shared market returns are read-only."}</p>
 <div className="cloud-table"><table><thead><tr><th>Dataset</th><th>Source (last successful load)</th></tr></thead><tbody>{datasetOptions.map(id=><tr key={id}><td>{allLabels[id]}</td><td>{source(id)}</td></tr>)}</tbody></table></div>
 {missingMarkets&&<p role="status">Some market datasets are using bundled fallback data. {canManageMarket?'Initialize missing datasets below; existing cloud records will not be overwritten.':cloudEnabled?cached||!online?'Reconnect and refresh to check for updated datasets.':'An administrator can initialize missing datasets.':'Firebase is not configured.'}</p>}
 <div className="cloud-form">{canManageMarket&&missingMarkets&&<button disabled={busy} onClick={()=>void run(async()=>{await seedMarkets();await refresh();},'Historical datasets initialized and refreshed from Firestore.','Initializing historical datasets…')}>Initialize missing datasets</button>}<button disabled={busy||(cloudEnabled&&!online)} onClick={()=>void run(refresh,cloudEnabled?'Historical data refreshed.':'Bundled data refreshed.','Refreshing historical data…')}>{busy?<><Spinner /> Working…</>:'Refresh historical data'}</button></div>
 <div className="cloud-form"><label>Dataset<select aria-label="Dataset" disabled={busy} value={market} onChange={e=>{setMarket(e.target.value as Dataset);setPage(1);setValue('');setStatus('');setFailed(false);}}>{datasetOptions.map(id=><option key={id} value={id}>{allLabels[id]}</option>)}</select></label></div>
 {snapshot&&<p>GSE-CI YTD through {GSE_SNAPSHOT.date} is a bundled snapshot. A saved return for {GSE_SNAPSHOT.year} takes precedence.</p>}
 <p>{(!online||cached||needsRefresh)?"Historical records are read-only until the connection is restored and data refreshed. ":null}{derived?'Calculated automatically from S&P 500 and USD/GHS returns.': 'Market datasets must remain continuous; only the first or last year can be deleted.'}</p>
 {writable&&<div className="cloud-form"><label>Year<input disabled={busy} type="number" min={minYear} max={new Date().getFullYear()} step="1" value={year} onChange={e=>setYear(e.target.value)}/></label><label>Return (%)<input disabled={busy} type="number" step="any" min="-100" value={value} onChange={e=>setValue(e.target.value)}/></label><button disabled={busy||!year.trim()||!value.trim()||Number(year)<minYear||!validYear(Number(year))||!validReturn(Number(value))} onClick={()=>void run(()=>save(Number(year),Number(value)),'Return saved to Firestore.')}>{busy?<><Spinner /> Working…</>:"Save return"}</button></div>}
 <div className="ux-operation-status">{busy?<><ProgressLine /><Feedback kind="loading">Updating historical data. Your last loaded records remain visible.</Feedback></>:status?<Feedback kind={failed?'error':'success'}>{status}</Feedback>:null}</div><div className="cloud-table"><table id="historical-records"><thead><tr><th>Year</th><th>Return</th>{writable&&<th>Actions</th>}</tr></thead><tbody className="history-records-motion" key={`${market}-${currentPage}`}>{visibleYears.map(y=><tr key={y}><td>{y}{y===new Date().getFullYear()?' (YTD)':''}</td><td>{data[y].toFixed(2)}%</td>{writable&&<td>{snapshot&&y===GSE_SNAPSHOT.year?<span>Snapshot</span>:<><button disabled={busy} onClick={()=>{setYear(String(y));setValue(String(data[y]));}}>Edit</button> <button disabled={busy} onClick={async()=>{
   const approved=await ask({kind:'delete',title:'Delete annual return?',action:'Delete return',
    description:`This will remove the ${y} ${allLabels[market]} return (${data[y].toFixed(2)}%) from shared history for everyone.`});
   if(approved) void run(()=>save(y,null),'Return deleted from Firestore.','Deleting historical return…');}}>Delete</button></>}</td>}</tr>)}{!totalRecords&&<tr><td colSpan={writable?3:2}>No returns saved yet.</td></tr>}</tbody></table></div>
 <nav className="history-pagination" aria-label="Historical data pagination" aria-controls="historical-records">
   <p className="history-page-summary" aria-live="polite">Showing {totalRecords ? startIndex+1 : 0}–{Math.min(startIndex+RECORDS_PER_PAGE,totalRecords)} of {totalRecords} records · Page {currentPage} of {totalPages}</p>
   <div className="history-page-controls">
     <button type="button" disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>Previous</button>
     {Array.from({length:totalPages},(_,i)=>i+1).map(number=><button type="button" key={number} aria-label={`Page ${number}`} aria-current={number===currentPage?'page':undefined} className={number===currentPage?'history-page-current':undefined} onClick={()=>setPage(number)}>{number}</button>)}
     <button type="button" disabled={currentPage===totalPages} onClick={()=>setPage(currentPage+1)}>Next</button>
   </div>
 </nav>
 </section>;
}
