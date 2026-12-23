// One server shared by the test's "admin" side, browser side and Node client side.
// SMSS_TEST_PG=1 uses the real PostgreSQL storage; otherwise memory.
import {readFileSync} from 'node:fs'; import {createBackend, memoryStorage} from '../backend.mjs'; import {createAccounts, memoryAccounts} from '../accounts.mjs'; import {createService} from '../service.mjs';
import {createRequire} from 'node:module'; import {pgStorage, pgAccounts, prepareDatabase} from '../pg-storage.mjs';
let storage, store, pool; // no top-level await here: V47's tests also load this through require()
if (process.env.SMSS_TEST_PG) {
  const pg = createRequire(import.meta.url)('pg'); pool = new pg.Pool({host: '127.0.0.1', user: 'postgres', password: 'postgres', database: 'postgres', max: 5, allowExitOnIdle: true}); pool.on('error', () => {});
  const ready = pool.query('drop table if exists smss_records, smss_accounts, smss_sessions').then(() => prepareDatabase(pool)).then(() => console.log('Storage: PostgreSQL')), wait = o => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, async (...a) => { await ready; return f(...a); }]));
  storage = wait(pgStorage(pool)); store = wait(pgAccounts(pool));
} else { storage = memoryStorage(); store = memoryAccounts(); }
export {storage, pool};
export const allPaths = async () => pool ? (await pool.query('select path from smss_records')).rows.map(r => r.path) : [...storage.docs.keys()];
export const removePaths = async paths => { if (paths.length) await storage.transaction(false, tx => tx.write(new Map(paths.map(p => [p, null])))); };
export const backend = createBackend({rules: readFileSync(new URL('../../v47/firestore.rules', import.meta.url), 'utf8'), storage}), accounts = createAccounts({store});
export const service = createService({backend, accounts, log: e => console.error('SERVER', e)});
