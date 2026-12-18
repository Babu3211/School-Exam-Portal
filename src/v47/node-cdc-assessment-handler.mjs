/**
 * V47 trusted CDC assessment writer.
 * Writes the V46 CDC record shapes only inside the selected school tenant.
 * Disabled by default at the API router; requires explicit runtime opt-in.
 */
import {loadVerifiedSchoolSession} from "./verified-school-session.mjs";
import {createV47SchoolWriteFreezeFirestore} from "./school-write-freeze-guard.mjs";
import {assignmentKey} from "../../v47/teacher-assignment.mjs";
import {assertSchoolId} from "./tenant-domain.mjs";

const ID=/^[A-Za-z0-9_-]{1,128}$/;
const CLASS=/^(ECD|LKG|UKG|[1-9]|1[0-2])$/;
const DATE=/^2083-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[0-2])$/;
const text=(v,max)=>typeof v==="string"&&v.length<=max;
const classOf=value=>String(value??"").trim().replace(/[०-९]/g,d=>String("०१२३४५६७८९".indexOf(d))).replace(/^(?:class|कक्षा)\s*/i,"");
export function validateV46CdcRecord(body,uid,student,subject){
 if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).some(k=>!["schoolId","requestId","record"].includes(k)))throw Error("Invalid request");
 assertSchoolId(body.schoolId);
 if(!ID.test(body.requestId||""))throw Error("Invalid request ID");
 const r=body.record;
 const allowed=["kind","studentId","classId","subjectId","academicYear","period","unit","unitEn","outcomeId","stage","date","topic","topicAlt","level","method","evidence","feedback","indicators","usedTools"];
 if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!allowed.includes(k)))throw Error("Invalid CDC record");
 for(const k of ["studentId","subjectId"])if(!ID.test(r[k]||""))throw Error("Invalid document ID");
 if(!student||!subject||!CLASS.test(r.classId||"")||
    classOf(student.class??student.className)!==r.classId||String(subject.class)!==r.classId||
    String(r.academicYear)!=="2083"||r.period!=="Annual"||!DATE.test(r.date||"")||
    !text(r.unit,240)||!text(r.unitEn||"",240)||!["regular","support"].includes(r.stage))throw Error("Invalid CDC scope or date");
 const common={studentId:r.studentId,className:String(student.className??student.class),subject:String(subject.name),section:String(student.section??""),academicYear:"2083",period:"Annual",unit:r.unit,unitEn:r.unitEn||"",date:r.date,stage:r.stage,createdBy:uid};
 if(r.kind==="observation"){
  if(!text(r.topic,500)||!text(r.topicAlt||"",500)||!Number.isInteger(r.level)||r.level<1||r.level>4||
     !text(r.method||"",200)||!text(r.evidence||"",1000)||!text(r.feedback||"",2000))throw Error("Invalid observation");
  return {...common,topic:r.topic,topicAlt:r.topicAlt||"",level:r.level,method:r.method||"",evidence:r.evidence||"",feedback:r.feedback||""};
 }
 if(r.kind==="indicator"){
  if(!ID.test(r.outcomeId||"")||!Array.isArray(r.indicators)||r.indicators.length!==4||r.indicators.some(v=>typeof v!=="boolean")||
    (r.usedTools!==undefined&&(!Array.isArray(r.usedTools)||r.usedTools.length!==4||r.usedTools.some(v=>!text(v,200)))))throw Error("Invalid indicator record");
  return {...common,outcomeId:r.outcomeId,indicators:[...r.indicators],...(r.usedTools===undefined?{}:{usedTools:[...r.usedTools]})};
 }
 throw Error("Unsupported CDC record kind");
}
export function createV47NodeCdcAssessmentHandler({auth,firestore,enabled=false}){
 if(typeof auth?.verifyIdToken!=="function"||typeof firestore?.runTransaction!=="function"||typeof firestore?.doc!=="function")throw new TypeError("Firebase Admin SDK required");
 return async function handle(req,res){
  const respond=(status,body)=>{if(res.writableEnded)return;res.statusCode=status;res.setHeader("Content-Type","application/json; charset=utf-8");res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");res.end(JSON.stringify(body));};
  if(req.url!=="/api/v47/assessment/cdc/save")return respond(404,{error:"Not found"});
  if(req.method!=="POST")return respond(405,{error:"Method not allowed"});
  if(!enabled)return respond(503,{error:"CDC trusted writes are disabled"});
  const token=/^Bearer ([^\s]+)$/.exec(String(req.headers?.authorization||""));
  if(!token)return respond(401,{error:"Authentication required"});
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.["content-type"]||"")))return respond(415,{error:"JSON required"});
  const chunks=[];let size=0;
  try{
   for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>16384)return respond(413,{error:"Request too large"});chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));}
   const body=JSON.parse(Buffer.concat(chunks).toString("utf8"));
   const session=await loadVerifiedSchoolSession({idToken:token[1],schoolId:body?.schoolId,auth,firestore});
   if(!session.roles.includes("school_admin")&&!session.roles.includes("teacher"))return respond(403,{error:"Assessment role required"});
   const requested=body?.record;
   if(!requested||typeof requested!=="object"||!["observation","indicator"].includes(requested.kind)||!ID.test(requested.studentId||"")||!ID.test(requested.subjectId||"")||!CLASS.test(requested.classId||""))throw Error("Invalid CDC record identity");
   const db=createV47SchoolWriteFreezeFirestore(firestore,session.schoolId);
   const schoolRef=db.doc(`schools/${session.schoolId}`);
   const memberRef=db.doc(`schools/${session.schoolId}/members/${session.uid}`);
   const studentRef=db.doc(`schools/${session.schoolId}/students/${requested.studentId}`);
   const subjectRef=db.doc(`schools/${session.schoolId}/subjects/${requested.subjectId}`);
   const assignmentRef=db.doc(`schools/${session.schoolId}/teacher_assignments/${assignmentKey({schoolId:session.schoolId,uid:session.uid,classId:requested.classId,subjectId:requested.subjectId})}`);
   const targetRef=db.doc(`schools/${session.schoolId}/${requested.kind==="observation"?"cdc_observations":"cdc_serofero_indicators"}/${body.requestId}`);
   const result=await db.runTransaction(async tx=>{
    const refs=[schoolRef,memberRef,studentRef,subjectRef,...(session.roles.includes("school_admin")?[]:[assignmentRef]),targetRef];
    const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
    const [school,member,student,subject]=snaps;
    const record=validateV46CdcRecord(body,session.uid,student.data(),subject.data());
    if(!school.exists||school.data()?.active!==true||school.data()?.id!==session.schoolId)throw Error("School unavailable");
    if(!member.exists||member.data()?.active!==true||member.data()?.schoolId!==session.schoolId)throw Error("Membership inactive");
    const m=member.data();
    if(session.roles.includes("school_admin")?m.role!=="school_admin":m.role!=="teacher")throw Error("Role changed");
    if(!student.exists||student.data()?.active===false||classOf(student.data()?.class??student.data()?.className)!==requested.classId)throw Error("Student scope mismatch");
    if(!subject.exists||subject.data()?.active!==true||subject.data()?.schoolId!==session.schoolId||String(subject.data()?.class)!==requested.classId||typeof subject.data()?.name!=="string"||!subject.data().name.trim())throw Error("Subject scope mismatch");
    if(!session.roles.includes("school_admin")){
     const assignment=snaps[4];
     if(!assignment.exists||assignment.data()?.active!==true||assignment.data()?.uid!==session.uid||assignment.data()?.schoolId!==session.schoolId||assignment.data()?.classId!==requested.classId||assignment.data()?.subjectId!==requested.subjectId)throw Error("Teacher subject assignment required");
    }
    const existing=snaps[snaps.length-1];
    const value={...record,schoolId:session.schoolId,createdAt:new Date()};
    if(existing.exists){
     const old=existing.data();
     if(old?.schoolId!==session.schoolId||old?.createdBy!==session.uid||Object.entries(record).some(([k,v])=>JSON.stringify(old[k])!==JSON.stringify(v)))throw Error("Request ID already used");
     return {status:"already_saved",kind:record.kind};
    }
    tx.create(targetRef,value);
    return {status:"saved",kind:record.kind};
   });
   return respond(200,{status:result.status,recordKind:result.kind});
  }catch(error){return respond(403,{error:error instanceof SyntaxError?"Invalid JSON":"Access denied or invalid CDC assessment"});}
 };
}
