// What V46 offered its importer, for V47: a verified School Admin session and the saved marks / attendance of that school.
// The Windows app may ask as soon as the Admin is signed in; the other names exist while an importer page is open.
import {enforceSchoolIdle,touchSchoolActivity} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {assessmentAdToBs2083} from './assessment-date-2083.mjs';
import {createSavedMarksReader,IEMIS_YEAR} from './iemis-saved-marks.mjs';
import {iemisDisplaySubject} from './iemis-ledger.js';
class DateConverter{constructor(ad){this.ad=ad}toBs(){const bs=assessmentAdToBs2083(this.ad);if(!bs)throw Error('२०८३ सालभित्रको मिति राख्नुहोस्।');const [year,month,date]=bs.split('-').map(Number);return {year,month,date}}}
const put=(name,value)=>Object.defineProperty(globalThis,name,{value,configurable:true,writable:false,enumerable:false});
export async function openIemisConnect({getWorkspace,storage=globalThis.localStorage}){
 // V47 pages keep an earlier copy of the transfer rules; the importer and the apps need V46's last one.
 const {T}=await import('/iemis-importer/rules.mjs');
 const [{createPortalSession},{attendanceModule}]=await Promise.all([import('/mobile-iemis-connector/portal-session.mjs'),import('/iemis-direct-attendance.js')]);
 const use=()=>{if(globalThis.SmssIemisTransfer!==T)globalThis.SmssIemisTransfer=T;globalThis.DateConverter??=DateConverter};use();
 const admin=()=>{const w=getWorkspace();return w?.actor?.role==='school_admin'&&w.actor.active===true&&w.auth?.currentUser?.uid===w.actor.uid?w:null};
 const authorized=()=>!!admin(),user=()=>admin()?.auth.currentUser??null;
 const workspace=()=>getWorkspace()??{auth:null};
 const readSchool=async()=>{
  const w=admin();if(!w||!await enforceSchoolIdle(w.auth,w.authSdk))throw Error('Login समाप्त भयो। फेरि Login गर्नुहोस्।');
  const m=await verifySchoolSession({schoolId:w.schoolId,uid:w.actor.uid,readDocument:async path=>{const s=await w.api.getDocFromServer(w.api.doc(w.db,...path.split('/')));return s.exists()?s.data():null}});
  if(m.role!=='school_admin')throw Error('सक्रिय Admin Login आवश्यक छ।');
  touchSchoolActivity(); // working in the importer counts as using the portal
  return {iemisCode:w.schoolId,academicYear:IEMIS_YEAR};
 };
 const sessions=['mobile','desktop'].map(kind=>createPortalSession({selectedYear:kind==='desktop',origin:location.origin,authorized,user,readSchool}));
 const marks=createSavedMarksReader({getWorkspace:workspace,T});
 const attendance=selectedYear=>attendanceModule({version:'v47',getWorkspace:workspace,T,verifySchoolSession,enforceSchoolIdle,storage,selectedYear,activeStudent:isActiveEnrolledStudent,convertToBs:d=>new DateConverter(d).toBs()});
 const reader=selectedYear=>{const days=attendance(selectedYear);return async request=>{
  use();
  if(request?.mode!=='attendance')return marks(request);
  if(T.clean(request.context?.year)!==IEMIS_YEAR)throw Error('SMSS V47 मा शैक्षिक वर्ष '+IEMIS_YEAR+' को हाजिरी मात्र छ।');
  return days(request);
 }};
 const read=reader(false),readYear=reader(true),session=async()=>{use();return sessions[0].session()},sessionYear=async()=>{use();return sessions[1].session()};
 const readSubjects=async className=>{
  const before=await session(),w=admin(),{api,db}=w;
  const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',w.schoolId,'subjects'),api.where('class','==',className),api.limit(101))),after=await session();
  if(before.id!==after.id||before.schoolCode!==after.schoolCode)throw Error('विद्यालय वा class catalog परिवर्तन भयो।');
  return [...new Set(snap.docs.map(d=>d.data()).filter(r=>r.active===true&&typeof r.name==='string').map(r=>iemisDisplaySubject(r.name,{codes:false})))].sort();
 };
 return Object.freeze({T,authorized,user,session,sessionYear,read,readYear,readSubjects,clear:()=>sessions.forEach(s=>s.clear())});
}
// One shared copy, opened on first use.
let opened=null,source=()=>null;
export const connectedIemis=()=>opened??=openIemisConnect({getWorkspace:()=>source()}).catch(e=>{opened=null;throw e});
export function installIemisConnect(getWorkspace){
 source=getWorkspace;
 put('__SMSS_IEMIS_DESKTOP_SESSION_V2__',async()=>(await connectedIemis()).sessionYear());
 put('__SMSS_IEMIS_DESKTOP_READ_V2__',async request=>(await connectedIemis()).readYear(request));
}
// The names V46's mobile app and browser extension ask for, while an importer page is open.
export function publishPageReaders(core){
 const names={__SMSS_IEMIS_MOBILE_SESSION_V1__:core.session,__SMSS_IEMIS_READ_SAVED_V1__:core.read};
 for(const [name,value] of Object.entries(names))put(name,value);
 return ()=>{for(const [name,value] of Object.entries(names))if(globalThis[name]===value)delete globalThis[name]};
}
