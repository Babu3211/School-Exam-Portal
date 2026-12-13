// Form 8 and Form 14, Manual 2076 pp.56,66–67. Synthetic review only.
// Form 14 printed formula 10=3−9 conflicts with explanatory note 3−7.
// Do not certify or post either; expose the difference instead.
import {excelWorkbook} from '../excel-workbook.mjs';
import {fiscalMonths} from './report-preview.mjs';
const fail=m=>{throw Error(m)};
const txt=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=160&&!/[\u0000-\u001f]/.test(x);
const amt=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail('रकमको सीमा नाघ्यो।');return n;};
const shape=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.split(',').sort().join(',');
const school=s=>typeof s==='string'&&/^\d{9}$/.test(s);
const flags={previewOnly:true,postingAuthorized:false,officialReport:false,exactLayoutVerified:false};
const months=['बैशाख','जेठ','असार','साउन','भदौ','असोज','कार्तिक','मंसिर','पुष','माघ','फागुन','चैत्र'];
export function feeRegisterReview({schoolId,fiscalYear,className,permissionReference,students,receipts}){
 const fiscal=fiscalMonths(fiscalYear);
 if(!school(schoolId)||!txt(className)||!txt(permissionReference)||!Array.isArray(students)||students.length>500||!Array.isArray(receipts)||receipts.length>6000)fail('कक्षा, कानुनी अनुमति वा रसिद विवरण आवश्यक छ।');
 const people=new Map(),rolls=new Set(),references=new Set(),totals=Array(12).fill(0);
 for(const s of students){
  if(!shape(s,'id,roll,name')||![s.id,s.roll,s.name].every(txt)||people.has(s.id)||rolls.has(s.roll))fail('विद्यार्थी वा रोल नम्बर दोहोरियो/मिलेन।');
  people.set(s.id,{...s,amounts:Array(12).fill(0)});rolls.add(s.roll);
 }
 for(const r of receipts){
  if(!shape(r,'studentId,month,reference,amountPaisa')||!txt(r.reference)||!txt(r.studentId)||references.has(r.reference)||!amt(r.amountPaisa)||r.amountPaisa===0||!fiscal.some(m=>m.id===r.month))fail('नमुना रसिद, अवधि वा रकम मिलेन।');
  const s=people.get(r.studentId);if(!s)fail('छानिएको कक्षाको विद्यार्थी आवश्यक छ।');references.add(r.reference);
  const i=Number(r.month.slice(5))-1;s.amounts[i]=add(s.amounts[i],r.amountPaisa);totals[i]=add(totals[i],r.amountPaisa);
 }
 const rows=[...people.values()].sort((a,b)=>a.roll.localeCompare(b.roll,'en',{numeric:true})).map(s=>[s.roll,s.name,...s.amounts.map(x=>x/100)]);
 rows.push(['जम्मा रु.','',...totals.map(x=>x/100)]);
 return {...flags,schoolId,fiscalYear,className,permissionReference,headers:['रोल नं.','विद्यार्थीको नाम थर',...months],rows,totals,feeLegalityVerified:false,receiptVerified:false,exportReady:students.length>0};
}
export function expenditureReview({schoolId,fiscalYear,month,subheading,subheadingName,lines}){
 const fiscal=fiscalMonths(fiscalYear),idx=fiscal.findIndex(m=>m.id===month);
 if(!school(schoolId)||idx<0||!txt(subheading)||!txt(subheadingName)||!Array.isArray(lines)||lines.length>400)fail('विद्यालय, बजेट उपशीर्षक वा अवधि मिलेन।');
 const codes=new Set(),totals=Array(8).fill(0);let grossBalance=0;
 const items=lines.map(l=>{
  if(!shape(l,'code,name,approvedPaisa,releasePaisa,previousPaisa,currentPaisa,advancePaisa,evidenceReference')||typeof l.code!=='string'||!/^\d{5}$/.test(l.code)||!txt(l.name)||!txt(l.evidenceReference)||codes.has(l.code)||![l.approvedPaisa,l.releasePaisa,l.previousPaisa,l.currentPaisa,l.advancePaisa].every(amt)||idx===0&&l.previousPaisa!==0)fail('शीर्षक, प्रमाण वा रकम मिलेन।');codes.add(l.code);
  const gross=add(l.previousPaisa,l.currentPaisa);if(l.advancePaisa>gross)fail('कुल खर्चभन्दा पेश्की बढी भयो।');
  const net=add(gross,-l.advancePaisa),balance=add(l.approvedPaisa,-net),alternate=add(l.approvedPaisa,-gross);
  const vals=[l.approvedPaisa,l.releasePaisa,l.previousPaisa,l.currentPaisa,gross,l.advancePaisa,net,balance];
  vals.forEach((x,i)=>totals[i]=add(totals[i],x));grossBalance=add(grossBalance,alternate);
  return {...l,gross,net,balance,alternate,vals};
 }).sort((a,b)=>a.code.localeCompare(b.code));
 const rows=items.map(l=>[l.code,l.name,...l.vals.map(x=>x/100)]);
 rows.push(['कुल जम्मा','',...totals.map(x=>x/100)]);
 // Only percentages whose denominator is nonzero. No ratio treated as approval.
 rows.push(['बजेटको तुलना (%)','',...totals.map((x,i)=>i===0?'':totals[0]===0?'':Math.round(x/totals[0]*10000)/100)]);
 return {...flags,schoolId,fiscalYear,month,subheading,subheadingName,headers:['खर्च शीर्षक नं.','खर्च शीर्षकको नाम','अन्तिम बजेट','यस महिनासम्म निकासा','गत महिनासम्म खर्च','यस महिनाको खर्च','यस महिनासम्म खर्च','पेश्की','पेश्की बाहेक खर्च','बाँकी बजेट'],rows,items,totals,grossBalance,formulaConflict:true,formulaDifferencePaisa:add(totals[7],-grossBalance),sourceVerified:false,exportReady:items.length>0};
}
const pad=(r,w)=>[...r,...Array(w-r.length).fill('')];
export function feeRegisterWorkbook(input){
 const r=feeRegisterReview(input);if(!r.exportReady)fail('विद्यार्थी थप्नुहोस्।');const w=14;
 return {...flags,blob:excelWorkbook(pad(['फाराम ८ — शुल्क दर्ता किताब (नमुना, शुल्क उठाउने अनुमति होइन)'],w),[pad(['विद्यालय कोड',r.schoolId,'आ.व.',r.fiscalYear,'कक्षा',r.className],w),pad(['अनुमति सन्दर्भ (अप्रमाणित)',r.permissionReference],w),r.headers,...r.rows,pad(['वास्तविक शुल्क तथा रसिदको प्रमाण आवश्यक।'],w)],{sheetName:'Form8'}),filename:'preview-form-8.xlsx'};
}
export function expenditureWorkbook(input){
 const r=expenditureReview(input);if(!r.exportReady)fail('खर्च शीर्षक थप्नुहोस्।');const w=10;
 return {...flags,blob:excelWorkbook(pad(['फाराम १४ — खर्च फाँटवारी (रुजु मस्यौदा)'],w),[pad(['विद्यालय',r.schoolId,'आ.व.',r.fiscalYear,'महिना',r.month],w),pad(['उपशीर्षक',r.subheading,r.subheadingName],w),r.headers,...r.rows,pad(['मूल तालिका ३−९ अनुसार बाँकी रु.',r.totals[7]/100],w),pad(['व्याख्याको ३−७ अनुसार बाँकी रु.',r.grossBalance/100],w),pad(['फरक रु.',r.formulaDifferencePaisa/100,'सूत्र आधिकारिक पुष्टि बाँकी'],w),pad(['शीर्षक','प्रमाण सन्दर्भ (अप्रमाणित)'],w),...r.items.map(l=>pad([l.code,l.evidenceReference],w)),pad(['तयार गर्ने','','प्रमाणित गर्ने'],w)],{sheetName:'Form14'}),filename:'preview-form-14.xlsx'};
}
