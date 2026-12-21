// Change ONE existing V47 membership role (teacher <-> viewer) for school 300160003.
// Usage: node ... <uid> <from-role> <to-role>
// Precondition-checked single-field update; teacher_assignments are kept untouched
// so the change can be reversed later with the same command.
import {execFileSync} from 'node:child_process';
const P='smss-exam-portal-v47',SID='300160003',[uid,from,to]=process.argv.slice(2);
const roles=['teacher','viewer'];
if(!/^[A-Za-z0-9_-]{6,128}$/.test(uid??'')||!roles.includes(from)||!roles.includes(to)||from===to)throw Error('Usage: <uid> teacher|viewer teacher|viewer');
const tok=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
const H={Authorization:'Bearer '+tok,'x-goog-user-project':P,'Content-Type':'application/json'};
const root=`projects/${P}/databases/(default)/documents`,name=`${root}/schools/${SID}/members/${uid}`,api='https://firestore.googleapis.com/v1/';
const read=async()=>{const r=await fetch(api+name,{headers:H});if(r.status!==200)throw Error('Member read HTTP '+r.status);return r.json()};
const m=await read(),f=m.fields??{};
const want={uid,schoolId:SID,role:from,active:true};
const now={uid:f.uid?.stringValue,schoolId:f.schoolId?.stringValue,role:f.role?.stringValue,active:f.active?.booleanValue};
if(Object.keys(f).sort().join()!=='active,role,schoolId,uid'||JSON.stringify(now)!==JSON.stringify(want))throw Error('Membership is not exactly an active '+from+'; no change');
const r=await fetch(api+root+':commit',{method:'POST',headers:H,body:JSON.stringify({writes:[{update:{name,fields:{role:{stringValue:to}}},updateMask:{fieldPaths:['role']},currentDocument:{updateTime:m.updateTime}}]})});
if(r.status!==200)throw Error('Update HTTP '+r.status);
const after=(await read()).fields;
if(after.role?.stringValue!==to||after.active?.booleanValue!==true||after.uid?.stringValue!==uid||after.schoolId?.stringValue!==SID)throw Error('Verify failed');
console.log('ROLE CHANGED: '+from+' -> '+to+' (verified). Teacher assignments kept unchanged.');
