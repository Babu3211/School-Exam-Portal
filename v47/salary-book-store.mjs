// V47 Salary Book storage: one private Firestore document per school and fiscal year.
// Open = 1 read. Save = 1 transaction (1 read + 1 write) with a version check, so two
// Admins can never silently overwrite each other.
import {cleanSheet} from './salary-sheet.mjs?v=payroll-8';
import {DEFAULT_SCALES,MAX_SCALES,APPOINTMENT_TYPES,GENDERS} from './salary-calc.mjs?v=payroll-8';
import {validateSchoolId} from './school-paths.mjs';

export const MAX_SALARY_STAFF=200;
const NE_DIGITS='०१२३४५६७८९';
export const toAsciiDigits=s=>String(s??'').replace(/[०-९]/g,d=>String(NE_DIGITS.indexOf(d)));
export const toNepaliDigits=s=>String(s??'').replace(/[0-9]/g,d=>NE_DIGITS[d]);

// '२०८३/०८४' | '2083/84' | '2083-084' -> '2083-84'
export function fiscalYearKey(value){
 const m=/^(20\d{2})\s*[-/]\s*(\d{2,3})$/.exec(toAsciiDigits(value).trim());
 if(!m)throw new RangeError('आर्थिक वर्ष २०८३/०८४ जस्तो हुनुपर्छ');
 const next=m[2].slice(-2);
 if(Number(next)!==(Number(m[1])+1)%100)throw new RangeError('आर्थिक वर्ष क्रमिक हुनुपर्छ (जस्तै २०८३/०८४)');
 return m[1]+'-'+next;
}
export const fiscalYearLabel=key=>{const [a,b]=key.split('-');return toNepaliDigits(a+'/0'+b)};

const text=(v,max=160)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
const amount=(v,max=10_000_000)=>{const n=Number(toAsciiDigits(v));return Number.isFinite(n)&&n>=0?Math.min(Math.round(n*100)/100,max):0};
const int=(v,min,max,fallback)=>{const n=Number(toAsciiDigits(v));return Number.isInteger(n)&&n>=min&&n<=max?n:fallback};

export function newStaffId(){return 'st_'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)}

// Earlier ranks of a promoted person; day = first day of the next rank.
function cleanRateHistory(list){
 return (Array.isArray(list)?list:[]).filter(h=>int(h?.month,1,12,0)&&int(h?.day,1,32,0)).slice(-10).map(h=>({
  month:int(h.month,1,12,4),day:int(h.day,1,32,1),rank:text(h.rank,60),scale:amount(h.scale,1_000_000),gradeCount:int(h.gradeCount,0,60,0),gradeRate:amount(h.gradeRate,100_000),incentive:amount(h.incentive,1_000_000)}));
}
export function cleanStaff(t){
 const rateHistory=cleanRateHistory(t.rateHistory);
 const citVal=amount(t.citVal,1_000_000);
 return {
  id:/^[A-Za-z0-9_-]{1,40}$/.test(String(t.id??''))?String(t.id):newStaffId(),
  name:text(t.name),nameEn:text(t.nameEn),qual:text(t.qual,80),rank:text(t.rank,60),post:text(t.post||'शिक्षक',60),
  gender:GENDERS.includes(t.gender)?t.gender:'पुरुष',appType:text(t.appType||'स्थायी',40),code:text(t.code,40),
  scale:amount(t.scale,1_000_000),gradeCount:int(t.gradeCount,0,60,0),gradeRate:amount(t.gradeRate,100_000),
  bima:t.bima==='Yes'||t.bima===true?'Yes':'No',bimaCard:text(t.bimaCard,60),
  mahangi:t.mahangi===undefined||t.mahangi===''||t.mahangi===null?5000:amount(t.mahangi,1_000_000),
  ht:amount(t.ht,1_000_000),local:amount(t.local,1_000_000),incentive:amount(t.incentive,1_000_000),
  epfNo:text(t.epfNo,60),epfPercent:Math.min(amount(t.epfPercent,100),100),citNo:text(t.citNo,60),
  citType:t.citType==='amount'||t.citType==='percent'?t.citType:(citVal>50?'amount':'percent'),citVal,
  pan:text(t.pan,30),account:text(t.account,40),
  // Kept only when they apply: social security fund, no 1% tax (contributory pension), other yearly relief from tax.
  ...(t.ssf==='Yes'?{ssf:'Yes',ssfNo:text(t.ssfNo,60)}:{}),...(t.noSst==='Yes'?{noSst:'Yes'}:{}),...(amount(t.taxFree)>0?{taxFree:amount(t.taxFree)}:{}),
  advanceDed:amount(t.advanceDed),partialDays:int(t.partialDays,1,30,30),included:t.included!==false,...(rateHistory.length?{rateHistory}:{}),
  // The Teacher/Staff record this row belongs to, and its names when they were last taken over.
  ...(t.regId?{regId:text(t.regId,128),regName:text(t.regName,330)}:{})
 };
}

// Older books have only basic and gradeRate; the other details stay absent until they are filled in.
export function cleanScale(v){
 const o={basic:amount(v?.basic,1_000_000),gradeRate:amount(v?.gradeRate,100_000)};
 for(const k of ['source','appType','post'])if(v?.[k])o[k]=text(v[k],k==='post'?60:40);
 for(const [k,max] of [['mahangi',1_000_000],['incentivePct',100],['epfPercent',100]])if(v?.[k]!==undefined&&v[k]!==null&&v[k]!=='')o[k]=amount(v[k],max);
 return o;
}
export function emptyBook(fiscalYear='२०८३/०८४'){
 return {
  settings:{fiscalYear,fromMonth:4,toMonth:6,festivalOption:'festival',dressAmount:5000,bankLetterDate:''},
  scales:Object.fromEntries(Object.entries(DEFAULT_SCALES).map(([k,v])=>[k,{...v}])),
  staff:[],
  bank:{bankName:'',bankBranch:'',bankAddress:'',patraSankhya:'',chalanNumber:''},
  school:{name:'',nameEn:'',address:'',principal:'',accountOfficer:''}
 };
}

// Paid periods: a fixed copy of what was paid, kept even if staff details change later.
function cleanPaid(list){
 const signed=v=>{const n=Number(v);return Number.isFinite(n)?Math.round(n*100)/100:0};
 return (Array.isArray(list)?list:[]).filter(p=>/^p[A-Za-z0-9_-]{3,30}$/.test(String(p?.id??''))).slice(-60).map(p=>({
  id:p.id,status:p.status==='cancelled'?'cancelled':'paid',date:text(p.date,20),fromMonth:int(p.fromMonth,1,12,4),toMonth:int(p.toMonth,1,12,4),
  festivalOption:['festival','dress','no'].includes(p.festivalOption)?p.festivalOption:'no',cancelReason:text(p.cancelReason,200),
  totals:Object.fromEntries([...(p.totals?.ssfPeriod?['ssfPeriod']:[]),'count','taxableGross','taxAmount','advanceDed','netPayable','epfPeriod','citPeriod','insPeriod','festivalAllowance','mahangi'].map(k=>[k,signed(p.totals?.[k])])),
  rows:(Array.isArray(p.rows)?p.rows:[]).slice(0,MAX_SALARY_STAFF).map(r=>({name:text(r.name),...(r.nameEn?{nameEn:text(r.nameEn)}:{}),rank:text(r.rank,60),account:text(r.account,40),...Object.fromEntries(['gross','ded','tax','adv','net'].map(k=>[k,signed(r[k])]))}))}));
}
export function cleanBook(b){
 const base=emptyBook(b?.settings?.fiscalYear);
 const s=b?.settings??{};
 const settings={fiscalYear:text(s.fiscalYear||base.settings.fiscalYear,20),fromMonth:int(s.fromMonth,1,12,4),toMonth:int(s.toMonth,1,12,6),
  festivalOption:['festival','dress','no'].includes(s.festivalOption)?s.festivalOption:'festival',dressAmount:amount(s.dressAmount??5000,1_000_000),
  bankLetterDate:text(s.bankLetterDate,20),letterCheque:text(s.letterCheque,40),...(text(s.epfOffice,20)?{epfOffice:text(s.epfOffice,20)}:{}),paid:cleanPaid(s.paid),
  ...(s.staffSynced===true?{staffSynced:true}:{}),...(Array.isArray(s.removedStaff)&&s.removedStaff.length?{removedStaff:[...new Set(s.removedStaff.map(v=>text(v,128)).filter(Boolean))].slice(-500)}:{})};
 const sheet=cleanSheet(s.sheet);if(sheet)settings.sheet=sheet;
 const scales={};
 for(const [k,v] of Object.entries({...(b?.scales??base.scales),...s.moreScales}).slice(0,MAX_SCALES)){const key=text(k,60);if(key&&key!=='अन्य')scales[key]=cleanScale(v)}
 const staff=(Array.isArray(b?.staff)?b.staff:[]).slice(0,MAX_SALARY_STAFF+1).map(cleanStaff);
 if(staff.length>MAX_SALARY_STAFF)throw new RangeError('एउटा तलब किताबमा बढीमा '+toNepaliDigits(MAX_SALARY_STAFF)+' जना मात्र');
 const seen=new Set();for(const t of staff){while(seen.has(t.id))t.id=newStaffId();seen.add(t.id)}
 const pick=(o,keys,max)=>Object.fromEntries(keys.map(k=>[k,text(o?.[k],max)]));
 return {settings,scales,staff,
  bank:pick(b?.bank,['bankName','bankBranch','bankAddress','patraSankhya','chalanNumber'],120),
  school:pick(b?.school,['name','nameEn','address','addressEn','estd','principal','accountOfficer'],160)};
}

// The live Rules allow 40 rows in book.scales; the rest are stored beside the settings and
// joined again by cleanBook, so the page always sees one table.
export const RULES_SCALE_ROWS=40;
export function bookForStorage(book){
 const rows=Object.entries(book.scales);if(rows.length<=RULES_SCALE_ROWS)return book;
 return {...book,scales:Object.fromEntries(rows.slice(0,RULES_SCALE_ROWS)),settings:{...book.settings,moreScales:Object.fromEntries(rows.slice(RULES_SCALE_ROWS))}};
}
// Backup file from the earlier system ("शिक्षक तलब व्यवस्थापन", appData JSON) or a V47 export.
export function bookFromBackup(json){
 const d=typeof json==='string'?JSON.parse(json):json;
 if(d?.format==='smss-v47-salary-book-1'&&d.book)return cleanBook(d.book);
 const sd=d?.schoolData;
 if(!sd||!Array.isArray(sd.teachers))throw new Error('यो तलब Backup फाइल चिनिएन');
 const st=d.settings??{};
 return cleanBook({
  settings:{fiscalYear:st.fiscalYear,fromMonth:st.fromMonth,toMonth:st.toMonth,festivalOption:st.festivalOption,dressAmount:st.dressAmount,bankLetterDate:st.bankLetterDate},
  scales:d.salarySettingsData,
  staff:sd.teachers.map(t=>({...t,id:'st_'+String(t.id).replace(/[^A-Za-z0-9_-]/g,'').slice(0,30)})),
  bank:{bankName:sd.bankName,bankBranch:sd.bankBranch,bankAddress:sd.bankAddress,patraSankhya:sd.patraSankhya,chalanNumber:sd.chalanNumber},
  school:{name:sd.name,nameEn:sd.nameEn,address:sd.address,principal:sd.principal,accountOfficer:sd.accountOfficer}
 });
}
export function backupJson(book,schoolId){
 return JSON.stringify({format:'smss-v47-salary-book-1',schoolId,exportedAt:new Date().toISOString(),book},null,1);
}

// Excel rows (same 26 columns as the earlier system's Teacher_Master template).
export const SALARY_EXCEL_HEADERS=Object.freeze(["शिक्षक तथा कर्मचारीको नाम थर","NAME IN ENGLISH","योग्यता","दर्जा","पद","लिङ्ग","स्थायी / अस्थायी/करार","अस्थायी नियुक्ति मिति","स्थायी नियुक्ति मिति","सरुवा मिति","संकेत नं.","तलब स्केल","ग्रेड","ग्रेड दर","बिमा","बिमा परिचयपत्र नं.","महंगी भत्ता","प्र.अ. भत्ता","स्थानीय भत्ता","प्रोत्साहन भत्ता","क.सं.कोष नं.","क.सं.कोष कट्टी %","ना.ल.कोष नं.","ना.ल.को. कट्टी %","पान नं.","खाता नं."]);
export function staffFromExcelRows(rows){
 let header=rows.findIndex((r,i)=>i<10&&/शिक्षक|NAME|तलब/.test((r||[]).join(' ')));
 if(header<0)header=0;
 const out=[];
 for(const r of rows.slice(header+1)){
  if(!r||!r.some(c=>String(c??'').trim()))continue;
  const name=text(r[0]),nameEn=text(r[1]);if(!name&&!nameEn)continue;
  const appType=text(r[6]||'स्थायी',40);
  out.push(cleanStaff({name,nameEn,qual:r[2],rank:r[3],post:r[4]||'शिक्षक',gender:text(r[5]||'पुरुष'),appType,code:r[10],
   scale:r[11],gradeCount:r[12],gradeRate:r[13],bima:text(r[14]||'No'),bimaCard:r[15],mahangi:r[16]===''?0:r[16],ht:r[17],local:r[18],incentive:r[19],
   epfNo:r[20],epfPercent:r[21],citNo:r[22],citVal:r[23],pan:r[24],account:r[25]}));
 }
 if(out.length>MAX_SALARY_STAFF)throw new RangeError('बढीमा '+toNepaliDigits(MAX_SALARY_STAFF)+' जना मात्र');
 return out;
}
export function staffExcelRow(t){
 return [t.name,t.nameEn,t.qual,t.rank,t.post,t.gender,t.appType,'','','',t.code,t.scale,t.gradeCount,t.gradeRate,t.bima,t.bimaCard,t.mahangi,t.ht,t.local,t.incentive,t.epfNo,t.epfPercent,t.citNo,t.citVal,t.pan,t.account];
}

// ---------- Firestore ----------
export function salaryBookRef({db,api,schoolId,fyKey}){
 validateSchoolId(schoolId);fiscalYearKey(fyKey);
 return api.doc(db,'schools',schoolId,'salary_books',fyKey);
}
export async function listSalaryYears({db,api,schoolId}){
 validateSchoolId(schoolId);
 const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'salary_books'),api.limit(20)));
 return snap.docs.map(d=>d.id).filter(id=>/^20\d{2}-\d{2}$/.test(id)).sort().reverse();
}
export async function loadSalaryBook({db,api,schoolId,fyKey}){
 const snap=await api.getDocFromServer(salaryBookRef({db,api,schoolId,fyKey}));
 if(!snap.exists())return {exists:false,version:0,book:null};
 const d=snap.data();
 if(d.schoolId!==schoolId||d.fiscalYear!==fyKey)throw new Error('अर्को विद्यालयको तलब किताब अस्वीकृत');
 return {exists:true,version:d.version,book:cleanBook(d.book),updatedAt:d.updatedAt?.toDate?.()??null,updatedBy:d.updatedBy};
}
export async function saveSalaryBook({db,api,auth,schoolId,fyKey,book,expectedVersion}){
 const uid=auth?.currentUser?.uid;if(!uid)throw new Error('Login आवश्यक छ');
 const clean=cleanBook(book),ref=salaryBookRef({db,api,schoolId,fyKey});
 const size=new TextEncoder().encode(JSON.stringify(clean)).length;
 if(size>800_000)throw new RangeError('तलब किताब धेरै ठूलो भयो');
 return api.runTransaction(db,async tx=>{
  const snap=await tx.get(ref);
  const current=snap.exists()?snap.data().version:0;
  if(current!==expectedVersion){const e=new Error('अर्को Admin ले यही तलब किताब भर्खर Save गर्नुभयो। तपाईंको परिवर्तन सुरक्षित गरिएको छैन; Refresh गरेर फेरि गर्नुहोस्।');e.code='smss/salary-book-conflict';throw e}
  const version=current+1;
  tx.set(ref,{schoolId,fiscalYear:fyKey,version,book:bookForStorage(clean),updatedBy:uid,updatedAt:api.serverTimestamp()});
  return {version,book:clean};
 });
}
