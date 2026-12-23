// Read-only: which official cPanel functions can host the test app. Prints yes/no and counts only.
import {endpoint} from './check.mjs';
const [host, user, token] = ['CPANEL_HOST', 'CPANEL_USER', 'CPANEL_TOKEN'].map(k => (process.env[k] ?? '').trim());
const read = async call => {
  try {
    const r = await fetch(endpoint(host, call), {headers: {Authorization: `cpanel ${user}:${token}`}, redirect: 'error', signal: AbortSignal.timeout(20000)});
    if (!r.ok) return {error: `HTTP ${r.status}`};
    const b = await r.json(); return Number(b.status) === 1 ? {data: b.data} : {error: 'refused'};
  } catch { return {error: 'connection failed'}; }
};
const show = (name, r, f) => console.log(`${name}: ${r.error ?? f(r.data)}`);
const domains = await read('DomainInfo/list_domains');
show('main domain is babukrishnakhanal.com.np', domains, d => d.main_domain === 'babukrishnakhanal.com.np' ? 'yes' : 'no');
show('other domains', domains, d => ['addon_domains', 'sub_domains', 'parked_domains'].map(k => `${k}=${d[k]?.length ?? 0}`).join(' '));
show('smss already on hosting', domains, d => (d.sub_domains ?? []).some(x => x.startsWith('smss.')) ? 'yes' : 'no');
show('apps registered', await read('PassengerApps/list_applications'), d => Object.keys(d ?? {}).length);
const pg = await read('Postgresql/get_restrictions');
show('postgres name limits', pg, d => `prefix=${d.prefix ? 'needed' : 'none'} db=${Number(d.max_database_name_length)} user=${Number(d.max_username_length)}`);
show('postgres databases', await read('Postgresql/list_databases'), d => d.length);
show('files readable', await read('Fileman/list_files?dir=%2F&types=dir'), d => `${d.length} folders`);
