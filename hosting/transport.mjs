// One place that talks to the server. Tests in Node may replace it; browsers use same-origin HTTPS.
import {FirebaseError} from './values.mjs';
export const PREFIX = '/__smss/';
let send = async (name, body, token) => {
  let r; try { r = await fetch(new URL(PREFIX + name, location.origin), {method: 'POST', headers: {'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body), credentials: 'omit', cache: 'no-store'}); }
  catch { throw new FirebaseError(name.startsWith('accounts:') ? 'auth/network-request-failed' : 'unavailable', 'Network request failed'); }
  let v = null; try { v = await r.json(); } catch {}
  if (r.ok && v) return v;
  throw new FirebaseError(typeof v?.error?.code === 'string' ? v.error.code : 'unavailable', v?.error?.message ?? 'Server unavailable');
};
export const setTransport = f => { send = f; };
export const call = (...a) => send(...a);
