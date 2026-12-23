// Read-only check of the test hosting account through cPanel's UAPI.
// This repository is public, so its logs are too: print only the plain
// limits and yes/no answers below, never a raw response, host, user or address.
const READS = {
  usage: 'ResourceUsage/get_usages',
  features: 'Features/list_features',
  server: 'Variables/get_server_information',
  postgres: 'Postgresql/get_restrictions',
};
const WANTED = {
  postgres: 'PostgreSQL', ssh: 'Terminal/SSH', cron: 'Cron Jobs',
  lvenodejssel: 'Node.js App', version_control: 'Git', passengerapps: 'Application Manager',
};
const USAGE_IDS = new Set(['disk_usage', 'postgresql_databases', 'mysql_databases', 'subdomains',
  'lvecpu', 'lveep', 'lvememphy', 'lveiops', 'lveio', 'lvenproc']);
const plain = v => /^[\w .:+-]{1,40}$/.test(String(v ?? '')) ? String(v) : '?';

export function endpoint(host, call) {
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) throw Error('CPANEL_HOST must be a host name only, without https:// or :2083');
  return `https://${host}:2083/execute/${call}`;
}
export function report({usage, features, server, postgres}) {
  const lines = [];
  for (const row of Array.isArray(usage) ? usage : [])
    if (USAGE_IDS.has(row?.id)) lines.push(`${row.id}: used ${plain(row.usage)}, limit ${row.maximum == null ? 'none given' : plain(row.maximum)}`);
  if (features) for (const [id, name] of Object.entries(WANTED))
    lines.push(`${name}: ${features[id] === undefined ? 'not listed' : Number(features[id]) ? 'yes' : 'no'}`);
  if (server) lines.push(`cPanel version: ${plain(server.version)}`);
  if (postgres) lines.push('PostgreSQL answers: yes');
  return lines;
}
async function read(host, user, token, call) {
  const response = await fetch(endpoint(host, call), {
    headers: {Authorization: `cpanel ${user}:${token}`}, redirect: 'error', signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  const body = await response.json();
  if (Number(body.status) !== 1) throw Error('cPanel refused this read');
  return body.data;
}
export async function main(env = process.env) {
  const [host, user, token] = ['CPANEL_HOST', 'CPANEL_USER', 'CPANEL_TOKEN'].map(k => (env[k] ?? '').trim());
  if (!host || !user || !token) { console.log('WAITING: the three hosting secrets are not all set yet.'); return 1; }
  const data = {}; let failed = 0;
  for (const [name, call] of Object.entries(READS)) {
    try { data[name] = await read(host, user, token, call); }
    catch (e) { failed++; console.log(`${name}: could not read (${/^(HTTP \d+|cPanel refused this read|CPANEL_HOST must.*)$/.test(e.message) ? e.message : 'connection failed'})`); }
  }
  for (const line of report(data)) console.log(line);
  return failed === Object.keys(READS).length ? 1 : 0;
}
if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) process.exitCode = await main();
