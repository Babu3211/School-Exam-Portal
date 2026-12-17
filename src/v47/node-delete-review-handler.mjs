// Read-only local/staging review. No destructive route or write capability.
import {previewPermanentDelete} from './delete-review-service.mjs';
export function createV47NodeDeleteReviewHandler({auth,firestore,deleteReviewEnabled=false,deleteExecutionEnabled=false}){
 let running=false;const starts=[];
 return async function handle(req,res){
  const respond=(status,body)=>{
   res.statusCode=status;
   res.setHeader('Content-Type','application/json; charset=utf-8');
   res.setHeader('Cache-Control','no-store');
   res.setHeader('X-Content-Type-Options','nosniff');
   res.end(JSON.stringify(body));
  };
  if(req.url!=='/api/v47/delete/review')return respond(404,{error:'Not found'});
  if(req.method!=='POST'){res.setHeader('Allow','POST');return respond(405,{error:'Method not allowed'});}
  if(deleteReviewEnabled!==true)return respond(503,{error:'Delete review disabled'});
  const match=/^Bearer ([^\s]+)$/.exec(String(req.headers?.authorization??''));
  if(!match)return respond(401,{error:'Authentication required'});
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type']??'')))return respond(415,{error:'JSON required'});
  const chunks=[];let size=0,body;
  try{
   for await(const chunk of req){
    size+=Buffer.byteLength(chunk);
    if(size>4096)return respond(413,{error:'Request too large'});
    chunks.push(Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk));
   }
   body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='kind,schoolId,targetId')throw Error('Invalid fields');
  }catch{return respond(400,{error:'Invalid review request'});}
  const now=Date.now();while(starts.length&&now-starts[0]>=60000)starts.shift();
  if(running||starts.length>=3){res.setHeader('Retry-After','60');return respond(429,{error:'Review rate limit; try again later'});}
  starts.push(now);running=true;
  const assertCurrent=()=>{if(req.aborted||res.destroyed)throw Error('Review request cancelled')};
  try{
   const result=await previewPermanentDelete({auth,firestore,idToken:match[1],schoolId:body.schoolId,kind:body.kind,targetId:body.targetId,assertCurrent,deleteExecutionEnabled});
   return respond(200,{result});
  }catch{if(!res.destroyed)return respond(403,{error:'Review unavailable or access denied'});}finally{running=false;}
 };
}
