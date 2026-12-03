// Reusable owner-local candidate review; no network or writes.
// All configured maxima come from persisted school/class/term Settings.
// Independent audit digests are required for any private output.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {planHistoricalMarksReview,privateHistoricalMarksCandidates} from '../historical-marks-review-plan.mjs';
const sid='300160003',terms={first:'1st',second:'2nd',third:'3rd',annual:'final'};
const str=stringValue=>({stringValue});
const scalar=v=>v?.stringValue??v?.integerValue??null;
const norm=v=>String(v??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
const cls=v=>norm(v).replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(class|कक्षा)\s*/,'');
const subject=v=>{const n=norm(v);return ['स्थानीय','स्थानीय विषय','local','local subject','हाम्रो धुनिबेँशी','hamro dhunibeshi','hamro dhunibesi'].includes(n)?'हाम्रो धुनिबेँशी':n};
function decode(v){
 if(!v||typeof v!=='object'||Object.keys(v).length!==1)throw Error('Typed field required');
 if('stringValue'in v)return v.stringValue;
 if('integerValue'in v){const n=Number(v.integerValue);if(!Number.isSafeInteger(n))throw Error('Integer');return n}
 if('doubleValue'in v&&Number.isFinite(v.doubleValue))return v.doubleValue;
 if('booleanValue'in v)return v.booleanValue;
 if('nullValue'in v)return null;
 if('arrayValue'in v)return (v.arrayValue.values??[]).map(decode);
 if('mapValue'in v)return Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,decode(x)]));
 throw Error('Unsupported typed field');
}
const pick=(f,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(f,k)).map(k=>[k,decode(f[k])]));
export function reviewInput(raw){
 if(raw.schoolId!==sid)throw Error('Wrong school');
 const input={schoolId:sid};for(const k of ['source','target','subjects','settings','students','exams'])input[k]=new Map(Object.entries(raw[k]));
 const catalogue=[...input.subjects].map(([id,f])=>({id,...pick(f,['schoolId','class','name','active'])}));
 const configs=[...input.settings].map(([id,f])=>({id,fields:pick(f,['id','schoolId','classId','subjectId','examId','active','components'])}));
 const groups=new Map();
 for(const [id,f] of input.source){
  const classId=cls(scalar(f.className)),term=terms[scalar(f.termKey)],ex=input.exams.get(scalar(f.examId));
  const matches=catalogue.filter(s=>s.schoolId===sid&&s.class===classId&&s.active===true&&subject(s.name)===subject(scalar(f.subject)));
  if(!term||!ex||scalar(ex.class)!==classId||scalar(ex.term)!==term||scalar(ex.academicYear)!=='2083'||scalar(f.academicYear)!=='2083'||matches.length!==1)continue;
  const sub=matches[0],key=JSON.stringify([classId,sub.id,term]);
  if(!groups.has(key))groups.set(key,{classId,sub,term,rows:[],missing:new Set(),invalid:false});
  const g=groups.get(key);
  try{g.rows.push(pick(f,['studentId','examId','academicYear','isAbsent','scores','totalObtained','totalFullMarks']))}catch{g.invalid=true}
  if(!input.target.has(id))g.missing.add(scalar(f.studentId));
 }
 const scopes=[];
 for(const {classId,sub,term,rows,missing,invalid} of groups.values()){
  if(invalid||!missing.size)continue;
  const exact=configs.filter(r=>r.fields.classId===classId&&r.fields.subjectId===sub.id&&r.fields.examId===term);
  if(exact.length!==1||exact[0].id!==classId+'_'+sub.id+'_'+term||exact[0].fields.active!==true)continue;
  try{
   const studentIds=[...input.students].filter(([,f])=>cls(scalar(f.class))===classId).map(([id])=>id);
   const checked=prepareLegacyDraftPrefill({settings:exact[0].fields,studentIds,history:{schoolId:sid,classId,subjectId:sub.id,term,readOnly:true,publicationAllowed:false,rows}});
   const count=checked.entries.filter(r=>missing.has(r.studentId)).length;
   if(checked.skipped===0&&checked.loaded===rows.length&&count===missing.size)scopes.push({classId,subject:sub.name,term,status:'existing_setting_matches_source',validated:count,missingStudents:count});
  }catch{/* not approved: no candidate from an invalid scope */}
 }
 input.review={scopes,existingSettingValidated:scopes.reduce((n,s)=>n+s.validated,0)};
 return input;
}
function privatePlan(raw,expected){
 const input=reviewInput(raw),summary=planHistoricalMarksReview(input);
 if(summary.portableDigest!==expected.portableDigest||summary.digest!==expected.digest||summary.candidateCount!==expected.count||expected.count<1||expected.count>400)throw Error('Independent audit digest or count changed');
 return privateHistoricalMarksCandidates(input,{expectedDigest:expected.digest,expectedCount:expected.count});
}
if(process.argv[2]==='--self-test'){
 const f={schoolId:str(sid)},source={},subjects={sub:{...f,class:str('8'),name:str('Mathematics'),active:{booleanValue:true}}},students={p:{...f,class:str('8')}},exams={ex:{...f,class:str('8'),term:str('1st'),academicYear:str('2083')}};
 const settings={'8_sub_1st':{...f,id:str('8_sub_1st'),classId:str('8'),subjectId:str('sub'),examId:str('1st'),active:{booleanValue:true},components:{arrayValue:{values:[{mapValue:{fields:{key:str('x'),name:str('Assessment'),fullMarks:{integerValue:'123'}}}}]}}}};
 source.mark={className:str('8'),termKey:str('first'),subject:str('Mathematics'),studentId:str('p'),examId:str('ex'),academicYear:str('2083'),isAbsent:{booleanValue:false},scores:{arrayValue:{values:[{mapValue:{fields:{name:str('Assessment'),fullMarks:{integerValue:'123'},obtained:{integerValue:'100'}}}}]}},totalObtained:{integerValue:'100'},totalFullMarks:{integerValue:'123'}};
 const raw={schoolId:sid,source,target:{},subjects,settings,students,exams};
 const good=planHistoricalMarksReview(reviewInput(raw));assert.equal(good.candidateCount,1);assert.equal(good.remainingMissing,0);
 assert.equal(planHistoricalMarksReview(reviewInput({...raw,settings:{}})).candidateCount,0);
 const bad=structuredClone(raw);bad.source.mark.totalFullMarks={integerValue:'122'};assert.equal(planHistoricalMarksReview(reviewInput(bad)).candidateCount,0);
 assert.throws(()=>privatePlan(raw,{count:1,digest:'a'.repeat(64),portableDigest:good.portableDigest}),/audit/);
 assert.throws(()=>planHistoricalMarksReview(reviewInput({...raw,target:{mark:{...source.mark,schoolId:str(sid),totalObtained:{integerValue:'99'}}}})),/differ/);
 console.log('PASS reusable existing Settings review, arbitrary full marks, exact digest and preservation guards');
}else if(process.argv[2]==='--private-pipe'){
 try{if(process.env.CI||process.env.GITHUB_ACTIONS||process.argv.length!==3)throw Error('Owner-local only');const raw=JSON.parse(readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(privatePlan(raw,raw.expected)))}catch{process.stderr.write('Independent audit or current Settings review refused\n');process.exitCode=1}
}else{process.exitCode=1}
