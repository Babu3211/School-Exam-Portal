// Stands in for firebase-app.js.
const apps = new Map(); export const parts = new WeakMap();
const problem = (code, m) => Object.assign(new Error(`Firebase: ${m} (${code}).`), {code, name: 'FirebaseError'});
export function initializeApp(options, config) {
  const name = (typeof config === 'string' ? config : config?.name) ?? '[DEFAULT]'; if (!name || typeof options !== 'object' || !options) throw problem('app/bad-app-name', 'Illegal App name');
  const old = apps.get(name); if (old) { if (JSON.stringify(old.options) === JSON.stringify(options)) return old; throw problem('app/duplicate-app', `Firebase App named '${name}' already exists with different options or config`); }
  const app = {name, options: {...options}, automaticDataCollectionEnabled: false}; apps.set(name, app); parts.set(app, {}); return app;
}
export const getApps = () => [...apps.values()];
export function getApp(name = '[DEFAULT]') { const a = apps.get(name); if (!a) throw problem('app/no-app', `No Firebase App '${name}' has been created`); return a; }
export async function deleteApp(app) { if (apps.get(app.name) === app) apps.delete(app.name); parts.get(app)?.auth?.close_(); }
export function part(app, name, make) { const p = parts.get(app); if (!p) throw problem('app/no-app', 'Unknown app'); return p[name] ??= make(); }
export const SDK_VERSION = '11.10.0-smss';
