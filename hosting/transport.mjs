// One place that talks to the server. Tests in Node may replace it; browsers use same-origin HTTPS.
import {FirebaseError} from './values.mjs';
export const PREFIX = '/__smss/';
// Inside the free demo (/demo/...) every request carries the visitor's own key and goes to the demo's own database.
// A result link opened from a demo carries that copy's public name instead: published results only.
const demo = () => { const at = globalThis.location; if (!at?.pathname?.startsWith('/demo/')) return null; const view = at.pathname.startsWith('/demo/result/') && new URLSearchParams(at.search).get('view'); if (view) return {'X-SMSS-Demo-View': view}; try { return {'X-SMSS-Demo': JSON.parse(localStorage.getItem('open')).key}; } catch { return {}; } };
let send = async (name, body, token) => {
  let r; const own = demo(); try { r = await fetch(new URL((own === null ? '' : '/demo') + PREFIX + name, location.origin), {method: 'POST', headers: {'Content-Type': 'application/json', ...own, ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body), credentials: 'omit', cache: 'no-store'}); }
  catch { throw new FirebaseError(name.startsWith('accounts:') ? 'auth/network-request-failed' : 'unavailable', 'Network request failed'); }
  let v = null; try { v = await r.json(); } catch {}
  if (r.ok && v) return v; if (own !== null && v?.error?.code === 'demo/ended') globalThis.__smssDemoEnded?.();
  throw new FirebaseError(typeof v?.error?.code === 'string' ? v.error.code : 'unavailable', v?.error?.message ?? 'Server unavailable');
};
export const setTransport = f => { send = f; };
export const call = (...a) => send(...a);
