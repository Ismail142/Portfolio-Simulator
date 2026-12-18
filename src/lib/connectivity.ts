export const isOnline = () => navigator.onLine !== false;
export function requireOnline() {
 if (!isOnline()) throw new Error('You are offline. Reconnect and try again.');
}
export function errorMessage(error: unknown): string {
 const code = (error as {code?:string}|null)?.code?.split('/').pop();
 if (code === 'permission-denied' || code === 'unauthenticated') return 'Access denied. Check your account permissions or sign in again.';
 if (code === 'popup-closed-by-user' || code === 'cancelled-popup-request') return 'Sign-in was cancelled. You can try again.';
 if (!isOnline() || ['unavailable','deadline-exceeded','network-request-failed'].includes(code??'')) return 'Cannot reach Firebase. Check your connection and retry.';
 return error instanceof Error ? error.message : String(error);
}
export function isConnectionError(error:unknown) {
 const code=(error as {code?:string}|null)?.code?.split('/').pop();
 if (code==='permission-denied'||code==='unauthenticated') return false;
 return !isOnline() || ['unavailable','deadline-exceeded','network-request-failed'].includes(code??'');
}
// Bound waiting in the UI. This does not cancel the underlying Firebase request.
export function withDeadline<T>(promise:Promise<T>,ms=12000):Promise<T> {
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>reject(Object.assign(new Error('Firebase did not respond in time. Retry when connected.'),{code:'deadline-exceeded'})),ms);
  promise.then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});
 });
}
export function cacheKey(uid:string,kind:string) {return 'finance-tools:'+import.meta.env.VITE_FIREBASE_PROJECT_ID+':'+uid+':'+kind;}
export function readCache(key:string):unknown {try{return JSON.parse(localStorage.getItem(key)||'null');}catch{return null;}}
export function writeCache(key:string,value:unknown):boolean {try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}}
