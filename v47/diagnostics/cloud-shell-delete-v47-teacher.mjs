// PERMANENT: remove a teacher from V47 school 300160003 by email.
// Deletes their teacher_assignments, their membership, then their V47 login account.
// Keeps staff records, marks and everything else. Refuses School Admin / Super Admin.
// Usage: node ... <email> [<email> ...] [--apply]
import {execFileSync} from 'node:child_process';
const P='smss-exam-portal-v47',SID='300160003';
const args=process.argv.slice(2),apply=args.includes('--apply'),emails=args.filter(a=>a!=='--apply').map(e=>e.toLowerCase());
if(!emails.length)throw Error('Give at least one email');
const tok=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
const H={Authorization:'Bearer '+tok,'x-goog-user-project':P,'Content-Type':'application/json'};
const root=`projects/${P}/databases/(default)/documents`,base=`${root}/schools/${SID}`,FS='https://firestore.googleapis.com/v1/',IT='https://identitytoolkit.googleapis.com/v1/projects/'+P;
const call=async(url,body)=>{const r=await fetch(url,{method:body?'POST':'GET',headers:H,body:body&&JSON.stringify(body),signal:AbortSignal.timeout(120e3)});if(r.status!==200)throw Error('HTTP '+r.status);return r.json()};
const users=(await call(IT+'/accounts:batchGet?maxResults=1000')).users??[];
const supers=new Set(((await call(FS+root+'/v47_super_admins?pageSize=100')).documents??[]).map(d=>d.name.split('/').pop()));
const assignments=(await call(FS+base+'/teacher_assignments?pageSize=300')).documents??[];
for(const email of emails){
 const u=users.filter(x=>String(x.email).toLowerCase()===email);
 if(u.length!==1)throw Error('Account not found exactly once: '+email);
 const uid=u[0].localId;
 if(supers.has(uid))throw Error('Refused: Super Admin '+email);
 let member=null;try{member=await call(FS+base+'/members/'+uid)}catch(e){if(!String(e.message).includes('404'))throw e}
 const role=member?.fields?.role?.stringValue;
 if(role==='school_admin')throw Error('Refused: School Admin '+email);
 const mine=assignments.filter(d=>d.fields?.uid?.stringValue===uid);
 console.log(email+': role '+(role??'none')+', assignments '+mine.length+', login account yes');
 if(!apply)continue;
 const writes=[...mine.map(d=>({delete:d.name,currentDocument:{exists:true}})),...(member?[{delete:member.name,currentDocument:{updateTime:member.updateTime}}]:[])];
 if(writes.length){const r=await call(FS+root+':commit',{writes});if((r.writeResults??[]).length!==writes.length)throw Error('Incomplete delete')}
 await call(IT+'/accounts:delete',{localId:uid});
 const left=(await call(FS+root+':batchGet',{documents:[base+'/members/'+uid,...mine.map(d=>d.name)]})).filter(x=>x.found).length;
 const still=((await call(IT+'/accounts:lookup',{localId:[uid]})).users??[]).length;
 if(left||still)throw Error('Verify failed for '+email);
 console.log('DELETED (verified): '+email);
}
if(!apply)console.log('PREVIEW ONLY. Add --apply to delete permanently.');
