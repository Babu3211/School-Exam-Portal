import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bsWeekday} from './bs-today.mjs';
import {ID_CARD_DESIGNS,designsFor,idCardHtml,idCardPages,idCardCss} from './id-card-designs.mjs';
import {cleanExamDate,studentSubjects,examRows,admitCardHtml,simpleAdmitHtml,admitPages,englishTime} from './admit-card.mjs';
import {studentPerson,staffPerson} from './native-id-cards-view.mjs';
assert.equal(ID_CARD_DESIGNS.length,10);assert.equal(new Set(designsFor(true).map(d=>d.id)).size,18);
// 2083-01-01 BS = 2026-04-14 (Tuesday); 2083-09-09 BS = 2026-12-24 (Thursday).
assert.equal(bsWeekday('2083-01-01'),2);assert.equal(bsWeekday('2083-09-09'),4);assert.equal(bsWeekday('2084-01-01'),3);
for(const bad of ['2083-13-01','2083-09-31','2083-00-10','2070-01-01',''])assert.equal(bsWeekday(bad),null);
assert.equal(cleanExamDate(' २०८३/९/५ '),'2083-09-05');assert.equal(cleanExamDate(''),'');assert.throws(()=>cleanExamDate('2083-9-31'),{code:'smss/admit-date'});
const S=(id,name)=>({id,name}),subjects=[S('a','Nepali'),S('b','Optional I - Economics'),S('c','Optional I - Mathematics')];
const pick=(student,classId,assignments)=>{const r=studentSubjects({student,subjects,classId,assignments});return [r.subjects.map(s=>s.id).join(''),r.unsure]};
assert.deepEqual(pick({id:'1',optionalSubject1:'optional i -  mathematics'},'10'),['ac',false]);assert.deepEqual(pick({id:'1'},'9'),['a',true]);assert.deepEqual(pick({id:'1'},'8'),['abc',false]);
assert.deepEqual(pick({id:'1'},'11',new Map([['1',new Set(['a','b'])]])),['ab',false]);assert.deepEqual(pick({id:'2'},'11',new Map()),['abc',true]);
assert.deepEqual(examRows(subjects,{subjects:{a:{date:'2083-09-13'},b:{date:'2083-09-12'},c:{off:true}}}).map(r=>r.name),['Optional I - Economics','Nepali']);
assert.equal(englishTime('बिहान ११:०० – २:००'),'11:00 – 2:00');assert.equal(englishTime('११ बजे देखि २ बजे सम्म'),'11 – 2');assert.equal(englishTime('खाजापछि २:००'),'');
{const h=admitCardHtml({person:{name:'A B',klass:'10',roll:'5',symbol:'1',guardian:'C D'},school:{name:'S',address:'T'},term:'1st',year:'2083',rows:[{name:'English',date:'2083-09-12'}],time:'11:00',note:'Bring it.',language:'en'});assert.match(h,/First Terminal Examination 2083/);assert.match(h,/ADMIT CARD/);assert.doesNotMatch(h,/[\u0900-\u097F]/,'an English card carries no Nepali of ours')}
const evil='<img src=x onerror=alert(1)>',school={name:evil,address:evil,established:evil,phone:evil,email:evil},person={name:evil,guardian:evil,home:evil,grade:evil,dob:evil,contact:evil,serial:evil,position:evil,subject:evil,klass:evil,roll:evil,symbol:evil,photo:'https://example.test/x.png'};
for(const teacher of [false,true])for(const d of designsFor(teacher)){const h=idCardHtml({design:d.id,person,school,valid:evil,teacher});assert.doesNotMatch(h,/<img|https:/)}
assert.doesNotMatch(simpleAdmitHtml({person:{...person,registration:evil},school,term:'1st',year:'2083',language:'en'}),/<img|https:/);assert.equal((admitPages(Array(5).fill('x'),true).match(/page quarters/g)??[]).length,2);
assert.doesNotMatch(admitCardHtml({person,school,term:'1st',year:'2083',rows:[{name:evil,date:''}],time:evil,note:evil}),/<img|https:/);assert.doesNotMatch(idCardCss({logo:'https://example.test/x.png'}),/example\.test/);
const pages=(n,o)=>(idCardPages(Array(n).fill('x'),o).match(/class="page/g)??[]).length;assert.deepEqual([pages(10),pages(11),pages(9,{upright:true}),pages(10,{upright:true}),pages(3,{paper:'pvc'})],[1,2,1,2,3]);
assert.equal(studentPerson({id:'x',class:'10',name:'A B',rollNo:'5',section:'क'},true).grade,'१० (क), रोल नं. ५');assert.ok(studentPerson({id:'x',class:'1',name:'A B'},true).missing.includes('नेपाली नाम'));
assert.equal(staffPerson({id:'x',schoolId:'1',name:'A',position:'P',status:'अवकाश'},true).working,false);
const source=readFileSync(new URL('./native-id-cards-view.mjs',import.meta.url),'utf8'),html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
// Only two settings documents are ever written; photos never leave the device.
assert.equal((source.match(/api\.(?:setDoc|updateDoc|addDoc|deleteDoc|writeBatch|runTransaction)\(/g)??[]).length,2);assert.equal((source.match(/setDoc\(ref\('school_settings',/g)??[]).length,2);
const links=[...html.matchAll(/<a\b[^>]*href="\.\/id-cards\.html#(student|teacher|admit)"[^>]*>/g)];assert.equal(links.length,3);for(const [tag] of links)assert.match(tag,/data-school-module data-required-role="school_admin"/);
console.log('PASS ID and admit cards: designs, exam dates and weekdays, own optional subjects, safe text, admin-only links, two small writes');
