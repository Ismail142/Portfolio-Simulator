import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { requireOnline, withDeadline } from './connectivity';
export type AnnualReturns = Record<number,number>;

export type PortfolioData = { currency: 'USD' | 'GHS'; returns: AnnualReturns };
export const emptyPortfolio = (): PortfolioData => ({currency:'USD',returns:{}});
const legacyKey = 'portfolio-benchmark';
const localKey = 'personal-historical-returns';
export function validYear(year:number) { return Number.isInteger(year) && year>=1900 && year<=new Date().getFullYear(); }
export function validReturn(value:number) { return Number.isFinite(value) && value>=-100 && value<=1000000; }
export function parsePortfolio(value:unknown):PortfolioData {
 if(!value || typeof value!=='object') throw new Error('Invalid personal portfolio dataset.');
 const data=value as Partial<PortfolioData>;
 if((data.currency!=='USD' && data.currency!=='GHS') || !data.returns || typeof data.returns!=='object' || Array.isArray(data.returns)) throw new Error('Invalid personal portfolio dataset.');
 const returns:AnnualReturns={};
 for(const [key,r] of Object.entries(data.returns)) {
  if(!/^\d{4}$/.test(key)||!validYear(Number(key))||typeof r!=='number'||!validReturn(r)) throw new Error(`Invalid portfolio return for ${key}.`);
  returns[Number(key)]=r;
 }
 return {currency:data.currency,returns};
}
function legacy(raw:unknown):PortfolioData {
 if(typeof raw!=='string') return emptyPortfolio();
 const value=JSON.parse(raw);
 return value && value.returns ? parsePortfolio(value) : emptyPortfolio();
}
export function loadLocalPortfolio():PortfolioData {
 const raw=localStorage.getItem(localKey);
 return raw!==null ? parsePortfolio(JSON.parse(raw)) : legacy(localStorage.getItem(legacyKey));
}
const refFor=(uid:string)=>doc(db!,'users',uid,'portfolioReturns','annual');
export async function loadPortfolio(uid:string):Promise<PortfolioData> {
 requireOnline();
 const ref=refFor(uid); const snap=await withDeadline(getDocFromServer(ref));
 if(snap.exists()) return parsePortfolio(snap.data());
 // Migrate an older benchmark's saved returns exactly once; never overwrite an existing dataset.
 requireOnline();
 return runTransaction(db!,async tx=>{
  const existing=await tx.get(ref);
  if(existing.exists()) return parsePortfolio(existing.data());
  const old=await tx.get(doc(db!,'users',uid,'settings',legacyKey));
  const data=legacy(old.data()?.value);
  tx.set(ref,{...data,updatedAt:serverTimestamp()});
  return data;
 });
}
export type PortfolioEdit = {year:number;value:number|null} | {currency:PortfolioData['currency']};
export function applyPortfolioEdit(data:PortfolioData,edit:PortfolioEdit):PortfolioData {
 if('currency' in edit) {
  if(Object.keys(data.returns).length && edit.currency!==data.currency) throw new Error('Remove existing returns before changing currency to avoid mixing currencies.');
  return parsePortfolio({...data,currency:edit.currency});
 }
 if(!validYear(edit.year)||(edit.value!==null&&!validReturn(edit.value))) throw new Error('Enter a valid year and return percentage.');
 const returns={...data.returns};
 if(edit.value===null) delete returns[edit.year]; else returns[edit.year]=edit.value;
 return parsePortfolio({...data,returns});
}
export async function editPortfolio(uid:string|null,edit:PortfolioEdit):Promise<PortfolioData> {
 if(!uid) {
  const data=applyPortfolioEdit(loadLocalPortfolio(),edit);
  localStorage.setItem(localKey,JSON.stringify(data)); return data;
 }
 requireOnline();
 return runTransaction(db!,async tx=>{
  const ref=refFor(uid); const snap=await tx.get(ref);
  if(!snap.exists()) throw new Error('Personal historical data is missing. Refresh your account before editing.');
  const data=applyPortfolioEdit(parsePortfolio(snap.data()),edit);
  tx.set(ref,{...data,updatedAt:serverTimestamp()}); return data;
 });
}
