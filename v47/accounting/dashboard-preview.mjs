import {mountTransactionImport} from './transaction-import-ui.mjs';
import {mountReceiptControlReview} from './receipt-control-ui.mjs';
import {mountExpenseSupport} from './expense-support-ui.mjs';
import {mountProcurement} from './procurement-ui.mjs';
import {mountBudgetRelease,mountPropertyTransfer} from './budget-asset-ui.mjs';
import {mountAnnualBudget,mountStockRegisters} from './annual-budget-stock-ui.mjs';
import {mountFeeExpenditure} from './fee-expenditure-ui.mjs';
import {mountSourceReports} from './source-report-ui.mjs';
import {mountBankReconciliation} from './bank-reconciliation-ui.mjs';
import {reportPreview,reportExcelRows,fiscalMonths,voucherFormChoices,voucherForm2076,voucherFormExcel} from './report-preview.mjs';
import {FORM_GROUPS,manual2076Coverage} from './manual-2076-coverage.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
import {validFiscalYear,previewSettingsChange} from './settings-preview.mjs';
import {mountReview} from './review-ui.mjs';
import {mountStockAndSalary} from './stock-salary-ui.mjs';
import {buildUnifiedAccountingPreview as build} from './unified-preview.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
const schoolId='000000000',requestedYear=new URL(location.href).searchParams.get('fy'),fiscalYear=validFiscalYear(requestedYear)?requestedYear:'2083/84',scope={schoolId,fiscalYear};
const year=fiscalYear.slice(0,4),sampleDate=day=>year+'-04-'+String(day).padStart(2,'0');
const accounts=[['bank','बैंक','bank'],['cash','नगद','cash'],['grant','सरकारी अनुदान','income'],['otherIncome','अन्य आम्दानी','income'],['salary','तलब खर्च','expense'],['supplies','शैक्षिक सामग्री','expense'],['office','कार्यालय खर्च','expense'],['adv','पेश्की','advance'],['dep','धरौटी','deposit']].map(([id,name,type])=>({schoolId,id,name,type,active:true}));
const parties=[{schoolId,id:'p1',name:'नमुना कर्मचारी',type:'staff',active:true},{schoolId,id:'p2',name:'नमुना संस्था',type:'organization',active:true}];
const budgets=[{...scope,accountId:'salary',approvedPaisa:30000000},{...scope,accountId:'supplies',approvedPaisa:10000000},{...scope,accountId:'office',approvedPaisa:5000000}];
const el=id=>document.getElementById(id),val=id=>el(id).value,fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}),name=id=>accounts.find(a=>a.id===id)?.name??id;
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);if(cls)n.className=cls;return n};
const opts=(id,items)=>{const s=el(id),old=s.value;s.replaceChildren(...items.map(([value,label])=>{const o=node('option',label);o.value=value;return o}));if(items.some(([v])=>v===old))s.value=old};
for(const [id,day] of [['date',10],['inventoryDate',1]]){el(id).defaultValue=sampleDate(day);el(id).value=sampleDate(day);}
for(const id of ['displayFiscalYear','printFiscalYear'])el(id).textContent=fiscalYear;
el('settingsYear').value=fiscalYear;
const menus=[["entry","Income & Expense Entry — आम्दानी र खर्च प्रविष्टि"],["reports","Ledgers & Vouchers — खातापाता तथा भौचर"],["bank","Bank Reconciliation — बैंक हिसाब मिलान"],["inventory","Inventory — जिन्सी व्यवस्थापन"],["payroll","Salary Accounting — तलब लेखा"],["review","Approval & Review — जाँच तथा स्वीकृति"],["import","Excel Import — Excel बाट विवरण ल्याउने"],["settings","Accounting Settings — लेखा सेटिङ"]];
const reports=[["voucher","Voucher Register — गोश्वारा भौचर सूची"],["voucherIncome2076","Income Voucher (Form 5) — आम्दानी गोश्वारा भौचर (फा. ५)"],["voucherExpense2076","Expense Voucher (Form 9) — खर्च गोश्वारा भौचर (फा. ९)"],["cash","Cash & Bank Book — बैंक नगदी किताब"],["ledger","General Ledger — मूल खाता"],["budget","Budget Report — बजेट विवरण"],["advance","Advance Summary — पेश्की विवरण"],["deposit","Deposit Summary — धरौटी विवरण"],["trial","Trial Balance — सन्तुलन परीक्षण"],["auditReconciliation","Audit Report — हिसाब रुजु"],["balanceSheetDraft","Balance Sheet (Draft) — वासलात (मस्यौदा)"],["incomeExpense","All Income & Expense — सम्पूर्ण आय–व्यय"],["periodIncomeExpense","Income & Expenditure — आय–व्यय विवरण (मासिक/चौमासिक/वार्षिक)"],["monthlyIncome","Income Report — आम्दानी विवरण (अवधिगत)"],["monthlyExpense","Expenditure Report — खर्च विवरण (अवधिगत)"],["advanceLedger","Advance Ledger — पेश्की सहायक खाता"],["depositLedger","Deposit Ledger — धरौटी सहायक खाता"]];
let state={transactions:[],advanceEvents:[],depositEvents:[]},view='dashboard',projection,editingId=null;
let reportExportUrl=null;function clearReportExport(){const a=el('excelReport');if(reportExportUrl){const old=reportExportUrl;reportExportUrl=null;setTimeout(()=>URL.revokeObjectURL(old),30000);}if(a.getAttribute('aria-disabled')==='true')a.removeAttribute('href');else a.setAttribute('href','#');a.removeAttribute('download');}
function setReportExportEnabled(enabled){const a=el('excelReport');a.setAttribute('aria-disabled',String(!enabled));a.tabIndex=enabled?0:-1;clearReportExport();}
window.addEventListener('pagehide',()=>{if(reportExportUrl)URL.revokeObjectURL(reportExportUrl);reportExportUrl=null;});
function calculate(s){const dates=[...s.transactions,...s.advanceEvents,...s.depositEvents].map(e=>e.date).sort();return build({...scope,asOf:dates.at(-1)??sampleDate(1),accounts,parties,budgets,...s});}
function show(key){clearReportExport();if(key!=='reports'){receiptUi.clearExport();expenseUi.clearExport();budgetReleaseUi.clearExport();annualBudgetUi.clearExport();feeExpenditureUi.clearExport();sourceReportUi.clearExport();}if(key!=='inventory'){procurementUi.clearExport();propertyTransferUi.clearExport();stockRegisterUi.clearExport();}view=key;el('dashboard').hidden=key!=='dashboard';el('entry').hidden=key!=='entry';el('inventoryPanel').hidden=key!=='inventory';el('payrollPanel').hidden=key!=='payroll';el('reports').hidden=key!=='reports';el('reviewPanel').hidden=key!=='review';el('settingsPanel').hidden=key!=='settings';el('bankPanel').hidden=key!=='bank';el('importPanel').hidden=key!=='import';for(const b of el('nav').querySelectorAll('button[data-key]'))b.setAttribute('aria-pressed',String(b.dataset.key===key));syncSubmenu();if(key==='entry')fields();else render();if(key==='review')review.render();if(key==='settings')renderSettings();if(key==='bank')bankUi.refresh();}
const entryRoutes=[["income","Income Entry — आम्दानी प्रविष्टि"],["expense","Expense Entry — खर्च प्रविष्टि"],["advance-issue","Advance Payment — पेश्की दिने"],["advance-settlement","Advance Settlement — पेश्की फर्छ्योट"],["deposit-receive","Deposit Receipt — धरौटी प्राप्ति"],["deposit-refund","Deposit Refund — धरौटी फिर्ता"]];
function syncSubmenu(){for(const b of el('nav').querySelectorAll('[data-subroute]')){const route=b.dataset.subroute,active=(view==='entry'&&route==='entry-'+val('kind'))||(view==='reports'&&route==='report-'+val('reportChoice'));b.setAttribute('aria-pressed',String(active));}}
function openEntry(kind){if(!entryRoutes.some(([id])=>id===kind))return;if(editingId&&!window.confirm('सच्याउने काम रद्द गर्ने?'))return;cancelEdit();el('kind').value=kind;el('entryFeedback').replaceChildren();el('error').textContent='';show('entry');}
const financeMenuPaths={"settings":"<path d=\"M4 6h16M4 12h16M4 18h16\"/><circle cx=\"8\" cy=\"6\" r=\"2\" fill=\"white\"/><circle cx=\"15\" cy=\"12\" r=\"2\" fill=\"white\"/><circle cx=\"10\" cy=\"18\" r=\"2\" fill=\"white\"/>","staff":"<circle cx=\"9\" cy=\"7\" r=\"3\"/><path d=\"M3 21v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 4 5v2\"/>","document":"<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M8 7h8m-8 5h8m-8 5h5\"/>","clock":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 6v6l4 3\"/>","money":"<rect x=\"2\" y=\"5\" width=\"20\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M5 9v6m14-6v6\"/>","calculator":"<rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"2\"/><path d=\"M8 6h8M8 11h2m4 0h2m-8 4h2m4 0h2m-8 4h2m4 0h2\"/>","shield":"<path d=\"m12 2 9 4v6c0 5-5 9-9 10-4-1-9-5-9-10V6zM8 12l3 3 5-6\"/>","bank":"<path d=\"m2 8 10-5 10 5v2H2zM5 10v9m5-9v9m4-9v9m5-9v9M2 21h20\"/>","mail":"<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"m3 6 9 7 9-7\"/>","download":"<path d=\"M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5\"/>","arrow":"<path d=\"M4 12h16m-6-6 6 6-6 6\"/>","check":"<circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"m7 12 3 3 7-7\"/>","chart":"<path d=\"M3 3v18h18M7 16l4-5 4 3 5-8\"/>","box":"<path d=\"m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4m-9 4v10\"/>","history":"<path d=\"M3 12a9 9 0 1 1 3 7M3 5v7h7m2-6v6l4 2\"/>"};
function financeMenuIconKind(k){return /bank-letter/.test(k)?'mail':/bank|pf|cit|fund|pension|ssf/i.test(k)?'bank':/insurance/i.test(k)?'shield':/staff|profile/.test(k)?'staff':/scale-history/.test(k)?'history':/scale|category|deductions|settings/.test(k)?'settings':/paid-period/.test(k)?'clock':/import/.test(k)?'download':/inventory/.test(k)?'box':/approval|review|audit|trial/.test(k)?'check':/monthly|payroll|tax|advance|deposit|earning|component-/.test(k)?'money':/report|ledger|voucher|sheet|slip|demand/.test(k)?'document':/entry/.test(k)?'calculator':'chart';}
function decorateFinanceMenu(button,key,label){
 const [en,...ne]=label.split(' — ');button.replaceChildren(document.createTextNode(en));
 const sub=document.createElement('span');sub.className='finance-menu-ne';sub.lang='ne';sub.textContent=ne.join(' — ');button.append(sub);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [attr,value] of Object.entries({class:'finance-menu-icon','aria-hidden':'true',focusable:'false',viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(attr,value);
 svg.innerHTML=financeMenuPaths[financeMenuIconKind(key)];button.append(svg);
}
function addSubmenu(label,items,action){const group=node('details',undefined,'accounting-nav-group'),summary=node('summary',label);group.append(summary);for(const [route,title] of items){const b=node('button',title);b.type='button';b.dataset.subroute=route;decorateFinanceMenu(b,route,title);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>action(route));group.append(b);}el('nav').append(group);}
for(const [key,label] of menus){const b=node('button',label);b.type='button';b.dataset.key=key;decorateFinanceMenu(b,key,label);b.addEventListener('click',()=>show(key));el('nav').append(b);if(key==='entry')addSubmenu('Transaction Types — कारोबारका प्रकार',entryRoutes.map(([id,title])=>['entry-'+id,title]),route=>openEntry(route.slice(6)));}
opts('reportChoice',reports);
const reportGroups=[
 ['Income, Expense & Budget — आय–व्यय तथा बजेट',['periodIncomeExpense','monthlyIncome','monthlyExpense','incomeExpense','budget']],
 ['Vouchers & Ledgers — भौचर र खातापाता',['voucherIncome2076','voucherExpense2076','voucher','cash','ledger']],
 ['Advances & Deposits — पेश्की तथा धरौटी',['advance','advanceLedger','deposit','depositLedger']],
 ['Financial Checks — वित्तीय रुजु',['trial','balanceSheetDraft','auditReconciliation']]
];
const reportLabels=new Map(reports),groupedKeys=reportGroups.flatMap(([,keys])=>keys);
const reportNavigation=node('div',undefined,'accounting-report-navigation');const reportAnchor=el('nav').querySelector('[data-key="reports"]');reportAnchor.after(reportNavigation);
for(const [label,keys] of reportGroups){addSubmenu(label,keys.map(id=>['report-'+id,reportLabels.get(id)]),route=>openReport(route.slice(7)));reportNavigation.append(el('nav').lastElementChild);}
if(groupedKeys.length!==reports.length||new Set(groupedKeys).size!==reports.length||groupedKeys.some(key=>!reportLabels.has(key)))throw Error('प्रतिवेदन समूह मिलेन।');
function openReport(key){if(!reportLabels.has(key))return;el('reportChoice').value=key;periodFields();show('reports');}
for(const [label,keys] of reportGroups){
 const group=node('div',undefined,'report-shortcut-group'),actions=node('div',undefined,'actions');group.append(node('h3',label),actions);
 for(const key of keys){const b=node('button',reportLabels.get(key));b.type='button';b.dataset.openReport=key;b.setAttribute('aria-pressed','false');actions.append(b);}
 el('reportShortcuts').append(group);
}
for(const b of document.querySelectorAll('[data-open-report]'))b.addEventListener('click',()=>openReport(b.dataset.openReport));
const reportMonths=fiscalMonths(fiscalYear),periodKinds=['periodIncomeExpense','monthlyIncome','monthlyExpense'];
opts('reportFrom',reportMonths.map(m=>[m.id,m.name]));opts('reportTo',reportMonths.map(m=>[m.id,m.name]));
function periodFields(){syncSubmenu();for(const b of el('reportShortcuts').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.openReport===val('reportChoice')));const mode=val('reportPeriodMode'),old=val('reportFrom');el('periodReportFields').hidden=!periodKinds.includes(val('reportChoice'));el('reportFromField').hidden=mode==='year';el('reportToField').hidden=mode!=='range';opts('reportFrom',(mode==='four'?[reportMonths[0],reportMonths[4],reportMonths[8]]:reportMonths).map((m,i)=>[m.id,mode==='four'?['प्रथम चौमासिक','दोस्रो चौमासिक','तेस्रो चौमासिक'][i]:m.name]));if(mode==='range'){const i=reportMonths.findIndex(m=>m.id===val('reportFrom'));opts('reportTo',reportMonths.slice(i).map(m=>[m.id,m.name]));}}
function selectedPeriod(){const mode=val('reportPeriodMode'),from=val('reportFrom'),i=reportMonths.findIndex(m=>m.id===from);if(mode==='year')return {from:reportMonths[0].id,to:reportMonths[11].id};return {from,to:mode==='range'?val('reportTo'):mode==='four'?reportMonths[i+3].id:from};}
for(const id of ['reportChoice','reportPeriodMode','reportFrom','reportTo'])el(id).addEventListener('change',()=>{periodFields();render();});el('reportBasis').addEventListener('change',render);el('voucherFormChoice').addEventListener('change',render);periodFields();
for(const button of document.querySelectorAll('[data-entry-kind]'))button.addEventListener('click',()=>openEntry(button.dataset.entryKind));
el('kind').addEventListener('change',syncSubmenu);
el('quickReports').addEventListener('click',()=>show('reports'));
el('quickReview').addEventListener('click',()=>show('review'));
el('quickSettings').addEventListener('click',()=>show('settings'));
el('quickBank').addEventListener('click',()=>show('bank'));
el('quickImport').addEventListener('click',()=>show('import'));
function table(headers,rows,numeric=[]){const div=node('div',undefined,'scroll'),t=node('table'),head=node('thead'),tr=node('tr');headers.forEach((h,i)=>{const c=node('th',h,numeric.includes(i)?'num':undefined);c.scope='col';tr.append(c)});head.append(tr);t.append(head);const body=node('tbody');for(const row of rows){const r=node('tr');row.forEach((x,i)=>r.append(node('td',x,numeric.includes(i)?'num':undefined)));body.append(r)}if(!rows.length){const r=node('tr'),c=node('td','अहिले कुनै विवरण छैन।');c.colSpan=headers.length;r.append(c);body.append(r)}t.append(body);div.append(t);return div}
function voucherRows(p,id){
 const grouped=new Map();
 for(const a of p.ledger)for(const e of a.entries){if(id&&e.draftId!==id)continue;if(!grouped.has(e.draftId))grouped.set(e.draftId,{id:e.draftId,date:e.date,description:e.description,lines:[]});grouped.get(e.draftId).lines.push([a.name,e.debitPaisa,e.creditPaisa]);}
 return [...grouped.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
function voucherTable(vouchers){return table(['मिति / नमुना नं.','विवरण','खाता','डेबिट','क्रेडिट'],vouchers.flatMap(v=>v.lines.map(([account,d,c],i)=>[i===0?v.date+' / '+v.id:'',i===0?v.description:'',account,fmt(d),fmt(c)])),[3,4]);}
function render(){
 clearReportExport();const p=projection,s=p.summary;
 const titles=[['कुल आम्दानी',s.incomePaisa],['कुल खर्च',s.expensePaisa],['बैंक तथा नगद',s.cashBankPaisa],['बाँकी पेश्की',s.advancePaisa],['बाँकी धरौटी',s.depositPaisa],['स्वीकृत नमुना बजेट',budgets.reduce((n,b)=>n+b.approvedPaisa,0)]];
 el('tiles').replaceChildren(...titles.map(([label,value])=>{const t=node('div',undefined,'tile');t.append(node('span',label),node('strong','रु. '+fmt(value)));return t}));
 el('warnings').replaceChildren(node('p','मिति '+p.asOf+' सम्म · '+s.voucherCount+' मस्यौदा कारोबार'),...p.warnings.map(w=>node('p',name(w.accountId)+' : '+({'negative-cash-bank':'मौज्दात ऋणात्मक छ।','over-budget':'बजेटभन्दा बढी खर्च।','not-configured':'बजेट निर्धारण भएको छैन।'}[w.code]??w.code))));
 if(view!=='reports')return;
 const kind=val('reportChoice')==='voucherIncome2076'?'income':val('reportChoice')==='voucherExpense2076'?'expense':null;
 el('voucherFormChoiceField').hidden=!kind;
 if(kind){
  const p=val('reportBasis')==='approved'?review.getApprovedProjection():projection,choices=voucherFormChoices(p,kind);
  opts('voucherFormChoice',choices.map(v=>[v.id,v.date+' · '+v.description+' · '+v.id]));
  el('reportTitle').textContent=kind==='income'?'गोश्वारा भौचर — आम्दानी':'गोश्वारा भौचर — खर्च';
  const out=el('reportBody');out.replaceChildren();el('print').disabled=!choices.length;setReportExportEnabled(choices.length>0);
  if(!choices.length){out.append(node('p','यस प्रकारको नमुना भौचर छैन।'));return;}
  const f=voucherForm2076(p,kind,val('voucherFormChoice'));out.append(node('p','फाराम नं. '+f.formNo),node('h3','नमुना विद्यालय'),node('p','आ.व. '+f.fiscalYear+' · मिति '+f.date),node('p','बजेट उपशीर्षक नं. ............    गो.भौ.नं. ............'),node('p','विद्यालय कोड नं. ............    विद्युतीय कारोबार नं. ............'),node('p','नमुना अभिलेख ID: '+f.id));
  const display=rows=>rows.map(row=>row.map(v=>v===null?'':typeof v==='number'&&v%1!==0?v.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}):v));
  out.append(table(f.headers,display(f.rows),[f.headers.length-2,f.headers.length-1]),node('p','जम्मा रकम अक्षरमा: ................................................'),node('p','कारोबारको संक्षिप्त ब्यहोरा: '+f.description),node('h3',f.subTitle),table(f.subHeaders,f.subRows,[f.subHeaders.length-1]));
  if(kind==='expense')out.append(node('p','संलग्न कागजात संख्या: ............'));
  const sign=node('div',undefined,'fields');for(const name of f.signatures){const item=node('div');item.append(node('p',name+': ....................'),node('p','मिति: ....................'),node('p','दर्जा: ....................'));sign.append(item);}out.append(sign,node('p',f.note));el('reportMessage').textContent='';return;
 }
 el('print').disabled=false;setReportExportEnabled(true);
 const r=currentReport();
 el('reportTitle').textContent=r.title+' — '+r.basis;
 const out=el('reportBody');out.replaceChildren(node('p','आर्थिक वर्ष '+r.fiscalYear+' · मिति '+r.asOf+' सम्म · रकम रु.'));
 for(const t of r.tables){if(t.title)out.append(node('h3',t.title));out.append(table(t.headers,t.rows.map(row=>row.map((v,i)=>v===null?'—':t.numeric.includes(i)&&typeof v==='number'?v.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}):v)),t.numeric));}
 if(!r.tables.length)out.append(node('p','अहिले कुनै विवरण छैन।'));
 out.append(node('p',r.note));el('reportMessage').textContent='';

}
function currentReport(){
 const approved=val('reportBasis')==='approved',basis=approved?'नमुना स्वीकृत कारोबार मात्र':'सबै नमुना कारोबार';
 const r=reportPreview(approved?review.getApprovedProjection():projection,val('reportChoice'),selectedPeriod());
 return {...r,basis,note:basis+' · '+r.note};
}
function fields(){
 const k=val('kind'),regular=['income','expense'].includes(k),settle=k==='advance-settlement',refund=k==='deposit-refund',issue=k==='advance-issue';
 el('entryHelp').textContent=settle?'बाँकी पेश्की छान्नुहोस् र बिलअनुसार खर्च तथा फिर्ता रकम लेख्नुहोस्।':refund?'बाँकी धरौटी छान्नुहोस् र फिर्ता रकम लेख्नुहोस्।':'आवश्यक विवरण र रकम लेख्नुहोस्। डेबिट तथा क्रेडिट स्वतः बन्छ।';
 const visible={partyField:!regular&&!settle&&!refund,linkedField:settle||refund,accountField:regular||issue,amountField:!settle,settleField:settle,refundField:settle,billField:settle};
 for(const [f,on] of Object.entries(visible)){el(f).hidden=!on;el(f).querySelector('input,select').disabled=!on}
 opts('party',parties.map(p=>[p.id,p.name]));
 opts('cash',accounts.filter(a=>['cash','bank'].includes(a.type)).map(a=>[a.id,a.name]));
 opts('account',accounts.filter(a=>a.type===(k==='income'?'income':'expense')).map(a=>[a.id,a.name]));
 const linkProjection=editingId&&(settle||refund)?calculate(withoutEditing(state)):projection;
 const links=settle?linkProjection.advances.outstanding.map(a=>[a.advanceId,a.partyName+' — रु. '+fmt(a.outstandingPaisa)]):refund?linkProjection.deposits.deposits.filter(a=>a.balancePaisa>0).map(a=>[a.depositId,a.partyName+' — रु. '+fmt(a.balancePaisa)]):[];
 opts('linked',links);
 el('form').querySelector('button[type=submit]').disabled=(settle||refund)&&links.length===0;
 if((settle||refund)&&!links.length)el('entryHelp').textContent=settle?'फर्छ्योट गर्न बाँकी पेश्की छैन। पहिले पेश्की दिनुहोस्।':'फिर्ता गर्न बाँकी धरौटी छैन। पहिले धरौटी प्राप्ति लेख्नुहोस्।';
}
const positive=id=>amountToPaisa(val(id).trim()),zeroOK=id=>/^(?:0|0\.0{1,2})$/.test(val(id).trim())?0:positive(id);
function withoutEditing(s){return Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v.filter(e=>e.id!==editingId)]));}
function cancelEdit(){editingId=null;el('kind').disabled=false;el('cancelCorrection').hidden=true;el('form').reset();el('entryFeedback').replaceChildren();el('error').textContent='';}
function beginEdit(r){
 if(!['draft','returned'].includes(r.status))throw Error('कारोबार सच्याउन मिल्दैन।');
 const d=r.source.data;editingId=r.id;el('kind').value=r.source.type==='transaction'?d.kind:({issue:'advance-issue',settle:'advance-settlement',receive:'deposit-receive',refund:'deposit-refund'})[d.kind];
 el('kind').disabled=true;el('cancelCorrection').hidden=false;el('date').value=d.date;el('cash').value=d.cashAccountId;el('reference').value=d.reference;el('description').value=d.description;
 el('amount').value=r.source.type==='transaction'?d.amount:String((d.amountPaisa??0)/100);el('settle').value=String((d.expensePaisa??0)/100);el('refund').value=String((d.refundPaisa??0)/100);el('bill').value=d.billReference??'';
 show('entry');el('party').value=d.partyId??el('party').value;el('account').value=d.otherAccountId??d.expenseAccountId??el('account').value;el('linked').value=d.advanceId??d.depositId??el('linked').value;
 el('entryFeedback').replaceChildren(node('p','सच्याउने नमुना कारोबार: '+r.id,'status'));el('error').textContent='';
}
const review=mountReview({scope,accounts,parties,budgets,el,val,node,fmt,onEdit:beginEdit});
el('cancelCorrection').addEventListener('click',()=>{cancelEdit();show('review')});
const hasFinancialRecords=()=>Object.values(state).some(rows=>rows.length>0);
function renderSettings(){
 const typeName={income:'आम्दानी / अनुदान',expense:'खर्च',cash:'नगद',bank:'बैंक',advance:'पेश्की',deposit:'धरौटी'};
 el('settingsAccounts').replaceChildren(table(['प्रकार','खाता नाम'],accounts.map(a=>[typeName[a.type]??a.type,a.name])));
 opts('settingsExpense',accounts.filter(a=>a.type==='expense').map(a=>[a.id,a.name]));
 el('settingsBudgets').replaceChildren(table(['खर्च शीर्षक','नमुना बजेट रु.'],budgets.map(b=>[name(b.accountId),fmt(b.approvedPaisa)]),[1]));
 const locked=hasFinancialRecords();
 el('budgetForm').querySelector('button[type=submit]').disabled=locked;
 el('budgetLock').textContent=locked?'कारोबार सुरु भएको छ। नमुना बजेट फेरबदल गर्न मिल्दैन।':'कारोबार सुरु गर्नुअघि बजेट राख्नुहोस्।';
 fillBudget();
}
function fillBudget(){const b=budgets.find(b=>b.accountId===val('settingsExpense'));el('settingsBudget').value=b?String(b.approvedPaisa/100):'0';}
function updateSettings(change){
 const next=previewSettingsChange({...scope,accounts,budgets,hasFinancialRecords:hasFinancialRecords(),...change});
 const p=build({...scope,asOf:projection.asOf,accounts:next.accounts,budgets:next.budgets,parties,...state});
 accounts.splice(0,accounts.length,...next.accounts);budgets.splice(0,budgets.length,...next.budgets);
 projection=p;sourceReportUi.invalidate();review.render();fields();render();renderSettings();
 el('settingsMessage').textContent='नमुना सेटिङ मिलाइयो। Refresh गरेपछि सुरक्षित रहँदैन।';
}
el('settingsExpense').addEventListener('change',fillBudget);
el('accountForm').addEventListener('submit',e=>{e.preventDefault();try{updateSettings({action:'add-account',accountType:val('settingsType'),accountName:val('settingsName').trim()});el('settingsName').value='';}catch(err){el('settingsMessage').textContent=err.message;}});
el('budgetForm').addEventListener('submit',e=>{e.preventDefault();try{updateSettings({action:'set-budget',accountId:val('settingsExpense'),approvedPaisa:zeroOK('settingsBudget')});}catch(err){el('settingsMessage').textContent=err.message;}});
el('yearForm').addEventListener('submit',e=>{e.preventDefault();const fy=val('settingsYear').trim();if(!validFiscalYear(fy)){el('settingsMessage').textContent='आर्थिक वर्ष 2083/84 जस्तो लगातार दुई वर्षमा लेख्नुहोस्।';return;}if(fy===fiscalYear){el('settingsMessage').textContent='यो आर्थिक वर्ष अहिले नै खुलिरहेको छ।';return;}if(!window.confirm('नयाँ आर्थिक वर्ष खोल्दा सबै नमुना कारोबार, जिन्सी, तलब र सेटिङ हट्छन्। खोल्ने?'))return;const url=new URL(location.href);url.searchParams.set('fy',fy);location.assign(url.href);});
function commit(next,replaceReview=false){const p=calculate(next);review.sync(next,replaceReview);state=next;projection=p;sourceReportUi.invalidate();expenseUi.invalidateDeposit();render();fields();}
el('kind').addEventListener('change',()=>{el('entryFeedback').replaceChildren();el('error').textContent='';fields();});
el('form').addEventListener('submit',ev=>{ev.preventDefault();el('error').textContent='';
 try{
  const k=val('kind'),reference=val('reference').trim(),description=val('description').trim(),date=val('date'),cashAccountId=val('cash');
  if(!reference||!description)throw Error('प्रमाण नम्बर र विवरण लेख्नुहोस्।');
  const all=[...state.transactions,...state.advanceEvents,...state.depositEvents];
  if(all.some(e=>e.id!==editingId&&e.reference===reference))throw Error('यो प्रमाण नम्बर पहिले नै प्रयोग भएको छ।');
  const common={...scope,id:editingId??'demo-'+(all.length+1),date,reference,description,cashAccountId};
  const next=withoutEditing(state);
  if(k==='income'||k==='expense')next.transactions.push({...common,kind:k,amount:val('amount').trim(),otherAccountId:val('account')});
  if(k==='advance-issue')next.advanceEvents.push({...common,kind:'issue',partyId:val('party'),advanceAccountId:'adv',expenseAccountId:val('account'),amountPaisa:positive('amount')});
  if(k==='advance-settlement'){const a=(editingId?calculate(next):projection).advances.outstanding.find(a=>a.advanceId===val('linked'));if(!a)throw Error('बाँकी पेश्की छान्नुहोस्।');next.advanceEvents.push({...common,kind:'settle',advanceId:a.advanceId,partyId:a.partyId,advanceAccountId:a.advanceAccountId,expenseAccountId:a.expenseAccountId,expensePaisa:zeroOK('settle'),refundPaisa:zeroOK('refund'),billReference:val('bill').trim()})}
  if(k==='deposit-receive')next.depositEvents.push({...common,kind:'receive',partyId:val('party'),depositAccountId:'dep',amountPaisa:positive('amount')});
  if(k==='deposit-refund'){const d=(editingId?calculate(next):projection).deposits.deposits.find(d=>d.depositId===val('linked')&&d.balancePaisa>0);if(!d)throw Error('बाँकी धरौटी छान्नुहोस्।');next.depositEvents.push({...common,kind:'refund',depositId:d.depositId,partyId:d.partyId,depositAccountId:d.depositAccountId,amountPaisa:positive('amount')})}
  if(editingId){for(const key of Object.keys(next)){const oldIndex=state[key].findIndex(e=>e.id===editingId);if(oldIndex>=0){const replacement=next[key].pop();next[key].splice(oldIndex,0,replacement);}}}
  const corrected=!!editingId;commit(next);editingId=null;el('kind').disabled=false;el('cancelCorrection').hidden=true;
  for(const id of ['amount','reference','description','bill'])el(id).value='';el('settle').value='0';el('refund').value='0';fields();
  el('entryFeedback').replaceChildren(node('p',corrected?'नमुना कारोबार सच्याइयो। पुनः स्वीकृतिका लागि पठाउनुहोस्।':'नमुना कारोबार थपियो। स्वीकृतिका लागि कारोबार स्वीकृति खोल्नुहोस्।','status'),node('h3','स्वतः तयार मस्यौदा भौचर'),voucherTable(voucherRows(projection,common.id)));
 }catch(e){el('error').textContent=e.message;}
});
el('sample').addEventListener('click',()=>{
 const t={...scope,id:'demo-1',date:sampleDate(1),kind:'income',reference:'sample-1',description:'नमुना अनुदान',amount:'500000',cashAccountId:'bank',otherAccountId:'grant'};
 const e={...t,id:'demo-2',date:sampleDate(2),kind:'expense',reference:'sample-2',description:'नमुना तलब',amount:'200000',otherAccountId:'salary'};
 const a={...scope,id:'demo-3',date:sampleDate(3),kind:'issue',reference:'sample-3',description:'नमुना पेश्की',partyId:'p1',advanceAccountId:'adv',expenseAccountId:'supplies',cashAccountId:'bank',amountPaisa:5000000};
 const s={...a,id:'demo-4',date:sampleDate(4),kind:'settle',reference:'sample-4',description:'नमुना फर्छ्योट',advanceId:a.id,cashAccountId:'cash',expensePaisa:3500000,refundPaisa:500000,billReference:'sample-bill'};
 const d={...scope,id:'demo-5',date:sampleDate(5),kind:'receive',reference:'sample-5',description:'नमुना धरौटी',partyId:'p2',depositAccountId:'dep',cashAccountId:'bank',amountPaisa:5000000};
 const r={...d,id:'demo-6',date:sampleDate(6),kind:'refund',reference:'sample-6',description:'नमुना धरौटी फिर्ता',depositId:d.id,amountPaisa:2000000};
 if((state.transactions.length||state.advanceEvents.length||state.depositEvents.length)&&!window.confirm('हालका वित्तीय नमुना कारोबार प्रतिस्थापन गर्ने?'))return;
 cancelEdit();commit({transactions:[t,e],advanceEvents:[a,s],depositEvents:[d,r]},true);el('entryFeedback').replaceChildren();el('error').textContent='';show(view);
});
function download(headers,rows,sheetName,slug){
 const book=excelWorkbook(headers,rows,{sheetName}),url=URL.createObjectURL(book),link=node('a');
 link.href=url;link.download='SMSS-Accounting-PREVIEW-'+fiscalYear.replace('/','-')+'-'+slug+'.xlsx';
 try{document.body.append(link);link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
const receiptUi=mountReceiptControlReview(el('receiptControlReview'),{fiscalYear});
const sourceReportUi=mountSourceReports(el('sourceReportReview'),{scope,getProjection:()=>projection});
const feeExpenditureUi=mountFeeExpenditure(el('feeExpenditureReview'),{scope});
const annualBudgetUi=mountAnnualBudget(el('annualBudgetReview'),{scope});
const budgetReleaseUi=mountBudgetRelease(el('budgetReleaseReview'),{scope});
const expenseUi=mountExpenseSupport(el('expenseSupportReview'),{scope,getDepositInput:asOf=>({accounts:accounts.filter(a=>['bank','cash','deposit'].includes(a.type)),parties,events:state.depositEvents.filter(e=>e.date<=asOf)})});
const importUi=mountTransactionImport({scope,accounts,el,node,table,fmt,download,getState:()=>state,calculate,commit,canApply:()=>!editingId});
const bankUi=mountBankReconciliation({scope,accounts,el,val,fmt,node,table,opts,getProjection:approved=>approved?review.getApprovedProjection():projection,download});
const stockSalary=mountStockAndSalary({scope,el,val,fmt,node,table,opts,download,onStockChange:()=>{procurementUi.invalidateStock();propertyTransferUi.invalidateStock();stockRegisterUi.invalidateStock();}});
const procurementUi=mountProcurement(el('procurementReview'),{scope,getStock:()=>stockSalary.getStock()});
const propertyTransferUi=mountPropertyTransfer(el('propertyTransferReview'),{scope,getStock:()=>stockSalary.getStock()});
const stockRegisterUi=mountStockRegisters(el('stockRegisterReview'),{scope,getStock:()=>stockSalary.getStock()});
el('reset').addEventListener('click',()=>{if(window.confirm('यस पृष्ठका सबै नमुना कारोबार हटाउने?')){cancelEdit();commit({transactions:[],advanceEvents:[],depositEvents:[]},true);stockSalary.reset();bankUi.reset();importUi.reset();receiptUi.reset();expenseUi.reset();procurementUi.reset();budgetReleaseUi.reset();propertyTransferUi.reset();annualBudgetUi.reset();stockRegisterUi.reset();feeExpenditureUi.reset();sourceReportUi.reset();el('form').reset();fields();el('entryFeedback').replaceChildren();el('error').textContent='';show(view)}});
el('print').addEventListener('click',()=>window.print());
el('excelReport').addEventListener('click',event=>{if(view!=='reports'||el('excelReport').getAttribute('aria-disabled')==='true'){event.preventDefault();return;}clearReportExport();try{
 const kind=val('reportChoice')==='voucherIncome2076'?'income':val('reportChoice')==='voucherExpense2076'?'expense':null,p=val('reportBasis')==='approved'?review.getApprovedProjection():projection;const data=kind?voucherFormExcel(voucherForm2076(p,kind,val('voucherFormChoice'))):reportExcelRows(currentReport()),book=excelWorkbook(data.headers,data.rows,{sheetName:data.sheetName});
 const link=el('excelReport');reportExportUrl=URL.createObjectURL(book);link.href=reportExportUrl;link.download='SMSS-Accounting-PREVIEW-'+fiscalYear.replace('/','-')+'-'+val('reportChoice')+'-'+val('reportBasis')+'.xlsx';
 // Let the user's actual anchor activation initiate the download, rather than
 // a second programmatic click. Keep the URL alive until selection changes.
 el('reportMessage').textContent='नमुना Excel तयार भयो।';
 }catch(e){event.preventDefault();clearReportExport();el('reportMessage').textContent='Excel तयार भएन: '+e.message;}});

function openRoute(){const route=location.hash.slice(1);if(route==='income-expense'||route==='audit')openReport(route==='audit'?'auditReconciliation':'periodIncomeExpense');else if(route.startsWith('entry-')&&entryRoutes.some(([id])=>route==='entry-'+id))openEntry(route.slice(6));else if(route.startsWith('report-')&&reportLabels.has(route.slice(7)))openReport(route.slice(7));else show(route==='dashboard'?'dashboard':menus.some(([key])=>key===route)?route:'entry');const active=el('nav').querySelector('[data-subroute][aria-pressed="true"]');if(active)active.closest('details').open=true;}
commit(state);openRoute();window.addEventListener('hashchange',openRoute);

const manualGroup=el('manual2076Group');for(const [value,name] of [['all','सबै फाराम'],...Object.entries(FORM_GROUPS)]){const option=document.createElement('option');option.value=value;option.textContent=name;manualGroup.append(option);}function renderManual2076(){const c=manual2076Coverage(manualGroup.value),body=el('manual2076Rows');body.replaceChildren();for(const f of c.forms){const tr=document.createElement('tr');for(const v of [f.number,f.name,f.state==='partial'?'आंशिक':'बाँकी',f.note]){const td=document.createElement('td');td.textContent=String(v);tr.append(td);}body.append(tr);}el('manual2076Count').textContent='जम्मा '+c.total+' · आंशिक '+c.partial+' · बाँकी '+c.pending+' · पूर्ण प्रमाणित '+c.certified;}manualGroup.addEventListener('change',renderManual2076);renderManual2076();
