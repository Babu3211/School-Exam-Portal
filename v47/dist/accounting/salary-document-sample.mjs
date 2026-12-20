import {renderFundTemplateDirectory} from './fund-export-readiness-display.mjs';
import {REFERENCE_REPORT_HEADERS} from './salary-reference-layout.mjs';
import {APPOINTMENT_TYPES,PAYROLL_COMPONENTS,monthIndex} from './nepal-payroll-2083.mjs';
import {todayAssessmentDate2083,validAssessmentDate2083} from '../assessment-date-2083.mjs';
import {v46StaffExcelRow} from '../v46-staff-excel-schema.mjs';
// Fixed fictitious data, never use registered staff or real bank account values.
// Original owner document is Word-compatible HTML (.doc), not a binary .doc.
const htmlEscape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const ownerLetterStyle='@page{size:A4;margin:1cm;} body{font-family:"Noto Sans Devanagari",Arial;font-size:10px;} table{width:100%;border-collapse:collapse;} th,td{border:1px solid #333;padding:2px 4px;font-size:9px;text-align:center;}';
export function ownerBankLetterMarkup(d,letter,sheet,{logoData='',amountWords=nepaliAmountWords(Math.round(sheet.rows.at(-1)[4]*100))}={}){
 const e=htmlEscape,fy=e(d.fiscalYear.replace(/\d/g,x=>'०१२३४५६७८९'[Number(x)]));
 const logo=/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logoData)&&logoData.length<=2000000?'<img alt="विद्यालयको लोगो" src="'+e(logoData)+'" style="max-width:80px;max-height:80px;">':'<span style="display:inline-block;width:80px;height:80px;border:1px dashed #aaa;text-align:center;line-height:80px;">Logo</span>';
 const base='border:1px solid #334155;padding:2px 4px;',headerStyles=['text-align:center;width:30px;','text-align:center;width:70px;','text-align:left;','text-align:center;width:130px;','text-align:right;width:80px;','text-align:center;width:60px;'],bodyStyles=['text-align:center;font-family:monospace;','text-align:center;','font-weight:600;text-align:left;','text-align:center;font-family:monospace;','text-align:right;font-family:monospace;font-weight:bold;',''];
 const total=sheet.rows.at(-1),data=sheet.rows.slice(0,-1);
 if(sheet.headers.length!==6||total?.[1]!=='जम्मा'||data.some(r=>r.length!==6||!Number.isSafeInteger(Math.round(r[4]*100))||r[4]<0)||data.reduce((n,r)=>n+Math.round(r[4]*100),0)!==Math.round(total[4]*100))throw Error('बैंक रकम मिलेन।');
 return '<div class="owner-letterhead" style="display:flex;justify-content:space-between;margin-bottom:6px;"><div style="width:80px;">'+logo+'</div><div style="flex:1;text-align:center;"><h1 style="font-size:15px;font-weight:bold;color:#1e3a8a;margin:0;">'+e(letter.schoolName)+'</h1><h2 style="font-size:12px;font-weight:bold;color:#1e40af;margin:0;">'+e(letter.schoolNameEnglish)+'</h2><p style="font-size:10px;margin:2px 0;">'+e(letter.schoolAddress)+'</p></div><div style="width:80px;"></div></div>'+
 '<div class="owner-letter-meta" style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:8px;"><div><p style="margin:1px 0;">प.सं. <strong>'+fy+'</strong></p><p style="margin:1px 0;">च.नं. '+e(letter.dispatchNo)+'</p></div><div><p style="margin:1px 0;">मिति: <strong>'+e(letter.letterDate)+'</strong></p></div></div>'+
 '<div class="owner-bank-address" style="font-size:10px;margin-bottom:6px;"><p style="margin:1px 0;">श्रीमान् प्रबन्धक ज्यू,</p><p style="margin:1px 0;font-weight:600;">'+e(letter.bankName)+'</p><p style="margin:1px 0;">'+e(letter.bankBranch)+'</p></div>'+
 '<div style="text-align:center;margin:6px 0;"><p style="font-weight:bold;font-size:11px;text-decoration:underline;">विषय :- रकम जम्मा गरिदिने बारे ।</p></div>'+
 '<p style="text-align:justify;font-size:10px;margin:6px 0;line-height:1.3;">प्रस्तुत सम्बन्धमा यस विद्यालयमा कार्यरत शिक्षक कर्मचारीहरूको आ.व. <strong>'+fy+'</strong> को <strong>'+e(d.monthName)+'</strong> महिनाको तलब भत्ता गरी जम्मा रू. <strong>'+Number(total[4]).toFixed(2)+'</strong> (अक्षरमा <strong>'+e(amountWords)+'</strong>) तपसिल बमोजिमको खातामा जम्मा गरिदिनु हुन अनुरोध छ ।</p>'+
 '<p style="font-size:10px;font-weight:bold;margin:6px 0 2px 0;">तपसिल :</p><table class="owner-bank-table" style="width:100%;border-collapse:collapse;font-size:9px;"><thead><tr style="background:#f1f5f9;font-weight:bold;">'+sheet.headers.map((h,i)=>'<th style="'+base+headerStyles[i]+'background:#f1f5f9;font-size:9px;">'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+
 data.map(r=>'<tr>'+r.map((v,i)=>'<td style="'+base+bodyStyles[i]+'font-size:9px;">'+e(i===4?Number(v).toFixed(2):v)+'</td>').join('')+'</tr>').join('')+
 '<tr style="background:#f1f5f9;font-weight:bold;"><td colspan="4" style="'+base+'text-align:center;background:#f1f5f9;font-size:9px;">जम्मा</td><td style="'+base+'text-align:right;font-family:monospace;background:#f1f5f9;font-size:9px;">'+Number(total[4]).toFixed(2)+'</td><td style="'+base+'background:#f1f5f9;font-size:9px;">'+e(total[5])+'</td></tr></tbody></table>'+
 '<table class="owner-letter-signatures" style="width:100%;border-collapse:collapse;margin-top:30px;page-break-inside:avoid;"><tbody><tr>'+[['लेखापाल',letter.accountantName],['प्रधानाध्यापक',letter.headteacherName]].map(([role,name])=>'<td style="width:50%;border:0;padding:8px 4px;text-align:center;vertical-align:top;"><p style="margin:0 0 3px;">................................</p><p style="margin:3px 0;">'+(name?e(name):'')+'</p><p style="font-weight:bold;margin:3px 0;">'+role+'</p></td>').join('')+'</tr></tbody></table>';
}
export function sampleOwnerBankLetterDoc(month,logoData='',options={}){
 const r=sampleSalaryDocument(month,options);
 const markup=ownerBankLetterMarkup(r.d,r.letter,r.sheet,{logoData});
 const html='\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Bank Letter</title><style>'+ownerLetterStyle+'</style></head><body><p style="text-align:center;font-weight:bold;color:#8a491f;">'+htmlEscape(r.letter.warning)+'</p>'+markup+'</body></html>';
 return {blob:new Blob([html],{type:'application/msword'}),filename:'sample-bank-letter-'+r.d.month+'.doc',previewOnly:true,paymentAuthorized:false};
}
import {excelWorkbook} from '../excel-workbook.mjs';
const views=['salary-sheet','bank-letter','bank-list'],months=['साउन','भदौ','असोज','कात्तिक','मंसिर','पुस','माघ','फागुन','चैत','वैशाख','जेठ','असार'].map((name,i)=>({name,id:(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0')}));
const money=n=>n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const warning='परीक्षण मस्यौदा — वास्तविक भुक्तानी वा बैंकमा पेश नगर्नुहोस्।';
const smallWords='शून्य एक दुई तीन चार पाँच छ सात आठ नौ दस एघार बाह्र तेह्र चौध पन्ध्र सोह्र सत्र अठार उन्नाइस बीस एक्काइस बाइस तेइस चौबीस पच्चीस छब्बीस सत्ताइस अठ्ठाइस उनन्तीस तीस एकतीस बत्तीस तेत्तीस चौँतीस पैंतीस छत्तीस सैंतीस अठतीस उनन्चालीस चालीस एकचालीस बयालीस त्रिचालीस चवालीस पैंतालीस छयालीस सैंतालीस अठचालीस उनन्चास पचास एकाउन्न बाउन्न त्रिपन्न चवन्न पचपन्न छपन्न सन्ताउन्न अन्ठाउन्न उनन्साठी साठी एकसट्ठी बयसट्ठी त्रिसट्ठी चौँसट्ठी पैंसट्ठी छयसट्ठी सतसट्ठी अठसट्ठी उनन्सत्तरी सत्तरी एकहत्तर बहत्तर त्रिहत्तर चौहत्तर पचहत्तर छयहत्तर सतहत्तर अठहत्तर उनासी असी एकासी बयासी त्रियासी चौरासी पचासी छयासी सतासी अठासी उनान्नब्बे नब्बे एकानब्बे बयानब्बे त्रियानब्बे चौरानब्बे पन्चानब्बे छयानब्बे सन्तानब्बे अन्ठानब्बे उनान्सय'.split(' ');
function words(n){if(n<100)return smallWords[n];for(const [unit,name] of [[1000000000,'अर्ब'],[10000000,'करोड'],[100000,'लाख'],[1000,'हजार'],[100,'सय']])if(n>=unit)return words(Math.floor(n/unit))+' '+name+(n%unit?' '+words(n%unit):'');}
export function nepaliAmountWords(paisa){if(!Number.isSafeInteger(paisa)||paisa<0)throw Error('अक्षरेपी रकम मिलेन।');const r=Math.floor(paisa/100),p=paisa%100;return words(r)+(p?' रुपैयाँ '+words(p)+' पैसा':'')+' मात्र';}
export const SAMPLE_REPORT_PEOPLE=Object.freeze([{id:'sample-teacher',name:'नमुना शिक्षक',gross:3000000,deduction:300000,net:2700000,account:'DEMO-001',position:'शिक्षक'},{id:'sample-staff',name:'नमुना कर्मचारी',gross:2000000,deduction:200000,net:1800000,account:'DEMO-002',position:'कर्मचारी'}].map(Object.freeze));
export function sampleSalaryDocument(month,{staffIds=SAMPLE_REPORT_PEOPLE.map(p=>p.id),profile={},letterDate='नमुना मिति',accountantName='',headteacherName=''}={}){
 if([accountantName,headteacherName].some(v=>typeof v!=='string'||v.length>160||/[\u0000-\u001f\u007f]/.test(v)))throw Error('नाम थर मिलाउनुहोस्।');
 const selected=Array.isArray(month)?month:[month];
 if(!selected.length||selected.length>12||new Set(selected).size!==selected.length||selected.some(x=>!months.some(m=>m.id===x)))throw Error('महिना मिलेन।');
 const chosen=months.filter(m=>selected.includes(m.id)),period=chosen.map(m=>m.id).join('_'),monthName=chosen.map(m=>m.name).join(', ');
 if(!Array.isArray(staffIds)||!staffIds.length||new Set(staffIds).size!==staffIds.length||staffIds.some(id=>!SAMPLE_REPORT_PEOPLE.some(p=>p.id===id)))throw Error('कर्मचारी छान्नुहोस्।');
 const people=SAMPLE_REPORT_PEOPLE.filter(p=>staffIds.includes(p.id));
 const monthly=chosen.flatMap(m=>people.map(p=>({...p,month:m.id})));
 const total=key=>monthly.reduce((n,p)=>n+p[key],0);
 if(monthly.some(p=>p.gross-p.deduction!==p.net)||total('gross')-total('deduction')!==total('net'))throw Error('नमुना रकम मिलेन।');
 const d={schoolId:profile.schoolId??'000000000',fiscalYear:'2083/84',month:period,monthName,months:chosen.map(m=>m.id),staffIds:people.map(p=>p.id)},amount=total('net')/100,schoolName=profile.nameNepali||profile.nameEnglish||'नमुना विद्यालय',schoolAddress=[profile.addressNepali,profile.addressEnglish].filter(Boolean).join(' · ')||'काल्पनिक ठेगाना';
 const headers=['क्र.सं.','शिक्षक तथा कर्मचारीको नाम थर','दर्जा','तलब स्केल','ग्रेड','ग्रेड रकम','जम्मा','क.सं.को','बिमा','प्रोत्साहन','महंगी','प्र.अ.','स्थानीय','प्रोत्साहन भत्ता','मासिक कुल','क.सं.को','ना.ल.को','बिमा','क.सं.को अवधि','ना.ल.को अवधि','बिमा अवधि','जम्मा कट्टी','चाडपर्व','कर सहित','सा.सु. कर','पेश्की','खुद'];
 const rows=people.map((p,i)=>{const own=monthly.filter(r=>r.id===p.id),sum=k=>own.reduce((n,r)=>n+r[k],0)/100,gross=sum('gross'),deduction=sum('deduction'),net=sum('net');return [i+1,p.name,p.position,gross,0,0,gross,0,0,0,0,0,0,0,gross,0,deduction,0,0,deduction,0,deduction,0,net,0,0,net];});
 const totals=headers.map((_,i)=>i===0?'':i===1?'जम्मा':i===2?'':rows.reduce((n,row)=>n+row[i],0));
 const salary={title:'तलबी भरपाई — नमुना',headers,rows:[...rows,totals]};
 const sheet={title:'बैंक खातामा खुद तलब जम्मा गर्ने सूची — नमुना',headers:['क्र.सं.','पद','शिक्षक तथा कर्मचारीको नाम थर','खाता नम्बर','खातामा जम्मा हुने रकम','कैफियत'],rows:[...people.map((p,i)=>[i+1,p.position,p.name,p.account,monthly.filter(r=>r.id===p.id).reduce((n,r)=>n+r.net,0)/100,'']),['','जम्मा','','',amount,'']]};
 const letter={layout:'owner-bank-letter-v1',schoolName,schoolNameEnglish:profile.nameEnglish||'Sample School',schoolAddress,title:'विषय :- रकम जम्मा गरिदिने बारे ।',dispatchNo:'SAMPLE-ONLY',letterDate,accountantName:accountantName.trim(),headteacherName:headteacherName.trim(),to:'श्रीमान् प्रबन्धक ज्यू,',bankName:'नमुना बैंक',bankBranch:'नमुना शाखा',body:'प्रस्तुत सम्बन्धमा यस विद्यालयमा कार्यरत शिक्षक कर्मचारीहरूको आ.व. '+d.fiscalYear+' को '+monthName+' महिनाको तलब भत्ता गरी जम्मा रू. '+money(amount)+' (अक्षरमा '+nepaliAmountWords(total('net'))+') तपसिल बमोजिमको खातामा जम्मा गरिदिनु हुन अनुरोध छ ।',attachment:'तपसिल :',warning,signatures:[]};
 return {d,letter,sheet,salary,amount,previewOnly:true,paymentAuthorized:false};
}
export function sampleSalaryWorkbook(view,month,options={}){
 if(!views.includes(view))throw Error('नमुना प्रतिवेदन मिलेन।');
 const r=sampleSalaryDocument(month,options),t=view==='salary-sheet'?r.salary:r.sheet;
 const meta=[warning,r.letter.schoolName+' · आ.व. '+r.d.fiscalYear+' · '+r.d.monthName+' ('+r.d.month+')',t.title,...(view==='bank-letter'?['लेखापाल: '+(r.letter.accountantName||''),'प्रधानाध्यापक: '+(r.letter.headteacherName||'')]:[])];
 const rows=meta.map(text=>[text,...Array(t.headers.length-1).fill('')]);
 return {blob:excelWorkbook(t.headers,[...t.rows,...rows],{sheetName:view==='salary-sheet'?'Salary_Report':'Bank Letter'}),filename:'sample-'+view+'-'+r.d.month+'.xlsx',previewOnly:true,paymentAuthorized:false};
}
// Only explicit, active Staff designations are evidence of signatory identity.
// Never infer headteacher from school_admin login, seniority or salary level.
export function resolveLetterSigners(schoolId,documents){
 if(!/^\d{9}$/.test(schoolId)||!Array.isArray(documents)||documents.length>200||new Set(documents.map(d=>d?.id)).size!==documents.length||documents.some(d=>!d?.id||d.data?.schoolId!==schoolId))throw Error('विद्यालयका कर्मचारीको सूची मिलेन।');
 const normalized=v=>typeof v==='string'?v.normalize('NFKC').trim().toLowerCase().replace(/[\s._-]+/g,''):'';
 const head=new Set(['headteacher','headmaster','headmistress','principal','प्रधानाध्यापक','प्रधानाध्यापिका','प्रअ'].map(normalized));
 const accountant=new Set(['accountant','लेखापाल'].map(normalized));
 const safeName=n=>typeof n==='string'&&n.trim().length>0&&n.trim().length<=160&&!/[\u0000-\u001f\u007f]/.test(n);
 const found={headteacher:[],accountant:[]};
 for(const {data:r} of documents){
  if(r.active===false||!['कार्यरत','active','working'].includes(String(r.status??'').trim().toLowerCase()))continue;
  const types=new Set([r.levelCategory,r.position,r.role,r.designation,r.responsibility].map(normalized));
  const h=[...types].some(v=>head.has(v)),a=[...types].some(v=>accountant.has(v));
  const fields=v46StaffExcelRow(r),name=[fields[1],fields[2]].find(safeName)?.trim()??'';
  // Count ambiguous/unnamed records as candidates; do not silently pick another.
  if(h)found.headteacher.push({name:h&&a?'':name});
  if(a)found.accountant.push({name:h&&a?'':name});
 }
 const result=key=>found[key].length===1?found[key][0].name:'';
 return {headteacherName:result('headteacher'),accountantName:result('accountant'),headteacherStatus:found.headteacher.length>1?'ambiguous':result('headteacher')?'verified':'missing',accountantStatus:found.accountant.length>1?'ambiguous':result('accountant')?'verified':'missing'};
}
// Receipt projection from the already validated local sample calculation.
function validatedCalculatedSalary(batch){
 const fail=()=>{throw Error('सामूहिक तलब भरपाईको हिसाब मिलेन।');};
 const keys=['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'],zero=()=>Object.fromEntries(keys.map(k=>[k,0]));
 const moneyOk=n=>Number.isSafeInteger(n)&&n>=0,add=(a,b)=>{if(!moneyOk(b)||!moneyOk(a+b))fail();return a+b;};
 if(batch?.format!=='smss-sample-payroll-period-v1'||batch.sampleOnly!==true||batch.postingAuthorized!==false||batch.paymentAuthorized!==false||!Array.isArray(batch.months)||!batch.months.length||batch.months.length>12||batch.months.some((m,i)=>i&&monthIndex(m)!==monthIndex(batch.months[i-1])+1)||!Array.isArray(batch.rows)||!batch.rows.length||batch.rows.length>200||new Set(batch.rows.map(r=>r.staffId)).size!==batch.rows.length)fail();
 batch.months.forEach(monthIndex);
 const totals=zero(),allAmounts={},projected=batch.rows.map(r=>{
  if(typeof r.staffId!=='string'||!r.staffId||typeof r.staffName!=='string'||!r.staffName.trim()||!Object.hasOwn(APPOINTMENT_TYPES,r.appointment)||!Array.isArray(r.monthly)||r.monthly.length!==batch.months.length)fail();
  const sums=zero(),amounts={};
  for(const [i,m] of r.monthly.entries()){
   const x=m.row;if(m.month!==batch.months[i]||m.staffId!==r.staffId||m.sampleOnly!==true||m.postingAuthorized!==false||m.paymentAuthorized!==false||x?.staffId!==r.staffId||x.staffName!==r.staffName||!Array.isArray(x.lines)||new Set(x.lines.map(l=>l.componentId)).size!==x.lines.length)fail();
   const parts={earning:0,deduction:0,employerContribution:0};
   for(const l of x.lines){const c=PAYROLL_COMPONENTS.find(c=>c.id===l.componentId);if(!c||c.type!==l.type||!moneyOk(l.amountPaisa))fail();parts[c.type]=add(parts[c.type],l.amountPaisa);amounts[c.id]=add(amounts[c.id]??0,l.amountPaisa);}
   if(parts.earning!==x.allowancePaisa||parts.deduction!==x.deductionPaisa||parts.employerContribution!==x.employerContributionPaisa||x.basicPaisa+x.allowancePaisa!==x.grossPaisa||x.grossPaisa-x.deductionPaisa!==x.netPaisa||x.grossPaisa+x.employerContributionPaisa!==x.totalEmployerCostPaisa)fail();
   for(const k of keys)sums[k]=add(sums[k],x[k]);
  }
  for(const k of keys){if(r[k]!==sums[k])fail();totals[k]=add(totals[k],sums[k]);}
  for(const [id,n] of Object.entries(amounts))allAmounts[id]=add(allAmounts[id]??0,n);
  return {...sums,staffName:r.staffName,appointment:r.appointment,amounts};
 });
 for(const k of keys)if(batch.totals?.[k]!==totals[k])fail();
 return {projected,totals,allAmounts};
}
export function calculatedSalarySheet(batch){
 const {projected,totals,allAmounts}=validatedCalculatedSalary(batch);
 const active=PAYROLL_COMPONENTS.filter(c=>Object.hasOwn(allAmounts,c.id)),earn=active.filter(c=>c.type==='earning'),deduct=active.filter(c=>c.type==='deduction'),employer=active.filter(c=>c.type==='employerContribution');
 const values=r=>[r.basicPaisa,...earn.map(c=>r.amounts[c.id]??0),r.grossPaisa,...deduct.map(c=>r.amounts[c.id]??0),r.deductionPaisa,r.netPaisa,...employer.map(c=>r.amounts[c.id]??0),r.employerContributionPaisa,r.totalEmployerCostPaisa].map(n=>n/100);
 return {title:'तलबी भरपाई — गणना गरिएको नमुना',headers:['क्र.सं.','शिक्षक तथा कर्मचारीको नाम थर','नियुक्ति','मूल तलब',...earn.map(c=>c.name),'कुल तलब',...deduct.map(c=>c.name),'जम्मा कट्टी','खुद पाउने',...employer.map(c=>c.name),'संस्था योगदान','कुल लागत'],rows:[...projected.map((r,i)=>[i+1,r.staffName,APPOINTMENT_TYPES[r.appointment],...values(r)]),['','जम्मा','',...values({...totals,amounts:allAmounts})]],months:[...batch.months],staffCount:projected.length,filename:'calculated-salary-SAMPLE-'+batch.months.join('_')+'.xlsx',paymentAuthorized:false,postingAuthorized:false};
}
// Reference-format report. Monthly figures are shown only when identical for
// every selected month; exact period deductions and net always come from the
// validated V47 calculation. Never reproduce the reference's duplicate incentive
// or flat tax formula. Detailed component report remains available for audit.
export function calculatedReferenceSalarySheet(batch){
 const {projected,totals,allAmounts}=validatedCalculatedSalary(batch);
 const n=(r,id)=>r.amounts[id]??0;
 const monthly=(r,fn)=>{const values=r.monthly.map(m=>fn(m.row));return values.every(v=>v===values[0])?values[0]/100:'';};
 const line=(x,id)=>x.lines.find(l=>l.componentId===id)?.amountPaisa??0;
 const baseGrade=x=>x.basicPaisa+line(x,'grade');
 const ordinaryGross=x=>x.grossPaisa-line(x,'festival')-line(x,'dress');
 const rows=projected.map((r,i)=>{
  const m=batch.rows[i],common=fn=>monthly(m,fn),part=id=>common(x=>line(x,id));
  const grade=part('grade');
  return [i+1,r.staffName,APPOINTMENT_TYPES[r.appointment],common(x=>x.basicPaisa),grade===0?0:'',grade,common(baseGrade),part('pfEmployer'),part('teacherInsuranceEmployer'),part('incentive'),part('dearness'),part('headship'),part('local'),'',common(ordinaryGross),part('pfEmployee'),part('cit'),part('teacherInsuranceEmployee'),n(r,'pfEmployee')/100,n(r,'cit')/100,n(r,'teacherInsuranceEmployee')/100,(r.deductionPaisa-n(r,'tax')-n(r,'loan'))/100,n(r,'festival')/100,(r.netPaisa+n(r,'tax')+n(r,'loan'))/100,n(r,'tax')/100,n(r,'loan')/100,r.netPaisa/100];
 });
 const total=['','जम्मा','',...Array(24).fill('')];
 for(const i of [3,5,6,7,8,9,10,11,12,14,15,16,17,18,19,20,21,22,23,24,25,26]){
  if(rows.every(r=>typeof r[i]==='number'))total[i]=rows.reduce((sum,r)=>sum+Math.round(r[i]*100),0)/100;
 }
 if(Math.round(total[26]*100)!==totals.netPaisa||Math.round(total[23]*100)!==totals.netPaisa+(allAmounts.tax??0)+(allAmounts.loan??0))throw Error('तलबी भरपाईको जम्मा मिलेन।');
 const notes=['मासिक दर फरक भए सम्बन्धित कोष खाली हुन्छ; अवधिको वास्तविक जम्मा र खुद रकम यथावत् छन्। ग्रेड सङ्ख्या प्रमाणित नभए खाली।','प्रोत्साहन भत्ता एकपटक मात्र गणना गरिएको छ। मासिक कुलमा संस्था योगदान र एकपटकको चाडपर्व/पोशाक रकम समावेश छैन।','कर सहित = खुद + कर + पेश्की/ऋण कट्टी; जम्मा कट्टीमा कर र पेश्की/ऋण समावेश छैन। अन्य भत्ता, कट्टी र संस्थागत योगदान विस्तृत हिसाबमा छन्।','अवधिको कुल तलब रु. '+money(totals.grossPaisa/100)+' · कुल कट्टी रु. '+money(totals.deductionPaisa/100)+' · खुद रु. '+money(totals.netPaisa/100)+' · संस्था योगदान रु. '+money(totals.employerContributionPaisa/100)];
 return {title:'तलबी भरपाई — गणना गरिएको नमुना',headers:[...REFERENCE_REPORT_HEADERS.salary],rows:[...rows,total],months:[...batch.months],staffCount:projected.length,notes,filename:'calculated-salary-SAMPLE-'+batch.months.join('_')+'.xlsx',paymentAuthorized:false,postingAuthorized:false};
}
// All reports share the validated salary batch. Missing real identifiers stay blank.
const calculatedFundViews=Object.freeze({
 'restricted-epfFatwari':{title:'कर्मचारी सञ्चय कोष (EPF)',headers:REFERENCE_REPORT_HEADERS.epf,employee:'pfEmployee',employer:'pfEmployer'},
 'restricted-insuranceFatwari':{title:'शिक्षक बीमा',headers:REFERENCE_REPORT_HEADERS.insurance,employee:'teacherInsuranceEmployee',employer:'teacherInsuranceEmployer'},
 'restricted-savingsFatwari':{title:'नागरिक लगानी कोष — बचत वृद्धि',headers:REFERENCE_REPORT_HEADERS.cit,employee:'savingsGrowthEmployee',employer:'savingsGrowthEmployer'},
 'reference-cit':{title:'नागरिक लगानी कोष (सामान्य)',headers:REFERENCE_REPORT_HEADERS.cit,employee:'cit'},
 'restricted-citPensionReview':{title:'नागरिक पेन्सन',headers:REFERENCE_REPORT_HEADERS.cit,employee:'citPensionEmployee',employer:'citPensionEmployer'},
 'restricted-ssfCollection':{title:'सामाजिक सुरक्षा कोष',headers:REFERENCE_REPORT_HEADERS.epf,employee:'ssfEmployee',employer:'ssfEmployer'}
});
export function calculatedFundSheet(batch,view){
 const spec=Object.hasOwn(calculatedFundViews,view)?calculatedFundViews[view]:null;
 if(!spec)throw Error('कोष प्रतिवेदन मिलेन।');
 const {projected,allAmounts}=validatedCalculatedSalary(batch);
 const amount=(r,key)=>key?(r.amounts[key]??0):0,rows=[];
 let employeePaisa=0,employerPaisa=0;
 for(const r of projected){
  const employee=amount(r,spec.employee),employer=amount(r,spec.employer),total=employee+employer;
  if(!Number.isSafeInteger(total))throw Error('कोष रकम मिलेन।');
  employeePaisa+=employee;employerPaisa+=employer;
  if(!total)continue;
  // Do not fabricate member IDs. This workbook is a reconciliation draft only.
  rows.push(spec.headers.length===7?[rows.length+1,APPOINTMENT_TYPES[r.appointment],r.staffName,'',total/100,employee/100,employer/100]:['','','',total/100,r.staffName]);
 }
 const totalPaisa=employeePaisa+employerPaisa;
 if(!Number.isSafeInteger(totalPaisa)||employeePaisa!==(allAmounts[spec.employee]??0)||employerPaisa!==(allAmounts[spec.employer]??0))throw Error('कोष जम्मा मिलेन।');
 return {title:spec.title+' — गणना गरिएको नमुना',headers:[...spec.headers],rows,months:[...batch.months],staffCount:rows.length,employeePaisa,employerPaisa,totalPaisa,filename:'calculated-fund-SAMPLE-'+view+'-'+batch.months.join('_')+'.xlsx',paymentAuthorized:false,postingAuthorized:false,uploadAuthorized:false};
}
// Same selected batch, exact net payable; intentionally no verified bank identifiers.
export function calculatedBankSheet(batch){
 const {projected,totals}=validatedCalculatedSalary(batch);
 const rows=projected.map((r,i)=>[i+1,APPOINTMENT_TYPES[r.appointment],r.staffName,'',r.netPaisa/100,'नमुना मात्र']);
 return {title:'बैंक जम्मा सूची — परीक्षण मस्यौदा',headers:[...REFERENCE_REPORT_HEADERS.bank],rows:[...rows,['','जम्मा','','',totals.netPaisa/100,'']],months:[...batch.months],staffCount:rows.length,netPaisa:totals.netPaisa,filename:'calculated-bank-SAMPLE-'+batch.months.join('_')+'.xlsx',paymentAuthorized:false,postingAuthorized:false,uploadAuthorized:false};
}
export function calculatedBankLetter(batch,{profile={},letterDate,logoData=''}={}){
 if(!validAssessmentDate2083(letterDate))throw Error('पत्र मिति मिलाउनुहोस्।');
 const sheet=calculatedBankSheet(batch),d={fiscalYear:'2083/84',monthName:months.filter(m=>sheet.months.includes(m.id)).map(m=>m.name).join(', ')};
 const letter={schoolName:profile.nameNepali||profile.nameEnglish||'नमुना विद्यालय',schoolNameEnglish:profile.nameEnglish||'',schoolAddress:[profile.addressNepali,profile.addressEnglish].filter(Boolean).join(' · '),dispatchNo:'SAMPLE-ONLY',letterDate,bankName:'प्रमाणित बैंक विवरण बाँकी',bankBranch:'',accountantName:'',headteacherName:''};
 const markup=ownerBankLetterMarkup(d,letter,sheet,{logoData}).replace('तपसिल बमोजिमको खातामा जम्मा गरिदिनु हुन अनुरोध छ ।','तपसिलमा परीक्षणका लागि मात्र देखाइएको छ। कुनै रकम जम्मा गर्ने अनुरोध होइन।');
 const warningMarkup='<p style="text-align:center;font-weight:bold;color:#a11;">परीक्षण मस्यौदा — बैंकमा पेश नगर्नुहोस्। खाता नम्बर र स्वीकृति बाँकी।</p>';
 return {sheet,markup:warningMarkup+markup,blob:new Blob(['\uFEFF<html><head><meta charset="utf-8"><style>'+ownerLetterStyle+'</style></head><body>'+warningMarkup+markup+'</body></html>'],{type:'application/msword'}),filename:'calculated-bank-letter-SAMPLE-'+sheet.months.join('_')+'.doc',previewOnly:true,paymentAuthorized:false,postingAuthorized:false};
}
// Reconcile the tax already calculated by payroll; do not invent taxable payment,
// PAN, transaction date or TDS code. The official IRD review route stays separate.
export function calculatedTdsSheet(batch){
 const {projected,allAmounts}=validatedCalculatedSalary(batch);
 const rows=projected.filter(r=>(r.amounts.tax??0)>0).map(r=>['',r.staffName,'','','',r.amounts.tax/100,'']);
 const taxPaisa=projected.reduce((sum,r)=>sum+(r.amounts.tax??0),0);
 if(!Number.isSafeInteger(taxPaisa)||taxPaisa!==(allAmounts.tax??0))throw Error('कर कट्टीको जम्मा मिलेन।');
 return {title:'TDS — कर कट्टी रुजु (परीक्षण मस्यौदा)',headers:[...REFERENCE_REPORT_HEADERS.tax],rows,months:[...batch.months],staffCount:rows.length,taxPaisa,filename:'calculated-tds-SAMPLE-'+batch.months.join('_')+'.xlsx',paymentAuthorized:false,postingAuthorized:false,uploadAuthorized:false};
}
export function mountSampleSalaryReports(profile={},signers={}){
 const el=id=>document.getElementById(id),panel=el('sampleSalaryReports'),out=el('sampleSalaryDocument'),month=el('sampleReportMonth'),word=el('sampleReportWord'),excel=el('sampleReportExcel'),status=el('sampleReportStatus');
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};let view='bank-letter',urls=[],calculated=null,calculatedBatch=null,calculationMode=false;
 const staffBox=el('sampleReportStaff'),date=el('sampleLetterDate'),selection=el('sampleReportSelection'),dateBox=el('sampleLetterDateField'),logoData=profile.logoData??'',monthSummary=el('sampleSelectedMonths'),signNote=el('sampleLetterSignerStatus');
 date.value=todayAssessmentDate2083();
 for(const m of months){const o=node('option',m.name);o.value=m.id;month.append(o);}month.options[0].selected=true;
 const monthChecks=el('sampleMonthChecks');for(const [i,m] of months.entries()){const label=node('label'),input=node('input');input.type='checkbox';input.value=m.id;input.checked=i===0;input.addEventListener('change',()=>{month.options[i].selected=input.checked;draw();});label.append(input,node('span',m.name));monthChecks.append(label);}
 for(const p of SAMPLE_REPORT_PEOPLE){const label=node('label'),input=node('input');input.type='checkbox';input.value=p.id;input.checked=true;input.addEventListener('change',draw);label.append(input,node('span',p.name));staffBox.append(label);}
 const selectedMonths=()=>[...month.selectedOptions].map(o=>o.value);
 const options=()=>({staffIds:[...staffBox.querySelectorAll('input:checked')].map(x=>x.value),profile,letterDate:date.value,accountantName:signers.accountantName??'',headteacherName:signers.headteacherName??''});
 const current=()=>sampleSalaryDocument(selectedMonths(),options());
 el('sampleStaffAll').addEventListener('click',()=>{for(const x of staffBox.querySelectorAll('input'))x.checked=true;draw();});
 el('sampleStaffNone').addEventListener('click',()=>{for(const x of staffBox.querySelectorAll('input'))x.checked=false;draw();});
 date.addEventListener('input',draw);

 function retire(){const old=urls;urls=[];for(const url of old)setTimeout(()=>URL.revokeObjectURL(url),30000);for(const a of [word,excel]){a.href='#';a.removeAttribute('download');}}
 function table(sheet){const wrap=node('div');wrap.className='salary-table-wrap';const t=node('table');t.className='salary-table'+(sheet.headers.length===6?' owner-bank-table':' owner-salary-sheet');const head=node('thead'),tr=node('tr');for(const h of sheet.headers)tr.append(node('th',h));head.append(tr);t.append(head);const body=node('tbody');for(const row of sheet.rows){const tr=node('tr');if(sheet.headers.length===6&&row[1]==='जम्मा'){const total=node('td','जम्मा');total.colSpan=4;tr.append(total,node('td',money(row[4])),node('td',row[5]));}else for(const [i,v] of row.entries())tr.append(node('td',typeof v==='number'&&i>1&&!(sheet.headers.length===27&&i===4)?money(v):v));body.append(tr);}t.append(body);wrap.append(t);return wrap;}
 const isCalculatedFund=key=>Object.hasOwn(calculatedFundViews,key);
 const isCalculatedReview=key=>isCalculatedFund(key)||key==='reference-tds';
 const activeCalculatedSheet=()=>view==='salary-sheet'?calculated:calculatedBatch&&view==='reference-tds'?calculatedTdsSheet(calculatedBatch):calculatedBatch&&isCalculatedFund(view)?calculatedFundSheet(calculatedBatch,view):calculatedBatch&&['bank-letter','bank-list'].includes(view)?calculatedBankSheet(calculatedBatch):null;
 function draw(){retire();status.textContent='';for(const input of monthChecks.querySelectorAll('input'))input.checked=selectedMonths().includes(input.value);selection.hidden=view!=='salary-sheet';dateBox.hidden=view!=='bank-letter';signNote.hidden=view!=='bank-letter';signNote.textContent=[signers.accountantStatus!=='verified'?'लेखापालको स्पष्ट जिम्मेवारी भेटिएन।':null,signers.headteacherStatus!=='verified'?'प्रधानाध्यापकको स्पष्ट जिम्मेवारी भेटिएन। Teacher & Staff मा रुजु गरी पुनः खोल्नुहोस्।':null].filter(Boolean).join(' ');signNote.hidden=view!=='bank-letter'||!signNote.textContent;monthSummary.textContent=months.filter(m=>selectedMonths().includes(m.id)).map(m=>m.name).join(', ')||'महिना छानिएको छैन';word.hidden=view!=='bank-letter';out.dataset.reportView=view;
 excel.hidden=false;el('sampleReportPrint').hidden=false;
 if(calculationMode){selection.hidden=true;dateBox.hidden=true;signNote.hidden=true;word.hidden=true;monthSummary.textContent=calculated?months.filter(m=>calculated.months.includes(m.id)).map(m=>m.name).join(', '):'पुनः हिसाब आवश्यक';out.replaceChildren();const sheet=activeCalculatedSheet();if(!sheet){const message=!calculated?'तलब हिसाब पुनः गर्नुहोस्।':'प्रमाणित बैंक खाता र स्वीकृत तलब आवश्यक छ। नमुना रकमबाट बैंक पत्र तयार हुँदैन।';out.append(node('p',message));status.textContent=message;excel.hidden=true;el('sampleReportPrint').hidden=true;return;}const warn=node('p','परीक्षण मस्यौदा — स्वीकृत तलब वा भुक्तानी होइन।');warn.className='sample-doc-warning';if(view==='bank-letter'){dateBox.hidden=false;try{const letter=calculatedBankLetter(calculatedBatch,{profile,letterDate:date.value,logoData});const paper=node('div');paper.className='owner-original-letter';paper.innerHTML=letter.markup;const bankTable=paper.querySelector('.owner-bank-table'),scroll=node('div');scroll.className='owner-bank-scroll';scroll.tabIndex=0;scroll.setAttribute('aria-label','बैंक तालिका दायाँ बायाँ सार्नुहोस्');bankTable.before(scroll);scroll.append(bankTable);out.append(warn,paper);word.hidden=false;}catch(e){out.append(warn,node('p',e.message));excel.hidden=true;el('sampleReportPrint').hidden=true;}return;}out.append(warn,node('h2',profile.nameNepali||profile.nameEnglish||'नमुना विद्यालय'),node('p','आ.व. २०८३/८४ · '+monthSummary.textContent+' · '+sheet.staffCount+' जना'),node('h3',sheet.title),table(sheet));if(view==='salary-sheet'){for(const note of sheet.notes)out.append(node('p',note));const detail=node('details');detail.append(node('summary','विस्तृत हिसाब'),table(calculatedSalarySheet(calculatedBatch)));out.append(detail);}if(isCalculatedFund(view))out.append(node('p','कर्मचारी योगदान रु. '+money(sheet.employeePaisa/100)+' · संस्था योगदान रु. '+money(sheet.employerPaisa/100)+' · जम्मा रु. '+money(sheet.totalPaisa/100)),node('p','कोष परिचय नम्बर खाली छन्। यो अनलाइन Upload वा भुक्तानीका लागि होइन।'));if(view==='reference-tds')out.append(node('p','जम्मा कर कट्टी रु. '+money(sheet.taxPaisa/100)),node('p','PAN, करयोग्य भुक्तानी, कारोबार मिति र TDS प्रकार प्रमाणीकरण बाँकी छन्। IRD Upload का लागि होइन।'));if(view==='reference-tds'||isCalculatedFund(view)&&view.startsWith('restricted-')){const directory=node('div');directory.className='calculated-fund-directory';renderFundTemplateDirectory(directory,view==='reference-tds'?'irdReview':view.slice('restricted-'.length),{workbook:excelWorkbook});out.append(directory);}return;}
 let r;try{r=current();if(view==='bank-letter'&&!validAssessmentDate2083(date.value))throw Error('पत्र मिति २०८३-MM-DD मा मिलाउनुहोस्।');}catch(e){out.replaceChildren(node('p',e.message));status.textContent=e.message;return;}
 const warn=node('p',warning);warn.className='sample-doc-warning';out.replaceChildren(warn);
 if(view==='bank-letter'){const paper=node('div');paper.className='owner-original-letter';paper.innerHTML=ownerBankLetterMarkup(r.d,r.letter,r.sheet,{logoData});const bankTable=paper.querySelector('.owner-bank-table'),scroll=node('div');scroll.className='owner-bank-scroll';scroll.tabIndex=0;scroll.setAttribute('aria-label','बैंक तालिका दायाँ बायाँ सार्नुहोस्');bankTable.before(scroll);scroll.append(bankTable);out.append(node('p','तलबी भरपाईबाट: '+r.d.monthName+' · '+r.d.staffIds.length+' जना'),paper);}
 else{const sheet=view==='salary-sheet'?r.salary:r.sheet;out.append(node('h2',r.letter.schoolName),node('h3',r.letter.schoolNameEnglish),node('p',r.letter.schoolAddress),node('p','आ.व. '+r.d.fiscalYear+' · '+r.d.monthName+' · '+r.d.staffIds.length+' जना'),node('h3',sheet.title),table(sheet));}
 }

 function prepare(a,blob,filename){retire();const url=URL.createObjectURL(blob);urls.push(url);a.href=url;a.download=filename;status.textContent='नमुना कागजात तयार भयो।';}
 word.addEventListener('click',e=>{if(panel.hidden||!panel.open||view!=='bank-letter'){e.preventDefault();return;}try{if(!validAssessmentDate2083(date.value))throw Error('पत्र मिति मिलाउनुहोस्।');const x=calculationMode?calculatedBankLetter(calculatedBatch,{profile,letterDate:date.value,logoData}):sampleOwnerBankLetterDoc(selectedMonths(),logoData,options());prepare(word,x.blob,x.filename);}catch{e.preventDefault();status.textContent='Word तयार भएन।';}});
 excel.addEventListener('click',e=>{if(panel.hidden||!panel.open){e.preventDefault();return;}try{if(calculationMode){const sheet=activeCalculatedSheet();if(!sheet)throw Error('गणना उपलब्ध छैन।');const metadata=['परीक्षण मस्यौदा — Upload वा भुक्तानी होइन।','महिना: '+sheet.months.join(', '),...(sheet.notes??[]),...(isCalculatedFund(view)?['कर्मचारी योगदान रु. '+money(sheet.employeePaisa/100),'संस्था योगदान रु. '+money(sheet.employerPaisa/100),'जम्मा रु. '+money(sheet.totalPaisa/100)]:[]),...(view==='reference-tds'?['जम्मा कर कट्टी रु. '+money(sheet.taxPaisa/100),'PAN, कारोबार मिति, भुक्तानी रकम र TDS प्रकार प्रमाणीकरण बाँकी']:[])];const meta=metadata.map(x=>[x,...Array(sheet.headers.length-1).fill('')]);prepare(excel,excelWorkbook(sheet.headers,[...sheet.rows,...meta],{sheetName:'SAMPLE review'}),sheet.filename);return;}const x=sampleSalaryWorkbook(view,selectedMonths(),options());prepare(excel,x.blob,x.filename);}catch{e.preventDefault();status.textContent='Excel तयार भएन।';}});
 month.addEventListener('change',()=>{if(!panel.hidden)draw();});el('sampleReportPrint').addEventListener('click',()=>{if(panel.hidden||!panel.open)return;try{if(calculationMode){if(!activeCalculatedSheet()||view==='bank-letter'&&!validAssessmentDate2083(date.value))throw Error('गणना वा पत्र मिति उपलब्ध छैन।');}else{current();if(view==='bank-letter'&&!validAssessmentDate2083(date.value))throw Error('पत्र मिति मिलाउनुहोस्।');}}catch(e){status.textContent=e.message;return;}document.body.classList.add('printing-sample-salary');try{window.print();}finally{document.body.classList.remove('printing-sample-salary');}});
 window.addEventListener('pagehide',()=>{for(const url of urls)URL.revokeObjectURL(url);urls=[];});
 return {setCalculatedRange(batch){calculated=calculatedReferenceSalarySheet(batch);calculatedBatch=structuredClone(batch);calculationMode=true;if(!panel.hidden)draw();},clearCalculatedRange(){if(!calculationMode)return;calculated=null;calculatedBatch=null;retire();if(!panel.hidden)draw();},supports:key=>views.includes(key)||(calculationMode&&isCalculatedReview(key)),hide(){retire();panel.hidden=true;panel.open=false;out.replaceChildren();status.textContent='';},show(key,scroll=true){if(!views.includes(key)&&!(calculationMode&&isCalculatedReview(key)))return;view=key;panel.hidden=false;panel.open=true;draw();if(scroll)panel.scrollIntoView({block:'start'});}};
}
