import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, configured, googleProvider } from './lib/firebase';
import { loadSettings, resetSettings, flushSettings, importLocalSettings } from './lib/settings';
import { fetchMarkets, cloudMarkets } from './lib/market';

type Session = {user:User|null; admin:boolean; revision:number; refresh:()=>Promise<void>};
const Context=createContext<Session>({user:null,admin:false,revision:0,refresh:async()=>{}});
export const useSession=()=>useContext(Context);
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
export function CloudSession({children}:{children:ReactNode}) {
 const [user,setUser]=useState<User|null>(null),[admin,setAdmin]=useState(false),[ready,setReady]=useState(!configured),[error,setError]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!auth || !db) return;
  let active=true, generation=0;
  const unsub=onAuthStateChanged(auth, async current=>{
   const token=++generation; setReady(false); setUser(current); setAdmin(false); setError(''); resetSettings();
   if(!current){setReady(true);return;}
   try {
    const [hydrate,market,role]=await Promise.all([loadSettings(current.uid,setError),fetchMarkets(),getDoc(doc(db!,'admins',current.uid))]);
    if(!active || generation!==token) return;
    await setDoc(doc(db!,'users',current.uid),{name:current.displayName??'',email:current.email??'',photoURL:current.photoURL??''});
    if(!active || generation!==token) return;
    hydrate();market();setAdmin(role.exists());setRevision(v=>v+1);setReady(true);
   } catch(e){if(active && generation===token) setError(message(e));}
  });
  return ()=>{active=false;unsub();};
 },[attempt]);
 const refresh=async()=>{const id=auth?.currentUser?.uid;const apply=await fetchMarkets();if(!id||auth?.currentUser?.uid!==id)return;apply();setRevision(v=>v+1);};
 const action=async(fn:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError(message(e));}finally{setBusy(false);}};
 const logout=()=>action(async()=>{await flushSettings();await signOut(auth!);});
 if(!configured) return <Context.Provider value={{user:null,admin:false,revision,refresh}}><div className="cloud-banner">Local mode · Configure Firebase to enable accounts and cloud data.</div>{children}</Context.Provider>;
 if(!ready || !user) return <main className="cloud-login"><section className="cloud-panel"><h1>Finance Tools</h1><p>{!ready?'Loading your account…':'Sign in to access your financial tools and saved data.'}</p>{error&&<p role="alert">{error}</p>}{ready&&!user?<button disabled={busy} onClick={()=>void action(()=>signInWithPopup(auth!,googleProvider))}>Sign in with Google</button>:error&&<><button onClick={()=>setAttempt(v=>v+1)}>Retry</button><button onClick={()=>void logout()}>Sign out</button></>}</section></main>;
 return <Context.Provider value={{user,admin,revision,refresh}}><div className="cloud-banner"><span>{user.photoURL&&<img src={user.photoURL} alt="" referrerPolicy="no-referrer"/>}{user.displayName||user.email} {admin?' · Admin':''} · {cloudMarkets.size===3?'Cloud market data':'Bundled fallback for uninitialized datasets'}</span><span className="cloud-actions"><button disabled={busy} onClick={()=>void action(async()=>{if(window.confirm("Replace matching cloud settings with saved settings from this browser?")){await importLocalSettings();setRevision(v=>v+1);}})}>Import local settings</button><button disabled={busy} onClick={()=>void action(flushSettings)}>Sync now</button><button disabled={busy} onClick={()=>void action(refresh)}>Refresh market data</button><button disabled={busy} onClick={()=>void logout()}>Sign out</button></span>{error&&<p role="alert">{error}</p>}</div>{children}</Context.Provider>;
}
