// The classes 1–5 page is V46's own code: the generated module must always equal a fresh port of index.html.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {portV46Assessment} from './v46-assessment-port.mjs';
import {withoutReplaced} from './v46-assessment-bridge.mjs';
const [html,module]=await Promise.all([readFile(new URL('../index.html',import.meta.url),'utf8'),readFile(new URL('./v46-assessment.mjs',import.meta.url),'utf8')]);
assert.equal(module,portV46Assessment(html),'Run: node v47/v46-assessment-port.mjs');
assert.throws(()=>portV46Assessment(html.replace('// Ordered national subjects','// moved')));
// A corrected mark is a new record: a later record with an earlier date hides the one it replaced; ordinary later marks are all kept.
const rec=(id,date,createdAt,extra={})=>({id,data:{studentId:'s1',subject:'Mathematics',unit:'u',topic:'t',stage:'regular',date,createdAt:{toMillis:()=>createdAt},...extra}}),ids=list=>withoutReplaced(list).map(x=>x.id);
assert.deepEqual(ids([rec('a','2083-04-02',1),rec('b','2083-04-01',2)]),['b']);
assert.deepEqual(ids([rec('a','2083-04-01',1),rec('b','2083-04-02',2)]),['a','b']);
assert.deepEqual(ids([rec('a','2083-04-02',1),rec('b','2083-04-01',2,{stage:'support'}),rec('c','2083-04-01',3,{studentId:'s2'})]),['a','b','c']);
console.log('PASS classes 1–5 assessment code is V46 word for word, apart from the listed changes');
