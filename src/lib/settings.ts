import { collection, doc, getDocs, setDoc } from 'firebase/firestore';
import { db } from './firebase';

export const settingKeys = ['compound-growth-inputs','portfolio-longevity-inputs','retirement-drawdown-inputs','portfolio-yield-inputs','dynamic-withdrawal-inputs','swr-explorer-inputs','required-capital-inputs','sp500-returns-duration','crypto-returns-duration','usdghs-returns-duration','sp500-ghs-returns-duration','portfolio-benchmark','portfolio-benchmark-preference'];
let uid: string | null = null;
let values = new Map<string,string>();
let notify: (message: string) => void = () => {};
const pending = new Map<string, {uid:string; value:string}>();
let timer: ReturnType<typeof setTimeout> | undefined;
let inflight: Promise<void> = Promise.resolve();
export function resetSettings() { uid = null; values = new Map(); clearTimeout(timer); pending.clear(); }
export async function loadSettings(id:string, onError:(message:string)=>void) {
  const snap = await getDocs(collection(db!, 'users', id, 'settings'));
  return () => { resetSettings(); uid=id; notify=onError; snap.forEach(d=>{if(settingKeys.includes(d.id) && typeof d.data().value === 'string') values.set(d.id,d.data().value);}); };
}
export function flushSettings(): Promise<void> {
  clearTimeout(timer);
  inflight = inflight.catch(()=>{}).then(async()=>{
    const batch = [...pending.entries()]; pending.clear();
    const failures = await Promise.all(batch.map(async ([key, item])=>{
      try { await setDoc(doc(db!, 'users', item.uid, 'settings', key), {value:item.value}); return false; }
      catch { if (uid===item.uid && !pending.has(key) && values.get(key)===item.value) pending.set(key,item); return true; }
    }));
    if(failures.some(Boolean)) { notify('Some settings could not be saved. Retry sync before signing out.'); throw new Error('Settings sync failed'); }
  });
  return inflight;
}
export const settings = {
  getItem(key:string):string|null { return uid ? values.get(key) ?? null : window.localStorage.getItem(key); },
  setItem(key:string,value:string) {
    if(!uid) { window.localStorage.setItem(key,value); return; }
    if(!settingKeys.includes(key) || values.get(key)===value) return;
    values.set(key,value); pending.set(key,{uid,value}); clearTimeout(timer);
    timer=setTimeout(()=>{void flushSettings().catch(()=>{});},500);
  },
};
export async function importLocalSettings() {
  if(!uid) return;
  for(const key of settingKeys.filter(key=>key!=='portfolio-benchmark')) { const raw=window.localStorage.getItem(key); if(raw!==null) settings.setItem(key,raw); }
  await flushSettings();
}
window.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden' && pending.size) void flushSettings().catch(()=>{});});
