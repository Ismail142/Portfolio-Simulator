import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { requireOnline, withDeadline } from './connectivity';
import { GSE_RETURNS } from '../data/gseReturns';
import { RETURNS } from '../data/historicalReturns';
import { BTC_RETURNS } from '../data/bitcoinReturns';
import { USDGHS_RETURNS } from '../data/usdghsReturns';
import { refreshGhsReturns } from '../data/sp500GhsReturns';
import { refreshFreshness } from '../data/freshness';
import { refreshHistoricalData as refreshSP } from '../SP500Returns';
import { refreshHistoricalData as refreshBTC } from '../CryptoReturns';
import { refreshHistoricalData as refreshDW } from '../DynamicWithdrawal';
import { refreshHistoricalData as refreshSWR } from '../SafeWithdrawalRate';
export type MarketId = 'sp500'|'bitcoin'|'usdghs'|'gse';
export type Returns = Record<number,number>;
export const markets: Record<MarketId,Returns> = {sp500:RETURNS,bitcoin:BTC_RETURNS,gse:GSE_RETURNS,usdghs:USDGHS_RETURNS};
export const labels: Record<MarketId,string> = {sp500:'S&P 500',bitcoin:'Bitcoin',gse:'GSE Composite Index (GHS)',usdghs:'USD/GHS'};
const ids = Object.keys(markets) as MarketId[];
const seed = Object.fromEntries(ids.map(id=>[id,{...markets[id]}])) as Record<MarketId,Returns>;
export let cloudMarkets = new Set<MarketId>();
export function validYear(year:number){return Number.isInteger(year)&&year>=1900&&year<=new Date().getFullYear();}
export function validReturn(value:number){return Number.isFinite(value)&&value>=-100&&value<=1000000;}
export function validReturns(data:unknown):data is Returns {
  if(!data || typeof data!=='object' || Array.isArray(data)) return false;
  const entries=Object.entries(data);
  if(!entries.length || entries.length>300) return false;
  const years=entries.map(([y])=>Number(y)).sort((a,b)=>a-b);
  return entries.every(([y,r])=>/^\d{4}$/.test(y) && validYear(Number(y)) && typeof r==='number' && validReturn(r)) && years.every((y,i)=>i===0 || y===years[i-1]+1);
}
function validSeries(id:MarketId, returns:unknown): returns is Returns {
  return validReturns(returns) && (id!=='gse' || Object.keys(returns).every(year=>Number(year)>=2011));
}
function apply(data:Record<MarketId,Returns>) {
  for(const id of ids) { for(const y of Object.keys(markets[id])) delete markets[id][Number(y)]; Object.assign(markets[id],data[id]); }
  refreshGhsReturns(); refreshFreshness(); refreshSP(); refreshBTC(); refreshDW(); refreshSWR();
}
export async function fetchMarkets() {
  requireOnline();
  const snaps=await withDeadline(Promise.all(ids.map(async id=>{
    try { return await getDocFromServer(doc(db!,'marketReturns',id)); }
    catch(error) {
      // Existing installations may still have the three-market rules. Keep those markets online.
      if(id==='gse' && (error as {code?:string})?.code==='permission-denied') return null;
      throw error;
    }
  })));
  const data={...seed};
  const found=new Set<MarketId>();
  const missing:MarketId[]=[];
  for(const d of snaps) {
    if(!d) continue;
    const id=d.id as MarketId;
    if(!d.exists()) { missing.push(id); continue; }
    const returns=d.data().returns;
    if(!validSeries(id,returns)) throw new Error(`Invalid market dataset: ${id}`);
    data[id]=returns;
    found.add(id);
  }
  return {missing, apply:()=>{apply(data); cloudMarkets=found;}};
}
export function marketSnapshot(){return Object.fromEntries(ids.filter(id=>cloudMarkets.has(id)).map(id=>[id,{...markets[id]}]));}
export function restoreMarkets(raw:unknown){
 const saved=raw&&typeof raw==="object"?raw as Record<string,unknown>:{};
 const data={...seed};const found=new Set<MarketId>();
 for(const id of ids){const r=saved[id];if(validSeries(id,r)){data[id]=r;found.add(id);}}
 apply(data);cloudMarkets=found;
}
export async function seedMarkets(missing:MarketId[]=ids) {
  requireOnline();
  if(!missing.length) return;
  await runTransaction(db!,async tx=>{
    const refs=missing.map(id=>doc(db!,'marketReturns',id)); const snaps=await Promise.all(refs.map(r=>tx.get(r)));
    snaps.forEach((s,i)=>{if(!s.exists()) tx.set(refs[i],{returns:seed[missing[i]],updatedAt:serverTimestamp()});});
  });
}
export async function editMarket(id:MarketId,year:number,value:number|null) {
  requireOnline();
  if(id==='gse' && year<2011) throw new Error('GSE Composite Index history starts in 2011.');
  await runTransaction(db!,async tx=>{
    const ref=doc(db!,'marketReturns',id); const snap=await tx.get(ref);
    if(!snap.exists()) throw new Error('Initialize the historical datasets first.');
    const next={...snap.data().returns}; if(value===null) delete next[year]; else next[year]=value;
    if(!validReturns(next)) throw new Error('Returns must be at least −100%, and years must form an unbroken calendar-year sequence.');
    tx.set(ref,{returns:next,updatedAt:serverTimestamp()});
  });
}
