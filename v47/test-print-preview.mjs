import assert from 'node:assert/strict';
import {openPrintable,paperWidth} from './print-preview.mjs';
// Printed pages keep their own content; only the screen of a phone is told the paper's width.
const portrait='<!doctype html><html><head><style>@page{size:A4 portrait;margin:0}</style></head><body><p>$& $1 क</p></body></html>',landscape=portrait.replace('portrait','landscape');
assert.equal(paperWidth(portrait),794);assert.equal(paperWidth(landscape),1123);assert.equal(paperWidth('<body></body>'),794);
let written='';globalThis.open=()=>({document:{write:s=>{written+=s},close(){}}});
assert.equal(openPrintable(portrait),true);
assert.ok(written.startsWith(portrait.split('</body>')[0]),'content untouched');
assert.match(written,/print\(\),300/);assert.match(written,/fit\(794\)/);assert.match(written,/screen\.width,screen\.height\)>700\)return/);
for(const [,code] of written.matchAll(/<script>(.*?)<\/script>/gs))new Function(code);
console.log('PASS print preview: phone shows the whole page, computer and print unchanged');
