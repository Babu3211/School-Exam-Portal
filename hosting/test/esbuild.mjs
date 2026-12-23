// Browser files need no bundling; copy them and keep the test's own small wrappers.
import {readFile, writeFile, mkdir} from 'node:fs/promises'; import {basename, join} from 'node:path';
const ROOT = new URL('../', import.meta.url), names = {'firebase/app': 'app-client', 'firebase/auth': 'auth-client', 'firebase/firestore': 'firestore-client', 'firebase/firestore/lite': 'firestore-client'};
export async function build({entryPoints, outdir}) {
  await mkdir(outdir, {recursive: true});
  for (const n of ['values', 'transport', 'firestore', 'app-client', 'auth-client', 'firestore-client']) { let t = (await readFile(new URL(n + '.mjs', ROOT), 'utf8')).replace(/(['"]\.\/[\w-]+)\.mjs/g, '$1.js'); if (n === 'auth-client') t += '\nexport const connectAuthEmulator = () => {};'; if (n === 'firestore-client') t += '\nexport const connectFirestoreEmulator = () => {};'; await writeFile(join(outdir, n + '.js'), t); }
  for (const e of entryPoints) await writeFile(join(outdir, basename(e)), (await readFile(e, 'utf8')).replace(/'(firebase\/[\w/]+)'/g, (_, n) => `'./${names[n]}.js'`));
}
