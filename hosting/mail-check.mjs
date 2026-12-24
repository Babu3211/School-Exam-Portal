// Read only: is the portal's email set up well, and did recent letters leave? Prints states and counts, never addresses.
import {uapi, clean} from './cpanel.mjs'; const D = 'babukrishnakhanal.com.np', say = (...a) => console.log('MAIL', ...a);
const tryIt = async (name, f) => { try { await f(); } catch (e) { say(name, 'not available:', clean(e.message).slice(0, 160)); } };
await tryIt('dkim', async () => { const [r] = await uapi('EmailAuth/validate_current_dkims', {domain: D}); say('dkim state:', r.state, '| key ready on hosting:', Boolean(r.expected?.length || r.records?.length || r.validity_cache_update !== undefined), '| fields:', Object.keys(r).join(',')); });

await tryIt('spf', async () => { const [r] = await uapi('EmailAuth/validate_current_spfs', {domain: D}); say('spf state:', r.state, '| hosting expects:', clean(r.expected ?? '')); });
await tryIt('ptr', async () => { const [r] = await uapi('EmailAuth/validate_current_ptrs', {domain: D}); say('sending address name (ptr) state:', r.state); });
await tryIt('track', async () => { const rows = await uapi('EmailTrack/search', {start_time: Math.floor(Date.now() / 1000) - 3 * 86400, success: 1, failure: 1, defer: 1, inprogress: 1, max_results_by_type: 100}); say('letters in 3 days:', rows.length); for (const r of rows.slice(-12)) say(' -', new Date((r.sendunixtime || r.actionunixtime) * 1000).toISOString().slice(0, 16), 'type:', r.type, '| to:', /gmail\.com$/i.test(r.recipient ?? r.email ?? '') ? 'a gmail address' : 'another address', '| server says:', clean(r.message ?? '').slice(0, 220)); });
