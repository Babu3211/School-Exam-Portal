import {readDepartedTeacherStudentWork} from './departed-teacher-work-reader.mjs';
// Read-only endpoint; disabled by default. No data edits or publication.
export function createV47NodeDepartedWorkHandler({auth,firestore,departedWorkEnabled=false}){
 let running=false;const starts=[];
 return async(req,res)=>{
  const respond=(status,body)=>{if(res.destroyed)return;res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(body))};
  if(req.url==='/api/v47/teachers/departed-work/status'){
   if(req.method!=='GET'){res.setHeader('Allow','GET');return respond(405,{error:'Method not allowed'})}
   return respond(200,{format:'smss-v47-departed-work-status-v1',enabled:departedWorkEnabled===true});
  }
  if(req.url!=='/api/v47/teachers/departed-work')return respond(404,{error:'Not found'});
  if(req.method!=='POST'){res.setHeader('Allow','POST');return respond(405,{error:'Method not allowed'})}
  if(departedWorkEnabled!==true)return respond(503,{error:'Historical evidence reader disabled'});
  const match=/^Bearer ([^\s]+)$/.exec(String(req.headers?.authorization??''));
  if(!match)return respond(401,{error:'Authentication required'});
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type']??'')))return respond(415,{error:'JSON required'});
  let size=0,scope;const chunks=[];
  try{for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>4096)return respond(413,{error:'Request too large'});chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk))}scope=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!scope||typeof scope!=='object'||Array.isArray(scope))throw Error('Invalid scope')}
  catch{return respond(400,{error:'Invalid request'})}
  const now=Date.now();while(starts.length&&now-starts[0]>=60000)starts.shift();
  if(running||starts.length>=12){res.setHeader('Retry-After','60');return respond(429,{error:'Read limit'})}
  starts.push(now);running=true;
  try{const result=await readDepartedTeacherStudentWork({auth,firestore,idToken:match[1],scope,assertCurrent:()=>{if(req.aborted||res.destroyed)throw Error('Cancelled')}});return respond(200,{result})}
  catch{return respond(403,{error:'Historical evidence unavailable or access denied'})}
  finally{running=false}
 };
}
