import assert from 'node:assert/strict'; import {createAccounts, memoryAccounts, firebaseHash} from '../accounts.mjs';
// Firebase's own published example (github.com/firebase/scrypt).
const p = {signerKey: 'jxspr8Ki0RYycVU8zykbdLGjFQ3McFUH0uiiTvC8pVMXAn210wjLNmdZJzxUECKbm0QsEmYUSDzZvpjeJ9WmXA==', saltSeparator: 'Bw==', rounds: 8, memCost: 14}, salt = '42xEC+ixf3L2lw==';
const expected = 'lSrfV15cpx95/sZS2W9c9Kp6i/LVgQNDNC/qzrCnh1SAyZvqmZqAjTdn3aoItz+VHjoZilo78198JAdRuid5lQ==';
assert.equal((await firebaseHash('user1password', salt, p)).toString('base64'), expected);
let t = 1e12; const a = createAccounts({store: memoryAccounts(), firebaseHashParameters: p, now: () => t}), code = c => e => e.code === c;
await a.create({uid: 'old_uid', email: 'Old@Example.com', passwordHash: {kind: 'firebase', salt, hash: expected}});
const r = await a.signIn('old@example.com', 'user1password', 'x'); assert.equal(r.uid, 'old_uid'); assert.equal((await a.user(r.token)).uid, 'old_uid');
await assert.rejects(a.signIn('old@example.com', 'user1Password', 'x'), code('auth/invalid-credential')); await assert.rejects(a.signIn('none@example.com', 'whatever', 'x'), code('auth/invalid-credential'));
await assert.rejects(a.signUp('OLD@example.com', 'long-enough', 'x'), code('auth/email-already-in-use')); await assert.rejects(a.user('forged'), code('unauthenticated')); assert.equal(await a.user(null), null);
await a.signOut(r.token); await assert.rejects(a.user(r.token), code('unauthenticated'));
const s = await a.signUp('new@example.com', 'long-enough', 'x'); t += 31 * 86400000; await assert.rejects(a.user(s.token), code('unauthenticated'));
for (let i = 0; i < 10; i++) await assert.rejects(a.signIn('new@example.com', 'bad', 'y'), code('auth/invalid-credential')); await assert.rejects(a.signIn('new@example.com', 'long-enough', 'y'), code('auth/too-many-requests'));
console.log('PASS accounts: Firebase password accepted unchanged, same user ID, wrong password, duplicate, expiry, sign-out, attempt limit');
