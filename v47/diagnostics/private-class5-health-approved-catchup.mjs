// School-owner approved, exact Class 5 historical Health mapping. No Settings changes.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {planHistoricalMarksReview} from '../historical-marks-review-plan.mjs';
import {matchesReviewedClass5HistoricalLabel} from '../reviewed-class5-historical-label.mjs';
const schoolId='300160003',oldName='Health, Physical and Creative Arts',newName='Health & Physical';
const req=(ok,msg='Exact Class 5 scope refused')=>{if(!ok)throw Error(msg)};
const v=x=>x?.stringValue??x?.integerValue??null;
const cls=x=>String(x??'').trim().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(class|कक्षा)\s*/i,'');
const st=stringValue=>({stringValue});
const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
const json=x=>JSON.stringify(stable(x));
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
 const full={schoolId};
 for(const k of ['source','target','subjects','settings','students','exams'])full[k]=new Map(Object.entries(raw[k]));
 req(full.source.size===713&&full.target.size===693&&[...full.target.keys()].every(i=>full.source.has(i)),'Marks inventory drift');
 planHistoricalMarksReview({...full,review:{scopes:[],existingSettingValidated:0}});
 const missing=[...full.source].filter(([i])=>!full.target.has(i));
 const rows=missing.filter(([,f])=>cls(v(f.className))==='5'&&v(f.subject)===oldName);
 const held=missing.filter(([,f])=>cls(v(f.className))==='4'&&v(f.subject)==='Hamro Dhunibeshi'&&v(f.totalFullMarks)==='240');
 req(missing.length===20&&rows.length===19&&held.length===1);
 const subs=[...full.subjects].filter(([,f])=>v(f.class)==='5'&&v(f.name)===newName&&f.active?.booleanValue===true);
 req(subs.length===1&&![...full.subjects.values()].some(f=>v(f.class)==='5'&&v(f.name)===oldName&&f.active?.booleanValue===true),'Subject catalogue drift');
 const [subjectId,sub]=subs[0];
 req(dec(sub.creditHour)===4,'Subject credit mismatch');
 const cfgs=[...full.settings].filter(([,f])=>v(f.classId)==='5'&&v(f.subjectId)===subjectId&&v(f.examId)==='1st');
 req(cfgs.length===1&&cfgs[0][0]==='5_'+subjectId+'_1st'&&cfgs[0][1].active?.booleanValue===true,'Settings identity mismatch');
 const [settingsId,settingsFields]=cfgs[0],settings=pick(settingsFields,['schoolId','classId','subjectId','examId','active','components']);
 req(settings.components.length===2&&settings.components.some(c=>c.name==='No. of Learning Achievement'&&c.fullMarks===48)&&settings.components.some(c=>c.name==='Obtained Learning Achievement'&&c.fullMarks===192),'Settings maxima drift');
 const roster=[...full.students].filter(([,f])=>cls(v(f.class))==='5').map(([id])=>id);
 const seen=new Set(),examIds=new Set(),marks=[],creates=[];
 for(const [id,f] of rows){
  req(/^[A-Za-z0-9_:-]{1,256}$/.test(id)&&v(f.academicYear)==='2083'&&v(f.termKey)==='first'&&v(f.assessmentType)==='learning-achievement'&&typeof f.isAbsent?.booleanValue==='boolean');
  const stid=v(f.studentId),examId=v(f.examId),exam=full.exams.get(examId);
  req(roster.includes(stid)&&!seen.has(stid)&&exam&&v(exam.class)==='5'&&v(exam.term)==='1st'&&v(exam.academicYear)==='2083');
  seen.add(stid);examIds.add(examId);
  req(![...full.target.values()].some(t=>v(t.studentId)===stid&&v(t.class)==='5'&&v(t.term)==='1st'&&(v(t.subjectId)===subjectId||[oldName,newName].includes(v(t.subject)))),'Equivalent target already exists');
  const row=pick(f,['studentId','examId','academicYear','isAbsent','scores','totalObtained','totalFullMarks']);
  req(row.totalFullMarks===(row.isAbsent?0:100));marks.push(row);
  const additions={schoolId:st(schoolId),class:st('5'),term:st('1st'),subjectId:st(subjectId)};
  for(const [k,z] of Object.entries(additions))req(f[k]===undefined||json(f[k])===json(z),'Original field collision');
  const fields={...f,...additions};
  req(matchesReviewedClass5HistoricalLabel(pick(fields,['schoolId','class','term','termKey','academicYear','subjectId','subject','assessmentType']),{schoolId,classId:'5',subjectId,subjectName:newName,term:'1st'}),'Historical display identity refused');
  creates.push({id,fields,settingsId,settingsFields});
 }
 req(examIds.size===1&&marks.filter(r=>r.isAbsent).length===3);
 const checked=prepareLegacyDraftPrefill({settings,studentIds:roster,history:{schoolId,classId:'5',subjectId,term:'1st',readOnly:true,publicationAllowed:false,rows:marks}});
 req(checked.loaded===19&&checked.skipped===0,'Original component compatibility refused');
 creates.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const digest=createHash('sha256').update(json({schoolId,creates,subject:sub,ownerApprovedMapping:[oldName,newName]})).digest('hex');
 return {summary:{schoolId,candidateCount:19,digest,writeAuthorized:false,publicationAuthorized:false},creates};
}
if(process.argv[2]!=='--private-pipe'||process.env.CI||process.env.GITHUB_ACTIONS)process.exitCode=1;
else{try{process.stdout.write(JSON.stringify(review(JSON.parse(readFileSync(0,'utf8')))))}catch(e){const safe=['Marks inventory drift','Subject catalogue drift','Subject credit mismatch','Settings identity mismatch','Settings maxima drift','Equivalent target already exists','Original field collision','Historical display identity refused','Original component compatibility refused'];process.stderr.write((safe.includes(e.message)?e.message:'Exact Class 5 scope refused')+'\n');process.exitCode=1}}
