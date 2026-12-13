// Exact owner-local subset review; does not change any grade or settings.
import {readFileSync} from 'node:fs';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {planHistoricalMarksReview,privateHistoricalMarksCandidates} from '../historical-marks-review-plan.mjs';
const sid='300160003',subName='Hamro Dhunibeshi';
const req=(ok)=>{if(!ok)throw Error('Exact partial scope refused')};
const v=x=>x?.stringValue??x?.integerValue??null;
const cls=x=>String(x??'').trim().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(class|कक्षा)\s*/i,'');
function dec(x){
 if('stringValue'in x)return x.stringValue;
 if('integerValue'in x){const n=Number(x.integerValue);req(Number.isSafeInteger(n));return n}
 if('doubleValue'in x){req(Number.isFinite(x.doubleValue));return x.doubleValue}
 if('booleanValue'in x)return x.booleanValue;
 if('nullValue'in x)return null;
 if('arrayValue'in x)return (x.arrayValue.values??[]).map(dec);
 if('mapValue'in x)return Object.fromEntries(Object.entries(x.mapValue.fields??{}).map(([k,z])=>[k,dec(z)]));
 throw Error('Typed field refused');
}
const pick=(f,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(f,k)).map(k=>[k,dec(f[k])]));
function review(raw){
 const full={schoolId:sid};
 for(const k of ['source','target','subjects','settings','students','exams'])full[k]=new Map(Object.entries(raw[k]));
 req(full.source.size===713&&full.target.size===674&&[...full.target.keys()].every(i=>full.source.has(i)));
 // Verify all original IDs, exact existing source fields, no alternate duplicate.
 planHistoricalMarksReview({...full,review:{scopes:[],existingSettingValidated:0}});
 const missing=[...full.source].filter(([i])=>!full.target.has(i));
 const c4=missing.filter(([,f])=>cls(v(f.className))==='4'&&v(f.subject)===subName);
 req(missing.length===39&&c4.length===20&&missing.filter(([,f])=>cls(v(f.className))==='5'&&v(f.subject)==='Health, Physical and Creative Arts').length===19);
 const subs=[...full.subjects].filter(([,f])=>v(f.class)==='4'&&v(f.name)===subName&&f.active?.booleanValue===true);
 req(subs.length===1);
 const [subjectId]=subs[0],cfgs=[...full.settings].filter(([,f])=>v(f.classId)==='4'&&v(f.subjectId)===subjectId&&v(f.examId)==='1st');
 req(cfgs.length===1&&cfgs[0][0]==='4_'+subjectId+'_1st'&&cfgs[0][1].active?.booleanValue===true);
 const settings=pick(cfgs[0][1],['schoolId','classId','subjectId','examId','active','components']);
 req(settings.components.length===2&&settings.components.some(c=>c.name==='No. of Learning Achievement'&&c.fullMarks===48)&&settings.components.some(c=>c.name==='Obtained Learning Achievement'&&c.fullMarks===192));
 const roster=[...full.students].filter(([,f])=>cls(v(f.class))==='4').map(([id])=>id);
 const seen=new Set(),examIds=new Set(),selected=[],held=[];
 for(const [id,f] of c4){
  req(v(f.academicYear)==='2083'&&v(f.termKey)==='first'&&typeof f.isAbsent?.booleanValue==='boolean');
  const st=v(f.studentId),examId=v(f.examId),exam=full.exams.get(examId);
  req(roster.includes(st)&&!seen.has(st)&&exam&&v(exam.class)==='4'&&v(exam.term)==='1st'&&v(exam.academicYear)==='2083');
  seen.add(st);examIds.add(examId);
  const row=pick(f,['studentId','examId','academicYear','isAbsent','scores','totalObtained','totalFullMarks']);
  const got=prepareLegacyDraftPrefill({settings,studentIds:roster,history:{schoolId:sid,classId:'4',subjectId,term:'1st',readOnly:true,publicationAllowed:false,rows:[row]}});
  if(got.loaded===1&&got.skipped===0)selected.push([id,f]);else held.push([id,f]);
 }
 req(examIds.size===1&&selected.length===19&&held.length===1&&v(held[0][1].totalFullMarks)==='240');
 req(selected.filter(([,f])=>f.isAbsent.booleanValue===true&&v(f.totalFullMarks)==='0').length===3&&selected.filter(([,f])=>f.isAbsent.booleanValue===false&&v(f.totalFullMarks)==='64').length===16);
 // Keep the regular planner and exact original-field/canonical-settings guards.
 const filtered={...full,source:new Map([...full.source].filter(([id])=>id!==held[0][0])),review:{scopes:[{classId:'4',subject:subName,term:'1st',status:'existing_setting_matches_source',validated:19,missingStudents:19}],existingSettingValidated:19}};
 const summary=planHistoricalMarksReview(filtered);req(summary.candidateCount===19);
 const plan=privateHistoricalMarksCandidates(filtered,{expectedDigest:summary.digest,expectedCount:19});
 req(plan.creates.length===19&&plan.creates.every(z=>selected.some(([id])=>id===z.id)));
 return plan;
}
if(process.argv[2]!=='--private-pipe'||process.env.CI||process.env.GITHUB_ACTIONS){process.exitCode=1}
else{try{process.stdout.write(JSON.stringify(review(JSON.parse(readFileSync(0,'utf8')))))}catch{process.stderr.write('Exact Class 4 subset validation refused\n');process.exitCode=1}}
