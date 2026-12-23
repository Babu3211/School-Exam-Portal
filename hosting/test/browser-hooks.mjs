// Lets V47's existing real-browser tests run against the new server instead of Firebase.
import {registerHooks, createRequire} from 'node:module'; import {pathToFileURL} from 'node:url'; import {execSync} from 'node:child_process';
const at = n => new URL('./' + n, import.meta.url).href, local = {esbuild: at('esbuild.mjs'), 'firebase/app': at('node-client.mjs'), 'firebase/auth': at('node-client.mjs'), 'firebase/firestore': at('node-client.mjs')};
let pw; const playwright = () => pw ??= pathToFileURL(createRequire(execSync('npm root -g').toString().trim() + '/x.js').resolve('playwright')).href.replace(/index\.js$/, 'index.mjs');
registerHooks({resolve(s, c, next) {
  if (local[s]) return {url: local[s], shortCircuit: true}; if (/^firebase-admin\//.test(s)) return {url: at('firebase-admin.mjs'), shortCircuit: true, format: 'module'};
  if (s === 'playwright') try { return next(s, c); } catch { return {url: playwright(), shortCircuit: true}; }
  if (s.endsWith('src/v47/node-api-server.mjs')) return {url: at('api-server.mjs'), shortCircuit: true};
  return next(s, c);
}, load(url, c, next) {
  const r = next(url, c);
  if (url.endsWith('/v47/browser-e2e/run.mjs')) {
    // The new server ends a login for good at logout, so the "expired" case needs a login of its own.
    const old = 'const expired=JSON.parse(JSON.stringify(trusted));', text = String(r.source); if (text.split(old).length !== 2) throw Error('Browser test changed: review the expired-login case');
    r.source = text.replace(old, 'const expired=JSON.parse(JSON.stringify(await signInTrusted(true)));');
  }
  return r;
}});
