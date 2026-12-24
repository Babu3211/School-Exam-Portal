// Read-only access to the V47 Firebase project with the service account this repository already uses.
import {createSign} from 'node:crypto';
export async function connect(json) {
  const key = JSON.parse(json); if (key.project_id !== 'smss-exam-portal-v47') throw Error('Wrong Firebase project');
  const b = x => Buffer.from(JSON.stringify(x)).toString('base64url'), now = Math.floor(Date.now() / 1000), head = `${b({alg: 'RS256', typ: 'JWT'})}.${b({iss: key.client_email, scope: 'https://www.googleapis.com/auth/cloud-platform', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600})}`;
  const r = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', body: new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + createSign('RSA-SHA256').update(head).sign(key.private_key, 'base64url')})}); if (!r.ok) throw Error('Firebase sign-in: HTTP ' + r.status);
  const token = (await r.json()).access_token, project = key.project_id, docs = `projects/${project}/databases/(default)/documents`, FS = 'https://firestore.googleapis.com/v1/', ID = 'https://identitytoolkit.googleapis.com/';
  const call = async (url, body, method = body ? 'POST' : 'GET') => { for (let i = 0; ; i++) { const r = await fetch(url, {method, headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'}, ...(body ? {body: JSON.stringify(body)} : {}), signal: AbortSignal.timeout(60000)}); if (r.ok) return r.json(); if (r.status >= 500 && i < 4) { await new Promise(x => setTimeout(x, 1000 * 2 ** i)); continue; } const e = await r.json().catch(() => ({})); throw Error(`HTTP ${r.status} ${e.error?.status ?? ''}`); } };
  return {
    call, project, docs, collections: async (parent = docs) => { const all = []; let pageToken; do { const r = await call(`${FS}${parent}:listCollectionIds`, {pageSize: 300, ...(pageToken ? {pageToken} : {})}); all.push(...(r.collectionIds ?? [])); pageToken = r.nextPageToken; } while (pageToken); return all; },
    count: async collectionId => { const r = await call(`${FS}${docs}:runAggregationQuery`, {structuredAggregationQuery: {structuredQuery: {from: [{...(collectionId ? {collectionId} : {}), allDescendants: true}]}, aggregations: [{alias: 'n', count: {}}]}}); return Number(r[0].result.aggregateFields.n.integerValue); },
    // Every record at one single moment, in name order. An index-free read of the whole database.
    records: async function* () { let last = null, readTime = null; for (;;) { const r = await call(`${FS}${docs}:runQuery`, {structuredQuery: {from: [{allDescendants: true}], orderBy: [{field: {fieldPath: '__name__'}, direction: 'ASCENDING'}], limit: 300, ...(last ? {startAt: {values: [{referenceValue: last}], before: false}} : {})}, ...(readTime ? {readTime} : {})}); readTime ??= r[0]?.readTime; const d = r.filter(x => x.document).map(x => x.document); yield* d; if (d.length < 300) return; last = d.at(-1).name; } },
    accounts: async function* () { let t; do { const r = await call(`${ID}v1/projects/${project}/accounts:batchGet?maxResults=500${t ? '&nextPageToken=' + encodeURIComponent(t) : ''}`); yield* r.users ?? []; t = r.users?.length ? r.nextPageToken : null; } while (t); },
    hash: async () => (await call(`${ID}admin/v2/projects/${project}/config`)).signIn?.hashConfig ?? null,
  };
}
