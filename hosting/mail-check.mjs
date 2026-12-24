// Read only: did recent letters leave the hosting? States only; addresses are masked.
import {uapi, clean, list} from './cpanel.mjs';
const kind = a => /gmail\.com$/i.test(a ?? '') ? 'gmail' : 'other';
for (const [n, p] of [['all', {success: 1, failure: 1, defer: 1, inprogress: 1}]]) try {
  const rows = await uapi('EmailTrack/search', {start_time: Math.floor(Date.now() / 1000) - 86400, max_results_by_type: 100, ...p});
  console.log('TRACK', n, rows.length); for (const r of rows.slice(-25)) console.log('TRACK', new Date((r.sendunixtime || r.actionunixtime) * 1000).toISOString().slice(0, 16), 'type', r.type, '| to', kind(r.recipient ?? r.email), '| from domain', String(r.sender ?? '').split('@')[1] ?? '-', '| by', r.transport_method ?? r.transport ?? r.deliveredto ?? '-', '| says', clean(r.message ?? '').slice(0, 300));
} catch (e) { console.log('TRACK not available', clean(e.message)); }
