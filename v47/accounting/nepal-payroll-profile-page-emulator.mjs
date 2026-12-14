// Local emulator only. Profile proposals are private until approved.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {APPOINTMENT_TYPES,TEACHER_SCALE_2083,PAYROLL_COMPONENTS,monthIndex} from './nepal-payroll-2083.mjs';
import {resolveStaffAppointment} from '../staff-appointment-types.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const fail=()=>{throw Error('तलब सेटिङ हेर्ने अनुमति मिलेन।');};
export async function readSalaryProfilePage({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['schoolId','fiscalYear','view','pageSize','cursor','month'].includes(k)))fail();
 const {schoolId,fiscalYear,view,pageSize=25,cursor=null,month}=request,p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!['own','submitted','approved','monthly'].includes(view)||!Number.isInteger(pageSize)||pageSize<1||pageSize>50)fail();
 if(view==='monthly'){monthIndex(month);}else if(month!==undefined)fail();
 if(cursor!==null&&(!cursor||Object.keys(cursor).sort().join(',')!=='after,fiscalYear,revision,schoolId,uid,view'||!id(cursor.after)||!Number.isSafeInteger(cursor.revision)||cursor.schoolId!==schoolId||cursor.fiscalYear!==fiscalYear||cursor.uid!==user.uid||cursor.view!==view||view==='monthly'))fail();
 const root=p.year+'/auxiliary/payroll';
 return db.runTransaction(async tx=>{
  const [s,g,y,c]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year),db.doc(root));
  const school=s.data(),grant=g.data(),year=y.data(),config=c.data(),revision=config?.revision??0;
  if(school?.id!==schoolId||school.active!==true||grant?.uid!==user.uid||grant.schoolId!==schoolId||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role)||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||!['open','closed'].includes(year.status)||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||config?.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!Array.isArray(config.staff)||config.staff.length>200||!Array.isArray(config.profiles)||config.profiles.length>500||!Number.isSafeInteger(revision)||revision<0)fail();
  if(view==='own'&&grant.role!=='accountant'||view==='submitted'&&grant.role!=='approver'||view==='monthly'&&grant.role!=='accountant'||cursor&&cursor.revision!==revision)fail();
  const staff=config.staff.filter(x=>x.schoolId===schoolId&&x.active===true&&id(x.id)).map(({id,name,appointment,appointmentType})=>({id,name,...(resolveStaffAppointment(appointment??appointmentType)?{appointment:resolveStaffAppointment(appointment??appointmentType)}:{})}));
  const base={format:'smss-payroll-profile-page-v1',schoolId,fiscalYear,view,role:grant.role,yearStatus:year.status,revision,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
  if(view==='monthly'){
   const i=monthIndex(month),profiles=config.profiles.filter(x=>x.schoolId===schoolId&&x.fiscalYear===fiscalYear&&x.active===true&&staff.some(s=>s.id===x.staffId)&&monthIndex(x.fromMonth)<=i&&monthIndex(x.toMonth)>=i);
   if(new Set(profiles.map(p=>p.staffId)).size!==profiles.length)fail();
   return {...base,month,components:PAYROLL_COMPONENTS,rows:profiles.map(({id,version,staffId,appointment})=>({id,version,staffId,appointment,name:staff.find(s=>s.id===staffId).name})),nextCursor:null};
  }
  const col=root+'/profile_reviews';let q=db.collection(col).where(view==='own'?'createdBy':'status','==',view==='own'?user.uid:view).orderBy('__name__');
  if(cursor)q=q.startAfter(db.doc(col+'/'+cursor.after));
  const snap=await tx.get(q.limit(pageSize+1)),selected=snap.docs.slice(0,pageSize);
  const rows=selected.map(d=>{const r=d.data();if(r.id!==d.id||r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||r.profile?.id!==r.id||r.profile.schoolId!==schoolId||r.profile.fiscalYear!==fiscalYear||r.postingAuthorized!==false||r.previewOnly!==true||!Number.isSafeInteger(r.revision)||r.revision<1||!['draft','returned','submitted','approved'].includes(r.status)||(view==='own'?r.createdBy!==user.uid:r.status!==view))fail();return {id:r.id,revision:r.revision,status:r.status,profile:r.profile,staffName:staff.find(s=>s.id===r.profile.staffId)?.name??r.profile.staffId,own:r.createdBy===user.uid,reason:r.reason};});
  return {...base,rows,nextCursor:snap.size>pageSize?{schoolId,fiscalYear,uid:user.uid,view,revision,after:selected.at(-1).id}:null,...(grant.role==='accountant'?{staff,appointments:APPOINTMENT_TYPES,scales:TEACHER_SCALE_2083,components:PAYROLL_COMPONENTS}:{})};
 },{readOnly:true});
}
