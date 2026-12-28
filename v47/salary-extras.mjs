// Salary Book additions: staff from the school register, what is still missing,
// paid-period history, and the accounting vouchers for one paid period. Pure functions.
import {resolveStaffAppointment} from './staff-appointment-types.mjs';
import {nepaliName,isNepali} from './nepali-name.mjs?v=payroll-8';
import {cleanStaff} from './salary-book-store.mjs?v=payroll-8';
import {calculateBook,periodText,periodMonths,fiscalIndex,NEPALI_MONTHS,APPOINTMENT_TYPES,DEFAULT_SCALES,MAX_SCALES,SCALE_SOURCES} from './salary-calc.mjs?v=payroll-8';

// Teacher scale effective Shrawan 1, 2083 (Ministry of Finance letter 2083/04/20, Schedule 7).
export const GOVERNMENT_SCALES_2083=Object.freeze({
 'मा. शि. प्र.':{basic:62466,gradeRate:2082},'मा. शि. द्वि.':{basic:53611,gradeRate:1787},'मा. शि. तृ.':{basic:48058,gradeRate:1602},
 'नि. मा. शि. प्र.':{basic:50448,gradeRate:1682},'नि. मा. शि. द्वि.':{basic:48058,gradeRate:1602},'नि. मा. शि. तृ.':{basic:38203,gradeRate:1273},
 'प्रा. शि. प्र.':{basic:48058,gradeRate:1602},'प्रा. शि. द्वि.':{basic:38203,gradeRate:1273},'प्रा. शि. तृ.':{basic:36192,gradeRate:1206}
});
// Fill the scale table with every standard type. Rows the school made itself, and amounts the
// school set where the standard has none, are kept.
export function withStandardScales(scales){
 const out={...scales};
 for(const [k,v] of Object.entries(DEFAULT_SCALES))if(!out[k]||(v.basic>0&&k!=='श्रेणीविहिन'))out[k]={...v};
 if(Object.keys(out).length>MAX_SCALES)throw Error('तालिकामा बढीमा '+ne(MAX_SCALES)+' प्रकार मात्र अट्छ। नचाहिने प्रकार हटाएर फेरि गर्नुहोस्।');
 return out;
}
// Grouped by who pays, then by appointment (the database does not keep the row order).
export const scaleSource=(name,v)=>v.source||DEFAULT_SCALES[name]?.source||(v.appType==='निजी स्रोत'?'विद्यालय निजी स्रोत':'अन्य');
export function scaleGroups(scales,only=''){
 const groups=new Map(),order=Object.keys(DEFAULT_SCALES),place=(list,x)=>{const i=list.indexOf(x);return i<0?999:i};
 for(const [name,v] of Object.entries(scales)){
  const source=scaleSource(name,v),kind=source==='संघ'?v.appType||DEFAULT_SCALES[name]?.appType||'अन्य':'';if(only&&source!==only)continue;
  const type=kind?source+' · '+kind:source;if(!groups.has(type))groups.set(type,{type,source,kind,rows:[]});groups.get(type).rows.push([name,v]);
 }
 return [...groups.values()].sort((a,b)=>place(SCALE_SOURCES,a.source)-place(SCALE_SOURCES,b.source)||place(APPOINTMENT_TYPES,a.kind)-place(APPOINTMENT_TYPES,b.kind)||a.type.localeCompare(b.type))
  .map(({type,source,rows})=>({type,source,rows:rows.sort((a,b)=>place(order,a[0])-place(order,b[0])||b[1].basic-a[1].basic||a[0].localeCompare(b[0]))}));
}
// What a staff row takes from its type. A head teacher stays head teacher; amounts the type does not state stay as they are.
export function staffFromType(t,name,scale){
 const o={rank:name,scale:scale.basic,gradeRate:scale.gradeRate};
 if(!scale.gradeRate)o.gradeCount=0;
 if(scale.appType)o.appType=scale.appType;
 if(scale.post&&!(t.post==='प्रधानाध्यापक'&&scale.post==='शिक्षक'))o.post=scale.post;
 for(const k of ['mahangi','epfPercent'])if(scale[k]!==undefined)o[k]=scale[k];
 if(scale.incentivePct!==undefined)o.incentive=Math.round(scale.basic*scale.incentivePct)/100;
 return {...t,...o};
}
// The percentage of a permanent rank is only for permanent teachers, also when a relief teacher holds that rank.
export function incentivePct(scales,rank,appType){
 const v=scales[rank],permanent=v?.appType?v.appType==='स्थायी':!!GOVERNMENT_SCALES_2083[rank];
 return permanent&&appType!=='स्थायी'?0:v?.incentivePct??(GOVERNMENT_SCALES_2083[rank]?10:0);
}
const squash=v=>String(v??'').normalize('NFC').toLowerCase().replace(/[\s.।,/()\-–]+/g,'');
// "मा.वि. तृतीय", "निमावि/द्वितीय", "Secondary Third"… → one scale row, or '' when unsure.
export function rankFromLevel(level){
 const t=squash(level);if(!t)return '';
 const stage=/निमा|निम्न|lowersec/.test(t)?'नि. मा. शि.':/प्रा|primary/.test(t)?'प्रा. शि.':/मावि|माशि|माध्यमिक|^मा|secondary/.test(t)?'मा. शि.':'';
 const grades=[[/द्वि|दोस्रो|second|2nd/,'द्वि.'],[/तृ|तेस्रो|third|3rd/,'तृ.'],[/प्रथम|पहिलो|first|1st|प्र$/,'प्र.']].filter(([re])=>re.test(t.replace('secondary','')));
 return stage&&grades.length===1?stage+' '+grades[0][1]:'';
}
const TYPE={permanent:'स्थायी',temporary:'अस्थायी',contract:'करार',relief:'राहत',privateSource:'निजी स्रोत'};
const POST={schoolAssistant:'लेखापाल',officeHelper:'कार्यालय सहयोगी',cook:'अन्य कर्मचारी',supportStaff:'अन्य कर्मचारी'};
const personKey=v=>squash(v);
// Both names of a registered person; the Nepali one is made from the English when the school has not written it.
export function registerNames(r){
 const modern=['position','nameEnglish','nameNepali'].some(k=>Object.hasOwn(r,k));
 const nepali=String(r.nameNepali||(!modern?r.name:'')||'').trim(),english=String(r.nameEn||r.nameEnglish||(modern?r.name:'')||'').trim()||(isNepali(nepali)?'':nepali);
 return isNepali(nepali)||!english?{nepali,english,made:false}:{nepali:nepaliName(english),english,made:!isNepali(english)};
}
// Salary rows whose name is still in English, or was only made from the English, take the
// Nepali name of the same registered person. A Nepali name the school wrote itself stays.
export function withNepaliNames(staff,records){
 const byName=new Map();
 for(const r of records){const p=registerNames(r);for(const k of new Set([p.nepali,p.english,r.name].map(personKey)))if(k)byName.set(k,byName.has(k)?null:p)}
 let changed=0;const made=[];
 const rows=staff.map(t=>{
  const english=t.nameEn||(isNepali(t.name)?'':t.name);
  if(!english||(isNepali(t.name)&&t.name!==nepaliName(english)))return t;
  const p=byName.get(personKey(english)),name=p&&isNepali(p.nepali)?p.nepali:nepaliName(english);
  if(!isNepali(name)||name===t.name)return t;
  changed++;if(!p||p.made)made.push(name);return {...t,name,nameEn:english};
 });
 return {staff:rows,changed,made};
}
// New salary rows for registered staff who are not in the book yet. Pay is never guessed:
// without a recognised level and appointment the person is left out of the payment.
export function staffFromRegister(records,{schoolId,existing=[],scales={}}){
 const known=new Set(existing.flatMap(t=>[t.name,t.nameEn]).map(personKey).filter(Boolean)),out=[];
 for(const r of records){
  if(!r||r.schoolId!==schoolId)throw Error('अर्को विद्यालयको कर्मचारी अस्वीकृत');
  const {nepali,english}=registerNames(r);
  const keys=[nepali,english].map(personKey).filter(Boolean);
  if(!keys.length||keys.some(k=>known.has(k)))continue;
  keys.forEach(k=>known.add(k));
  const type=resolveStaffAppointment(r.appointmentType),rank=rankFromLevel(r.levelCategory||r.position||r.role),scale=rank&&scales[rank];
  const working=!r.status||/कार्यरत|active/i.test(String(r.status));
  out.push(cleanStaff({name:nepali||english,nameEn:english,qual:r.qualification,rank:scale?rank:'',post:POST[type]??'शिक्षक',
   appType:TYPE[type]??'करार',scale:scale?scale.basic:0,gradeRate:scale?scale.gradeRate:0,gradeCount:0,
   mahangi:scale?5000:0,incentive:scale?Math.round(scale.basic*incentivePct(scales,rank,TYPE[type]))/100:0,epfPercent:type==='permanent'?20:0,included:!!scale&&!!TYPE[type]&&working}));
 }
 return out;
}
// Teacher/Staff is the source of the salary list: every registered person has one row, joined by
// the record's id so that a corrected name never makes a second row. Someone the Admin took out
// of the salary list stays out. Records carry their document id.
export function syncStaff(book,records,{schoolId}){
 if(records.some(r=>!r||r.schoolId!==schoolId||!r.id))throw Error('अर्को विद्यालयको कर्मचारी अस्वीकृत');
 const removed=new Set(book.settings.removedStaff??[]),first=!book.settings.staffSynced&&book.staff.length>0;
 const names=withNepaliNames(book.staff,records),staff=[...names.staff],made=new Set(names.made),added=[],check=[];
 const nameOf=p=>p.english+'|'+(p.made?'':p.nepali),keysOf=t=>[t.name,t.nameEn,nepaliName(t.nameEn)].map(personKey).filter(Boolean);
 const rowOf=new Map(staff.flatMap((t,i)=>t.regId?[[t.regId,i]]:[])),taken=new Set(staff.flatMap(keysOf));
 let changed=names.changed>0||first;
 const fresh=[];
 for(const r of records){
  const p=registerNames(r),regName=nameOf(p),at=rowOf.get(r.id);
  if(at!==undefined){
   // Renamed in Teacher/Staff since the last time: the salary row follows.
   if(staff[at].regName!==regName&&(p.nepali||p.english)){staff[at]={...staff[at],name:p.nepali||p.english,nameEn:p.english,regName};if(p.made)made.add(p.nepali);changed=true}
   continue;
  }
  const keys=[p.nepali,p.english].map(personKey).filter(Boolean),i=staff.findIndex(t=>!t.regId&&keysOf(t).some(k=>keys.includes(k)));
  if(i>=0){staff[i]={...staff[i],regId:r.id,regName};changed=true}
  else if(!removed.has(r.id))fresh.push([r,p,regName,keys]);
 }
 for(const [r,p,regName,keys] of fresh){
  const [row]=staffFromRegister([r],{schoolId,scales:book.scales});if(!row)continue;
  // Possibly the same person as an existing row (same name, or a list made before this link):
  // shown, but not paid until the Admin includes the person.
  const doubtful=first||keys.some(k=>taken.has(k));keys.forEach(k=>taken.add(k));
  const t={...row,regId:r.id,regName,included:row.included&&!doubtful};
  staff.push(t);added.push(t);if(doubtful)check.push(t.name);if(p.made)made.add(p.nepali);changed=true;
 }
 return {staff,added,check,renamed:names.changed,made:[...made],changed};
}
// What the Admin still has to fill in, per person.
export function salaryGaps(book){
 const rows=[];
 for(const t of book.staff){
  const miss=[];
  if(!t.rank)miss.push('दर्जा');if(!t.scale)miss.push('तलब स्केल');if(!t.account)miss.push('खाता नं.');if(!t.pan)miss.push('PAN');
  if(t.appType==='स्थायी'){if(!t.epfNo)miss.push('क.सं.को. नं.');if(t.epfPercent!==20)miss.push('क.सं.को. कट्टी २०% (१०+१०) जाँच्ने');if(t.bima!=='Yes')miss.push('शिक्षक बिमा (४००+४००) छैन, जाँच्ने')}
  else if(t.epfPercent>0&&!t.epfNo)miss.push('क.सं.को. नं.');
  if(t.appType!=='स्थायी'&&t.bima==='Yes')miss.push('शिक्षक बिमा स्थायीलाई मात्र हो, जाँच्ने');
  if(t.ssf==='Yes'){if(!t.ssfNo)miss.push('सामाजिक सुरक्षा कोष नं.');if(t.epfPercent>0||t.appType==='स्थायी')miss.push('सञ्चय कोष र सामाजिक सुरक्षा कोष दुवै राखिएको छ, एउटा मात्र राख्ने')}
  if(t.bima==='Yes'&&!t.bimaCard)miss.push('बिमा परिचयपत्र नं.');if(t.citVal&&!t.citNo)miss.push('ना.ल.को. नं.');
  if(miss.length)rows.push({id:t.id,name:t.name,missing:miss});
 }
 const school=[];if(!book.bank.bankName)school.push('बैंकको नाम');if(!book.school.principal)school.push('प्रधानाध्यापकको नाम');if(!book.school.accountOfficer)school.push('लेखापालको नाम');
 return {rows,school};
}
const monthsOf=r=>Array.from({length:periodMonths(r.fromMonth,r.toMonth)},(_,i)=>(r.fromMonth-1+i)%12+1);
export const activePaid=book=>(book.settings.paid??[]).filter(p=>p.status==='paid');
// Problems that would mean paying the same thing twice.
export function paidConflicts(book){
 const s=book.settings,mine=new Set(monthsOf(s)),out=[];
 for(const p of activePaid(book)){
  if(monthsOf(p).some(m=>mine.has(m)))out.push('यो अवधिको तलब पहिले नै भुक्तानी भएको छ: '+periodText(p.fromMonth,p.toMonth)+' ('+p.date+')');
  if(s.festivalOption!=='no'&&p.festivalOption===s.festivalOption)out.push((s.festivalOption==='dress'?'पोशाक भत्ता':'चाडपर्व भत्ता')+' यो आ.व. मा पहिले नै दिइसकिएको छ ('+p.date+')');
 }
 return [...new Set(out)];
}
const r2=n=>Math.round(n*100)/100;
export function paidRecord(book,{date,id}){
 const c=calculateBook(book),s=book.settings,T=c.totals;
 if(!c.included.length)throw Error('भुक्तानीमा कोही समावेश छैन।');
 const bad=c.included.filter(t=>!(t.scale>0)||!(t.netPayable>0));if(bad.length)throw Error('स्केल वा खुद रकम नमिलेका: '+bad.map(t=>t.name).join(', '));
 return {id,status:'paid',date,fromMonth:s.fromMonth,toMonth:s.toMonth,festivalOption:s.festivalOption,
  totals:{count:T.count,taxableGross:T.taxableGross,taxAmount:T.taxAmount,advanceDed:T.advanceDed,netPayable:T.netPayable,epfPeriod:T.epfPeriod,citPeriod:T.citPeriod,insPeriod:T.insPeriod,...(T.ssfPeriod?{ssfPeriod:T.ssfPeriod}:{}),festivalAllowance:T.festivalAllowance,
   mahangi:r2(c.included.reduce((a,t)=>a+t.mahangi*t.daysWorked/30*c.months,0))},
  rows:c.included.map(t=>({name:t.name,...(t.nameEn?{nameEn:t.nameEn}:{}),rank:t.rank,account:t.account,gross:r2(t.taxableGross+t.periodTotalDed),ded:t.periodTotalDed,tax:t.taxAmount,adv:t.advanceDed,net:t.netPayable}))};
}
// "प्रा. शि. तृ. ३५ दिन; भदौ ६ गतेदेखि प्रा. शि. द्वि. ५५ दिन"
const ne=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
export const splitText=t=>!t.rateSplit?'':t.rateSplit.segments.map((s,i)=>(i?NEPALI_MONTHS[s.from.month-1]+' '+ne(s.from.day)+' गतेदेखि ':'')+(s.rate.rank||'दर्जा नभएको')+' '+ne(s.days)+' दिन').join('; ');
// A change dated inside a period that is already paid: the difference is arrears.
export const changeInPaidPeriod=(book,month)=>activePaid(book).some(p=>monthsOf(p).some(m=>fiscalIndex(m)>=fiscalIndex(month)));
export function nextPeriod(book){
 const s=book.settings,n=periodMonths(s.fromMonth,s.toMonth),fiscal=m=>(m+8)%12,from=s.toMonth%12+1;
 if(fiscal(s.toMonth)===11)throw Error('असारसम्मको तलब सकियो। माथिबाट नयाँ आर्थिक वर्ष छान्नुहोस्।');
 let to=from;for(let i=1;i<n&&fiscal(to)<11;i++)to=to%12+1;
 return {...book,settings:{...s,fromMonth:from,toMonth:to,festivalOption:'no',bankLetterDate:'',letterCheque:''},staff:book.staff.map(t=>({...t,advanceDed:0,partialDays:30}))};
}
// ---------- one paid period → school accounts ----------
export const salaryTag=(id,part)=>'[तलब:'+id+':'+part+']';
export function salaryVoucherPlan(record,{date,bankId,source,chequeNo='',heads,advances=[]}){
 const P=n=>Math.round(n*100),T=record.totals,period=periodText(record.fromMonth,record.toMonth),plan=[];
 const has=id=>heads.expense.some(h=>h.id===id);if(!has('e_salary'))throw Error('लेखा सेटिङमा "पारिश्रमिक शिक्षक/कर्मचारी" शीर्षक भेटिएन।');
 const dearness=has('e_dearness')&&P(T.taxableGross)-P(T.mahangi)>=P(T.taxAmount)?P(T.mahangi):0;
 const add=(part,input)=>plan.push({part,input:{date,bankId,source,chequeNo,mode:'bank',...input,narration:input.narration+' '+salaryTag(record.id,part)}});
 const expense=(part,party,headId,amount,tds,narration)=>{if(amount>0)add(part,{type:'expense',party,headId,amount,tds,narration})};
 expense('salary','शिक्षक/कर्मचारी ('+T.count+' जना)','e_salary',P(T.taxableGross)-dearness,P(T.taxAmount),period+' को तलब');
 expense('dearness','शिक्षक/कर्मचारी ('+T.count+' जना)','e_dearness',dearness,0,period+' को महँगी भत्ता');
 expense('epf','कर्मचारी सञ्चय कोष','e_salary',P(T.epfPeriod),0,period+' को सञ्चय कोष दाखिला');
 expense('cit','नागरिक लगानी कोष','e_salary',P(T.citPeriod),0,period+' को ना.ल.को. दाखिला');
 expense('bima','शिक्षक बिमा','e_salary',P(T.insPeriod),0,period+' को बिमा दाखिला');
 expense('ssf','सामाजिक सुरक्षा कोष','e_salary',P(T.ssfPeriod??0),0,period+' को सामाजिक सुरक्षा कोष दाखिला');
 const missing=[];
 record.rows.forEach((r,i)=>{if(!(r.adv>0))return;const a=advances.find(x=>[r.name,r.nameEn].some(n=>n&&personKey(x.party)===personKey(n)));
  if(!a||a.balance<P(r.adv)){missing.push(r.name);return}
  add('adv'+i,{type:'advance_settle',party:a.party,returned:P(r.adv),lines:[],narration:period+' को तलबबाट पेश्की कट्टी'})});
 return {plan,missingAdvances:missing};
}
export function postedParts(record,vouchers){
 const m=new Map();for(const v of vouchers){if(v.status==='cancelled')continue;const x=/\[तलब:([A-Za-z0-9_-]+):([a-z0-9]+)\]/.exec(v.narration||'');if(x&&x[1]===record.id)m.set(x[2],v.no)}
 return m;
}
