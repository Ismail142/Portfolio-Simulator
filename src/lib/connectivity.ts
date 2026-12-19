export const isOnline = () => navigator.onLine !== false;
export function requireOnline() {
 if (!isOnline()) throw new Error('You are offline. Reconnect and try again.');
}
function getErrorCode(error:unknown):string|undefined {
 const code=(error as {code?:unknown}|null)?.code;
 return typeof code==='string'?code.split('/').pop():undefined;
}
export function errorMessage(error: unknown): string {
 const code = getErrorCode(error);
 if (code === 'permission-denied' || code === 'unauthenticated' || code === 'user-token-expired') return 'Access denied. Check your account permissions or sign in again.';
 if (code === 'popup-closed-by-user' || code === 'cancelled-popup-request') return 'Sign-in was cancelled. You can try again.';
 if (code === 'popup-blocked') return 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.';
 if (code === 'unauthorized-domain' || code === 'operation-not-allowed' || code === 'invalid-api-key') return 'Google sign-in is not configured for this site. Check Firebase Authentication settings.';
 if (code === 'too-many-requests' || code === 'resource-exhausted') return 'Too many requests. Wait a moment before trying again.';
 if (!isOnline()) return 'You are offline. Reconnect and try again.';
 if (code === 'deadline-exceeded') return 'The request timed out. It may still complete; refresh before repeating a write.';
 if (code === 'unavailable' || code === 'network-request-failed') return 'Cannot reach Firebase. Check your connection and retry.';
 if (code === 'aborted' || code === 'failed-precondition') return 'The data could not be updated. Refresh the latest records and try again.';
 if (error instanceof DOMException && (error.name==='QuotaExceededError'||error.name==='SecurityError')) return 'Browser storage is unavailable. Check your storage permissions or free up space and retry.';
 if (code) return 'Firebase could not complete the request. Try again or check your account configuration.';
 return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}
export function isConnectionError(error:unknown) {
 const code=getErrorCode(error);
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
