// Read-only: find V47 accounts/staff/members matching a name. Prints only matches.
import {execFileSync} from 'node:child_process';
const P='smss-exam-portal-v47',SID='300160003',q=new RegExp(process.argv[2]||'keshav','i');
const tok=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
const get=async u=>{const r=await fetch(u,{headers:{Authorization:'Bearer '+tok,'x-goog-user-project':P}});if(r.status!==200)throw Error('HTTP '+r.status);return r.json()};
const users=(await get(`https://identitytoolkit.googleapis.com/v1/projects/${P}/accounts:batchGet?maxResults=1000`)).users??[];
const base=`https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents/schools/${SID}`;
const list=async c=>(await get(`${base}/${c}?pageSize=300`)).documents??[];
const members=new Map((await list('members')).map(d=>[d.name.split('/').pop(),d.fields]));
for(const u of users)if(q.test(u.email??'')||q.test(u.displayName??''))console.log('AUTH',u.localId,u.email,u.displayName??'',u.disabled?'DISABLED':'enabled','member:',members.get(u.localId)?.role?.stringValue??'none',members.get(u.localId)?.active?.booleanValue??'');
for(const d of await list('staff')){const f=d.fields,t=JSON.stringify(f);if(q.test(t))console.log('STAFF',d.name.split('/').pop(),f.name?.stringValue??'',f.nameEnglish?.stringValue??'',f.email?.stringValue??f.emailId?.stringValue??'',f.position?.stringValue??'')}
console.log('V47 accounts:',users.length,'members:',members.size);
