// Admin's ordinary V47 salary/account books only; read-only. No access to
// accounting_payroll_years, finance approvals, server-side maker/approver data.
import {createPublicKey,sign,verify} from 'node:crypto';
import {createBackend} from './backend.mjs';
import {decode,fail} from './values.mjs';
import {privateDevicePath} from './offline-device-server.mjs';
import {checkedFinanceRequest,checkedFinanceSnapshot,salaryProjection,FINANCE_SNAPSHOT} from './offline-finance-contract.mjs';
import {CLOCK_SKEW_MS,MAX_SNAPSHOT_BYTES,asHex,fromHex,textBytes,same,idOK} from './offline-device-contract.mjs';
import {cleanBook,fiscalYearKey} from '../v47/salary-book-store.mjs';
import {salaryGaps,activePaid} from '../v47/salary-extras.mjs';
import {cleanAccountBook,monthKey} from '../v47/accounts-store.mjs';
const deny=()=>fail('permission-denied','Active private School Admin device required');
const stale=()=>fail('failed-precondition','Verified saved finance book required; review online');
const P256=Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200','hex');
const opts=key=>({key,dsaEncoding:'ieee-p1363'});
const versionOK=d=>d&&Number.isSafeInteger(d.version)&&d.version>0;
const idsOK=(arr,max)=>Array.isArray(arr)&&arr.length<=max&&arr.every(t=>idOK(t?.id)&&t.id.length<=40)&&new Set(arr.map(t=>t.id)).size===arr.length;
export function createExperimentalOfflineFinance({storage,rules,signingKey,allowSchool,now=Date.now}={}){
 if(!storage?.transaction||typeof rules!=='string'||signingKey?.type!=='private'||signingKey.asymmetricKeyType!=='ec'||signingKey.asymmetricKeyDetails?.namedCurve!=='prime256v1'||typeof allowSchool!=='function')throw Error('Explicit isolated finance configuration required');
 async function snapshot(user,request){
  let body;try{body=checkedFinanceRequest(request);}catch{throw fail('invalid-argument','Invalid finance preparation request');}
  const {scope,selection,deviceId,publicKey,serial}=body;
  if(user?.auth?.uid!==scope.uid||user.unrestricted===true||allowSchool(scope.schoolId)!==true)throw deny();
  if(Math.abs(now()-body.issuedAt)>CLOCK_SKEW_MS)throw stale();
  let valid=false;try{const key=createPublicKey({key:Buffer.concat([P256,Buffer.from(fromHex(publicKey,65))]),type:'spki',format:'der'});valid=verify('sha256',textBytes(body),opts(key),fromHex(request.proof,64));}catch{}
  if(!valid)throw deny();
  return storage.transaction(true,async tx=>{
   const root='schools/'+scope.schoolId,memberPath=root+'/members/'+scope.uid,devicePath=privateDevicePath(scope);
   const device=(await tx.read([devicePath])).get(devicePath)?.data;
   if(!device?.active||!same(device.scope,scope)||device.deviceId!==deviceId||device.publicKey!==publicKey||device.serial!==serial||device.role!=='school_admin'||!Number.isSafeInteger(device.expiresAt)||now()>=device.expiresAt)throw deny();
   const backend=createBackend({rules,storage:{transaction:(_ro,work)=>work({read:p=>tx.read(p),list:(p,q)=>tx.list(p,q),write:async m=>{if(m.size)throw deny();}})},now});
   const get=async p=>{const [r]=await backend.get(user,[p]);return [r.data===undefined?null:decode(r.data),r.version];};
   const [[school],[member,memberVersion]]=await Promise.all([get(root),get(memberPath)]);
   if(school?.id!==scope.schoolId||school.active!==true||member?.schoolId!==scope.schoolId||member.uid!==scope.uid||member.active!==true||member.role!=='school_admin'||memberVersion!==device.memberVersion)throw deny();
   const path=root+'/'+(selection.kind==='salary'?'salary_books':'account_books')+'/'+selection.fy,[saved,recordVersion]=await get(path);
   if(!versionOK(saved)||saved.schoolId!==scope.schoolId||saved.fiscalYear!==selection.fy||!saved.book)throw stale();
   let data;
   if(selection.kind==='salary'){
    if(!idsOK(saved.book.staff,200)||!saved.book.staff.length||!Array.isArray(saved.book.settings?.paid??[])||(saved.book.settings?.paid??[]).length>60)throw stale();
    let book;try{book=cleanBook(saved.book);if(fiscalYearKey(book.settings.fiscalYear)!==selection.fy)throw stale();}catch{throw stale();}
    const s=book.settings,gaps=salaryGaps(book);
    data={version:saved.version,recordVersion,settings:{fromMonth:s.fromMonth,toMonth:s.toMonth,festivalOption:s.festivalOption,dressAmount:s.dressAmount,paid:activePaid(book).map(p=>({status:p.status,date:p.date,fromMonth:p.fromMonth,toMonth:p.toMonth,festivalOption:p.festivalOption}))},staff:book.staff.map(salaryProjection),warnings:[...gaps.rows.map(r=>({id:r.id,missing:r.missing})),...(gaps.school.length?[{id:'',missing:gaps.school}]:[])]};
   }else{
    const raw=saved.book;
    if(!idsOK(raw.banks,10)||!raw.banks.length||!idsOK(raw.heads?.income,150)||!idsOK(raw.heads?.expense,150)||!Array.isArray(raw.closedMonths)||raw.closedMonths.some(m=>!Number.isInteger(m)||m<1||m>12))throw stale();
    let b;try{b=cleanAccountBook(raw);}catch{throw stale();}
    const [m,mv]=await get(path+'/months/'+monthKey(selection.month));
    if(m&&(!versionOK(m)||m.schoolId!==scope.schoolId||m.fiscalYear!==selection.fy||m.month!==selection.month||!Array.isArray(m.vouchers)||m.vouchers.length>600))throw stale();
    const head=(h,expense)=>({id:h.id,code:h.code,name:h.name,...(expense?{kind:h.kind}:{})});
    data={version:saved.version,recordVersion,monthVersion:m?.version??0,monthRecordVersion:m?mv:null,heads:{income:b.heads.income.map(h=>head(h,false)),expense:b.heads.expense.map(h=>head(h,true))},banks:b.banks.map(({id,name,branch})=>({id,name,branch})),closed:b.closedMonths.includes(selection.month),count:m?.vouchers.length??0};
   }
   const issuedAt=now();if(issuedAt>=device.expiresAt)throw stale();
   const envelope={schema:FINANCE_SNAPSHOT,scope,deviceId,publicKey,serial,selection,issuedAt,expiresAt:device.expiresAt,data};
   if(textBytes(envelope).byteLength>MAX_SNAPSHOT_BYTES-1024)throw fail('resource-exhausted','Finance packet exceeds safe size');
   const result={...envelope,signature:asHex(sign('sha256',textBytes(envelope),opts(signingKey)))};
   try{checkedFinanceSnapshot(result);}catch{throw stale();}
   return result;
  });
 }
 return Object.freeze({snapshot});
}
export function experimentalFinanceHandlers(finance){
 return {'offline:financeSnapshot':async({body,user})=>{const a=await user();if(!a)throw fail('unauthenticated','Login required');return finance.snapshot({auth:{uid:a.uid,token:{sub:a.uid,email:a.email,email_verified:a.emailVerified===true}}},body);}};
}
