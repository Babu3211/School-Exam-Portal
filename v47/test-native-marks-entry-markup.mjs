// The Dashboard's native Marks Entry view embeds its own copy of the page markup.
// Every element the Marks Entry console looks up by id must exist in that copy, or the
// workspace fails to open from the Dashboard ("कार्यक्षेत्र खोल्न सकिएन").
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('./'+name,import.meta.url),'utf8');
const native=read('native-marks-entry-view.mjs');
const nativeIds=new Set([...native.matchAll(/id=\\"([^"\\]+)\\"/g)].map(m=>m[1]));
const pageIds=new Set([...read('marks-entry.html').matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
const used=new Set([...read('marks-entry-console.mjs').matchAll(/\$\('([A-Za-z0-9_-]+)'\)/g)].map(m=>m[1]));
const missing=[...used].filter(id=>pageIds.has(id)&&!nativeIds.has(id)).sort();
assert.deepEqual(missing,[],'Native Marks Entry markup lacks ids used by the console: '+missing.join(', '));
assert.ok(nativeIds.has('refreshElectiveRosters')&&nativeIds.has('electiveRosterStatus'));
console.log('PASS native Marks Entry markup carries every element the console uses ('+used.size+' ids)');
