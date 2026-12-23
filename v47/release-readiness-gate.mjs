import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url));
const read=name=>readFileSync(resolve(root,name),'utf8');
const hub=read('index.html');
const marks=read('marks-entry.html');
const save=read('verified-small-class-mark-save.mjs');
const rules=read('firestore.rules');
const markParser=read('marks-service.mjs');
const markLimits=read('subject-mark-limits.mjs');
const singleMarkSave=read('mark-create-service.mjs');
const classMarkSave=read('class-mark-save.mjs');
const config=JSON.parse(read('firebase.json'));
const blockers=[];
// Development implementation is distinct from independently approved production parity.
const assessmentModules=['primary-assessment.html','primary-assessment-teacher-worksheet.mjs','primary-assessment-math-draft.mjs','primary-assessment-portfolio.mjs','primary-assessment-annual-review.mjs','primary-assessment-draft-progress.mjs'];
if(assessmentModules.some(name=>!existsSync(resolve(root,name))))
 blockers.push('V46 Classes 1–5 assessment development modules missing');
else
 blockers.push('Classes 1–5 assessment: draft entry, portfolio, annual review and exports exist; official CDC assessment publication, migrated evidence reconciliation and live school acceptance remain unapproved');
if(/id="(?:theory|practical)"[^>]*max="100"/.test(marks))
 blockers.push('Raw marks draft UI still hardcodes a 100-point maximum');
// The maximum for every subject must come from persisted Examination Settings.
if(/theory\s*>\s*100|practical\s*>\s*100/.test(markParser))
 blockers.push('Mark entry still has a hardcoded 100-point maximum');
if(!/full marks required/.test(markLimits)||!/theoryFullMarks/.test(markLimits)||!/practicalFullMarks/.test(markLimits))
 blockers.push('Both full-mark values must be required from Examination Settings');
for(const [name,source] of [['individual',singleMarkSave],['class',classMarkSave]]){
 if(!/validateSubjectMarkLimits\(\s*(?:subject\.data\(\)|settings)\s*,/.test(source))
  blockers.push(name+' mark saving does not validate persisted subject full marks');
}

const expectedProject='smss-exam-portal-v47';
const projectFiles=['.firebaserc','firebase.json'];
if(config.hosting?.public!=='dist')blockers.push('V47 hosting must use config-relative dist');
for(const filename of projectFiles){
 const full=resolve(root,filename);
 if(filename==='.firebaserc'&&existsSync(full)){
  const projects=JSON.parse(read(filename)).projects??{};
  if(Object.values(projects).some(id=>id!==expectedProject))
   blockers.push('V47 Firebase aliases include a project other than '+expectedProject);
 }
}
if(config.hosting?.target&&typeof config.hosting.target!=='string')
 blockers.push('Invalid Firebase Hosting target');

if(/Development only|development workspace|independent prototypes/i.test(hub))
 blockers.push('V47 dashboard retains a development/acceptance notice; source text does not establish independent live V46 dashboard parity');
if(/at most 3 students|max 3/i.test(marks)||/complete\.count\s*>\s*3/.test(save))
 blockers.push('Legacy direct mark service remains limited to three students; full-class Draft and trusted publication implementation do not constitute an approved live publication runtime');
// A per-document mark write permission bypasses the required complete-class save gate.
const marksRule=rules.match(/match \/marks\/\{id\} \{([\s\S]*?)\n      \}/)?.[1]??'';
if(!marksRule)
 blockers.push('Firestore marks security rule is missing or unreadable');
// Firestore permission statements are OR-ed. Inspect combined and individual
// write permissions rather than only matching "allow create:".
function writePermissions(block){
 return [...block.matchAll(/allow\s+([^:;]+):\s*if\s+([^;]+);/g)]
  .filter(match=>match[1].split(',').map(x=>x.trim()).some(x=>['write','create','update','delete'].includes(x)))
  .map(match=>({permissions:match[1].trim(),condition:match[2].trim()}));
}
// The School Admin cascade delete of marks owned by a removed subject/setting or a deleted student is not a
// mark write path (it cannot create or change marks); it is excluded from this audit.
const rawWrites=writePermissions(marksRule).filter(rule=>!(['smOpen() && smOwned(resource.data)','goneStudentRecord(resource.data)'].includes(rule.condition)&&rule.permissions==='delete'));
if(marksRule&&!rawWrites.length)
 blockers.push('Firestore marks rules have no explicit write deny');
if(rawWrites.some(rule=>rule.condition!=='false'))
 blockers.push('Firestore marks rules contain a writable permission outside verified complete-class publication');
if(rawWrites.length&&rawWrites.every(rule=>rule.condition==='false'))
 blockers.push('Firestore marks writes are disabled by design; an approved exact-scope trusted publication operation is required, not client write grants');
const componentRule=rules.match(/match \/component_marks\/\{id\} \{([\s\S]*?)\n      \}/)?.[1]??'';
if(!componentRule)
 blockers.push('Computer component marks security rule is missing or unreadable');
const computerWrites=writePermissions(componentRule).filter(rule=>!(rule.condition==='goneStudentRecord(resource.data)'&&rule.permissions==='delete'));
if(componentRule&&!computerWrites.length)
 blockers.push('Computer component marks have no explicit write deny');
if(computerWrites.some(rule=>rule.condition!=='false'))
 blockers.push('Computer component marks contain a writable permission outside verified complete-class publication');
if(computerWrites.length&&computerWrites.every(rule=>rule.condition==='false'))
 blockers.push('Computer component direct writes are denied by design; approved configured-component publication and IEMIS verification are required');
const publicDir=config.hosting?.public;
if(typeof publicDir!=='string'||publicDir!=='dist'||!existsSync(resolve(root,'dist','index.html')))
 blockers.push('Firebase Hosting output is missing its index.html');
// Never infer operational approval from source presence or synthetic CI.
blockers.push('Spark-only deployment: static Firebase Hosting cannot execute the privileged Node publication API. The owner-approved GitHub-reviewed architecture has isolated preflight/emulator coverage, but no separately approved exact one-time live publication invocation or independently verified operator configuration');
blockers.push('Dec 5 academic reconciliation and final approved Class 5 catch-up verified all 445 source marks at the recorded snapshot (run 47503441071); owner-local 5050-document recovery and 40-account Auth recovery material are recorded; real academic reconciliation of any subsequent changes, school-confirmed missing Settings, current actual quota evidence, fresh deployed Rules verification (2026-12-04 exact Rules match previously verified), two approved Viewer memberships were restored and read back in run 47367983419; remaining Auth recovery/sign-in and protected operator authorization remain outstanding');
blockers.push('Independent live V47 two-school acceptance, real IEMIS 2083 comparison, remaining operational recovery evidence, current project quota validation and owner deployment sign-off are outstanding');
console.error('V47 PRODUCTION RELEASE BLOCKED:\n'+blockers.map(x=>' - '+x).join('\n'));
process.exitCode=1;
