import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const root=dirname(fileURLToPath(import.meta.url));
const read=(name)=>readFileSync(join(root,name),'utf8');
const hub=read('index.html'),marks=read('marks-entry.html'),rules=read('firestore.rules'),hosting=JSON.parse(read('firebase.json'));
const checks=[
 ['V46 dashboard parity',!/development workspace|independent prototypes|Development Hub|data-release-status="Development only|परीक्षणका लागि मात्र — विद्यालयको अन्तिम सञ्चालनका लागि स्वीकृत छैन/i.test(hub),'Development/acceptance notice remains; independent live V46 dashboard parity is not certified by static source'],
 ['Official marks save',!/Save\/Publish unavailable|Save\/Publish is disabled|Individual Save disabled/i.test(marks),'Marks page disables official Save/Publish'],
 ['CDC/IEMIS official grading',!/NOT verified CDC\/IEMIS|NOT a CDC\/IEMIS result|CDC\/IEMIS नतिजा[^।]*होइन|CDC\/IEMIS नतिजा[^।]*स्वीकृत छैन/i.test(marks),'Marks page disclaims CDC/IEMIS verification'],
 ['Hosting target',hosting.hosting?.public==='dist','V47 Hosting must point at dist'],
 ['School-scoped security rules',/function activeMember\(sid\)/.test(rules)&&/function canRead\(sid\)/.test(rules),'School membership and scoped read helpers must exist']
];
const students=read('students.html'),attendance=read('attendance.html'),admin=read('admin.html'),schoolAdmin=read('school-admin.html'),exams=read('exams.html'),reports=read('report-preview.html'),manifest=JSON.parse(read('manifest.webmanifest'));
const attendanceJs=read('attendance-console.mjs'),attendanceQuery=read('attendance-query.mjs'),adminJs=read('admin-console.mjs');
const gradeSheet=read('grade-sheet.html'),gradeLedger=read('grade-ledger.html');
// Inspect actual selectable terms, not legacy labels in history or help text.
const termOptions=[...(exams.match(/<select\b[^>]*\bid="term"[^>]*>([\s\S]*?)<\/select>/i)?.[1]||'').matchAll(/<option\b[^>]*\bvalue="([^"]+)"[^>]*>([^<]+)<\/option>/gi)].map(m=>[m[1],m[2].trim()]);
checks.push(
 ['Student entry exists',/Save Student/.test(students),'Student entry form not found'],
 ['Student Excel preview',/Excel Preview/.test(students),'V46-compatible student Excel preview not found'],
 ['Attendance school scope',/verifySchoolSession\(/.test(attendanceJs)&&/api\.collection\(db,'schools',schoolId,'attendance'\)/.test(attendanceQuery)&&/data\.schoolId!==schoolId/.test(attendanceQuery),'Attendance school-scope evidence missing'],
 ['Attendance atomic API option',/id="atomicSave"/.test(attendance)&&/requestAtomicAttendance\(/.test(attendanceJs)&&/छुट्टै V47 API सक्षम हुनुपर्छ/.test(attendance),'Optional atomic attendance API wiring or deployment-limit disclosure missing'],
 ['Super Admin school registration',/Register inactive school and Admin/.test(admin),'Super Admin registration form missing'],
 ['IEMIS school identity',/id="schoolId"[^>]*pattern="\[0-9\]\{5,20\}"/.test(admin)&&/type="hidden" id="iemis"/.test(admin)&&/suppliedIemis!==schoolId/.test(adminJs)&&/iemisCode:schoolId/.test(adminJs),'IEMIS school ID validation UI missing'],
 ['Teacher and Viewer roles',/value="teacher"/.test(schoolAdmin)&&/value="viewer"/.test(schoolAdmin),'Teacher/Viewer management missing'],
 ['All required exam terms', JSON.stringify(termOptions)===JSON.stringify([['1st','First Term'],['2nd','Second Term'],['final','Final Term']]),'Exam Term selector must expose exactly First Term, Second Term and Final Term; historical exams remain separate'],
 ['Official grade sheet',!/Official grade sheets, printing and publication are disabled|आधिकारिक ग्रेड सिट, छपाइ र प्रकाशन बन्द/i.test(reports)&&!/NOT VALID FOR OFFICIAL USE/.test(gradeSheet+gradeLedger),'Grade sheet/ledger and print are still restricted to unofficial preview'],
 ['Production PWA identity',!/Development|Dev/.test(manifest.name+' '+manifest.short_name),'PWA manifest still development-branded']
);
// A green static check is only a presence indicator, never proof of working behavior.
checks.push(
 ['Attendance defaults to Nepal date',/\$\('date'\)\.value=nepalGregorianDate\(\)/.test(attendanceJs),'Attendance default date is not initialized'],
 ['Attendance teacher assignment gate',/saveAssignedTeacherAttendance/.test(attendanceJs),'Assigned teacher attendance service not connected'],
 ['Attendance partial-save warning',/partial.save|chunks of 10|आंशिक बचत/.test(attendance)&&/PartialAttendanceSaveError/.test(attendanceJs),'Partial-save risk must be disclosed'],
 ['Viewer attendance read-only',/Viewer is read-only|Viewer ले हेर्न मात्र मिल्छ/.test(attendance)&&/writeArea'\)\.hidden=!\['school_admin','teacher'\]\.includes\(actor\.role\)/.test(attendanceJs)&&/bulkArea'\)\.hidden=actor\.role!=='school_admin'/.test(attendanceJs),'Viewer read-only disclosure missing'],
 ['Student roll number optional',/Roll Number \(optional\)/.test(students),'Student roll number is unexpectedly required'],
 ['ECD and Classes 11–12', ['ECD','11','12'].every(x=>students.includes('value="'+x+'"')),'Student class options incomplete']
);
// Operational approval is independent of whether source files exist.
checks.push(
 ['Primary assessment official acceptance',false,'Draft entry, portfolio, review and exports do not certify official CDC publication or migrated evidence'],
 ['Trusted Spark publication runtime',false,'Static Hosting cannot execute the Node publication API. GitHub-reviewed Spark architecture and isolated rehearsal are prepared; a separately approved exact one-time live invocation and operator evidence are still required'],
 ['Real migration and Settings reconciliation',false,'Dec 5 historical source marks reconciliation and the final approved 19-record catch-up verified 445/445 source marks; school-confirmed missing current Settings, later changes and operational acceptance remain outstanding'],
 ['Live publication operational evidence',false,'Historical Firestore recovery and Auth import material are verified by owner-provided evidence; two approved Viewer memberships are now restored and read back; remaining Auth recovery/sign-in evidence, full operational quota and load verification beyond the Dec 5 Spark usage observation, Rules verification at cutover, protected operator authorization and independently verified exact owner consent remain required'],
 ['Live V47 acceptance and IEMIS comparison',false,'Independent production-project acceptance, real IEMIS 2083 comparison and owner release sign-off remain required']
);
const blocked=checks.filter(([,pass])=>!pass);
// Historical evidence is descriptive only. It cannot grant release approval.
const historicalEvidence=[
 {scope:'2026-12-06 direct and native original IEMIS Grid',status:'SYNTHETIC_BROWSER_VERIFIED',sourceCommit:'c9c2b7ed3f9cb15f1260ad30b8c847664386581d',runId:47663786148,limit:'Standalone and dashboard paths tested, complete-subject private Draft save/reload in two synthetic schools; official pointer and foreign data unchanged. Full release gate still blocked.'},
 {scope:'2026-12-06 real V47 preview school Admin read-only session',status:'READ_ONLY_BROWSER_OBSERVATION',sourceCommit:'a76cc6788d5a4e5b3a4b845f93c2e247dc6d11de',reference:'3f6e0277-0672-471a-a080-17ff96c95c10',limit:'School 300160003 authenticated Admin navigation; class 1 roster and subjects observed. Report pages opened, but calculations, native grid full coverage, actual teacher/viewer login, real IEMIS and mobile acceptance not verified. Subsequent saved session unavailable.'},
 {scope:'2026-12-06 exact preview deployment and live Rules/roster/Auth checks',status:'READ_ONLY_AUDIT_AND_HTTPS_VERIFIED',sourceCommit:'a76cc6788d5a4e5b3a4b845f93c2e247dc6d11de',runId:47660397792,liveAuditRunId:47660398067,activeAdmin:1,activeTeachers:13,activeViewers:2,limit:'Preview only, production HTTP 404; matching Rules and enabled Auth memberships do not prove actual role sign-in.'},
 {scope:'2026-12-06 Firebase Console rolling usage observation',status:'READ_ONLY_BROWSER_OBSERVATION',reference:'6885f43d-4a9a-4552-b2f6-ee0d39219444',billingPlan:'Spark',documentReadsApprox:7100,documentWrites:23,deleteCount:null,limit:'Rolling 24 hours; no billable quota or capacity certification.'},
 {scope:'2026-12-06 merged native CDC, Users and Roles, Archive and ornate certificate',status:'SYNTHETIC_BROWSER_VERIFIED',sourceCommit:'4cc1c2c3e2e597c94df38f2cfd2a132c77f2dd2d',runId:47623360517,preMergeRunId:47622969187,limit:'Two synthetic school accounts and physical A4 landscape PDFs for Character, Transfer and Study archive copies. Not live acceptance or official certificate issuance. Preview and isolated-unit workflow exposed obsolete CDC route assertion; production approval remains blocked.'},
 {scope:'2026-12-06 native CDC, Archive and Users & Roles and straight-watermark certificate design',status:'SYNTHETIC_BROWSER_AND_CI_VERIFIED',sourceCommit:'7b6740bae21ce37dcba0bde53da2b345a90b4975',runId:47622267032,ciRunIds:[47622254165,47622254077,47622254078,47622254084,47622254059],limit:'Synthetic isolated school accounts only; the subsequent ornate frame/logo build requires its own verification. Not live-school acceptance, official issuance, publication or deployment approval.'},
 {scope:'2026-12-05 exact V47 Firebase Console usage',status:'READ_ONLY_BROWSER_OBSERVATION',reference:'7ebed439-3063-401b-930f-8af923b274e1',billingPlan:'Spark',window:'Dec 4–5, rolling 24 hours as displayed',documentReadsApprox:16000,documentWrites:35,peakClients:4,peakSubscriptions:6,deleteCount:null,hostingUsageVerified:false,limit:'Observed reads/writes below daily Spark allowances; rolling period differs from quota reset window. Hosting zero-state display conflicts with confirmed preview deployment and overview download metric. No full quota, peak-load, fifteen-school or future usage certification; API audit returned 403 in run 47533753184. No billing change.'},
 {scope:'2026-12-05 exact V47 preview navigation and shared Save presentation',status:'CHROMIUM_AND_HTTPS_BUILD_VERIFIED',runId:47532414052,jobId:145712321214,sourceCommit:'47ee8ead67316c1478b57789089cb71dddf437d9',limit:'Synthetic two-school Chromium and eight dashboard viewport checks, exact live preview assets and matching Rules; production 404, no physical-device or actual-school sign-off'},
 {scope:'2026-12-05 Admin and assigned Teacher private draft inventory for school 300160003',status:'READ_ONLY_AUDIT',adminRunId:47533353918,teacherRunId:47514659377,adminDrafts:0,teacherDrafts:0,configuredFirstTermScopes:51,activeSubjectDuties:57,missingOtherTermScopes:153,limit:'Metadata only, no marks read or changed; no saved live class Draft or publication review demonstrated'},
 {scope:'2026-12-05 school 300160003 Class 5 First Term exact 19-record historical catch-up',status:'LIVE_CREATE_AND_EXACT_READBACK_VERIFIED',runId:47503441071,jobId:145622398614,created:19,targetTotal:445,existingMarksUnchanged:426,settingsUnchanged:true,sourceWrites:0,officialPublicationWrites:0,limit:'445 original source marks verified at snapshot 2026-12-05T09:17:18.036Z; not a new live quota, official grades, or completeness of unrecorded marks or later V46 activity'},
 {scope:'2026-12-05 bounded V46/V47 academic reconciliation',status:'READ_ONLY_AUDIT',runId:47497447026,attendanceMatched:19,cdcMatched:600,cdcTargetOnly:3,legacySettingsMatched:79,limit:'Snapshot only; subsequent writes and missing current term configurations require separate evidence'},
 {scope:'2026-12-04 exact two legacy Viewer memberships, school 300160003',status:'LIVE_CREATE_AND_READBACK_VERIFIED',runId:47367983419,jobId:145162955963,created:2,verifiedActiveViewers:2,authWrites:0,sourceWrites:0,teacherAssignmentsWritten:0,limit:'Existing enabled Auth identities matched in owner Console; no new Auth import, sign-in or independent two-school certification'},
 {scope:'2026-12-04 exact V47 preview Hosting',status:'HTTPS_BUILD_VERIFIED',runId:47358550263,sourceCommit:'f2d7fa60ac151500f1b1b833cd9e4f18b2240a61',limit:'Preview only; production HTTPS returned 404'},
 {scope:'Historical 2026-12-01 Firestore snapshot',status:'OWNER_SCREENSHOT_VERIFIED',documents:5050,sourceCommit:'bfcbf929f7d119b847a32bbed18e89ea8e7c0617',limit:'Local emulator restore only; not current snapshot or live restore'},
 {scope:'Encrypted backup rekey',status:'OWNER_SCREENSHOT_VERIFIED',sourceCommit:'cd27bb61e48c7bbe64b8dfd1c46893fb8a8e7963',limit:'Historical snapshot reopened exactly; exposed old copies require private retirement'},
 {scope:'Auth recovery material',status:'OWNER_SCREENSHOT_VERIFIED',accounts:40,sourceCommit:'ff93e631204c563d8febe0fc770b58e1d6587d47',limit:'Import material validated, not actual Auth restoration or password sign-in'},
 {scope:'Firebase Storage Console',status:'READ_ONLY_OBSERVATION',reference:'6dac234c-e39b-42cd-aff3-79b4d1652e3d',limit:'No provisioned Firebase bucket displayed; complete GCS inventory not certified'},
 {scope:'Assigned teacher First Term settings',status:'READ_ONLY_AUDIT',runId:47109337206,configuredScopes:51,activeSubjectDuties:57,limit:'No actual teacher Save verified; other terms not configured'},
 {scope:'Manual workflow registration',status:'MERGED_AND_TESTED',pullRequest:131,limit:'Not deployment or operator approval'}
];
const report={project:'SMSS V47',branch:'smss-v47-multischool-work',productionReady:false,historicalEvidence,checks:checks.map(([name,pass,reason])=>({name,status:pass?'STATIC_CHECK_OK':'BLOCKED',reason:pass?'Static evidence only; not a runtime test':reason})),blockingCount:blocked.length};
console.log(JSON.stringify(report,null,2));
// A zero-blocker static scan cannot certify the live portal, Firestore
// publication, emulator behavior, or V46 feature parity. Fail closed until
// independently verified runtime evidence and release approval exist.
if(!report.productionReady)process.exitCode=1;
