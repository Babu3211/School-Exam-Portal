// Bare academic bookmarks use the same role-checked dashboard workspace.
// Explicit schoolId links retain their existing standalone compatibility contract.
const routes=new Set(['subjects.html','exams.html','marks-entry.html','mark-entry-ledger.html','mark-ledger.html','grade-ledger.html','grade-sheet.html']);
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
export function readAcademicWorkspaceHint(href){
 const url=new URL(href),workspace=validHint(url.searchParams.get('workspace'));
 if(!workspace)return null;
 const klass=url.searchParams.get('classId'),term=url.searchParams.get('term');
 return {workspace,classId:classes.test(klass??'')?klass:null,term:terms.has(term)?term:null};
}
export function redirectBareAcademicPage(){
 if(window.top!==window.self)return false;
 const target=dashboardAcademicURL(location.href);if(!target)return false;
 location.replace(target);return true;
}
