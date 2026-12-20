// READ-ONLY inventory. Prints collection names and document COUNTS only.
// Never prints names, emails, IDs, marks or any field value (public CI logs).
import {createRequire} from 'node:module';
const require=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const admin=require('firebase-admin');
const {getFirestore}=require('firebase-admin/firestore');
const {getAuth}=require('firebase-admin/auth');
function app(name,raw){
 if(!raw)throw Error(name+' credential missing');
 const cred=JSON.parse(raw);
 return admin.initializeApp({credential:admin.credential.cert(cred),projectId:cred.project_id},name);
}
const count=async ref=>(await ref.count().get()).data().count;
async function collections(db,ref,depth,label,out,budget){
 const cols=ref?await ref.listCollections():await db.listCollections();
 for(const c of cols){
  const n=await count(c);out.push([label+c.id,n]);
  if(depth>0&&n>0&&budget.docs>0){
   // Sub-collections of at most 25 parent docs per collection (bounded reads).
   const docs=await c.listDocuments();
   let i=0;
   for(const d of docs){ if(i++>=25||budget.docs--<=0)break; const subs=await d.listCollections(); for(const s of subs){out.push([label+c.id+'/{doc'+i+'}/'+s.id,await count(s)]);} }
  }
 }
}
async function inventory(tag,a){
 const db=getFirestore(a),out=[],budget={docs:60};
 await collections(db,null,1,'',out,budget);
 let users=0,token;do{const r=await getAuth(a).listUsers(1000,token);users+=r.users.length;token=r.pageToken}while(token);
 console.log('\n=== '+tag+' ('+a.options.projectId+') ===');
 console.log('Auth users: '+users);
 if(!out.length)console.log('(no Firestore collections)');
 for(const [k,v] of out)console.log(String(v).padStart(7)+'  '+k);
}
const src=app('v46',process.env.SOURCE_KEY),dst=app('v47',process.env.TARGET_KEY);
await inventory('V46 SOURCE',src);
await inventory('V47 TARGET',dst);
console.log('\nREAD-ONLY: no write, delete or update call exists in this script.');
