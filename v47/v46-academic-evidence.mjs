// Static comparisons only. A school-specific setting or publication is never inferred.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {assessmentThemeReference,subjectsForGrade} from './primary-assessment-reference.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
function pinned(name,id){
 const text=read('../'+name);
 const hash=createHash('sha1').update('blob '+Buffer.byteLength(text)+'\0').update(text).digest('hex');
 assert.equal(hash,id,'Review changed V46 baseline '+name);
 return text;
}
export function compareAcademicSources(load=read){
 const entry=pinned('iemis-entry.js','df567220381040f8393e3f6039c52d6a6ebb8c9a');
 const ledger=pinned('iemis-ledger.js','319775e473f716ed16134e39a88114139a42fddd');
 const html=pinned('index.html','3b74501b4e0923d606cbd7dc9b29ed9d5a1642a2');
 for(const [file,expected] of [
  ['iemis-entry.js',entry.replace('?v=20261115-class6-ledger','')],
  ['iemis-ledger.js',ledger],['v46-iemis-ledger.js',ledger]
 ]){
  const lines=load(file).split('\n');
  if(file!=='v46-iemis-ledger.js'){
   assert.ok(lines.splice(0,2).every(line=>line.startsWith('//')),file);
  }
  const actual=lines.join('\n');
  assert.ok(actual===expected,'V46 calculation mismatch in '+file);
 }
 for(const [kind,end] of [['language','const catalogue='],['math','export function']]){
  const text=load('primary-assessment-v46-lower-'+kind+'.mjs');
  const start=text.indexOf('const cdc'),stop=text.indexOf(end);
  assert.ok(start>=0&&stop>start&&html.includes(text.slice(start,stop).trim()),'Lower primary source mismatch '+kind);
 }
 const sero=JSON.parse(html.split('const cdcSeroferoGuideCounts=')[1].split('\n};')[0]+'\n}');
 const upper=html.split('const cdcUpperGuideSource={')[1].split('\n};')[0];
 const catalogue=JSON.parse(load('primary-assessment-reference-2083.json'));
 const subjects={};
 for(let grade=1;grade<=5;grade++)for(const [subject] of subjectsForGrade(grade)){
  if(subject==='hamrodhunibeshi')continue; // School-supplied curriculum
  const key=grade+':'+subject;
  const ref=assessmentThemeReference({catalogue,grade,subject});
  assert.ok(ref.themeCount>0,key);
  if(subject==='serophero'){
   assert.deepEqual(ref.rows.map(r=>[r.theme,r.groups,r.page]),Object.entries(sero[grade]).map(([t,r])=>[t,r.groups,r.page]),key);
  }
  if(grade>=4){
   const line=upper.split('\n').find(l=>l.includes("'"+key+"':"));
   const counts=ref.rows.map(r=>r.count),pages=ref.rows.map(r=>r.page);
   const countSource=new Set(counts).size===1?'Array('+counts.length+').fill('+counts[0]+')':JSON.stringify(counts);
   const pageSource='Array.from({length:'+pages.length+'},(_,i)=>'+pages[0]+'+i)';
   const validPages=pages.every((n,i)=>n===pages[0]+i)&&line.includes('pages:'+pageSource+',');
   assert.ok((validPages||line.includes('pages:'+JSON.stringify(pages)+','))&&line.includes('counts:'+countSource+'}'),key);
  }
  subjects[key]={themes:ref.themeCount,achievements:ref.learningAchievements,rawFullMarks:ref.rawFullMarks};
 }
 assert.equal(Object.keys(subjects).length,24);
 return {baseline:'97af1c674760fbfe3117d5d0ec12f0c9f1575a23',subjects};
}
