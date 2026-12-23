// Firebase's browser functions used from Node in some tests: same code, in-process transport.
import {setTransport} from '../transport.mjs'; import {service} from './shared.mjs'; import {FirebaseError} from '../values.mjs'; import {Readable} from 'node:stream';
setTransport((name, body, token) => new Promise((done, bad) => { const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {method: 'POST', url: '/__smss/' + name, headers: {'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})}}); let status; service(req, {headersSent: false, writeHead(s) { status = s; }, end(b) { const v = JSON.parse(b); status === 200 ? done(v) : bad(new FirebaseError(v.error.code, v.error.message)); }}); }));
export * from '../app-client.mjs'; export * from '../auth-client.mjs'; export * from '../firestore-client.mjs';
export const connectAuthEmulator = () => {}, connectFirestoreEmulator = () => {};
