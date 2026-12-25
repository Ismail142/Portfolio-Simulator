import { useConfirmation } from './components/Confirmation';
import { useExitPresence } from './hooks/use-motion';
import { toast } from 'sonner';
import { AppSkeleton, Spinner } from './Feedback';
import { createContext, useContext, useEffect, useState, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db, configured, googleProvider } from './lib/firebase';
import { loadSettings, loadCachedSettings, resetSettings, flushSettings, importLocalSettings, hasPendingSettings, subscribeSettings, getSettingsStatus } from './lib/settings';
import { fetchMarkets, seedMarkets, marketSnapshot, restoreMarkets } from './lib/market';
import { cacheKey, readCache, writeCache, isOnline, requireOnline, errorMessage, withDeadline } from './lib/connectivity';

type Session = {user:User|null; admin:boolean; revision:number; refresh:()=>Promise<void>; online:boolean; cached:boolean; busy:boolean; error:string; cloudEnabled:boolean; authReady:boolean; settingsReady:boolean; signIn:()=>void; sync:()=>void; importSettings:()=>void; logout:()=>void; retry:()=>void};
const noop=()=>{};
const Context=createContext<Session>({user:null,admin:false,revision:0,refresh:async()=>{},online:true,cached:false,busy:false,error:'',cloudEnabled:false,authReady:true,settingsReady:false,signIn:noop,sync:noop,importSettings:noop,logout:noop,retry:noop});
export const useSession=()=>useContext(Context);
// Market returns alone are public; never place user settings or old portfolio records in this cache.
const publicMarketKey=()=>cacheKey('public','markets');
function cacheMarkets(){
 if(!writeCache(publicMarketKey(),marketSnapshot()))
  toast.warning('Offline history could not be cached',{id:'history-cache-warning',description:'Market data is still available while this page remains open.'});
}
export function CloudSession({children}:{children:ReactNode}) {
 const ask=useConfirmation();
 const [user,setUser]=useState<User|null>(null),[admin,setAdmin]=useState(false),[ready,setReady]=useState(!configured),[error,setError]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);
 const [online,setOnline]=useState(isOnline),[cached,setCached]=useState(false),[authReady,setAuthReady]=useState(!configured),[settingsReady,setSettingsReady]=useState(false);
 const actionLock=useRef(false),signInRequested=useRef(false),epoch=useRef(0),settingsLoaded=useRef(false);
 const syncSettingsReady=(value:boolean)=>{settingsLoaded.current=value;setSettingsReady(value);};
 useEffect(()=>{
  const changed=()=>{const connected=isOnline();setOnline(connected);if(!connected&&configured){setCached(true);setAdmin(false);}};
  window.addEventListener('online',changed);window.addEventListener('offline',changed);
  return ()=>{window.removeEventListener('online',changed);window.removeEventListener('offline',changed);};
 },[]);
 useEffect(()=>{
  if(!auth||!db)return;
  let active=true,observed=false;
  const authTimer=setTimeout(()=>{
   if(active&&!observed){
    restoreMarkets(readCache(publicMarketKey()));setCached(true);setRevision(v=>v+1);
    setError('Account status is taking longer than expected. You can still use the local tools.');setReady(true);
   }
  },15000);
  const unsub=onAuthStateChanged(auth,async current=>{
   clearTimeout(authTimer);observed=true;if(!active)return;
   const token=++epoch.current;setReady(false);setAuthReady(true);setUser(current);setAdmin(false);setError('');syncSettingsReady(false);
   resetSettings();restoreMarkets(readCache(publicMarketKey()));setCached(true);
   const stillCurrent=()=>active&&epoch.current===token&&(auth?.currentUser?.uid??null)===(current?.uid??null);
   const warnings:string[]=[];
   if(current)loadCachedSettings(current.uid,message=>{if(stillCurrent())setError(message);});
   // Public history, private settings and role are independent; a failure in one does not lock the app.
   const [marketResult,settingsResult,roleResult]=await Promise.allSettled([
    fetchMarkets(),
    current?loadSettings(current.uid,message=>{if(stillCurrent())setError(message);}):Promise.resolve(null),
    current?(isOnline()?withDeadline(getDocFromServer(doc(db!,'admins',current.uid))):Promise.resolve(null)):Promise.resolve(null),
   ]);
   if(!stillCurrent())return;
   if(settingsResult.status==='fulfilled'&&settingsResult.value){settingsResult.value();syncSettingsReady(true);}
   else if(current&&settingsResult.status==='rejected')warnings.push('Account settings could not be loaded. Using device-cached settings; retry when connected.');
   const verifiedAdmin=roleResult.status==='fulfilled'&&!!roleResult.value?.exists();
   if(roleResult.status==='rejected')warnings.push('Administrator status could not be verified.');
   if(marketResult.status==='fulfilled'){
    let market=marketResult.value;
    if(verifiedAdmin&&market.missing.length){
     try{await withDeadline(seedMarkets(market.missing));market=await fetchMarkets();}
     catch(e){warnings.push('Market initialization failed. '+errorMessage(e)+' Retry in Historical Data.');}
    }
    if(!stillCurrent())return;
    market.apply();cacheMarkets();setCached(!isOnline());setAdmin(verifiedAdmin&&isOnline());
   }else{
    warnings.push('Live market data is unavailable. Cached or bundled returns are being used.');
   }
   if(!stillCurrent())return;
   setRevision(v=>v+1);setError(warnings.join(' '));setReady(true);
   if(current){
    if(signInRequested.current){signInRequested.current=false;toast.success('Signed in successfully');}
    if(isOnline())void setDoc(doc(db!,'users',current.uid),{name:current.displayName??'',email:current.email??'',photoURL:current.photoURL??''}).catch(e=>{if(stillCurrent()&&isOnline())toast.warning('Profile could not be updated',{description:errorMessage(e)});});
    if(hasPendingSettings()&&isOnline())void flushSettings().catch(()=>{/* account menu shows sync status */});
   }
  },e=>{
   if(!active)return;clearTimeout(authTimer);setAuthReady(false);setReady(true);setError(errorMessage(e));
  });
  return ()=>{active=false;epoch.current++;clearTimeout(authTimer);unsub();};
 },[attempt]);
 const refresh=async()=>{
  if(!configured){restoreMarkets(null);setRevision(v=>v+1);return;}
  requireOnline();
  const token=epoch.current,id=user?.uid??null;
  if(!authReady||(auth?.currentUser?.uid??null)!==id)throw new Error('Account status is not ready. Use Retry to restore your connection.');
  const stillCurrent=()=>epoch.current===token&&(auth?.currentUser?.uid??null)===id;
  const [market,role,account]=await Promise.allSettled([
   fetchMarkets(),id?withDeadline(getDocFromServer(doc(db!,'admins',id))):Promise.resolve(null),
   id&&!settingsLoaded.current?loadSettings(id,setError):Promise.resolve(null),
  ]);
  if(!stillCurrent())throw new Error('Account changed. Refresh again.');
  if(account.status==='fulfilled'&&account.value){account.value();syncSettingsReady(true);setRevision(v=>v+1);}
  if(market.status==='fulfilled'){
   market.value.apply();cacheMarkets();setCached(false);setRevision(v=>v+1);
  }else setCached(true);
  setAdmin(market.status==='fulfilled'&&role.status==='fulfilled'&&!!role.value?.exists()&&isOnline());
  if(market.status==='rejected')throw market.reason;
  if(role.status==='rejected')throw role.reason;
  if(account.status==='rejected')throw account.reason;
  setError('');
 };
 const action=async(fn:()=>Promise<unknown>,loading:string,success?:string)=>{
  if(actionLock.current)return;
  actionLock.current=true;setBusy(true);setError('');
  const notice=toast.loading(loading);
  try{const result=await fn();if(result!==false&&success)toast.success(success,{id:notice});else toast.dismiss(notice);}
  catch(e){const message=errorMessage(e);setError(message);toast.error(message,{id:notice});}
  finally{actionLock.current=false;setBusy(false);}
 };
 const signIn=()=>void action(async()=>{
  if(!auth||!authReady)throw new Error('Sign-in is not ready. Try again.');
  requireOnline();signInRequested.current=true;
  try{await signInWithPopup(auth,googleProvider);}
  catch(e){signInRequested.current=false;throw e;}
 },'Opening Google sign-in…');
 const logout=async()=>{
  if(actionLock.current)return;
  const token=epoch.current;
  const confirmSignOut=(offline:boolean)=>ask({
   kind:'warning',title:'Sign out with unsynced settings?',action:'Sign out',
   description:(offline?'You are offline. ':'Sync failed. ')+'Your unsynced calculator settings will stay on this device until you sign back in and sync.',
  });
  if(hasPendingSettings()){
   const offline=!isOnline();
   if(!offline){
    actionLock.current=true;
    setBusy(true);
    try{await flushSettings();}catch{ /* Ask before leaving unsynced changes. */ }
    finally{actionLock.current=false;setBusy(false);}
   }
   if(token!==epoch.current)return;
   if(hasPendingSettings()&&!await confirmSignOut(offline))return;
  }
  if(token!==epoch.current)return;
  void action(async()=>{signInRequested.current=false;await signOut(auth!);},'Signing out…','Signed out · using guest mode');
 };
 const synchronize=async()=>{requireOnline();await refresh();await flushSettings();};
 const session:Session={user,admin:admin&&online&&!cached,revision,refresh,online,cached,busy,error,cloudEnabled:configured,authReady,settingsReady,signIn,
  sync:()=>void action(synchronize,'Syncing account data…','Account data synced'),
  importSettings:async()=>{
   const token=epoch.current;
   const approved=await ask({kind:'info',title:'Import local settings?',action:'Import settings',
    description:'Settings saved in this browser will replace matching calculator settings in your account. Other settings will stay the same.'});
   if(!approved||token!==epoch.current)return;
   void action(async()=>{requireOnline();if(!settingsLoaded.current)throw new Error('Sync your account before importing local settings.');
   await importLocalSettings();setRevision(v=>v+1);},'Importing calculator settings…','Local settings imported');},
  logout,retry:()=>{if(!authReady){setError('');setAttempt(v=>v+1);return;}void action(synchronize,'Refreshing data…',user?'Account data refreshed':'Market data refreshed');}};
 // Revalidate market data and pending settings after reconnecting, for guests too.
 useEffect(()=>{if(configured&&online&&cached&&ready&&authReady)void action(synchronize,'Reconnecting and syncing…',user?'Account data refreshed':'Market data refreshed');},[online]); // reconnect only
 if(!ready)return <AppSkeleton label={user?"Loading your account and market data…":"Loading tools and market data…"} />;
 return <Context.Provider value={session}>{children}</Context.Provider>;
}

export function AccountMenu({ preferences }: { preferences: ReactNode }){
 const {user,admin,online,cached,busy,sync,importSettings,logout,cloudEnabled,authReady,settingsReady,signIn}=useSession();
 const [open,setOpen]=useState(false);
 const present=useExitPresence(open);
 const syncStatus=useSyncExternalStore(subscribeSettings,getSettingsStatus,getSettingsStatus);
 const ref=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!open)return;
  const outside=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node))setOpen(false);};
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}};
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
 },[open]);
 const name=user?.displayName||user?.email||'Guest';

 return <div className="account-menu" ref={ref}>
  <button ref={trigger} className="account-trigger" aria-busy={busy} aria-label="Profile menu" aria-expanded={open} aria-controls={present?"account-popover":undefined} onClick={()=>setOpen(v=>!v)}>
   <span className="account-avatar">{user?.photoURL?<img src={user.photoURL} alt="" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.style.display='none';}}/>:null}<span>{name.slice(0,1).toUpperCase()}</span></span>{busy||syncStatus==='syncing'?<Spinner />:<span className="account-chevron" aria-hidden>⌄</span>}
  </button>
  {present&&<section id="account-popover" className="account-popover" aria-label="Account" data-motion={open?"enter":"exit"} inert={!open} aria-hidden={!open||undefined}>
   <div className="account-identity">
    <strong>{name}</strong>
    {user?.email&&user.email!==name&&<small>{user.email}</small>}
    {admin&&<span className="cloud-admin-badge">Admin</span>}
    <small className="ux-sync-text">{busy?<><Spinner /> Working…</>:user?(!online?'Offline':cached?'Using cached history':'Signed in'):cloudEnabled?'Guest · sign-in optional':'Guest · local mode'}</small>
    {user&&<small className="ux-sync-text" role="status">{syncStatus==='syncing'?<><Spinner /> Syncing settings…</>:syncStatus==='pending'?'Settings awaiting sync':syncStatus==='failed'?'Settings not confirmed · retry sync':!settingsReady?'Using device-cached settings · retry sync':syncStatus==='synced'?'Settings synced to Firebase':null}</small>}
   </div>
   {preferences}
   {user?<div className="profile-actions">
    <button disabled={busy||!online} onClick={()=>{setOpen(false);trigger.current?.focus();sync();}}>Sync now</button>
    <button disabled={busy||!online||!settingsReady} onClick={()=>{setOpen(false);trigger.current?.focus();importSettings();}}>Import local settings</button>
    <button disabled={busy} onClick={()=>{setOpen(false);trigger.current?.focus();logout();}}>Sign out</button>
   </div>:cloudEnabled&&<button type="button" className="account-sign-in" disabled={busy||!online||!authReady} onClick={()=>{setOpen(false);trigger.current?.focus();signIn();}}>Sign in with Google</button>}

  </section>}
 </div>;
}

export function ConnectionNotice(){
 const {user,online,cached,error,busy,retry,cloudEnabled,settingsReady}=useSession();
 const syncStatus=useSyncExternalStore(subscribeSettings,getSettingsStatus,getSettingsStatus);
 if(!error&&online&&!cached&&syncStatus!=='failed'&&(!user||settingsReady))return null;
 return <div className={`connection-notice ${error?'ux-notice-error':''}`} role={error?'alert':'status'}>
  <span>{error||(syncStatus==='failed'&&online?'Calculator settings have not been confirmed in Firebase. Use Retry to sync again.':!online?(user?'Offline · Calculator changes are saved on this device.':'Offline · Guest tools and available market history remain usable.'):cached?'Using cached or bundled market data. Retry to refresh.':'Account settings have not been loaded. Retry to sync.')}</span>
  {cloudEnabled&&online&&<button disabled={busy} onClick={retry}>{busy?<><Spinner /> Retrying…</>:'Retry'}</button>}
 </div>;
}
