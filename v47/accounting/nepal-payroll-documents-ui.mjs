// Local-only document workspace: reads approved month afresh before every export.
// No bank transmission, real payment or certificate generation.
import {payrollCashBookDraft,payrollCashBookSheet} from './nepal-payroll-cashbook-draft.mjs';
import {payrollJournalSheet} from './nepal-payroll-journal-report.mjs';
import {annualPayrollSheet} from './nepal-payroll-annual-summary.mjs';
import {salaryDemandDraft} from './nepal-salary-demand-draft.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
import {salarySheet,monthlyFundSheet,individualFundSheet,bankDepositSheet,bankLetterDraft,payslip} from './nepal-payroll-monthly-documents.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
const el=id=>document.getElementById(id),val=id=>el(id).value;
const node=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
const fmt=x=>x.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'].map((name,i)=>({id:(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'),name}));
export function mountPayrollDocuments({request,getContext,isBusy,lock}){
 const root=el('payrollDocuments');root.innerHTML=`<summary>Payroll Documents — तलबी भरपाई तथा बैंक पत्र</summary><p>पूर्ण महिनाका स्वीकृत अभिलेख मात्र। परीक्षण मस्यौदा — भुक्तानी होइन।</p>
 <div class="fields"><label>महिना<select id="pdMonth"></select></label><label>कागजात<select id="pdKind"><option value="salary">तलबी भरपाई</option><option value="cashbook">तलब बैंक नगदी किताब (मस्यौदा)</option><option value="journal">तलब गोश्वारा भौचर (मस्यौदा)</option><option value="demand">शिक्षक तलब माग फाराम</option><option value="annual">वार्षिक तलब विवरण (छानिएको महिनासम्म)</option><option value="slip">व्यक्तिगत तलब पर्चा</option><option value="funds">कोष कट्टी विवरण</option><option value="fundIndividual">छुट्टाछुट्टै कोष Excel / Online Entry</option><option value="bank">बैंक खातागत सूची</option><option value="letter">बैंक पत्र</option></select></label>
 <label id="pdFundField" hidden>कोष / कर<select id="pdFund"></select></label><label id="pdAnnualField" hidden>वार्षिक स्वीकृत रकम रु.<input id="pdAnnual" inputmode="decimal"></label><label id="pdReleasedField" hidden>हालसम्म निकासा रु.<input id="pdReleased" inputmode="decimal" value="0"></label><label id="pdBudgetRefField" hidden>बजेट / निकासा प्रमाण<input id="pdBudgetRef" maxlength="200"></label><label id="pdStaffField" hidden>शिक्षक/कर्मचारी<select id="pdStaff"></select></label><label id="pdDateField" hidden>पत्र मिति (वि.सं.)<input id="pdDate" placeholder="2083-04-30"></label><label id="pdDispatchField" hidden>चलानी नम्बर<input id="pdDispatch" maxlength="100"></label></div>
 <div class="actions"><button type="button" id="pdLoad">कागजात खोल्नुहोस्</button><button type="button" id="pdPrint" disabled>Print / PDF</button><button type="button" id="pdExcel" disabled>Excel Export</button></div>
 <p id="pdStatus" role="status"></p><div id="pdPreview" style="overflow:auto"></div>`;
 const printRoot=node('div');printRoot.id='payrollPrintRoot';printRoot.hidden=true;document.body.append(printRoot);
 let doc=null,report=null;
 const msg=t=>el('pdStatus').textContent=t;
 function options(id,rows,selected){const s=el(id);s.replaceChildren(...rows.map(r=>{const n=node('option',r.name);n.value=r.id;return n;}));if(selected)s.value=selected;}
 options('pdMonth',months,'2083-04');options('pdFund',FUND_SCHEDULES,'epf');
 function clear(){doc=null;report=null;el('pdPreview').replaceChildren();printRoot.replaceChildren();printRoot.hidden=true;el('pdStaff').replaceChildren();msg('');buttonState();}
 function reset(){clear();root.hidden=true;root.open=false;el('pdMonth').value='2083-04';el('pdKind').value='salary';el('pdFund').value='epf';el('pdDate').value='';el('pdDispatch').value='';el('pdAnnual').value='';el('pdReleased').value='0';el('pdBudgetRef').value='';fields();}
 function show(){const c=getContext();root.hidden=!c||c.scope.fiscalYear!=='2083/84';}
 function fields(){const kind=val('pdKind');el('pdFundField').hidden=kind!=='fundIndividual';el('pdStaffField').hidden=kind!=='slip';el('pdDateField').hidden=el('pdDispatchField').hidden=kind!=='letter';for(const id of ['pdAnnualField','pdReleasedField','pdBudgetRefField'])el(id).hidden=kind!=='demand';}
 function buttonState(){el('pdPrint').disabled=isBusy()||!report;el('pdExcel').disabled=isBusy()||!report||!report.filename;}
 function makeTable(headers,rows){const table=node('table');table.className='payroll-doc-table';const head=node('thead'),hr=node('tr');for(const h of headers)hr.append(node('th',h));head.append(hr);table.append(head);const body=node('tbody');for(const row of rows){const tr=node('tr');for(const v of row)tr.append(node('td',typeof v==='number'?fmt(v):String(v??'')));body.append(tr);}table.append(body);return table;}
 function documentBody(d,r){
  const body=node('div');body.className='payroll-doc-body';const h=node('h2',d.schoolName);body.append(h,node('p',d.schoolAddress+' · IEMIS: '+d.schoolId),node('h3',r.title),node('p','आर्थिक वर्ष '+d.fiscalYear+' · '+d.monthName+' · अभिलेख संशोधन '+d.revision),node('p','परीक्षण मस्यौदा — आधिकारिक हस्ताक्षर, दर तथा भुक्तानी पुष्टि बाँकी।'));
  for(const line of r.metadata??[])body.append(node('p',line));
  if(r.body){body.append(node('p','च.नं.: '+r.dispatchNo+'                              मिति: '+r.letterDate),node('p',r.to),node('p','महोदय,'),node('p',r.body),node('p','अक्षरेपी: .................................................................'),node('p',r.attachment),node('p',r.warning),makeTable(bankDepositSheet(d).headers,bankDepositSheet(d).rows));}
  else{if(r.staffName)body.append(node('p',r.staffName+' · '+r.appointmentName+' · प्रमाण: '+r.reference));body.append(makeTable(r.headers,r.rows));}
  if(!d.complete)body.append(node('p',d.format==='smss-annual-payroll-summary-v1'?'अपूर्ण वर्ष: स्वीकृत अभिलेख मात्र समावेश छन्।':'अपूर्ण: '+d.missing.length+' कर्मचारीको स्वीकृत तलब/सेटिङ बाँकी।'));
  const sig=node('div');sig.className='payroll-doc-signatures';for(const name of (r.signatures??['तयार गर्ने','रुजु गर्ने','स्वीकृत गर्ने']))sig.append(node('p','........................\n'+name));body.append(sig);return body;
 }
 function selectReport(d){
  const k=val('pdKind');
  if(k==='salary')return salarySheet(d);
  if(k==='demand'){const p=v=>/^(?:0|0\.0{1,2})$/.test(v.trim())?0:amountToPaisa(v.trim());return salaryDemandDraft(d,{annualApprovedPaisa:p(val('pdAnnual')),releasedPaisa:p(val('pdReleased')),budgetReference:val('pdBudgetRef').trim()});}
  if(k==='funds')return monthlyFundSheet(d);
  if(k==='fundIndividual')return individualFundSheet(d,val('pdFund'));
  if(k==='bank')return bankDepositSheet(d);
  if(k==='slip')return payslip(d,val('pdStaff'));
  if(k==='letter')return bankLetterDraft(d,{letterDate:val('pdDate').trim(),dispatchNo:val('pdDispatch').trim()});
  throw Error('कागजात प्रकार मिलेन।');
 }
 async function fresh(){
  const c=getContext(),month=val('pdMonth'),kind=val('pdKind'),selected=val('pdStaff'),fund=val('pdFund');
  if(!c)throw Error('login');
  if(kind==='journal'||kind==='cashbook'){
   const j=await request('payroll/journal/read',{...c.scope,month});
   if(j.format!=='smss-payroll-journal-preview-v1'||j.schoolId!==c.scope.schoolId||j.fiscalYear!==c.scope.fiscalYear||j.month!==month||j.role!==c.session.role||j.postingAuthorized!==false||j.paymentAuthorized!==false||j.accountMappingVerified!==false||kind!==val('pdKind')||month!==val('pdMonth'))throw Error('scope');
   if(kind==='cashbook'){const b=payrollCashBookDraft(j);if(b.blocked){doc=null;report=null;el('pdPreview').replaceChildren();msg(b.blocker);return false;}doc={...b,complete:true};report=payrollCashBookSheet(b);el('pdPreview').replaceChildren(documentBody(doc,report));msg('तलब बैंक नगदी किताब मस्यौदा · बैंक निकास रु. '+fmt(b.bankOutflowPaisa/100)+' · Posting भएको छैन');return true;}
   doc={...j,complete:true};report=payrollJournalSheet(j);el('pdPreview').replaceChildren(documentBody(doc,report));
   msg('तलब गोश्वारा भौचर मस्यौदा · फर्छ्योट बाँकी रु. '+fmt(j.outstandingPaisa/100)+' · Posting भएको छैन');return true;
  }
  if(kind==='annual'){
   const a=await request('payroll/annual/read',{...c.scope,throughMonth:month});
   if(a.format!=='smss-annual-payroll-summary-v1'||a.schoolId!==c.scope.schoolId||a.fiscalYear!==c.scope.fiscalYear||a.throughMonth!==month||a.role!==c.session.role||a.paymentAuthorized!==false||kind!==val('pdKind')||month!==val('pdMonth'))throw Error('scope');
   doc={...a,month,monthName:'श्रावणदेखि छानिएको महिनासम्म',missing:[],expectedCount:a.staff.length};report=annualPayrollSheet(a);
   el('pdPreview').replaceChildren(documentBody(doc,report));
   msg('स्वीकृत अभिलेखको वार्षिक विवरण · खुद तलब रु. '+fmt(a.totals.netPaisa/100)+' · भुक्तानी प्रमाण होइन');return true;
  }
  if(kind==='fundIndividual'&&c.session.role!=='auditor'){
   const s=await request('payroll/fund-sheet/read',{...c.scope,month,fundId:fund});
   if(s.format!=='smss-identified-fund-sheet-v1'||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.month!==month||s.role!==c.session.role||s.complete!==true||s.paymentAuthorized!==false||s.report?.fundId!==fund||s.report.uploadReady!==false||s.report.officialImportVerified!==false||s.report.postingAuthorized!==false||kind!==val('pdKind')||month!==val('pdMonth')||fund!==val('pdFund'))throw Error('scope');
   doc=s;report=s.report;el('pdPreview').replaceChildren(documentBody(doc,report));
   msg('Online Entry मस्यौदा · '+report.identifierCount+'/'+report.participantCount+' सदस्य नम्बर · जम्मा रु. '+fmt(report.totalPaisa/100)+' · प्रत्यक्ष Import प्रमाणित छैन');return true;
  }
  const d=await request('payroll/monthly/documents',{...c.scope,month});
  if(d.format!=='smss-monthly-payroll-documents-v1'||d.schoolId!==c.scope.schoolId||d.fiscalYear!==c.scope.fiscalYear||d.month!==month||d.role!==c.session.role||d.paymentAuthorized!==false||d.officialReport!==false||kind!==val('pdKind')||month!==val('pdMonth'))throw Error('scope');
  if(kind==='fundIndividual'&&fund!==val('pdFund'))throw Error('scope');
  doc=d;options('pdStaff',d.rows.map(r=>({id:r.staffId,name:r.staffName})),d.rows.some(r=>r.staffId===selected)?selected:undefined);
  if(['bank','letter'].includes(kind)&&!d.bank){report=null;el('pdPreview').replaceChildren();msg(d.bankBlocker||'बैंक विवरण उपलब्ध छैन।');return false;}
  report=selectReport(d);el('pdPreview').replaceChildren(documentBody(d,report));
  if(kind==='fundIndividual'){msg('Online Entry मस्यौदा · '+report.participantCount+' जना · जम्मा रु. '+fmt(report.totalPaisa/100)+' · प्रत्यक्ष Import प्रमाणित छैन');return true;}
  msg((d.complete?'सम्पूर्ण महिना':'अपूर्ण महिना')+' · '+d.rows.length+'/'+d.expectedCount+' स्वीकृत · खुद तलब रु. '+fmt(d.totals.netPaisa/100));return true;
 }
 async function load(action='view'){
  if(isBusy()||!getContext())return;lock(true);try{
   const ok=await fresh();if(!ok)return;
   if(action==='excel'&&report.filename){const width=report.headers.length,metadata=['परीक्षण मस्यौदा — भुक्तानी होइन',doc.schoolName,doc.schoolId,doc.fiscalYear,doc.month,doc.format==='smss-annual-payroll-summary-v1'?(doc.complete?'सम्पूर्ण वर्ष':'अपूर्ण वर्ष'):(doc.complete?'सम्पूर्ण महिना':'अपूर्ण महिना')].join(' | '),rows=[[metadata,...Array(width-1).fill('')],...(report.metadata??[]).map(m=>[m,...Array(width-1).fill('')]),report.headers,...report.rows];const blob=excelWorkbook(rows[0],rows.slice(1),{sheetName:report.sheetName});const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=report.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
   if(action==='print'){printRoot.replaceChildren(documentBody(doc,report));printRoot.hidden=false;document.body.classList.add('printing-payroll-document');try{window.print();}finally{document.body.classList.remove('printing-payroll-document');printRoot.hidden=true;printRoot.replaceChildren();}}
  }catch{report=null;doc=null;el('pdPreview').replaceChildren();msg('कागजात बनाउन अनुमति, महिना, पत्र मिति वा आवश्यक विवरण मिलेन।');}finally{lock(false);buttonState();}
 }
 el('pdMonth').addEventListener('change',clear);el('pdKind').addEventListener('change',()=>{fields();report=null;el('pdPreview').replaceChildren();msg('');buttonState();});
 for(const id of ['pdFund','pdStaff','pdDate','pdDispatch','pdAnnual','pdReleased','pdBudgetRef'])el(id).addEventListener('input',()=>{report=null;el('pdPreview').replaceChildren();buttonState();});
 el('pdLoad').addEventListener('click',()=>void load());el('pdPrint').addEventListener('click',()=>void load('print'));el('pdExcel').addEventListener('click',()=>void load('excel'));
 return {reset,show,buttonState};
}
