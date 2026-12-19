import { toast } from 'sonner';
import { AppSkeleton, Feedback, ProgressLine, Spinner } from './Feedback';
import { createContext, useContext, useEffect, useState, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db, configured, googleProvider } from './lib/firebase';
import { loadSettings, loadCachedSettings, resetSettings, flushSettings, importLocalSettings, hasPendingSettings, subscribeSettings, getSettingsStatus } from './lib/settings';
import { fetchMarkets, cloudMarkets, seedMarkets, marketSnapshot, restoreMarkets } from './lib/market';
import { emptyPortfolio, loadLocalPortfolio, loadPortfolio, editPortfolio, parsePortfolio, type PortfolioData, type PortfolioEdit } from './lib/portfolioReturns';
import { cacheKey, readCache, writeCache, isOnline, requireOnline, isConnectionError, errorMessage, withDeadline } from './lib/connectivity';

type Session = {user:User|null; admin:boolean; revision:number; portfolio:PortfolioData; savePortfolio:(edit:PortfolioEdit)=>Promise<void>; refresh:()=>Promise<void>; online:boolean; cached:boolean; busy:boolean; error:string; sync:()=>void; importSettings:()=>void; logout:()=>void; retry:()=>void};
const noop=()=>{};
const Context=createContext<Session>({user:null,admin:false,revision:0,portfolio:emptyPortfolio(),savePortfolio:async()=>{throw new Error('Account not ready.');},refresh:async()=>{},online:true,cached:false,busy:false,error:'',sync:noop,importSettings:noop,logout:noop,retry:noop});
export const useSession=()=>useContext(Context);
const cacheSession=(uid:string,portfolio:PortfolioData)=>{
 if(!writeCache(cacheKey(uid,'history'),{portfolio,markets:marketSnapshot()}))
  toast.warning('Offline history could not be cached',{id:'history-cache-warning',description:'Cloud data remains available, but offline access may be limited.'});
};
export function CloudSession({children}:{children:ReactNode}) {
 const [user,setUser]=useState<User|null>(null),[admin,setAdmin]=useState(false),[ready,setReady]=useState(!configured),[error,setError]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);
 const [online,setOnline]=useState(isOnline),[cached,setCached]=useState(false);
 const actionLock=useRef(false);
 const signInRequested=useRef(false);
 const [portfolio,setPortfolio]=useState<PortfolioData>(()=>{if(configured)return emptyPortfolio();try{return loadLocalPortfolio();}catch{return emptyPortfolio();}});
 useEffect(()=>{
  const changed=()=>{const connected=isOnline();setOnline(connected);if(!connected&&auth?.currentUser){setCached(true);setAdmin(false);}};
  window.addEventListener('online',changed);window.addEventListener('offline',changed);
  return ()=>{window.removeEventListener('online',changed);window.removeEventListener('offline',changed);};
 },[]);
 useEffect(()=>{
  if(!auth||!db)return;
  let active=true,generation=0;
  const authTimer=setTimeout(()=>{if(active&&generation===0)setError('Sign-in is taking longer than expected. Check your connection and retry.');},15000);
  const unsub=onAuthStateChanged(auth,async current=>{
   clearTimeout(authTimer);if(!active)return;
   const token=++generation;setReady(false);setUser(current);setAdmin(false);setError('');setCached(false);setPortfolio(emptyPortfolio());resetSettings();restoreMarkets(null);
   if(!current){setReady(true);return;}
   const stillCurrent=()=>active&&generation===token&&auth?.currentUser?.uid===current.uid;
   try {
    requireOnline();
    const [hydrate,initialMarket,role,personal]=await Promise.all([loadSettings(current.uid,setError),fetchMarkets(),withDeadline(getDocFromServer(doc(db!,'admins',current.uid))),withDeadline(loadPortfolio(current.uid))]);
    if(!stillCurrent())return;
    let market=initialMarket;let warning='';
    if(role.exists()&&market.missing.length){try{await withDeadline(seedMarkets(market.missing));market=await fetchMarkets();}catch(e){warning='Market initialization failed. '+errorMessage(e)+' Retry in Historical Data.';}}
    if(!stillCurrent())return;
    hydrate();market.apply();setPortfolio(personal);setAdmin(role.exists());setRevision(v=>v+1);setError(warning);setReady(true);
    cacheSession(current.uid,personal);
    if(signInRequested.current){signInRequested.current=false;toast.success('Signed in successfully');}
    // Profile metadata is useful but must not block application readiness.
    void setDoc(doc(db!,'users',current.uid),{name:current.displayName??'',email:current.email??'',photoURL:current.photoURL??''}).catch(e=>{if(stillCurrent())setError(errorMessage(e));});
    if(hasPendingSettings())void flushSettings().catch(()=>{/* Sync status is displayed in the account menu. */});
   }catch(e){
    if(!stillCurrent())return;
    if(isConnectionError(e)){
     const saved=readCache(cacheKey(current.uid,'history')) as {portfolio?:unknown;markets?:unknown}|null;
     if(saved){try{const personal=parsePortfolio(saved.portfolio);loadCachedSettings(current.uid,setError);restoreMarkets(saved.markets);setPortfolio(personal);setCached(true);setReady(true);setRevision(v=>v+1);setError('');return;}catch{/* invalid cache */}}
    }
    setError(errorMessage(e));
   }
  });
  return ()=>{active=false;clearTimeout(authTimer);unsub();};
 },[attempt]);
 const refresh=async()=>{
  const id=auth?.currentUser?.uid;
  if(!configured){setPortfolio(loadLocalPortfolio());setRevision(v=>v+1);return;}
  if(!id)throw new Error('Sign in before refreshing data.');
  requireOnline();
  try{
   const [market,personal,role]=await Promise.all([fetchMarkets(),withDeadline(loadPortfolio(id)),withDeadline(getDocFromServer(doc(db!,'admins',id)))]);
   if(auth?.currentUser?.uid!==id)throw new Error('Account changed. Refresh again.');
   market.apply();setPortfolio(personal);setAdmin(role.exists());setCached(false);setRevision(v=>v+1);cacheSession(id,personal);setError('');
  }catch(e){setCached(true);setAdmin(false);throw e;}
 };
 const savePortfolio=async(edit:PortfolioEdit)=>{
  const id=auth?.currentUser?.uid??null;
  if(configured){requireOnline();if(!id||cached)throw new Error('Refresh your account before saving historical returns.');}
  // Transactions report success only after acknowledgment; offline transactions fail rather than queue.
  const data=await editPortfolio(id,edit);
  if((auth?.currentUser?.uid??null)!==id)throw new Error('Account changed while saving.');
  setPortfolio(data);setRevision(v=>v+1);if(id)cacheSession(id,data);
 };
 const action=async(fn:()=>Promise<unknown>,loading:string,success?:string)=>{
  if(actionLock.current)return;
  actionLock.current=true;setBusy(true);setError('');
  const notice=toast.loading(loading);
  try{const result=await fn();if(result!==false&&success)toast.success(success,{id:notice});else toast.dismiss(notice);}
  catch(e){const message=errorMessage(e);setError(message);toast.error(message,{id:notice});}
  finally{actionLock.current=false;setBusy(false);}
 };
 const logout=()=>void action(async()=>{
  if(hasPendingSettings()){
   if(isOnline()){try{await flushSettings();}catch{if(!window.confirm('Some calculator settings are still waiting to sync. Sign out and keep them on this device?'))return false;}}
   else if(!window.confirm('You are offline. Keep unsynced calculator settings on this device and sign out?'))return false;
  }
  signInRequested.current=false;await signOut(auth!);
 },'Signing out…','Signed out');
 const session:Session={user,admin:admin&&online&&!cached,revision,portfolio,savePortfolio,refresh,online,cached,busy,error,
  sync:()=>void action(async()=>{requireOnline();await flushSettings();await refresh();},'Syncing account data…','Account data synced'),
  importSettings:()=>void action(async()=>{requireOnline();if(!window.confirm('Replace matching cloud calculator settings with saved settings from this browser?'))return false;await importLocalSettings();setRevision(v=>v+1);},'Importing calculator settings…','Local settings imported'),
  logout,retry:()=>void action(async()=>{await flushSettings();await refresh();},'Refreshing account data…','Account data refreshed')};
 // Revalidate cached historical data after reconnection. Do not reset the local calculator queue.
 useEffect(()=>{if(online&&cached&&ready&&user)void action(async()=>{await refresh();await flushSettings();},'Reconnecting and syncing…','Account data refreshed');},[online]); // reconnect only
 if(!configured)return <Context.Provider value={session}>{children}</Context.Provider>;
 if(!ready&&!error)return <AppSkeleton />;
 if(!ready||!user)return <main className="cloud-login"><section className="cloud-panel" aria-busy={busy}>
 <h1>Finance Tools</h1><p>{!ready?'Account data could not be loaded.':'Sign in to access your tools and saved data.'}</p>
 {busy&&<ProgressLine />}
 {!online&&<Feedback kind="warning">You are offline. Connect to the internet to sign in or load your account for the first time.</Feedback>}
 {error&&<Feedback kind="error">{error}</Feedback>}
 {ready&&!user?<button disabled={busy||!online} onClick={()=>{signInRequested.current=true;void action(async()=>{try{return await signInWithPopup(auth!,googleProvider);}catch(e){signInRequested.current=false;throw e;}},'Opening Google sign-in…');}}>{busy?<><Spinner /> Signing in…</>:'Sign in with Google'}</button>:<><button disabled={!online||busy} onClick={()=>{setError('');setAttempt(v=>v+1);}}>Retry loading account</button><button disabled={busy} onClick={logout}>Sign out</button></>}</section></main>;
 return <Context.Provider value={session}>{children}</Context.Provider>;
}

export function AccountMenu(){
 const {user,admin,online,cached,busy,sync,importSettings,logout}=useSession();
 const [open,setOpen]=useState(false);
 const syncStatus=useSyncExternalStore(subscribeSettings,getSettingsStatus,getSettingsStatus);
 const ref=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 if(!user)return <span className="account-local">Local mode</span>;
 const name=user.displayName||user.email||'Account';
 return <div className="account-menu" ref={ref}>
  <button ref={trigger} className="account-trigger" aria-busy={busy} aria-label="Account settings" aria-expanded={open} aria-controls="account-popover" onClick={()=>setOpen(v=>!v)}>
   <span className="account-avatar">{user.photoURL?<img src={user.photoURL} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none';}}/>:null}<span>{name.slice(0,1).toUpperCase()}</span></span>{busy||syncStatus==='syncing'?<Spinner />:<span className="account-chevron" aria-hidden>⌄</span>}
  </button>
  {open&&<section id="account-popover" className="account-popover" aria-label="Account">
   <div className="account-identity"><strong>{name}</strong>{user.email&&user.email!==name&&<small>{user.email}</small>}{admin&&<span className="cloud-admin-badge">Admin</span>}<small className="ux-sync-text">{busy?<><Spinner /> Working…</>:!online?'Offline':cached?'Using cached history':'Signed in'}</small><small className="ux-sync-text" role="status">{syncStatus==='syncing'?<><Spinner /> Syncing settings…</>:syncStatus==='pending'?'Settings awaiting sync':syncStatus==='failed'?'Settings not confirmed · retry sync':syncStatus==='synced'?'Settings synced to Firebase':null}</small></div>
   <button disabled={busy||!online} onClick={()=>{setOpen(false);sync();}}>Sync now</button>
   <button disabled={busy||!online} onClick={()=>{setOpen(false);importSettings();}}>Import local settings</button>
   <button disabled={busy} onClick={()=>{setOpen(false);logout();}}>Sign out</button>
  </section>}
 </div>;
}

export function ConnectionNotice(){
 const {user,online,cached,error,busy,retry}=useSession();
 const syncStatus=useSyncExternalStore(subscribeSettings,getSettingsStatus,getSettingsStatus);
 if(!error&&online&&!cached&&syncStatus!=='failed')return null;
 return <div className={`connection-notice ${error?'ux-notice-error':''}`} role={error?'alert':'status'}>
  <span>{error||(syncStatus==='failed'&&online?'Calculator settings have not been confirmed in Firebase. Use Retry to sync again.':!online?(user?'Offline · Historical data is read-only. Calculator changes are saved on this device.':'Offline · Local tools remain available.'):'Showing cached historical data. Reconnect or retry to refresh.')}</span>
  {user&&online&&<button disabled={busy} onClick={retry}>{busy?<><Spinner /> Retrying…</>:'Retry'}</button>}
 </div>;
}
