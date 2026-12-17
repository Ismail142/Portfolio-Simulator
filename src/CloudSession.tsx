import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db, configured, googleProvider } from './lib/firebase';
import { loadSettings, resetSettings, flushSettings, importLocalSettings } from './lib/settings';
import { fetchMarkets, cloudMarkets, seedMarkets } from './lib/market';
import { emptyPortfolio, loadLocalPortfolio, loadPortfolio, editPortfolio, type PortfolioData, type PortfolioEdit } from './lib/portfolioReturns';

type Session = {user:User|null; admin:boolean; revision:number; portfolio:PortfolioData; savePortfolio:(edit:PortfolioEdit)=>Promise<void>; refresh:()=>Promise<void>};
const Context=createContext<Session>({user:null,admin:false,revision:0,portfolio:emptyPortfolio(),savePortfolio:async()=>{throw new Error('Account not ready.');},refresh:async()=>{}});
export const useSession=()=>useContext(Context);
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
export function CloudSession({children}:{children:ReactNode}) {
 const [user,setUser]=useState<User|null>(null),[admin,setAdmin]=useState(false),[ready,setReady]=useState(!configured),[error,setError]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0);
 const [portfolio,setPortfolio]=useState<PortfolioData>(()=>{if(configured)return emptyPortfolio();try{return loadLocalPortfolio();}catch{return emptyPortfolio();}});
 useEffect(()=>{
  if(!auth || !db) return;
  let active=true, generation=0;
  const unsub=onAuthStateChanged(auth, async current=>{
   const token=++generation; setReady(false); setUser(current); setAdmin(false); setError(''); setPortfolio(emptyPortfolio()); resetSettings();
   if(!current){setReady(true);return;}
   const stillCurrent=()=>active && generation===token && auth?.currentUser?.uid===current.uid;
   try {
    const [hydrate,initialMarket,role,personal]=await Promise.all([loadSettings(current.uid,setError),fetchMarkets(),getDocFromServer(doc(db!,'admins',current.uid)),loadPortfolio(current.uid)]);
    if(!stillCurrent()) return;
    let market=initialMarket; let warning='';
    if(role.exists() && market.missing.length) {
     try {await seedMarkets(market.missing); market=await fetchMarkets();}
     catch(e){warning=`Historical market data initialization failed: ${message(e)}. Retry from Historical Data.`;}
    }
    if(!stillCurrent()) return;
    await setDoc(doc(db!,'users',current.uid),{name:current.displayName??'',email:current.email??'',photoURL:current.photoURL??''});
    if(!stillCurrent()) return;
    hydrate();market.apply();setPortfolio(personal);setAdmin(role.exists());setRevision(v=>v+1);setError(warning);setReady(true);
   } catch(e){if(stillCurrent()) setError(message(e));}
  });
  return ()=>{active=false;unsub();};
 },[attempt]);
 const refresh=async()=>{
  const id=auth?.currentUser?.uid;
  if(!configured){setPortfolio(loadLocalPortfolio());setRevision(v=>v+1);return;}
  if(!id) throw new Error('Sign in before refreshing data.');
  const [market,personal]=await Promise.all([fetchMarkets(),loadPortfolio(id)]);
  if(auth?.currentUser?.uid!==id) return;
  market.apply();setPortfolio(personal);setRevision(v=>v+1);
  if(!market.missing.length) setError(old=>old.startsWith('Historical market data initialization failed:')?'':old);
 };
 const savePortfolio=async(edit:PortfolioEdit)=>{
  const id=auth?.currentUser?.uid??null;
  if(configured && !id) throw new Error('Sign in before saving returns.');
  const data=await editPortfolio(id,edit);
  if((auth?.currentUser?.uid??null)!==id) throw new Error('Account changed while saving.');
  setPortfolio(data);setRevision(v=>v+1);
 };
 const action=async(fn:()=>Promise<unknown>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError(message(e));}finally{setBusy(false);}};
 const logout=()=>action(async()=>{await flushSettings();await signOut(auth!);});
 const session={user,admin,revision,portfolio,savePortfolio,refresh};
 if(!configured) return <Context.Provider value={session}><div className="cloud-banner">Local mode · Configure Firebase to enable accounts and cloud data.</div>{children}</Context.Provider>;
 if(!ready || !user) return <main className="cloud-login"><section className="cloud-panel"><h1>Finance Tools</h1><p>{!ready?'Loading your account…':'Sign in to access your financial tools and saved data.'}</p>{error&&<p role="alert">{error} · If permission is denied, verify the deployed Firestore rules and Firebase project.</p>}{ready&&!user?<button disabled={busy} onClick={()=>void action(()=>signInWithPopup(auth!,googleProvider))}>Sign in with Google</button>:error&&<><button onClick={()=>setAttempt(v=>v+1)}>Retry</button><button onClick={()=>void logout()}>Sign out</button></>}</section></main>;
 return <Context.Provider value={session}><div className="cloud-banner"><span>{user.photoURL&&<img src={user.photoURL} alt="" referrerPolicy="no-referrer"/>}{user.displayName||user.email} {admin&&<strong className="cloud-admin-badge">Admin</strong>} · {cloudMarkets.size===3?'Cloud market data (last server refresh)':'Bundled fallback for uninitialized datasets'}</span><span className="cloud-actions"><button disabled={busy} onClick={()=>void action(async()=>{if(window.confirm('Replace matching cloud calculator settings with saved settings from this browser?')){await importLocalSettings();setRevision(v=>v+1);}})}>Import local settings</button><button disabled={busy} onClick={()=>void action(flushSettings)}>Sync now</button><button disabled={busy} onClick={()=>void action(refresh)}>Refresh historical data</button><button disabled={busy} onClick={()=>void logout()}>Sign out</button></span>{error&&<p role="alert">{error}</p>}</div>{children}</Context.Provider>;
}
