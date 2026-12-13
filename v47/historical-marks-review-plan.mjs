// Read-only exact candidate planner, using the independently validated scope audit.
// Neither this module nor its audit writes records, drafts, or official pointers.
import {createHash} from 'node:crypto';
const sid='300160003';
const str=stringValue=>({stringValue});
const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const json=v=>JSON.stringify(stable(v));
const eq=(a,b)=>json(a)===json(b);
const scalar=v=>v?.stringValue??v?.integerValue??null;
const cls=v=>String(v??'').normalize('NFC').trim().toLowerCase().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(class|कक्षा)\s*/,'');
const subject=v=>{const n=String(v??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();return ['स्थानीय','स्थानीय विषय','local','local subject','हाम्रो धुनिबेँशी','hamro dhunibeshi','hamro dhunibesi'].includes(n)?'हाम्रो धुनिबेँशी':n};
const terms={first:'1st',second:'2nd',third:'3rd',annual:'final'};
const identity=f=>json([scalar(f.academicYear),cls(scalar(f.className)),String(scalar(f.section)??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase(),scalar(f.examId),scalar(f.termKey),scalar(f.studentId),subject(scalar(f.subject)),scalar(f.assessmentType)]);
function buildHistoricalMarksReview({schoolId,source,target,subjects,settings,students,exams,review}){
 if(schoolId!==sid||![source,target,subjects,settings,students,exams].every(x=>x instanceof Map)||source.size>800||target.size>800||subjects.size>250||settings.size>250||students.size>250||exams.size>100)throw Error('Bounded exact school inventory required');
 if(!Array.isArray(review?.scopes)||!Number.isSafeInteger(review.existingSettingValidated))throw Error('Strict settings review required');
 for(const map of [target,subjects,settings,students,exams])for(const f of map.values())if(!eq(f.schoolId,str(sid)))throw Error('Foreign destination');
 const seen=new Set(),targetKeys=new Set();
 for(const [id,f] of source){if(!id||id.includes('/')||f.schoolId!==undefined&&!eq(f.schoolId,str(sid))||seen.has(identity(f)))throw Error('Foreign or duplicate original mark');seen.add(identity(f))}
 for(const [id,f] of target){
  if(!id||id.includes('/')||targetKeys.has(identity(f)))throw Error('Duplicate target mark');
  targetKeys.add(identity(f));
  if(source.has(id)){
   const original=source.get(id);
   if(Object.keys(original).some(k=>!eq(original[k],f[k])))throw Error('Existing source fields differ');
  }
 }
 const scopes=new Map();
 for(const s of review.scopes){
  if(s.status!=='existing_setting_matches_source'||!Number.isSafeInteger(s.validated)||s.validated<1||s.validated!==s.missingStudents)continue;
  const k=json([s.classId,subject(s.subject),s.term]);
  if(scopes.has(k))throw Error('Duplicate reviewed subject');
  scopes.set(k,{...s,selected:0});
 }
 const creates=[];
 for(const [id,f] of source){
  if(target.has(id))continue;
  const classId=cls(scalar(f.className)),term=terms[scalar(f.termKey)],name=subject(scalar(f.subject));
  const scope=scopes.get(json([classId,name,term]));
  if(!scope)continue;
  if(targetKeys.has(identity(f)))throw Error('Alternate ID already exists');
  const match=[...subjects].filter(([,s])=>scalar(s.class)===classId&&s.active?.booleanValue===true&&subject(scalar(s.name))===name);
  if(match.length!==1)throw Error('Subject identity changed');
  const [subjectId]=match[0],cfg=[...settings].filter(([,s])=>scalar(s.classId)===classId&&scalar(s.subjectId)===subjectId&&scalar(s.examId)===term);
  if(cfg.length!==1||cfg[0][0]!==classId+'_'+subjectId+'_'+term||cfg[0][1].active?.booleanValue!==true)throw Error('Settings identity changed');
  const student=students.get(scalar(f.studentId)),exam=exams.get(scalar(f.examId));
  if(!student||cls(scalar(student.class))!==classId||!exam||scalar(exam.class)!==classId||scalar(exam.term)!==term||scalar(exam.academicYear)!=='2083'||scalar(f.academicYear)!=='2083')throw Error('Original dependency changed');
  const additions={schoolId:str(sid),class:str(classId),term:str(term),subjectId:str(subjectId)};
  for(const [k,v] of Object.entries(additions))if(f[k]!==undefined&&!eq(f[k],v))throw Error('Original field collision');
  creates.push({id,fields:{...f,...additions},settingsId:cfg[0][0],settingsFields:cfg[0][1]});
  scope.selected++;
 }
 if([...scopes.values()].some(s=>s.selected!==s.validated)||creates.length!==review.existingSettingValidated)throw Error('Exact review candidate count differs');
 creates.sort((a,b)=>a.id.localeCompare(b.id,'en'));
 const digest=createHash('sha256').update(json({schema:'v47-historical-marks-review-v1',schoolId,creates})).digest('hex');
 // Independent portable digest uses binary code-unit order instead of ICU collation.
 // Keep the original digest for previously reviewed operations.
 const portableCreates=[...creates].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const portableDigest=createHash('sha256').update(json({schema:'v47-historical-marks-review-portable-v1',schoolId,creates:portableCreates})).digest('hex');
 // Never log the underlying plan: includes private records. Return aggregate
 // metadata only. No operational writes or publication authorization implied.
 return {summary:{schoolId,source:source.size,target:target.size,candidateCount:creates.length,remainingMissing:[...source.keys()].filter(k=>!target.has(k)).length-creates.length,scopeCount:scopes.size,digest,portableDigest,writeAuthorized:false,publicationAuthorized:false},creates};
}

export function planHistoricalMarksReview(input){return buildHistoricalMarksReview(input).summary}
// Local review process only. Never call from CI or browser. Exact reviewed
// digest pins every source field and the persisted Settings used to validate it.
export function privateHistoricalMarksCandidates(input,{expectedDigest,expectedCount}){
 if(process.env.CI||process.env.GITHUB_ACTIONS)throw Error('Private candidates forbidden in CI');
 const {summary,creates}=buildHistoricalMarksReview(input);
 if(!/^[a-f0-9]{64}$/.test(expectedDigest??'')||summary.digest!==expectedDigest||summary.candidateCount!==expectedCount||expectedCount<1||expectedCount>400)throw Error('Reviewed candidate digest or count changed');
 return {summary,creates};
}
