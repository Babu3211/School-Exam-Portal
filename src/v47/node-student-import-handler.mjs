import {createV47SchoolWriteFreezeFirestore} from './school-write-freeze-guard.mjs';
import {reviewOrImportStudents} from '../../v47/server-atomic-student-import.mjs';
export function createV47NodeStudentImportHandler({auth,firestore,studentImportEnabled=false}){
 return async(req,res)=>{
  const send=(status,body)=>{if(res.writableEnded)return;res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(body))};
  if(req.url!=='/api/v47/students/import')return send(404,{error:'Not found'});
  if(req.method!=='POST')return send(405,{error:'Method not allowed'});
  if(studentImportEnabled!==true)return send(503,{error:'Student import disabled pending trusted runtime approval'});
  const token=/^Bearer ([^\s]+)$/.exec(String(req.headers?.authorization??''))?.[1];
  if(!token)return send(401,{error:'Authentication required'});
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type']??'')))return send(415,{error:'JSON required'});
  try{
   const decoded=await auth.verifyIdToken(token,true);
   if(typeof decoded?.uid!=='string'||decoded.firebase?.sign_in_provider==='anonymous')throw Error('Verified login required');
   const chunks=[];let size=0;
   for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>512000)return send(413,{error:'Import request too large'});chunks.push(Buffer.from(chunk))}
   let body;try{body=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{return send(400,{error:'Invalid JSON'})}
   if(!body||Object.keys(body).sort().join(',')!=='cells,reviewDigest,schoolId'||!Array.isArray(body.cells)||body.cells.length>101||body.cells.some(row=>!Array.isArray(row)||row.some(v=>v!==null&&!['string','number'].includes(typeof v))))return send(400,{error:'Invalid student import request'});
   const guardedFirestore=createV47SchoolWriteFreezeFirestore(firestore,body.schoolId);
   return send(200,{result:await reviewOrImportStudents({firestore:guardedFirestore,...body,actorUid:decoded.uid})});
  }catch{return send(403,{error:'Import denied or roster changed. Review again before retrying.'})}
 };
}
