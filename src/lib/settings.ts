import { localStorageWarning } from '../Feedback';
import { collection, doc, documentId, getDocsFromServer, query, setDoc, where } from 'firebase/firestore';
import { db } from './firebase';
import { cacheKey, readCache, writeCache, requireOnline, isOnline, withDeadline } from './connectivity';

export const settingKeys = ['compound-growth-inputs','portfolio-longevity-inputs','retirement-drawdown-inputs','portfolio-yield-inputs','dynamic-withdrawal-inputs','swr-explorer-inputs','required-capital-inputs','sp500-returns-duration','crypto-returns-duration','usdghs-returns-duration','gse-returns-duration','sp500-ghs-returns-duration','finance-tools-preferences'];
let uid:string|null=null;
let values=new Map<string,string>();
let pending=new Map<string,string>();
let notify:(message:string)=>void=()=>{};
let timer:ReturnType<typeof setTimeout>|undefined;
let inflight:Promise<void>|null=null;
let generation=0;
let syncFailed=false;
const listeners=new Set<()=>void>();
export function subscribeSettings(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};}
export function getSettingsStatus(): 'local'|'pending'|'syncing'|'synced'|'failed' {
 return !uid?'local':syncFailed&&pending.size?'failed':inflight&&pending.size?'syncing':pending.size?'pending':'synced';
}
function publish(){listeners.forEach(listener=>listener());}
const entries=(value:unknown):[string,string][]=>value&&typeof value==='object'?Object.entries(value).filter((e):e is [string,string]=>settingKeys.includes(e[0])&&typeof e[1]==='string'&&e[1].length<=100000):[];
function cached(id:string) {
 const data=readCache(cacheKey(id,'settings')) as {values?:unknown;pending?:unknown}|null;
 return {values:new Map(entries(data?.values)),pending:new Map(entries(data?.pending))};
}
function persist() {
 if(!uid)return;
 if(!writeCache(cacheKey(uid,'settings'),{values:Object.fromEntries(values),pending:Object.fromEntries(pending)})){notify('Browser storage is unavailable. Unsynced settings may be lost if you close this page.');localStorageWarning();}
 publish();
}
export function resetSettings(){generation++;uid=null;values=new Map();pending=new Map();clearTimeout(timer);inflight=null;syncFailed=false;publish();}
function hydrate(id:string,data:Map<string,string>,onError:(message:string)=>void) {
 const queued=cached(id).pending;
 if(uid===id)for(const [key,value] of pending)queued.set(key,value);
 resetSettings();uid=id;notify=onError;values=data;pending=queued;
 for(const [key,value] of pending) values.set(key,value);
 persist();
}
export function loadCachedSettings(id:string,onError:(message:string)=>void){hydrate(id,cached(id).values,onError);}
export async function loadSettings(id:string,onError:(message:string)=>void) {
 requireOnline();
 const snap=await withDeadline(getDocsFromServer(query(collection(db!,'users',id,'settings'),where(documentId(),'in',settingKeys))));
 const data=new Map<string,string>();
 snap.forEach(d=>{const value=d.data().value;if(settingKeys.includes(d.id)&&typeof value==='string')data.set(d.id,value);});
 return ()=>hydrate(id,data,onError);
}
export function hasPendingSettings(){return pending.size>0;}
export function flushSettings():Promise<void>{
 clearTimeout(timer);
 if(inflight)return withDeadline(inflight);
 if(!uid||!pending.size)return Promise.resolve();
 try{requireOnline();}catch(e){return Promise.reject(e);}
 const id=uid,token=generation;
 const work=(async()=>{
  while(uid===id&&generation===token&&pending.size){
   requireOnline();
   const batch=[...pending];
   const results=await Promise.allSettled(batch.map(async([key,value])=>{
    await setDoc(doc(db!,'users',id,'settings',key),{value});
    if(uid===id&&generation===token&&pending.get(key)===value){pending.delete(key);persist();}
   }));
   const failed=results.find(result=>result.status==='rejected');
   if(failed?.status==='rejected')throw failed.reason;
  }
 })();
 // Retain the real in-flight operation even if the UI deadline expires.
 inflight=work;syncFailed=false;publish();
 work.then(()=>{if(inflight===work){inflight=null;syncFailed=false;publish();}},()=>{if(inflight===work){inflight=null;syncFailed=true;publish();}});
 return withDeadline(work).catch(error=>{if(generation===token&&pending.size){syncFailed=true;publish();}throw error;});
}
function schedule(){
 clearTimeout(timer);
 if(isOnline())timer=setTimeout(()=>{const token=generation;void flushSettings().catch(()=>{if(token===generation&&pending.size){syncFailed=true;publish();}});},500);
}
export const settings={
 getItem(key:string):string|null{return uid?values.get(key)??null:localStorage.getItem(key);},
 setItem(key:string,value:string){
  if(!uid){try{localStorage.setItem(key,value);}catch(error){localStorageWarning();throw error;}return;}
  if(!settingKeys.includes(key)||values.get(key)===value)return;
  values.set(key,value);pending.set(key,value);syncFailed=false;persist();schedule();
 }
};
export async function importLocalSettings(){
 requireOnline();
 if(!uid)return;
 for(const key of settingKeys){const raw=localStorage.getItem(key);if(raw!==null)settings.setItem(key,raw);}
 await flushSettings();
}
window.addEventListener('online',schedule);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&pending.size&&isOnline())void flushSettings().catch(()=>{});});
