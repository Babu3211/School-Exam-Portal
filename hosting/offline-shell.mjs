// V47 own-hosting experimental static shell. No authenticated response or database data enters this manifest.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const SAFE_NAME = /^(?:[A-Za-z0-9][A-Za-z0-9_.-]*\/)*[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const PRIVATE_NAME = /^(?:config|secrets?|credentials?|gmail|demo|backup|backups|accounts|database|session|tokens?)\.json$/i;
const STATIC_TYPE = /^(?:text\/(?:html|javascript|css|plain)|application\/(?:json|manifest\+json|xml|vnd\.openxmlformats-officedocument\.wordprocessingml\.document)|image\/(?:png|jpeg|svg\+xml|webp|x-icon)|font\/woff2)(?:;|$)/i;
export function shellManifest({build, files}) {
  if (!/^[a-f0-9]{7,40}$/.test(build)) throw Error('Invalid V47 build revision');
  const entries = Object.entries(files).filter(([name, f]) =>
    name !== 'v47-service-worker.js' && (SAFE_NAME.test(name) || /^__sdk\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(name)) &&
    !name.split('/').some(part => ['demo', '__smss', 'backup-download', 'reset-password', 'backups', 'api'].includes(part) || PRIVATE_NAME.test(part)) &&
    STATIC_TYPE.test(f.type || '') && /^"[a-f0-9]{24}"$/.test(f.tag || ''))
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([name, f]) => [name, f.tag]);
  if (!entries.some(([name]) => name === 'index.html') || !entries.some(([name]) => name === '__sdk/firebase-firestore.js')) throw Error('V47 shell incomplete');
  const fingerprint = createHash('sha256').update(JSON.stringify(entries)).digest('hex').slice(0, 16);
  return {build, fingerprint, entries};
}
export function renderOfflineShell(options) {
  const manifest = shellManifest(options);
  const script = readFileSync(new URL('./offline-shell-worker.js', import.meta.url), 'utf8');
  return 'const SMSS_OFFLINE_SHELL = ' + JSON.stringify(manifest) + ';\n' + script;
}
