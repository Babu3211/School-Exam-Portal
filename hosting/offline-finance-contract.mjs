// Separate, bounded private finance preparation contract. No posting/activation.
import {bsWeekday} from '../v47/bs-today.mjs';
import {checkedScope} from './offline-replay-contract.mjs';
import {fields,uuidOK,publicKeyOK,idOK,fromHex,MAX_GRANT_MS,MAX_SNAPSHOT_BYTES,textBytes} from './offline-device-contract.mjs';
export const FINANCE_REQUEST='smss-v47-offline-finance-request-v1',FINANCE_SNAPSHOT='smss-v47-offline-finance-snapshot-v1';
const time=x=>Number.isSafeInteger(x)&&x>=0;
const str=(x,n=160)=>typeof x==='string'&&x.length<=n;
const amount=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1e13;
const month=x=>Number.isInteger(x)&&x>=1&&x<=12;
const version=x=>typeof x==='string'&&/^\d+$/.test(x);
export const validFY=x=>typeof x==='string'&&/^20\d{2}-\d{2}$/.test(x)&&Number(x.slice(5))===(Number(x.slice(0,4))+1)%100;
const benefit=x=>['festival','dress','no'].includes(x);
const unique=a=>new Set(a).size===a.length;
export function checkedFinanceSelection(x){
 if(!(fields(x,['kind','fy'])&&x.kind==='salary'&&x.fy==='2083-84')&&!(fields(x,['kind','fy','month'])&&x.kind==='accounts'&&validFY(x.fy)&&month(x.month)))throw Error('Invalid offline finance selection (salary pilot: 2083-84)');
 return x;
}
export function checkedFinanceRequest(x){
 if(!fields(x,['schema','scope','deviceId','publicKey','serial','selection','issuedAt','nonce','proof'])||x.schema!==FINANCE_REQUEST||!uuidOK(x.deviceId)||!publicKeyOK(x.publicKey)||!Number.isSafeInteger(x.serial)||x.serial<1||!time(x.issuedAt)||!uuidOK(x.nonce))throw Error('Invalid finance preparation request');
 checkedScope(x.scope);checkedFinanceSelection(x.selection);fromHex(x.proof,64);const {proof,...body}=x;return body;
}
const staffText=['id','name','nameEn','rank','gender','appType','bima','citType','ssf','noSst'];
const staffNumbers=['scale','gradeCount','gradeRate','mahangi','ht','local','incentive','epfPercent','citVal','taxFree','advanceDed','partialDays'];
export const salaryProjection=t=>({...Object.fromEntries(staffText.map(k=>[k,t[k]??''])),...Object.fromEntries(staffNumbers.map(k=>[k,t[k]??0])),included:t.included!==false,rateHistory:t.rateHistory??[]});
const validStaff=t=>fields(t,[...staffText,...staffNumbers,'included','rateHistory'])&&idOK(t.id)&&staffText.every(k=>str(t[k]))&&staffNumbers.every(k=>amount(t[k]))&&t.epfPercent<=100&&Number.isInteger(t.partialDays)&&t.partialDays>=1&&t.partialDays<=30&&typeof t.included==='boolean'&&['amount','percent'].includes(t.citType)&&Array.isArray(t.rateHistory)&&t.rateHistory.length<=10&&t.rateHistory.every(h=>fields(h,['month','day','rank','scale','gradeCount','gradeRate','incentive'])&&month(h.month)&&Number.isInteger(h.day)&&h.day>=1&&h.day<=32&&str(h.rank,60)&&['scale','gradeCount','gradeRate','incentive'].every(k=>amount(h[k])));
const validPaid=p=>fields(p,['status','date','fromMonth','toMonth','festivalOption'])&&p.status==='paid'&&str(p.date,20)&&month(p.fromMonth)&&month(p.toMonth)&&benefit(p.festivalOption);
export function checkedFinanceData(x,selection){
 if(selection.kind==='salary'){
  if(!fields(x,['version','recordVersion','settings','staff','warnings'])||!time(x.version)||x.version<1||!version(x.recordVersion)||!fields(x.settings,['fromMonth','toMonth','festivalOption','dressAmount','paid'])||!month(x.settings.fromMonth)||!month(x.settings.toMonth)||!benefit(x.settings.festivalOption)||!amount(x.settings.dressAmount)||!Array.isArray(x.settings.paid)||x.settings.paid.length>60||!x.settings.paid.every(validPaid)||!Array.isArray(x.staff)||x.staff.length<1||x.staff.length>200||!x.staff.every(validStaff)||!unique(x.staff.map(s=>s.id))||!Array.isArray(x.warnings)||x.warnings.length>201||x.warnings.some(w=>!fields(w,['id','missing'])||!str(w.id,128)||!Array.isArray(w.missing)||w.missing.length>20||w.missing.some(m=>!str(m,120))))throw Error('Invalid salary preview data');
 }else{
  const h=(r,expense)=>fields(r,expense?['id','code','name','kind']:['id','code','name'])&&idOK(r.id)&&str(r.code,12)&&str(r.name,120)&&(!expense||['capital','recurrent'].includes(r.kind));
  if(!fields(x,['version','recordVersion','monthVersion','monthRecordVersion','heads','banks','closed','count'])||!time(x.version)||x.version<1||!version(x.recordVersion)||!time(x.monthVersion)||!(x.monthRecordVersion===null||version(x.monthRecordVersion))||!time(x.count)||x.count>600||typeof x.closed!=='boolean'||!fields(x.heads,['income','expense'])||!['income','expense'].every(k=>Array.isArray(x.heads[k])&&x.heads[k].length<=150&&x.heads[k].every(r=>h(r,k==='expense'))&&unique(x.heads[k].map(r=>r.id)))||!Array.isArray(x.banks)||!x.banks.length||x.banks.length>10||!unique(x.banks.map(b=>b.id))||x.banks.some(b=>!fields(b,['id','name','branch'])||!idOK(b.id)||!str(b.name,120)||!str(b.branch,120)))throw Error('Invalid accounting preview data');
 }
 return x;
}
export function checkedFinanceSnapshot(x){
 if(!fields(x,['schema','scope','deviceId','publicKey','serial','selection','issuedAt','expiresAt','data','signature'])||x.schema!==FINANCE_SNAPSHOT||!uuidOK(x.deviceId)||!publicKeyOK(x.publicKey)||!Number.isSafeInteger(x.serial)||x.serial<1||!time(x.issuedAt)||!time(x.expiresAt)||x.expiresAt<=x.issuedAt||x.expiresAt-x.issuedAt>MAX_GRANT_MS)throw Error('Invalid finance snapshot');
 checkedScope(x.scope);checkedFinanceSelection(x.selection);checkedFinanceData(x.data,x.selection);fromHex(x.signature,64);const {signature,...body}=x;if(textBytes(body).byteLength>MAX_SNAPSHOT_BYTES-1024)throw Error('Finance packet too large');return body;
}
const sources=['federal','province','local','internal','other','equal','donation','org'];
// User input never contains posting numbers, payment status, bank account/PAN or arbitrary document paths.
export function checkedFinanceInput(x,selection,data){
 if(selection.kind==='salary'){
  if(!fields(x,['fromMonth','toMonth','festivalOption','staffIds'])||!month(x.fromMonth)||!month(x.toMonth)||(x.fromMonth+8)%12>(x.toMonth+8)%12||!benefit(x.festivalOption)||!Array.isArray(x.staffIds)||x.staffIds.length<1||x.staffIds.length>200||!unique(x.staffIds)||x.staffIds.some(id=>!idOK(id)||!data.staff.some(t=>t.id===id&&t.included)))throw Error('Invalid salary draft period or staff selection');
 }else{
  if(!fields(x,['type','date','headId','mode','bankId','source','amount','tds','party','narration'])||!['income','expense'].includes(x.type)||!str(x.date,10)||!/^20\d{2}-\d{2}-\d{2}$/.test(x.date)||bsWeekday(x.date)===null||Number(x.date.slice(5,7))!==selection.month||Number(x.date.slice(0,4))!==Number(selection.fy.slice(0,4))+(selection.month<=3?1:0)||!idOK(x.headId)||!data.heads[x.type].some(h=>h.id===x.headId)||!['cash','bank'].includes(x.mode)||!data.banks.some(b=>b.id===x.bankId)||!sources.includes(x.source)||!Number.isSafeInteger(x.amount)||x.amount<=0||x.amount>1e13||!Number.isSafeInteger(x.tds)||x.tds<0||x.tds>=x.amount||x.type==='income'&&x.tds!==0||!str(x.party,120)||!str(x.narration,300)||!x.narration.trim()||/[\x00-\x1f\x7f]/.test(x.party+x.narration)||data.closed||data.count>=600)throw Error('Invalid ordinary voucher draft; check month, amount, account and narration');
 }
 return x;
}
