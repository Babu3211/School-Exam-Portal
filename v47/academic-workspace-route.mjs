// Bare academic bookmarks use the same role-checked dashboard workspace.
// Explicit schoolId links retain their existing standalone compatibility contract.
const routes=new Set(['subjects.html','exams.html','marks-entry.html','mark-entry-ledger.html','mark-ledger.html','grade-ledger.html','grade-sheet.html']);
// Every page of the menu, for addresses that lead into the portal.
export const portalPages=new Set([...routes,'school-settings.html','staff.html','students.html','attendance.html','subject-manager.html','question-paper.html','primary-assessment.html','report-preview.html','school-admin.html','school-archive.html','certificate-make.html','letters.html','salary.html','accounts.html','teacher-assigned-class.html','teacher-draft-review.html','assignments.html','records.html','computer-marks.html','marks-preview.html','ledger-exceptions.html','student-import-preview.html','school-login.html','id-cards.html','online-result-publish.html','school-report.html','iemis-importer.html','iemis-mobile.html','school-bell.html']);
const moved={'student-import-preview.html':'students.html','school-login.html':null}; // earlier test pages
const classes=/^(?:ECD|LKG|UKG|[1-9]|1[012])$/;
const terms=new Set(['1st','2nd','3rd','final']);
function validHint(value){
 const [name,hash,...rest]=String(value??'').split('#');
 if(rest.length||!routes.has(name)||hash!==undefined&&!(name==='marks-entry.html'&&hash==='settingsCreateArea'))return null;
 return name+(hash?'#'+hash:'');
}
export function dashboardAcademicURL(href){
 const url=new URL(href);
 const name=url.pathname.split('/').pop();
 if(!routes.has(name)||url.searchParams.has('schoolId')||[...url.searchParams.keys()].some(k=>!['classId','term'].includes(k)))return null;
 const hint=validHint(name+url.hash);if(!hint)return null;
 const dest=new URL('./index.html',url);dest.searchParams.set('workspace',hint);
 const klass=url.searchParams.get('classId'),term=url.searchParams.get('term');
 if(classes.test(klass??''))dest.searchParams.set('classId',klass);
 if(terms.has(term))dest.searchParams.set('term',term);
 return dest.href;
}
export function portalPageURL(href){
 const url=new URL(href),name=url.pathname.split('/').pop();
 if(!portalPages.has(name))return null;
 const dest=new URL('./index.html',url),page=name in moved?moved[name]:name;
 if(!page)return dest.href;
 dest.searchParams.set('workspace',page+(page===name&&/^#[A-Za-z][\w-]{0,40}$/.test(url.hash)?url.hash:''));
 for(const [k,ok] of [['classId',v=>classes.test(v)],['term',v=>terms.has(v)]]){const v=url.searchParams.get(k);if(v&&ok(v))dest.searchParams.set(k,v)}
 return dest.href;
}
function anyHint(value){
 const [name,hash,...rest]=String(value??'').split('#');
 if(routes.has(name)&&value!=='grade-ledger.html#wall')return validHint(value);
 return rest.length||!portalPages.has(name)||hash!==undefined&&!/^[A-Za-z][\w-]{0,40}$/.test(hash)?null:name+(hash?'#'+hash:'');
}
export function readAcademicWorkspaceHint(href){
 const url=new URL(href),workspace=anyHint(url.searchParams.get('workspace'));
 if(!workspace)return null;
 const klass=url.searchParams.get('classId'),term=url.searchParams.get('term');
 return {workspace,classId:classes.test(klass??'')?klass:null,term:terms.has(term)?term:null};
}
export function redirectBareAcademicPage(){
 if(window.top!==window.self)return false;
 const target=dashboardAcademicURL(location.href);if(!target)return false;
 location.replace(target);return true;
}
