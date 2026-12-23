import assert from 'node:assert/strict';
import {endpoint, main, report} from './check.mjs';
assert.equal(endpoint('a.example.com', 'X/y'), 'https://a.example.com:2083/execute/X/y');
for (const bad of ['https://a.example.com', 'a.example.com:2083', 'a.example.com/x', '']) assert.throws(() => endpoint(bad, 'X/y'));
const out = report({usage: [{id: 'lvememphy', usage: 1, maximum: 2147483648}, {id: 'secret_user', usage: 'bob', maximum: 1}, {id: 'lveep', usage: '<b>', maximum: null}],
  features: {postgres: '1', ssh: 0}, server: {version: '130.0', ip: '192.0.2.1', user: 'bob'}, postgres: {prefix: 'bob_'}}).join('\n');
assert.match(out, /lvememphy: used 1, limit 2147483648/); assert.match(out, /Terminal\/SSH: no/); assert.match(out, /Git: not listed/);
assert.doesNotMatch(out, /bob|192\.0\.2\.1|<b>/);
const logs = [], log = console.log, realFetch = globalThis.fetch; console.log = x => logs.push(x);
const env = {CPANEL_HOST: 'h.example.com', CPANEL_USER: 'bob', CPANEL_TOKEN: 'TOPSECRET'};
let calls = [];
try {
  assert.equal(await main({}), 1);
  globalThis.fetch = async (u, o) => { calls.push([u, o.method ?? 'GET']); return {ok: false, status: 401}; };
  assert.equal(await main(env), 1);
  globalThis.fetch = async () => { throw Error('getaddrinfo h.example.com TOPSECRET'); };
  assert.equal(await main(env), 1);
} finally { console.log = log; globalThis.fetch = realFetch; }
assert.ok(calls.length === 4 && calls.every(c => c[1] === 'GET'));
assert.doesNotMatch(logs.join('\n'), /bob|TOPSECRET|h\.example/);
console.log('PASS hosting check: read-only calls, no account details in output');
