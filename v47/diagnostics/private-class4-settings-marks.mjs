// Owner-defined settings, exact historical rows; never derive a school's chosen maximum from marks.
// No network access; private pipe, with a synthetic-only test mode.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {prepareNewSubjectExamSettings} from '../create-subject-exam-settings.mjs';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {planHistoricalMarksReview,privateHistoricalMarksCandidates} from '../historical-marks-review-plan.mjs';
const sid='300160003',classId='4',examId='1st';
const names=['Health, Physical and Creative Arts','अनिवार्य विज्ञान तथा प्रविधि'];
const str=stringValue=>({stringValue});
const decode=v=>{
 if(!v||Object.keys(v).length!==1)throw Error('Typed field required');
 if('stringValue'in v)return v.stringValue;
 if('integerValue'in v){const n=Number(v.integerValue);if(!Number.isSafeInteger(n))throw Error('Integer');return n}
 if('doubleValue'in v&&Number.isFinite(v.doubleValue))return v.doubleValue;
 if('booleanValue'in v)return v.booleanValue;
 if('nullValue'in v)return null;
 if('arrayValue'in v)return (v.arrayValue.values??[]).map(decode);
 if('mapValue'in v)return Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,decode(x)]));
 throw Error('Unsupported typed field');
};
const encode=v=>typeof v==='string'?str(v):typeof v==='boolean'?{booleanValue:v}:Number.isSafeInteger(v)?{integerValue:String(v)}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:v&&typeof v==='object'?{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}}:(()=>{throw Error('Unsupported setting field')})();
const scalar=v=>v?.stringValue??v?.integerValue??null;
const cls=v=>String(v??'').normalize('NFC').trim().toLowerCase().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(class|कक्षा)\s*/,'');
const norm=v=>String(v??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
function review(raw,{synthetic=false}={}){
 if(raw.schoolId!==sid||!Array.isArray(raw.counts)||raw.counts.length!==2||raw.counts.some(n=>!Number.isSafeInteger(n)||n<1||n>5000))throw Error('Owner-selected positive achievement counts required');
 const input={schoolId:sid};for(const k of ['source','target','subjects','settings','students','exams'])input[k]=new Map(Object.entries(raw[k]));
 const scopes=[],newSettings=[],expectedRows=synthetic?1:20;
 for(const [i,name] of names.entries()){
  const match=[...input.subjects].filter(([,s])=>s.schoolId?.stringValue===sid&&scalar(s.class)===classId&&s.active?.booleanValue===true&&norm(scalar(s.name))===norm(name));
  if(match.length!==1)throw Error('Exact registered subject required');
  const [subjectId]=match[0];
  if([...input.settings.values()].some(s=>scalar(s.classId)===classId&&scalar(s.subjectId)===subjectId&&scalar(s.examId)===examId))throw Error('Existing settings must not be overwritten');
  const count=raw.counts[i];
  const prepared=prepareNewSubjectExamSettings({schoolId:sid,classId,subjectId,examId,components:[{key:'count',name:'No. of Learning Achievement',fullMarks:count},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:4*count}]});
  if(input.settings.has(prepared.id))throw Error('Settings ID collision');
  const rows=[...input.source].filter(([,f])=>cls(scalar(f.className))===classId&&scalar(f.termKey)==='first'&&norm(scalar(f.subject))===norm(name));
  if(rows.length!==expectedRows||rows.some(([id])=>input.target.has(id)))throw Error('Historical scope changed; review before retry');
  const roster=[...input.students].filter(([,s])=>cls(scalar(s.class))===classId).map(([id])=>id);
  const data=rows.map(([,f])=>Object.fromEntries(['studentId','examId','academicYear','isAbsent','scores','totalObtained','totalFullMarks'].map(k=>[k,decode(f[k])])));
  const checked=prepareLegacyDraftPrefill({settings:prepared,studentIds:roster,history:{schoolId:sid,classId,subjectId,term:examId,readOnly:true,publicationAllowed:false,rows:data}});
  if(checked.loaded!==expectedRows||checked.skipped!==0)throw Error('Original marks do not fit owner-selected settings');
  const fields=encode(prepared).mapValue.fields;
  input.settings.set(prepared.id,fields);newSettings.push({id:prepared.id,fields});
  scopes.push({classId,subject:name,term:examId,status:'existing_setting_matches_source',validated:expectedRows,missingStudents:expectedRows});
 }
 input.review={existingSettingValidated:expectedRows*2,scopes};
 const summary=planHistoricalMarksReview(input);
 if(summary.candidateCount!==expectedRows*2||summary.scopeCount!==2)throw Error('Unexpected candidate scope');
 if(synthetic)return {summary,newSettings};
 return {...privateHistoricalMarksCandidates(input,{expectedDigest:summary.digest,expectedCount:expectedRows*2}),newSettings};
}
if(process.argv[2]==='--self-test'){
 const f={schoolId:str(sid)},source={},subjects={},students={p:{...f,class:str('4')}},exams={ex:{...f,class:str('4'),term:str('1st'),academicYear:str('2083')}};
 for(const [i,name] of names.entries()){
  subjects['sub'+i]={...f,class:str('4'),name:str(name),active:{booleanValue:true}};
  source['mark'+i]=encode({className:'4',termKey:'first',subject:name,studentId:'p',examId:'ex',academicYear:'2083',isAbsent:false,scores:[]}).mapValue.fields;
  // encode intentionally excludes null; explicit typed null is required for derived component.
  source['mark'+i].scores={arrayValue:{values:[{mapValue:{fields:{name:str('No. of Learning Achievement'),fullMarks:{integerValue:'7'},obtained:{integerValue:'7'}}}},{mapValue:{fields:{name:str('Full Marks'),fullMarks:{integerValue:'28'},obtained:{nullValue:null}}}},{mapValue:{fields:{name:str('Obtained Learning Achievement'),fullMarks:{integerValue:'28'},obtained:{integerValue:'20'}}}}]}};
  source['mark'+i].totalObtained={integerValue:'20'};source['mark'+i].totalFullMarks={integerValue:'28'};
 }
 const raw={schoolId:sid,counts:[29,12],source,target:{},subjects,settings:{},students,exams};
 const good=review(raw,{synthetic:true});assert.equal(good.summary.candidateCount,2);assert.equal(good.newSettings.length,2);
 assert.throws(()=>review({...raw,counts:[6,12]},{synthetic:true}));
 assert.throws(()=>review({...raw,settings:{[good.newSettings[0].id]:good.newSettings[0].fields}},{synthetic:true}));
 assert.throws(()=>review({...raw,target:{mark0:{...source.mark0,schoolId:str(sid)}}},{synthetic:true}));
 console.log('PASS owner-defined maxima, exact source validation, missing settings only, existing mark collision refusal');
}else{
 try{if(process.env.CI||process.env.GITHUB_ACTIONS||process.argv[2]!=='--private-pipe')throw Error('Private owner-local only');process.stdout.write(JSON.stringify(review(JSON.parse(readFileSync(0,'utf8')))))}catch(e){const safe=['Owner-selected positive achievement counts required','Exact registered subject required','Existing settings must not be overwritten','Settings ID collision','Historical scope changed; review before retry','Original marks do not fit owner-selected settings','Unexpected candidate scope'];process.stderr.write('Review refused: '+(safe.includes(e.message)?e.message:'source or scope validation')+'\n');process.exitCode=1}
}
