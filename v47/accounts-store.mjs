// V47 school accounts storage (Firebase Spark):
//  schools/{sid}/account_books/{fy}            settings, heads, budget, opening, nextNo, closed months (School Admin only;
//                                               auditors receive printouts, not system access)
//  schools/{sid}/account_books/{fy}/months/{mm} that month's vouchers (one document per month)
// Opening a full year = 13 reads. Saving a voucher = 1 transaction (2 reads + 2 writes).
import {DEFAULT_INCOME_HEADS,DEFAULT_EXPENSE_HEADS,FISCAL_MONTHS,normaliseVoucher,journalLines,partyKey,toPaisa,SOURCES} from './accounts-core.mjs';
import {validateSchoolId} from './school-paths.mjs';

export const MAX_MONTH_VOUCHERS=600;
const text=(v,max=120)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
const paisa=v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:toPaisa(v);
const id=v=>/^[A-Za-z0-9_-]{1,40}$/.test(String(v??''))?String(v):'h_'+Math.random().toString(36).slice(2,10);

export function fiscalKey(fy){const m=/^(20\d{2})-(\d{2})$/.exec(String(fy));if(!m||Number(m[2])!==(Number(m[1])+1)%100)throw new RangeError('आर्थिक वर्ष मिलेन');return fy}
export const monthKey=m=>String(m).padStart(2,'0');

export function emptyAccountBook(){
 return {school:{name:'',address:'',code:'',headTeacher:'',accountant:'',smcChair:'',province:'',budgetSub:''},
  banks:[{id:'main',name:'',branch:'',accountNo:''}],
  heads:{income:DEFAULT_INCOME_HEADS.map(h=>({...h})),expense:DEFAULT_EXPENSE_HEADS.map(h=>({...h}))},
  budget:{},incomeEstimate:{},opening:{cash:0,banks:{main:0},advances:[],deposits:[],tds:0},
  nextNo:1,closedMonths:[]};
}
// What the bank's own statement showed at the end of a month, kept with the account: {month: paisa}.
function statementsOf(x){const list=Object.entries(x.statements??{}).filter(([m,n])=>FISCAL_MONTHS.includes(Number(m))&&Number.isSafeInteger(n)&&n>=0);return list.length?{statements:Object.fromEntries(list)}:{}}
// Year-end records typed once: audit findings, the school's words in the auditor's papers, and the social audit forms.
const BERUJU_TEXT=[['year',12],['ref',40],['detail',300],['kind',40],['person',120],['action',300],['date',10],['note',200]];
export function cleanAudit(a){
 const long=(v,max)=>String(v??'').replace(/[\u0000-\u0009\u000b-\u001f]/g,' ').trim().slice(0,max),out={};let room=150000;
 const map=(src,most,max)=>{const r={};for(const [k,v] of Object.entries(src??{}).slice(0,most)){const t=long(v,max);if(!/^[A-Za-z0-9_]{1,40}$/.test(k)||!t||t.length>room)continue;room-=t.length;r[k]=t}return r};
 const beruju=(Array.isArray(a?.beruju)?a.beruju:[]).slice(0,300).map(r=>({id:id(r.id),...Object.fromEntries(BERUJU_TEXT.map(([k,max])=>[k,text(r[k],max)])),amount:paisa(r.amount??0),settled:Math.min(paisa(r.settled??0),paisa(r.amount??0))})).filter(r=>r.detail||r.amount);
 if(beruju.length)out.beruju=beruju;
 for(const [k,most,max] of [['text',40,1500],['social',500,600]]){const m=map(a?.[k],most,max);if(Object.keys(m).length)out[k]=m}
 return Object.keys(out).length?out:null;
}
// A new year starts with what is still open: unsettled findings, and what does not change from year to year (p_).
export function carryAudit(a){return cleanAudit({beruju:(a?.beruju??[]).filter(r=>r.amount>r.settled||!r.amount),social:Object.fromEntries(Object.entries(a?.social??{}).filter(([k])=>k.startsWith('p_'))),text:Object.fromEntries(['auditor','auditorFirm','restricted'].filter(k=>a?.text?.[k]).map(k=>[k,a.text[k]]))})}
export function cleanAccountBook(b){
 const e=emptyAccountBook(),src=b??{};
 const banks=(Array.isArray(src.banks)&&src.banks.length?src.banks:e.banks).slice(0,10).map(x=>({id:id(x.id),name:text(x.name),branch:text(x.branch),accountNo:text(x.accountNo,40),...(x.deposit===true?{deposit:true}:{}),...statementsOf(x)}));
 // past: amounts of the years before the portal was used, typed once {before, budget, actual}.
 const past=h=>{const p={};for(const k of ['before','budget','actual'])if(h.past?.[k])p[k]=paisa(h.past[k]);return Object.keys(p).length?{past:p}:{}};
 const head=(h,kind)=>({id:id(h.id),code:text(h.code,12),name:text(h.name,120)||'शीर्षक',...(kind?{kind:h.kind==='capital'?'capital':'recurrent'}:{}),...past(h)});
 const heads={income:(src.heads?.income??e.heads.income).slice(0,150).map(h=>head(h)),expense:(src.heads?.expense??e.heads.expense).slice(0,150).map(h=>head(h,true))};
 // Every change of the budget during the year (form 13); the budget itself is the final one.
 const changes=(src.heads?.changes??[]).slice(0,300).filter(c=>['add','cut','head','source'].includes(c?.kind)&&Number.isSafeInteger(c.amount)&&c.amount>0&&SOURCES[c.source]).map(c=>({id:id(c.id),date:text(c.date,10),kind:c.kind,head:id(c.head),source:c.source,...(c.kind==='head'?{fromHead:id(c.fromHead)}:{}),...(c.kind==='source'&&SOURCES[c.fromSource]?{fromSource:c.fromSource}:{}),amount:c.amount,note:text(c.note)}));
 if(changes.length)heads.changes=changes;
 const money=(o)=>{const r={};for(const [h,v] of Object.entries(o??{})){const s={};for(const [k,a] of Object.entries(v??{}))if(SOURCES[k]&&paisa(a))s[k]=paisa(a);if(Object.keys(s).length)r[id(h)]=s}return r};
 const op=src.opening??{};
 const parties=list=>(list??[]).slice(0,300).map(a=>({party:text(a.party),amount:paisa(a.amount),note:text(a.note)})).filter(a=>a.party&&a.amount);
 const audit=cleanAudit(src.school?.audit);
 return {school:{...Object.fromEntries(Object.keys(e.school).map(k=>[k,text(src.school?.[k],160)])),...(audit?{audit}:{})},banks,heads,
  budget:money(src.budget),incomeEstimate:money(src.incomeEstimate),
  opening:{cash:paisa(op.cash??0),banks:Object.fromEntries(banks.map(x=>[x.id,paisa(op.banks?.[x.id]??0)])),advances:parties(op.advances),deposits:parties(op.deposits),tds:paisa(op.tds??0)},
  nextNo:Number.isSafeInteger(src.nextNo)&&src.nextNo>0?src.nextNo:1,
  closedMonths:[...new Set((src.closedMonths??[]).map(Number).filter(m=>FISCAL_MONTHS.includes(m)))]};
}

const bookRef=({db,api,schoolId,fy})=>{validateSchoolId(schoolId);return api.doc(db,'schools',schoolId,'account_books',fiscalKey(fy))};
const monthRef=({db,api,schoolId,fy,month})=>api.doc(db,'schools',schoolId,'account_books',fiscalKey(fy),'months',monthKey(month));

export async function listAccountYears({db,api,schoolId}){
 validateSchoolId(schoolId);
 const s=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'account_books'),api.limit(20)));
 return s.docs.map(d=>d.id).filter(x=>/^20\d{2}-\d{2}$/.test(x)).sort().reverse();
}
export async function loadAccountYear({db,api,schoolId,fy}){
 const reading=api.getDocsFromServer(api.collection(db,'schools',schoolId,'account_books',fiscalKey(fy),'months'));reading.catch(()=>{});
 const snap=await api.getDocFromServer(bookRef({db,api,schoolId,fy}));
 if(!snap.exists())return {exists:false,version:0,book:null,months:{},vouchers:[]};
 const d=snap.data();if(d.schoolId!==schoolId||d.fiscalYear!==fy)throw new Error('अर्को विद्यालयको लेखा अस्वीकृत');
 const ms=await reading;
 const months={};for(const m of ms.docs){const x=m.data();if(x.schoolId===schoolId&&x.fiscalYear===fy)months[Number(m.id)]={version:x.version,vouchers:x.vouchers??[]}}
 return {exists:true,version:d.version,book:cleanAccountBook(d.book),months,vouchers:Object.values(months).flatMap(m=>m.vouchers)};
}
// Admin-only: settings, heads, budget, opening balances, closing months.
export async function saveAccountSettings({db,api,auth,schoolId,fy,book,expectedVersion}){
 const uid=auth?.currentUser?.uid;if(!uid)throw new Error('Login आवश्यक छ');
 const ref=bookRef({db,api,schoolId,fy});let clean=cleanAccountBook(book);
 return api.runTransaction(db,async tx=>{
  const s=await tx.get(ref),cur=s.exists()?s.data().version:0;
  if(cur!==expectedVersion)throw conflict();
  if(s.exists())clean={...clean,nextNo:Math.max(clean.nextNo,s.data().book.nextNo)};
  tx.set(ref,{schoolId,fiscalYear:fy,version:cur+1,book:clean,updatedBy:uid,updatedAt:api.serverTimestamp()});
  return {version:cur+1,book:clean};
 });
}
// Keeps the statement balances of one month and nothing else of the settings. values: {bankId: paisa or null}.
export async function saveStatements({db,api,auth,schoolId,fy,month,values}){
 const uid=auth?.currentUser?.uid;if(!uid)throw new Error('Login आवश्यक छ');
 if(!FISCAL_MONTHS.includes(month))throw new RangeError('महिना मिलेन');
 const ref=bookRef({db,api,schoolId,fy});
 return api.runTransaction(db,async tx=>{
  const s=await tx.get(ref);if(!s.exists())throw new Error('पहिले यो आर्थिक वर्षको लेखा सेटिङ Save गर्नुहोस्');
  const d=s.data(),banks=cleanAccountBook(d.book).banks.map(b=>{
   if(!(b.id in values))return b;const kept={...b.statements};if(values[b.id]==null)delete kept[month];else kept[month]=paisa(values[b.id]);
   const {statements,...rest}=b;return Object.keys(kept).length?{...rest,statements:kept}:rest});
  tx.set(ref,{schoolId,fiscalYear:fy,version:d.version+1,book:{...d.book,banks},updatedBy:uid,updatedAt:api.serverTimestamp()});
  return {version:d.version+1,before:d.version,banks};
 });
}
// Keeps year-end records and nothing else of the settings. text and social hold only what changed ({k: words, or null to
// remove}); beruju is the whole list, refused when somebody else changed it since `was` was read.
export async function saveAudit({db,api,auth,schoolId,fy,text:words,social,beruju,was=[]}){
 const uid=auth?.currentUser?.uid;if(!uid)throw new Error('Login आवश्यक छ');
 const ref=bookRef({db,api,schoolId,fy});
 return api.runTransaction(db,async tx=>{
  const s=await tx.get(ref);if(!s.exists())throw new Error('पहिले यो आर्थिक वर्षको लेखा सेटिङ Save गर्नुहोस्');
  const d=s.data(),{audit:old,...school}=d.book.school??{};if(beruju&&JSON.stringify(cleanAudit(old)?.beruju??[])!==JSON.stringify(was))throw conflict();
  const patch=(a,b)=>({...a,...b}),audit=cleanAudit({beruju:beruju??old?.beruju,text:patch(old?.text,words),social:patch(old?.social,social)});
  tx.set(ref,{schoolId,fiscalYear:fy,version:d.version+1,book:{...d.book,school:{...school,...(audit?{audit}:{})}},updatedBy:uid,updatedAt:api.serverTimestamp()});
  return {version:d.version+1,before:d.version,audit};
 });
}
function conflict(){const e=new Error('अर्को प्रयोगकर्ताले भर्खर परिवर्तन गर्नुभयो। Refresh गरेर फेरि गर्नुहोस्; तपाईंको परिवर्तन सुरक्षित भएको छैन।');e.code='smss/accounts-conflict';return e}

// Add, edit or cancel one voucher. `change(vouchers, book)` returns the new month list.
async function writeMonth({db,api,auth,schoolId,fy,month,bumpNo,change}){
 const uid=auth?.currentUser?.uid;if(!uid)throw new Error('Login आवश्यक छ');
 const bRef=bookRef({db,api,schoolId,fy}),mRef=monthRef({db,api,schoolId,fy,month});
 return api.runTransaction(db,async tx=>{
  const [bs,ms]=await Promise.all([tx.get(bRef),tx.get(mRef)]);
  if(!bs.exists())throw new Error('पहिले यो आर्थिक वर्षको लेखा सेटिङ Admin ले Save गर्नुपर्छ');
  const b=bs.data(),book=cleanAccountBook(b.book);
  if(book.closedMonths.includes(month))throw new Error('यो महिना बन्द गरिसकिएको छ। Admin ले महिना खोलेपछि मात्र परिवर्तन गर्न मिल्छ।');
  const cur=ms.exists()?ms.data():{version:0,vouchers:[]};
  const no=book.nextNo;
  const vouchers=change(cur.vouchers??[],{no,uid,book});
  if(vouchers.length>MAX_MONTH_VOUCHERS)throw new RangeError('एक महिनामा बढीमा '+MAX_MONTH_VOUCHERS+' भौचर');
  tx.set(mRef,{schoolId,fiscalYear:fy,month,version:cur.version+1,vouchers,updatedBy:uid,updatedAt:api.serverTimestamp()});
  if(bumpNo)tx.update(bRef,{'book.nextNo':no+1,version:b.version+1,updatedBy:uid,updatedAt:api.serverTimestamp()});
  return {no,vouchers,monthVersion:cur.version+1};
 });
}
export async function addVoucher({db,api,auth,schoolId,fy,input,book}){
 const v0=normaliseVoucher(input,{fyKey:fy,heads:book.heads,banks:book.banks});
 return writeMonth({db,api,auth,schoolId,fy,month:v0.month,bumpNo:true,change:(list,{no,uid,book:live})=>{
  const v=normaliseVoucher(input,{fyKey:fy,heads:live.heads,banks:live.banks});
  const now=Date.now();
  return [...list,{...v,id:'v'+no+'_'+now.toString(36),no,status:'active',cleared:false,createdBy:uid,createdAt:now,history:[{at:now,by:uid,action:'create'}]}];
 }});
}
export async function editVoucher({db,api,auth,schoolId,fy,original,input,book,reason}){
 const next=normaliseVoucher(input,{fyKey:fy,heads:book.heads,banks:book.banks});
 if(next.month!==original.month)throw new RangeError('अर्को महिनामा सार्न मिल्दैन; यो भौचर रद्द गरी नयाँ बनाउनुहोस्।');
 if(!text(reason))throw new RangeError('सच्याउनुको कारण लेख्नुहोस्');
 return writeMonth({db,api,auth,schoolId,fy,month:original.month,change:(list,{uid,book:live})=>{
  const i=list.findIndex(v=>v.id===original.id);if(i<0)throw new Error('भौचर भेटिएन');
  const old=list[i];if(old.status==='cancelled')throw new Error('रद्द भएको भौचर सच्याउन मिल्दैन');
  if(JSON.stringify(old)!==JSON.stringify(original))throw conflict();
  const v=normaliseVoucher(input,{fyKey:fy,heads:live.heads,banks:live.banks}),now=Date.now();
  // Another account or amount is another line in the bank statement: look for it again.
  const line=x=>JSON.stringify(journalLines(x).filter(l=>l.acct.startsWith('bank:')).map(l=>[l.acct,l.dr,l.cr])),sameMoney=line(old)===line(v);
  const copy=[...list];copy[i]={...v,id:old.id,no:old.no,status:'active',cleared:old.cleared===true&&sameMoney,...(v.type==='bank_transfer'?{clearedTo:old.clearedTo===true&&sameMoney}:{}),createdBy:old.createdBy,createdAt:old.createdAt,
   history:[...(old.history??[]),{at:now,by:uid,action:'edit',note:text(reason,200),before:{date:old.date,amount:old.amount,headId:old.headId??'',party:old.party??'',type:old.type}}].slice(-30)};
  return copy;
 }});
}
export async function cancelVoucher({db,api,auth,schoolId,fy,voucher,reason}){
 if(!text(reason))throw new RangeError('रद्द गर्नुको कारण लेख्नुहोस्');
 return writeMonth({db,api,auth,schoolId,fy,month:voucher.month,change:(list,{uid})=>list.map(v=>v.id!==voucher.id?v:{...v,status:'cancelled',cancelReason:text(reason,200),
  history:[...(v.history??[]),{at:Date.now(),by:uid,action:'cancel',note:text(reason,200)}].slice(-30)})});
}
export async function setCleared({db,api,auth,schoolId,fy,voucher,cleared,to=false}){
 return writeMonth({db,api,auth,schoolId,fy,month:voucher.month,change:list=>list.map(v=>v.id!==voucher.id?v:{...v,[to&&v.type==='bank_transfer'?'clearedTo':'cleared']:!!cleared})});
}
export {partyKey};

// ---------- stock (जिन्सी) ----------
import {cleanStock,emptyStock,normaliseMove,stockBalance,itemLedger} from './accounts-stock.mjs';
const stockRef=({db,api,schoolId,fy})=>api.doc(db,'schools',schoolId,'account_books',fiscalKey(fy),'stock','register');
export async function loadStock({db,api,schoolId,fy}){
 validateSchoolId(schoolId);
 const s=await api.getDocFromServer(stockRef({db,api,schoolId,fy}));
 if(!s.exists())return {version:0,stock:emptyStock()};
 const d=s.data();if(d.schoolId!==schoolId||d.fiscalYear!==fy)throw new Error('अर्को विद्यालयको जिन्सी अस्वीकृत');
 return {version:d.version,stock:cleanStock(d.stock)};
}
// change(stock,{uid,no}) returns the new stock. Version-checked in a transaction.
export async function updateStock({db,api,auth,schoolId,fy,expectedVersion,change}){
 const uid=auth?.currentUser?.uid;if(!uid)throw new Error('Login आवश्यक छ');
 const ref=stockRef({db,api,schoolId,fy});
 return api.runTransaction(db,async tx=>{
  const s=await tx.get(ref),cur=s.exists()?s.data().version:0;
  if(cur!==expectedVersion)throw conflict();
  const before=s.exists()?cleanStock(s.data().stock):emptyStock();
  const stock=cleanStock(change(structuredClone(before),{uid,no:before.nextNo}));
  for(const i of stock.items)itemLedger(stock,i.id);              // never negative stock
  if(stock.moves.length>2500)throw new RangeError('एक वर्षमा बढीमा २५०० जिन्सी कारोबार');
  tx.set(ref,{schoolId,fiscalYear:fy,version:cur+1,stock,updatedBy:uid,updatedAt:api.serverTimestamp()});
  return {version:cur+1,stock};
 });
}
export function addStockMove(args){
 return updateStock({...args,change:(stock,{uid,no})=>{
  const m=normaliseMove(args.input,{fyKey:args.fy,items:stock.items}),now=Date.now();
  if(m.type!=='in'&&m.qty>stockBalance(stock,m.itemId))throw new RangeError('मौज्दातभन्दा बढी निकासा गर्न मिल्दैन');
  stock.moves.push({...m,id:'m'+no+'_'+now.toString(36),no,status:'active',createdBy:uid,createdAt:now,history:[{at:now,by:uid,action:'create'}]});
  stock.nextNo=no+1;return stock;
 }});
}
export function cancelStockMove(args){
 return updateStock({...args,change:(stock,{uid})=>{
  if(!String(args.reason??'').trim())throw new RangeError('रद्द गर्नुको कारण लेख्नुहोस्');
  stock.moves=stock.moves.map(m=>m.id!==args.moveId?m:{...m,status:'cancelled',cancelReason:String(args.reason).slice(0,200),history:[...(m.history??[]),{at:Date.now(),by:uid,action:'cancel',note:String(args.reason).slice(0,200)}]});
  return stock;
 }});
}
export {emptyStock};

// ---------- other manual registers (forms 4, 8, 22–24, 29, 30, 34, 35, 38–40) ----------
import {REGISTER_FORMS,cleanRegisterRow} from './accounts-registers.mjs';
const regRef=({db,api,schoolId,fy,form})=>{if(!REGISTER_FORMS[form])throw new RangeError('फाराम भेटिएन');return api.doc(db,'schools',schoolId,'account_books',fiscalKey(fy),'registers',form)};
export async function loadRegisters({db,api,schoolId,fy}){
 validateSchoolId(schoolId);
 const s=await api.getDocsFromServer(api.collection(db,'schools',schoolId,'account_books',fiscalKey(fy),'registers'));
 const out={};for(const d of s.docs){const x=d.data();if(REGISTER_FORMS[d.id]&&x.schoolId===schoolId&&x.fiscalYear===fy)out[d.id]={version:x.version,rows:x.rows??[]}}
 return out;
}
export async function saveRegister({db,api,auth,schoolId,fy,form,rows,expectedVersion}){
 const uid=auth?.currentUser?.uid;if(!uid)throw new Error('Login आवश्यक छ');
 const clean=rows.map(r=>cleanRegisterRow(form,r,fy));if(clean.length>1000)throw new RangeError('बढीमा १००० पङ्क्ति');
 const ref=regRef({db,api,schoolId,fy,form});
 return api.runTransaction(db,async tx=>{
  const s=await tx.get(ref),cur=s.exists()?s.data().version:0;
  if(cur!==expectedVersion)throw conflict();
  tx.set(ref,{schoolId,fiscalYear:fy,form,version:cur+1,rows:clean,updatedBy:uid,updatedAt:api.serverTimestamp()});
  return {version:cur+1,rows:clean};
 });
}
