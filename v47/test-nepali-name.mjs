import assert from 'node:assert/strict';
import {nepaliName,isEnglishName,pairNameFields} from './nepali-name.mjs';
for(const [en,ne] of [['Ram Bahadur Thapa','राम बहादुर थापा'],['sita  k.c.','सीता के.सी.'],['Hari B.K.','हरि वि.क.'],['Dilbahadur Gurung','दिलबहादुर गुरुङ'],['Mrs. Laxmi Prasad Devkota','श्रीमती लक्ष्मी प्रसाद देवकोटा'],
 ['Kripa Tamang','कृपा तामाङ'],['Nirjala','निर्जला'],['Ram-Hari','राम-हरि'],['राम Thapa','राम थापा'],['','']])assert.equal(nepaliName(en),ne,en);
assert(isEnglishName("D'Souza K.C."));assert(!isEnglishName('राम'));assert(!isEnglishName('Ram राम'));assert(!isEnglishName(' '));
const field=value=>{const on=[];return {value,maxLength:160,addEventListener:(t,f)=>{if(t==='input')on.push(f)},type(v){this.value=v;on.forEach(f=>f({}))}}};
const pair=(e='',n='')=>{const en=field(e),ne=field(n),said=[];return {en,ne,said,...pairNameFields(en,ne,s=>said.push(s))}};
let p=pair();p.en.type('Ram');assert.equal(p.ne.value,'राम');p.en.type('Ram Thapa');assert.equal(p.ne.value,'राम थापा');
p.ne.value='रामु थापा';p.en.type('Ram Thapa Magar');assert.equal(p.ne.value,'रामु थापा');// corrected by hand: kept
p=pair();p.en.type('Ramराम');assert.deepEqual([p.en.value,p.ne.value,p.said.length],['Ram','राम',1]);
p=pair('Ram Thapa','श्री राम');assert.equal(p.open(),'');p.en.type('Ram Rai');assert.equal(p.ne.value,'श्री राम');// saved name: kept
p=pair('Ram Thapa','');assert(p.open());assert.equal(p.ne.value,'राम थापा');
p=pair('राम थापा','');assert(p.open());assert.deepEqual([p.en.value,p.ne.value],['','राम थापा']);
console.log('PASS English name fills an editable Nepali name; English field holds English only');
