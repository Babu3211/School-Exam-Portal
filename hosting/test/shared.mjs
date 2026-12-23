// One server shared by the test's "admin" side, browser side and Node client side.
// SMSS_TEST_PG=1 uses the real PostgreSQL storage; otherwise memory.
import {readFileSync} from 'node:fs'; import {createBackend, memoryStorage} from '../backend.mjs'; import {createAccounts, memoryAccounts} from '../accounts.mjs'; import {createService} from '../service.mjs';
let storage, store, pool;
if (process.env.SMSS_TEST_PG) {
  const {default: pg} = await import('pg'), {pgStorage, pgAccounts, prepareDatabase} = await import('../pg-storage.mjs');
  pool = new pg.Pool({host: '127.0.0.1', user: 'postgres', password: 'postgres', database: 'postgres', max: 5, allowExitOnIdle: true}); pool.on('error', () => {});
  await pool.query('drop table if exists smss_records, smss_accounts, smss_sessions'); await prepareDatabase(pool); storage = pgStorage(pool); store = pgAccounts(pool); console.log('Storage: PostgreSQL');
} else { storage = memoryStorage(); store = memoryAccounts(); }
export {storage, pool};
export const allPaths = async () => pool ? (await pool.query('select path from smss_records')).rows.map(r => r.path) : [...storage.docs.keys()];
export const removePaths = async paths => { if (paths.length) await storage.transaction(false, tx => tx.write(new Map(paths.map(p => [p, null])))); };
export const backend = createBackend({rules: readFileSync(new URL('../../v47/firestore.rules', import.meta.url), 'utf8'), storage}), accounts = createAccounts({store});
export const service = createService({backend, accounts, log: e => console.error('SERVER', e)});
