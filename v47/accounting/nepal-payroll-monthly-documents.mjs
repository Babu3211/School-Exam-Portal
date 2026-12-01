// Monthly approved payroll documents. Drafts only: no bank API, payment,
// remittance, legal certification, journal posting or fabricated signature.
import {PAYROLL_COMPONENTS,monthIndex,APPOINTMENT_TYPES,TEACHER_SCALE_2083} from './nepal-payroll-2083.mjs';
import {payrollFundPage,FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {officeZip} from '../excel-workbook.mjs';
const money=x=>Number.isSafeInteger(x)&&x>=0;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=300;
const fail=m=>{throw Error(m)};
const add=(a,b)=>{const n=a+b;if(!money(n))fail('रकम सीमा नाघ्यो।');return n;};
const keys=['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'];
const sum=(rows,k)=>rows.reduce((n,r)=>add(n,r[k]),0);
const scopeOK=(x,s)=>x?.schoolId===s.schoolId&&x.fiscalYear===s.fiscalYear;
const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'];
export function monthlyPayrollDocuments({schoolId,fiscalYear,month,staff,profiles,registers,school,revision,role,paymentDirectory=null}){
 const scope={schoolId,fiscalYear},i=monthIndex(month);
 if(!/^\d{9}$/.test(schoolId)||fiscalYear!=='2083/84'||school?.id!==schoolId||school.active!==true||!Number.isSafeInteger(revision)||revision<0||!['accountant','approver','auditor'].includes(role)||!Array.isArray(staff)||staff.length>200||!Array.isArray(profiles)||profiles.length>500||!Array.isArray(registers)||registers.length>200)fail('मासिक तलब प्रतिवेदन मिलेन।');
 const people=staff.filter(x=>x?.active===true);
 if(people.some(x=>x.schoolId!==schoolId||!id(x.id)||!text(x.name))||new Set(people.map(x=>x.id)).size!==people.length)fail('कर्मचारी अभिलेख मिलेन।');
 const applicable=profiles.filter(p=>scopeOK(p,scope)&&p.active===true&&monthIndex(p.fromMonth)<=i&&monthIndex(p.toMonth)>=i);
 if(new Set(applicable.map(x=>x.staffId)).size!==applicable.length||applicable.some(p=>!people.some(s=>s.id===p.staffId)||!id(p.id)||!Number.isSafeInteger(p.version)||p.version<1||!Object.hasOwn(APPOINTMENT_TYPES,p.appointment)))fail('तलब प्रोफाइल दोहोरियो वा मिलेन।');
 const seen=new Set(),rows=registers.map(r=>{
  const p=applicable.find(p=>p.staffId===r.staffId),s=people.find(s=>s.id===r.staffId),v=r.row;
  if(!scopeOK(r,scope)||r.month!==month||r.postingAuthorized!==false||r.paymentAuthorized!==false||r.statutoryRatesVerified!==false||!p||!s||r.profileId!==p.id||r.profileVersion!==p.version||r.appointment!==p.appointment||seen.has(r.staffId)||v?.staffId!==r.staffId||!text(v.staffName)||!text(v.reference)||!keys.every(k=>money(v[k]))||!Array.isArray(v.lines)||v.lines.length>50)fail('स्वीकृत तलब अभिलेख मिलेन।');
  seen.add(r.staffId);const lineIds=new Set(),amounts={};
  for(const l of v.lines){const c=PAYROLL_COMPONENTS.find(c=>c.id===l?.componentId);if(!c||lineIds.has(c.id)||c.type!==l.type||!money(l.amountPaisa))fail('तलब शीर्षक मिलेन।');lineIds.add(c.id);amounts[c.id]=l.amountPaisa;}
  const byType=t=>v.lines.filter(l=>l.type===t).reduce((n,l)=>add(n,l.amountPaisa),0);
  if(byType('earning')!==v.allowancePaisa||byType('deduction')!==v.deductionPaisa||byType('employerContribution')!==v.employerContributionPaisa||add(v.basicPaisa,v.allowancePaisa)!==v.grossPaisa||v.grossPaisa-v.deductionPaisa!==v.netPaisa||add(v.grossPaisa,v.employerContributionPaisa)!==v.totalEmployerCostPaisa||!Array.isArray(r.funding)||r.funding.length<1||r.funding.some(f=>!money(f.amountPaisa)||!text(f.reference))||r.funding.reduce((n,f)=>add(n,f.amountPaisa),0)!==v.totalEmployerCostPaisa)fail('तलब, कट्टी वा स्रोत जम्मा मिलेन।');
  return {staffId:s.id,staffName:v.staffName,appointment:p.appointment,appointmentName:APPOINTMENT_TYPES[p.appointment],position:typeof s.position==='string'?s.position:'',scaleName:TEACHER_SCALE_2083.find(x=>x.id===p.scaleId)?.name??'',level:typeof s.level==='string'?s.level:'',rank:typeof s.rank==='string'?s.rank:'',funding:r.funding.map(f=>({id:f.id,type:f.type,amountPaisa:f.amountPaisa})),month,reference:v.reference,...Object.fromEntries(keys.map(k=>[k,v[k]])),lines:v.lines.map(l=>({...l})),amounts};
 }).sort((a,b)=>a.staffName.localeCompare(b.staffName,'ne')||a.staffId.localeCompare(b.staffId));
 const missing=people.filter(s=>!seen.has(s.id)).map(s=>({staffId:s.id,name:s.name,reason:applicable.some(p=>p.staffId===s.id)?'salary-not-approved':'profile-not-approved'}));
 const totals=Object.fromEntries(keys.map(k=>[k,sum(rows,k)])),complete=people.length>0&&missing.length===0;
 const fundRows=[],fundTotals=new Map();
 for(let off=0;off<rows.length;off+=50){const f=payrollFundPage({...scope,format:'smss-auxiliary-page-v1',module:'payroll',view:'register',emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,rows:rows.slice(off,off+50)});fundRows.push(...f.rows);for(const t of f.totals){const old=fundTotals.get(t.fundId)??{...t,employeePaisa:0,employerPaisa:0,totalPaisa:0};fundTotals.set(t.fundId,{...old,employeePaisa:add(old.employeePaisa,t.employeePaisa),employerPaisa:add(old.employerPaisa,t.employerPaisa),totalPaisa:add(old.totalPaisa,t.totalPaisa)});}}
 let bank=null,bankBlocker=role==='auditor'?'लेखापरीक्षकका लागि बैंक खाता निर्यात उपलब्ध छैन।':'सम्पूर्ण तलब र प्रमाणित बैंक सेटिङ आवश्यक छ।';
 // Bank details never accepted from the browser or disclosed to auditors.
 if(role!=='auditor'&&complete&&paymentDirectory){
  const d=paymentDirectory,src=d.schoolAccount,positive=rows.filter(r=>r.netPaisa>0);
  const account=x=>typeof x==='string'&&/^[A-Za-z0-9-]{4,40}$/.test(x);
  const verified=x=>x?.schoolId===schoolId&&x.active===true&&text(x.bankName)&&text(x.branch)&&account(x.accountNumber)&&text(x.verificationReference);
  if(scopeOK(d,scope)&&verified(src)&&text(src.accountName)&&Array.isArray(d.staffAccounts)&&d.staffAccounts.length<=200&&new Set(d.staffAccounts.map(x=>x.staffId)).size===d.staffAccounts.length&&d.staffAccounts.every(x=>verified(x)&&id(x.staffId)&&text(x.accountName))&&positive.length&&positive.every(r=>d.staffAccounts.some(x=>x.staffId===r.staffId))){
   const payments=positive.map(r=>{const a=d.staffAccounts.find(x=>x.staffId===r.staffId);return {staffId:r.staffId,staffName:r.staffName,accountName:a.accountName,bankName:a.bankName,branch:a.branch,accountNumber:a.accountNumber,amountPaisa:r.netPaisa};});
   const unique=new Set(payments.map(x=>x.bankName+'|'+x.accountNumber));
   if(unique.size===payments.length&&sum(payments,'amountPaisa')===totals.netPaisa){bank={schoolAccount:{accountName:src.accountName,bankName:src.bankName,branch:src.branch,accountNumber:src.accountNumber},payments,totalPaisa:totals.netPaisa,count:payments.length};bankBlocker='';}else bankBlocker='बैंक खाता दोहोरियो वा खुद तलब जम्मा मिलेन।';
  }
 }
 return {format:'smss-monthly-payroll-documents-v1',...scope,month,monthName:months[i],revision,role,schoolName:typeof school.name==='string'?school.name:'विद्यालय '+schoolId,schoolAddress:typeof school.address==='string'?school.address:'',rows,totals,expectedCount:people.length,missing,complete,bank,bankBlocker,funds:{rows:fundRows,totals:[...fundTotals.values()]},emulatorOnly:true,previewOnly:true,officialReport:false,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
}
function check(d){if(d?.format!=='smss-monthly-payroll-documents-v1'||d.emulatorOnly!==true||d.postingAuthorized!==false||d.paymentAuthorized!==false||!Array.isArray(d.rows))fail('मासिक प्रतिवेदन आवश्यक छ।');}
const rupees=p=>p/100;
export function salarySheet(d){
 check(d);const active=PAYROLL_COMPONENTS.filter(c=>d.rows.some(r=>Object.hasOwn(r.amounts,c.id))),earn=active.filter(c=>c.type==='earning'),deduct=active.filter(c=>c.type==='deduction'),employer=active.filter(c=>c.type==='employerContribution'),v=(r,c)=>rupees(r.amounts[c.id]??0);
 const headers=['क्र.सं.','नाम','नियुक्ति','मूल तलब',...earn.map(c=>c.name),'कुल तलब',...deduct.map(c=>c.name),'कुल कट्टी','खुद पाउने',...employer.map(c=>c.name),'संस्था योगदान जम्मा','कुल लागत','दस्तखत/कैफियत'];
 const rows=d.rows.map((r,i)=>[i+1,r.staffName,r.appointmentName,rupees(r.basicPaisa),...earn.map(c=>v(r,c)),rupees(r.grossPaisa),...deduct.map(c=>v(r,c)),rupees(r.deductionPaisa),rupees(r.netPaisa),...employer.map(c=>v(r,c)),rupees(r.employerContributionPaisa),rupees(r.totalEmployerCostPaisa),'']);
 const total=['','जम्मा','',rupees(d.totals.basicPaisa),...earn.map(c=>rupees(d.rows.reduce((n,r)=>add(n,r.amounts[c.id]??0),0))),rupees(d.totals.grossPaisa),...deduct.map(c=>rupees(d.rows.reduce((n,r)=>add(n,r.amounts[c.id]??0),0))),rupees(d.totals.deductionPaisa),rupees(d.totals.netPaisa),...employer.map(c=>rupees(d.rows.reduce((n,r)=>add(n,r.amounts[c.id]??0),0))),rupees(d.totals.employerContributionPaisa),rupees(d.totals.totalEmployerCostPaisa),''];
 return {headers,rows:[...rows,total],title:'तलबी भरपाई',sheetName:'Salary sheet',filename:'salary-sheet-'+d.month+'.xlsx'};
}
export function monthlyFundSheet(d){
 check(d);return {title:'कोष कट्टी तथा योगदान विवरण',headers:['प्रकार','कर्मचारी','कोष','कर्मचारी कट्टी रु.','संस्था योगदान रु.','जम्मा रु.'],rows:[...d.funds.rows.map(r=>['व्यक्तिगत',r.staffName,r.fundName,rupees(r.employeePaisa),rupees(r.employerPaisa),rupees(r.totalPaisa)]),...d.funds.totals.map(r=>['महिना जम्मा','',r.fundName,rupees(r.employeePaisa),rupees(r.employerPaisa),rupees(r.totalPaisa)])],sheetName:'Monthly funds',filename:'monthly-funds-'+d.month+'.xlsx'};
}
export function bankDepositSheet(d){
 check(d);if(!d.complete||d.role==='auditor'||!d.bank)fail('प्रमाणित बैंक सूची उपलब्ध छैन।');
 return {title:'बैंक खातामा खुद तलब जम्मा गर्ने सूची',headers:['क्र.सं.','शिक्षक/कर्मचारी','खातावालाको नाम','बैंक','शाखा','खाता नं.','खुद जम्मा रु.'],rows:[...d.bank.payments.map((r,i)=>[i+1,r.staffName,r.accountName,r.bankName,r.branch,r.accountNumber,rupees(r.amountPaisa)]),['','जम्मा','','','','',rupees(d.bank.totalPaisa)]],sheetName:'Bank deposit draft',filename:'bank-deposit-draft-'+d.month+'.xlsx'};
}
export function bankLetterDraft(d,{letterDate,dispatchNo}){
 check(d);if(!d.complete||!d.bank||d.role==='auditor'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(letterDate)||!text(dispatchNo))fail('पत्र मिति, चलानी र बैंक सेटिङ आवश्यक छ।');
 const b=d.bank,s=b.schoolAccount,amount=(b.totalPaisa/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 return {title:'विषय: शिक्षक तथा कर्मचारीको तलब खातामा जम्मा गर्ने सम्बन्धमा।',schoolName:d.schoolName,schoolAddress:d.schoolAddress,letterDate,dispatchNo,to:'श्री शाखा प्रबन्धकज्यू, '+s.bankName+', '+s.branch,body:'आर्थिक वर्ष '+d.fiscalYear+' को '+d.monthName+' महिनाको स्वीकृत तलबी भरपाईअनुसार '+b.count+' जना शिक्षक तथा कर्मचारीको खुद पाउने तलब जम्मा रु. '+amount+' यस विद्यालयको '+s.accountName+' नामको खाता नं. '+s.accountNumber+' बाट संलग्न सूचीबमोजिम सम्बन्धित खातामा जम्मा गरिदिनुहुन अनुरोध गर्दछौं।',attachment:'संलग्न: खातागत खुद तलब सूची र स्वीकृत तलबी भरपाई।',signatures:['अधिकृत खातासञ्चालक','प्रधानाध्यापक / अधिकृत खातासञ्चालक'],draftOnly:true,warning:'परीक्षण मस्यौदा — बैंकमा पेश वा रकम भुक्तानी नगर्नुहोस्। अक्षरेपी रकम, वास्तविक पात्रता, मिति र हस्ताक्षर पुष्टि आवश्यक।'};
}
export function payslip(d,staffId){
 check(d);const r=d.rows.find(x=>x.staffId===staffId);if(!r)fail('स्वीकृत तलब भेटिएन।');
 return {title:'व्यक्तिगत तलब पर्चा (Payslip)',staffName:r.staffName,appointmentName:r.appointmentName,reference:r.reference,month:d.month,headers:['विवरण','रकम रु.'],rows:[['मूल तलब',rupees(r.basicPaisa)],...r.lines.filter(x=>x.type==='earning').map(l=>[l.name,rupees(l.amountPaisa)]),['कुल तलब',rupees(r.grossPaisa)],...r.lines.filter(x=>x.type==='deduction').map(l=>[l.name,rupees(l.amountPaisa)]),['कुल कट्टी',rupees(r.deductionPaisa)],['खुद पाउने तलब',rupees(r.netPaisa)],...r.lines.filter(x=>x.type==='employerContribution').map(l=>[l.name,rupees(l.amountPaisa)]),['संस्था योगदान',rupees(r.employerContributionPaisa)],['कुल लागत',rupees(r.totalEmployerCostPaisa)]]};
}


// Individual fund reconciliation and portal-entry working sheets. The official
// import samples are not yet available to this code. Never label these direct
// upload files, invent participant IDs or infer IRD payment date/type/amount.
export function individualFundSheet(d,fundId){
 check(d);
 const fund=FUND_SCHEDULES.find(f=>f.id===fundId);
 if(!fund||!d.complete||d.emulatorOnly!==true||d.postingAuthorized!==false||!Array.isArray(d.rows)||d.rows.length>200||d.remittanceAuthorized!==false||!Array.isArray(d.funds?.rows)||!Array.isArray(d.funds?.totals))fail('पूर्ण स्वीकृत तलब र कोष आवश्यक छ।');
 const seen=new Set(),entries=[];
 let employee=0,employer=0;
 for(const r of d.rows){
  if(!id(r.staffId)||seen.has(r.staffId)||r.month!==d.month||!text(r.staffName)||!Array.isArray(r.lines))fail('कर्मचारी विवरण मिलेन।');
  seen.add(r.staffId);
  const calculated=payrollFundPage({schoolId:d.schoolId,fiscalYear:d.fiscalYear,format:'smss-auxiliary-page-v1',module:'payroll',view:'register',emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false,rows:[r]}).rows.find(x=>x.fundId===fundId);
  const stored=d.funds.rows.filter(x=>x.staffId===r.staffId&&x.fundId===fundId);
  if(stored.length!==Number(!!calculated)||calculated&&['employeePaisa','employerPaisa','totalPaisa','staffName','month'].some(k=>calculated[k]!==stored[0][k]))fail('कोष रकम मिलेन।');
  if(!calculated)continue;
  employee=add(employee,calculated.employeePaisa);employer=add(employer,calculated.employerPaisa);
  entries.push({r,f:calculated});
 }
 const totals=d.funds.totals.filter(x=>x.fundId===fundId);
 if(totals.length!==Number(entries.length>0)||totals.length&&(totals[0].employeePaisa!==employee||totals[0].employerPaisa!==employer||totals[0].totalPaisa!==add(employee,employer)||totals[0].month!==d.month)||d.funds.rows.filter(x=>x.fundId===fundId).length!==entries.length)fail('कोष जम्मा मिलेन।');
 let headers,rows;
 const amounts=f=>[rupees(f.employeePaisa),rupees(f.employerPaisa),rupees(f.totalPaisa)];
 const metadata=['अनलाइन प्रविष्टि तयारी तथा हिसाब रुजुका लागि मात्र — प्रत्यक्ष Import प्रमाणित छैन।','सम्बन्धित पोर्टलको हालको आधिकारिक नमुना र सदस्य नम्बर रुजु गर्नुहोस्।','रकम स्वीकृत परीक्षण तलबबाट; वास्तविक दाखिला भएको प्रमाण होइन।'];
 if(fundId==='tax'){
  headers=['PAN (रुजु गर्नुपर्ने)','कर्मचारी','भुक्तानी मिति (पुष्टि बाँकी)','भुक्तानी रकम (पुष्टि बाँकी)','TDS रकम रु.','TDS प्रकार (पुष्टि बाँकी)','सन्दर्भ: कुल तलब रु.'];
  rows=entries.map(({r,f})=>['',r.staffName,'','',rupees(f.employeePaisa),'',rupees(r.grossPaisa)]);
  metadata.push('IRD e-TDS: https://ird.gov.np/faq/?gid=97','कुल तलबलाई स्वतः कर दाखिलाको भुक्तानी रकम मानिएको छैन। PAN, वास्तविक भुक्तानी रकम/मिति र TDS प्रकार पुष्टि गर्नुहोस्।');
 }else if(fundId==='ssf'){
  headers=['SSFID (रुजु गर्नुपर्ने)','Contributor Name','Basic Salary + Grade (रु.)','Employee (रु.)','Employer (रु.)','Amount (रु.)'];
  rows=entries.map(({r,f})=>['',r.staffName,rupees(add(r.basicPaisa,r.lines.find(l=>l.componentId==='grade')?.amountPaisa??0)),...amounts(f)]);
  metadata.push('SSF Collection: https://sosys.ssf.gov.np/manual/collection_manual.pdf','पोर्टलले गणना गरेको योगदान र स्वीकृत कट्टी मिलाउनुहोस्; दर स्वतः परिवर्तन गरिएको छैन।');
 }else{
  const identifier=fundId==='epf'||fundId==='epfLoan'?'PF Number':fundId==='teacherInsurance'?'बीमा परिचयपत्र नं.':fundId==='savingsGrowth'?'बचत वृद्धि सदस्य नं.':'सम्बन्धित कोष / सदस्य नं.';
  headers=['क्र.सं.','पद','कर्मचारी',identifier,'कर्मचारी कट्टी रु.','संस्था योगदान रु.','जम्मा रु.'];
  rows=entries.map(({r,f},i)=>[i+1,r.position,r.staffName,'',...amounts(f)]);
  if(fundId==='epf')metadata.push('आधिकारिक फाँटवारी नमुना: https://epf.org.np/resources/fatwari-data-import-format-excel-file/');
  if(['teacherInsurance','savingsGrowth','citPension','citLegacy'].includes(fundId))metadata.push('CIT e-Service: https://eservice.nlk.org.np/');
 }
 metadata.push('कर्मचारी संख्या: '+entries.length+' | कर्मचारी कट्टी रु. '+rupees(employee)+' | संस्था योगदान रु. '+rupees(employer)+' | जम्मा रु. '+rupees(add(employee,employer)));
 return {title:fund.name+' — अनलाइन प्रविष्टि तयारी',headers,rows,metadata,sheetName:'Fund '+fundId,filename:'entry-draft-'+fundId+'-'+d.month+'.xlsx',fundId,employeePaisa:employee,employerPaisa:employer,totalPaisa:add(employee,employer),participantCount:entries.length,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false};
}

// Editable Word draft from the same complete, approved-month bank document.
// No invented signature, payment, official amount-in-words or external transmission.
export function bankLetterDocx(d,options){
 const letter=bankLetterDraft(d,options),sheet=bankDepositSheet(d),b=d.bank;
 if(!['accountant','approver'].includes(d.role)||d.previewOnly!==true||d.officialReport!==false||d.remittanceAuthorized!==false||!Array.isArray(b.payments)||b.payments.length<1||b.payments.length>200||b.count!==b.payments.length||!money(b.totalPaisa)||b.totalPaisa!==d.totals.netPaisa||sum(b.payments,'amountPaisa')!==b.totalPaisa||new Set(b.payments.map(r=>r.staffId)).size!==b.payments.length||b.payments.some(r=>!money(r.amountPaisa)||r.amountPaisa===0||!d.rows.some(s=>s.staffId===r.staffId&&s.netPaisa===r.amountPaisa&&s.staffName===r.staffName))||d.rows.filter(r=>r.netPaisa>0).length!==b.payments.length)fail('बैंक र खुद तलब रकम मिलेन।');
 const xml=x=>String(x??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
 const p=(v,{bold=false,center=false,size=22}={})=>'<w:p><w:pPr><w:spacing w:after="100"/>'+(center?'<w:jc w:val="center"/>':'')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Nirmala UI" w:hAnsi="Nirmala UI" w:cs="Nirmala UI"/><w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/>'+(bold?'<w:b/><w:bCs/>':'')+'</w:rPr><w:t xml:space="preserve">'+xml(v)+'</w:t></w:r></w:p>';
 const widths=[500,1600,1550,1250,1000,1600,1500];
 const row=(values,header=false)=>'<w:tr><w:trPr><w:cantSplit/>'+(header?'<w:tblHeader/>':'')+'</w:trPr>'+values.map((v,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[i]+'" w:type="dxa"/>'+(header?'<w:shd w:fill="E5F1FF"/>':'')+'</w:tcPr>'+p(typeof v==='number'&&i===6?v.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}):v,{bold:header,size:18})+'</w:tc>').join('')+'</w:tr>';
 const table='<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="4" w:color="999999"/>').join('')+'</w:tblBorders></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+row(sheet.headers,true)+sheet.rows.map(r=>row(r)).join('')+'</w:tbl>';
 const warning='परीक्षण मस्यौदा — बैंकमा पेश वा भुक्तानी नगर्नुहोस्।';
 const content=[p(warning,{bold:true,center:true}),p(letter.schoolName,{bold:true,center:true,size:30}),p(letter.schoolAddress+' · IEMIS: '+d.schoolId,{center:true}),p('आर्थिक वर्ष '+d.fiscalYear+' · '+d.monthName),p('च.नं.: '+letter.dispatchNo+'       मिति: '+letter.letterDate),p(letter.to),p(letter.title,{bold:true}),p('महोदय,'),p(letter.body),p('अक्षरेपी: .................................................................'),p(letter.attachment),p(letter.warning),...letter.signatures.map(x=>p('........................    '+x)),'<w:p><w:r><w:br w:type="page"/></w:r></w:p>',p(warning,{bold:true,center:true}),p(sheet.title,{bold:true,center:true}),p(letter.schoolName+' · '+d.fiscalYear+' · '+d.monthName+' · च.नं. '+letter.dispatchNo),table,...letter.signatures.map(x=>p('........................    '+x))].join('');
 const document='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+content+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
 const blob=officeZip([
 ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
 ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
 ['word/document.xml',document]
 ],'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
 return {blob,filename:'bank-letter-draft-'+d.month+'.docx',draftOnly:true,paymentAuthorized:false};
}
