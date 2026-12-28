// V47 school accounts page (विद्यालय लेखाङ्कन दिग्दर्शन, २०७६). School Admin only.
import {neError} from './nepali-feedback.mjs';
import {openPrintable} from './print-preview.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {amountInNepaliWords} from './salary-calc.mjs?v=payroll-8';
import {SOURCES,fiscalIndex,FISCAL_MONTHS,MONTH_NAMES,QUARTERS,VOUCHER_TYPES,toPaisa,rupees,nepaliDigits,ascii,parseBsDate,partyKey,journalLines,normaliseVoucher,sortVouchers,
 accountName,balances,missingOfficialHeads,advanceRegister,depositRegister,budgetLedger,headMatrix,rememberParties,balanceSheet,bankSummary,bankReconciliation,vouchersBanks,seenInBank} from './accounts-core.mjs';
import {REPORTS,AUDIT_PACKET,YEAR_END_MONTH,buildReport,cellValue,periodLabel,periodMonths} from './accounts-reports.mjs';
import {voucherForm,VOUCHER_CSS} from './accounts-voucher.mjs';
import {formOfficeFile,formPagesFromHtml} from './office-form-export.mjs';
import {bsToday} from './bs-today.mjs';
import {carryAudit,saveAudit,emptyAccountBook,cleanAccountBook,listAccountYears,loadAccountYear,saveAccountSettings,saveStatements,addVoucher,editVoucher,cancelVoucher,setCleared,loadStock,updateStock,addStockMove,cancelStockMove,emptyStock} from './accounts-store.mjs';
import {REGISTER_FORMS,registerTable,registerSheet,computedRows,budgetForm,salaryDemandForm,MANUAL_TOPICS,RECEIPT_HEADERS,receiptTypes} from './accounts-registers.mjs';
import {REPORT_HELP,REGISTER_HELP,WORDS,DAILY_DUTIES,MONTHLY_DUTIES,YEAR_DUTIES,DUTY_NOTE,TRANSFER_RULE,TAX_KINDS,taxToHold,BLANK_FORMS} from './accounts-guide.mjs';
import {loadSalaryBook} from './salary-book-store.mjs?v=payroll-8';
import {calculateBook} from './salary-calc.mjs?v=payroll-8';
import {activePaid,salaryVoucherPlan,postedParts} from './salary-extras.mjs?v=payroll-8';
import {todayAssessmentDate2083} from './assessment-date-2083.mjs';
import {loadRegisters,saveRegister} from './accounts-store.mjs';
import {BUDGET_CHANGES,applyBudgetChange,newRow,sameSheet,fillRow,choices,BRING,bringCash,bringBudget,bringPupils,ASSET_KINDS,assetKind,CHECKS} from './accounts-autofill.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {withClassRolls,byClassList} from './class-roll.mjs';
import {blankReport,blankRegister,blankSheet} from './accounts-blank.mjs';
import {accountChecks,policyDoc,letterDoc,BERUJU_KINDS,berujuLeft} from './accounts-year-end.mjs';
import {socialOne,socialTwo,socialScore,suggestedMarks} from './accounts-social-audit.mjs';
import {loadSchoolFacts} from './accounts-school-facts.mjs';
import {STOCK_KINDS,ITEM_DETAILS,cleanItem,itemLedger,qtyText,toQty} from './accounts-stock.mjs';

// Our own validation messages are already Nepali; show them as they are.
const errText=e=>/[\u0900-\u097F]/.test(String(e?.message??''))?e.message:neError(e);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HASH={'entry-income':['entry','income'],'entry-expense':['entry','expense'],'entry-advance-issue':['entry','advance_issue'],'entry-advance-settlement':['entry','advance_settle'],
 'entry-deposit-receive':['entry','deposit_in'],'entry-deposit-refund':['entry','deposit_out'],review:['vouchers'],import:['settings','backup'],backup:['settings','backup'],
 'report-voucher':['reports','vouchers'],'report-voucherIncome2076':['reports','vouchers'],'report-voucherExpense2076':['reports','vouchers'],'report-cash':['reports','cashbook'],
 'report-ledger':['reports','expense_year'],'report-budget':['reports','budget'],'report-advance':['reports','advance_pending'],'report-advanceLedger':['reports','advance_ledger'],
 'report-deposit':['reports','deposit_statement'],'report-depositLedger':['reports','deposit_personal'],'income-expense':['reports','ie_month'],'report-monthlyIncome':['reports','income_month'],
 'report-monthlyExpense':['reports','expense_month'],'report-incomeExpense':['reports','ie_year'],'report-trial':['reports','trial'],'report-balanceSheetDraft':['reports','balance_sheet'],
 audit:['audit'],bank:['reports','bankrec'],inventory:['stock'],payroll:['payroll']};
const FIELDS={
 income:['date','source','headId','party','amount','mode','bankId','receiptNo','bankVoucherNo'],
 expense:['date','source','headId','party','pan','amount','tax','tds','mode','bankId','chequeNo','attachments'],
 advance_issue:['date','source','party','forHead','amount','mode','bankId','chequeNo','dueDate'],
 advance_settle:['date','source','party','lines','mode','bankId','attachments'],
 deposit_in:['date','party','amount','mode','bankId','receiptNo'],
 deposit_out:['date','party','amount','mode','bankId','chequeNo'],
 deposit_forfeit:['date','party','headId','amount'],
 cash_withdraw:['date','amount','bankId','chequeNo'],cash_deposit:['date','amount','bankId','bankVoucherNo'],bank_transfer:['date','amount','bankId','toBankId','chequeNo'],tds_pay:['date','amount','bankId','chequeNo']};
const PARTY_LABEL={income:'कसबाट प्राप्त',expense:'भुक्तानी पाउने',advance_issue:'पेश्की लिने',advance_settle:'पेश्की फर्छ्योट गर्ने',deposit_in:'धरौटी राख्ने',deposit_out:'धरौटी फिर्ता लिने',deposit_forfeit:'धरौटीवाला'};

// Everyday words for the screen; printed forms keep the official names.
const EASY={income:['आम्दानी','अनुदान, शुल्क, सहयोग प्राप्त'],expense:['खर्च भुक्तानी','बिल, सामान, सेवाको भुक्तानी'],advance_issue:['पेश्की दिने','कामका लागि अग्रिम पैसा दिँदा'],advance_settle:['पेश्की फर्छ्योट','पेश्कीको बिल वा बाँकी पैसा बुझाउँदा'],
 bank_transfer:['बैंक खाताबीच रकमान्तर','आफ्नै एउटा खाताबाट अर्कोमा सार्दा'],cash_withdraw:['बैंकबाट नगद झिक्ने','कार्यालयमा नगद राख्न'],cash_deposit:['नगद बैंकमा जम्मा गर्ने','हातको नगद बैंकमा राख्दा'],tds_pay:['कर कट्टी (TDS) दाखिला','काटेको कर राजस्वमा बुझाउँदा'],
 deposit_in:['धरौटी प्राप्त','पछि फिर्ता गर्नुपर्ने रकम लिँदा'],deposit_out:['धरौटी फिर्ता','धरौटी राख्नेलाई फिर्ता गर्दा'],deposit_forfeit:['धरौटी सदरस्याहा','फिर्ता गर्नु नपर्ने धरौटी आम्दानीमा राख्दा']};
const EASY_PARTY={income:'कसबाट प्राप्त भयो?',expense:'कसलाई भुक्तानी?',advance_issue:'पेश्की लिने',advance_settle:'पेश्की फर्छ्योट गर्ने',deposit_in:'धरौटी राख्ने',deposit_out:'धरौटी फिर्ता लिने',deposit_forfeit:'कसको धरौटी?'};
const TYPE_GROUPS=[['आम्दानी र खर्च',['income','expense']],['पेश्की',['advance_issue','advance_settle']],['धरौटी',['deposit_in','deposit_out','deposit_forfeit']],['बैंक, नगद र कर',['cash_withdraw','cash_deposit','bank_transfer','tds_pay']]];
// Work pages without a button of their own light up the tab they belong to.
const TAB_OF={payroll:'reports',stock:'reports',registers:'reports',audit:'reports',auditdoc:'reports'};
const easyName=t=>(EASY[t]?.[0]??VOUCHER_TYPES[t]?.name??t);
const DEFAULT_YEAR='2083-84';
const ownPage={get:()=>location.hash,set:hash=>history.replaceState(null,'',hash)};
export function mountAccounts({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),isCurrent=()=>true,route=ownPage}={}){
const ending=new AbortController(),{signal}=ending;let unsubscribe=null;
const active=()=>!signal.aborted&&isCurrent();
const $=id=>root.getElementById(id);
let auth,authSdk,api,db,actor=null,busy=false,epoch=0;
let fy='',version=0,book=null,vouchers=[],exists=false,years=[],entryType=null,editing=null,settingsDirty=false,schoolInfo={};
let stock=emptyStock(),stockVersion=0,itemsDirty=false,itemsCarried=false;
let registers={},regDirty=false,salaryForm=null,salaryBook;
const message=(t,k='')=>{const m=$('message');m.textContent=t;m.className=k};
const readDocument=async p=>{const s=await api.getDocFromServer(api.doc(db,...p.split('/')));return s.exists()?s.data():null};
const ctx=()=>({db,api,auth,schoolId:actor.schoolId,fy});
const fyLabel=k=>nepaliDigits(k.replace('-','/0'));

// ---------- login ----------
function lock(v){busy=v;for(const id of ['login','logout','schoolId','email','password'])$(id).disabled=v;
 if(!v){$('login').disabled=!auth||!!actor;$('logout').disabled=!auth?.currentUser;for(const id of ['schoolId','email','password'])$(id).disabled=!!actor}
 for(const id of ['reload','yearSelect','entrySave','saveSettings'])$(id).disabled=v||!actor}
function resetWork(){epoch++;actor=null;book=null;vouchers=[];$('accountsWork').hidden=true;$('accountsWork').inert=false;$('loginArea').hidden=false}
// Inside the portal the page itself shows at once; it cannot be used until this year's book has arrived.
function showFrame(){$('yearSelect').replaceChildren(new Option(fyLabel(DEFAULT_YEAR),DEFAULT_YEAR));$('accountsWork').hidden=false;$('accountsWork').inert=true;$('loginArea').hidden=true;
 const [tab]=HASH[route.get().slice(1)]??[route.get().slice(1)];showTab(root.querySelector('[data-panel="'+CSS.escape(tab)+'"]')?tab:'home')}

$('connect').onclick=async()=>{if(auth)return;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);
 unsubscribe=authSdk.onAuthStateChanged(auth,u=>{if(actor&&u?.uid!==actor.uid){resetWork();message('प्रयोगकर्ता परिवर्तन भयो।','err')}if(!busy)lock(false)});
 $('connect').disabled=true;lock(false);message(auth.currentUser?'Loading…':'Login गर्नुहोस्।');
 if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}}catch(e){message('जडान असफल: '+errText(e),'err')}};
$('login').onclick=async()=>{
 if(busy||!auth)return;resetWork();const req=epoch;if(connection&&auth.currentUser)showFrame();lock(true);
 try{
  const id=validateSchoolId($('schoolId').value.trim()),fresh=!auth.currentUser;if(connection&&fresh)throw new Error('मुख्य पोर्टलमा फेरि Login गर्नुहोस्।');
  const cred=fresh?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';
  if((!fresh&&!await enforceSchoolIdle(auth,authSdk))||req!==epoch)return;
  const s=await verifySchoolSession({schoolId:id,uid:cred.user.uid,readDocument});
  if(s.role!=='school_admin')throw new Error('लेखा School Admin ले मात्र खोल्न पाउनुहुन्छ।');
  // The usual year is read together with the list of years, not after it.
  const ahead=readYear({db,api,schoolId:id,fy:DEFAULT_YEAR}),salary=loadSalaryBook({db,api,schoolId:id,fyKey:DEFAULT_YEAR});for(const p of [ahead,salary])p.catch(()=>{});
  const [school,profile,saved]=await Promise.all([readDocument('schools/'+id),readDocument('schools/'+id+'/school_settings/profile').catch(()=>null),listAccountYears({db,api,schoolId:id})]);if(req!==epoch)return;
  actor={uid:cred.user.uid,schoolId:id};
  schoolInfo={name:profile?.nameNepali||school?.name||'',address:profile?.addressNepali||profile?.addressEnglish||'',code:id};
  $('schoolTitle').textContent=schoolInfo.name;$('schoolMeta').textContent='EMIS: '+id;
  years=saved;fillYears();
  if(fresh)startVerifiedSchoolActivity();
  await openYear($('yearSelect').value,ahead,salary);if(req!==epoch)return;
  $('accountsWork').inert=false;$('accountsWork').hidden=false;$('loginArea').hidden=true;applyHash();
 }catch(e){if(req===epoch){resetWork();message('Login असफल: '+errText(e),'err')}}finally{lock(false)}
};
$('logout').onclick=async()=>{if(settingsDirty&&!confirm('Save नगरिएका सेटिङ हराउँछन्। Sign out गर्ने?'))return;resetWork();await authSdk.signOut(auth);message('Sign out भयो।')};
$('signOutTop').onclick=()=>$('logout').click();

// ---------- years ----------
function fillYears(){
 const keys=new Set(years);keys.add('2083-84');const last=[...keys].sort().at(-1),y=+last.slice(0,4);keys.add((y+1)+'-'+String((y+2)%100).padStart(2,'0'));
 const sel=$('yearSelect');sel.innerHTML='';for(const k of [...keys].sort().reverse())sel.add(new Option(fyLabel(k)+(years.includes(k)?'':' (नयाँ)'),k));
 sel.value=years[0]||DEFAULT_YEAR;
}
const readYear=async place=>({key:place.fy,parts:await Promise.all([loadAccountYear(place),loadStock(place),loadRegisters(place)])});
async function openYear(key,ahead=null,salary=null){
 const place={db,api,schoolId:actor.schoolId,fy:key};
 const [r,st,forms]=(ahead&&key===DEFAULT_YEAR?await ahead:await readYear(place)).parts;
 fy=key;salaryBook=undefined;version=r.version;exists=r.exists;vouchers=r.vouchers;
 if(r.exists)book=r.book;
 else{
  book=emptyAccountBook();
  const prev=years.filter(y=>y<key).sort().at(-1);
  if(prev){
   // New year: carry heads, banks and closing balances forward automatically.
   const p=await loadAccountYear({db,api,schoolId:actor.schoolId,fy:prev});
   const carry=list=>list.map(({past,...h})=>h);book.heads={income:carry(p.book.heads.income),expense:carry(p.book.heads.expense)};book.banks=p.book.banks.map(({statements,...b})=>b);{const {audit,...school}=p.book.school,kept=carryAudit(audit);book.school={...school,...(kept?{audit:kept}:{})}}
   const bal=balances(p.book,p.vouchers);
   book.opening.cash=Math.max(0,bal.get('cash')||0);book.opening.banks=Object.fromEntries(p.book.banks.map(b=>[b.id,bal.get('bank:'+b.id)||0]));
   book.opening.tds=-(bal.get('tds')||0);
   book.opening.advances=advanceRegister(p.book,p.vouchers).list.filter(a=>a.balance>0).map(a=>({party:a.party,amount:a.balance,note:'आ.व. '+fyLabel(prev)}));
   book.opening.deposits=depositRegister(p.book,p.vouchers).list.filter(d=>d.balance>0).map(d=>({party:d.party,amount:d.balance,note:''}));
  }
 }
 for(const k of ['name','address','code'])if(!book.school[k])book.school[k]=schoolInfo[k]||'';
 if(!r.exists){
  // First opening: reuse names and bank already typed in the Salary Book.
  try{await readSalary(key===DEFAULT_YEAR?salary:null)}catch{salaryBook=undefined}
  const sb=salaryBook;if(sb){book.school.headTeacher||=sb.school.principal;book.school.accountant||=sb.school.accountOfficer;const b=book.banks[0];if(b&&!b.name){b.name=sb.bank.bankName;b.branch=sb.bank.bankBranch}}
 }
 stock=st.stock;stockVersion=st.version;itemsDirty=false;
 if(!st.version){const prev=years.filter(y=>y<key).sort().at(-1);if(prev){const ps=(await loadStock({db,api,schoolId:actor.schoolId,fy:prev})).stock;
  // New year: closing stock of the last year becomes the opening stock (quantity and average rate).
  stock.items=ps.items.map(({check,...i})=>{const L=itemLedger(ps,i.id),first=L.rows.find(r=>r.m?.type==='in')?.m;return {...i,...(!i.bought&&!i.openingQty&&first?{bought:first.date}:{}),openingQty:L.qty,openingRate:L.qty?Math.round(L.value*1000/L.qty):0}});itemsDirty=stock.items.length>0}}
 // Land and buildings stay from year to year (form 34).
 if(!forms.f34){const prev=years.filter(y=>y<key).sort().at(-1);if(prev){const rows=(await loadRegisters({db,api,schoolId:actor.schoolId,fy:prev})).f34?.rows;if(rows?.length)forms.f34={version:0,rows}}}
 itemsCarried=itemsDirty;registers=forms;regDirty=false;salaryForm=null;oldYears=null;docDraft={};docDirty=false;facts=null;
 settingsDirty=!exists;renderAll();
 message(exists?'आ.व. '+fyLabel(fy)+' को लेखा खुल्यो।':'आ.व. '+fyLabel(fy)+' नयाँ हो। "लेखा सुरु गर्ने" थिच्नुहोस्।'+(years.some(y=>y<key)?' गत वर्षको बाँकी रकम आफैं आइसकेको छ।':''));
}
$('yearSelect').onchange=async e=>{if((settingsDirty&&exists||docDirty)&&!confirm('Save नगरिएका सेटिङ हराउँछन्। जारी राख्ने?')){e.target.value=fy;return}lock(true);try{await openYear(e.target.value)}catch(err){message(errText(err),'err')}finally{lock(false)}};
$('reload').onclick=async()=>{if(docDirty&&!confirm('Save नगरिएको विवरण हराउँछ। जारी राख्ने?'))return;lock(true);try{years=await listAccountYears({db,api,schoolId:actor.schoolId});await openYear(fy)}catch(e){message(errText(e),'err')}finally{lock(false)}};
// After a voucher write only that month changed: no need to re-read the whole year.
function applyMonth(month,list,bumped){vouchers=[...vouchers.filter(v=>v.month!==month),...list];if(bumped){book.nextNo+=1;version+=1}renderAll()}
async function refreshVouchers(){const r=await loadAccountYear({db,api,schoolId:actor.schoolId,fy});version=r.version;book=r.book;vouchers=r.vouchers;exists=r.exists;renderAll()}

async function readSalary(reading=null){if(salaryBook===undefined){const r=await (reading??loadSalaryBook({db,api,schoolId:actor.schoolId,fyKey:fy}));salaryBook=r.exists?r.book:null}return salaryBook}
// Names, posts and codes of the staff come from the Salary Book.
const staffList=()=>salaryBook?.staff??[];let staffAsked=null;
async function ensureStaff(){
 if(salaryBook!==undefined||staffAsked===fy)return;const year=staffAsked=fy;
 try{await readSalary()}catch{return}finally{staffAsked=null}
 if(fy!==year||!active())return;if(!root.querySelector('[data-panel=registers]').hidden)renderRegisters();if($('reportSelect').value==='advance_pending'&&!root.querySelector('[data-panel=reports]').hidden)renderReport();if(panelOpen('audit'))renderAudit();
}
// ---------- tabs ----------
function showTab(t){if(t==='payroll')void openPayroll();for(const p of root.querySelectorAll('[data-panel]'))p.hidden=p.dataset.panel!==t;if(['audit','auditdoc'].includes(t)&&book){void ensureOldYears();void ensureStaff();if(t==='audit'){renderAudit();void ensureFacts()}}for(const b of root.querySelectorAll('#tabs button'))b.setAttribute('aria-selected',String(b.dataset.tab===(TAB_OF[t]??t)))}
const openTab=t=>{route.set('#'+t);showTab(t);if(t==='reports')showIndex();if(t==='registers')renderRegisters();if(t==='entry'){entryType=null;editing=null;form.hidden=true;$('entryDone').hidden=true;renderTypes()}};
function applyHash(){const h=route.get().slice(1),[tab,arg]=HASH[h]??([...root.querySelectorAll('[data-panel]')].some(p=>p.dataset.panel===h)?[h]:['home']);showTab(tab);
 if(tab==='entry'&&arg)startEntry(arg);if(tab==='settings'&&arg)openSetting(arg);if(tab==='reports'){if(arg)openReport(arg);else showIndex()}}

// ---------- the manual's own index: chapter, then form ----------
let topicOpen=null;
const formRange=t=>{const n=t.parts.flatMap(([,items])=>items.map(x=>x[0]).filter(Boolean));if(!n.length)return '';const run=[];for(const x of n.sort((a,b)=>a-b)){const l=run.at(-1);if(l&&l[1]===x-1)l[1]=x;else run.push([x,x])}return 'फा. नं. '+run.map(([a,b])=>nepaliDigits(a===b?a:a+'–'+b)).join(', ')};
const topicButtons=()=>MANUAL_TOPICS.map(t=>'<button type="button" data-topic="'+t.id+'"><span class="no">'+t.no+'</span><span>'+esc(t.title)+'<small>'+esc(formRange(t)||(t.id==='audit'?'वर्षको अन्त्यका फाराम':'सवारी, जमानत र सहायक विवरण'))+'</small></span></button>').join('');
function showIndex(id=null){
 topicOpen=id;$('formView').hidden=true;$('formIndex').hidden=false;const t=MANUAL_TOPICS.find(x=>x.id===id);
 $('formIndex').innerHTML=t?'<div class="formhead"><button type="button" class="light back" data-topic="">‹ सबै विषय</button><h3>'+t.no+'. '+esc(t.title)+'</h3></div>'+t.parts.map(([name,items])=>'<div class="formlist">'+(name?'<h4>'+esc(name)+'</h4>':'')+items.map(([n,label,to])=>to.startsWith('blank:')?'<div class="blankrow"><span>'+esc(label)+'<small class="hint"> '+esc(BLANK_FORMS[to.slice(6)].help)+'</small></span><button type="button" class="light" data-open="'+to+'">प्रिन्ट</button><button type="button" class="light" data-open="'+to+':xlsx">Excel</button></div>':'<button type="button" class="row'+(n||t.id==='audit'&&!to.startsWith('tab:')?'':' act')+'" data-open="'+to+'">'+(n?'<span class="no">'+nepaliDigits(n)+'</span>':'')+'<span>'+esc(label)+'</span></button>').join('')+'</div>').join('')
   +(list=>list.length?'<details class="fold" id="blankForms"><summary>खाली फाराम प्रिन्ट (हातले भर्न)</summary><div class="formlist">'+list.map(([n,label,to])=>'<button type="button" class="row" data-blankform="'+to+'"><span class="no">'+nepaliDigits(n)+'</span><span>'+esc(label)+'</span></button>').join('')+'</div></details>':'')(t.parts.flatMap(([,items])=>items.filter(x=>x[0])))
  :'<h3>विद्यालय लेखाङ्कन दिग्दर्शन, २०७६</h3><div class="topics">'+topicButtons()+'</div>';
}
const openTopic=id=>{route.set('#reports');showTab('reports');showIndex(id||null)};
function openReport(id,period=''){topicOpen=topicOf('report:'+id)??topicOpen;$('reportSelect').value=id;setPeriodOptions();if(period)$('reportPeriod').value=period;$('formIndex').hidden=true;$('formView').hidden=false;renderReport()}
// A form that stands in two chapters goes back to the one it was opened from.
const topicOf=to=>{const has=t=>t?.parts.some(([,items])=>items.some(x=>x[2]===to||x[2].startsWith(to+':'))),now=MANUAL_TOPICS.find(t=>t.id===topicOpen);return (has(now)?now:MANUAL_TOPICS.find(has))?.id};
function openForm(to){const [kind,id,as,at]=to.split(':');
 if(kind==='report')openReport(id,as?as+':'+at:'');
 else if(kind==='doc')openDoc(id);
 else if(kind==='reg'){if(regDirty&&$('regSelect').value!==id&&!confirm('Save नगरिएका परिवर्तन हराउँछन्। जारी राख्ने?'))return;if($('regSelect').value!==id)regDirty=false;$('regSelect').value=id;openTab('registers')}
 else if(kind==='tab')openTab(id);
 else if(kind==='set')openSetting(id);
 else if(kind==='entry'){openTab('entry');startEntry(id)}
 else if(kind==='blank')printBlank(id,as==='xlsx');
 else if(kind==='receipts'){openTab('vouchers');$('vMonth').value='';$('vBank').value='';$('vSearch').value='';$('vType').value='income';renderVoucherList();message('रसिद निकाल्न भौचरको "थप" भित्र "रसिद" थिच्नुहोस्।')}
}
$('homeTopics').innerHTML=topicButtons();
$('homeTopics').onclick=$('formIndex').onclick=e=>{const d=e.target.closest('button')?.dataset;if(!d)return;if(d.blankform)printBlankForm(d.blankform);else if(d.open)openForm(d.open);else openTopic(d.topic)};
for(const b of root.querySelectorAll('[data-back]'))b.onclick=()=>openTopic(topicOpen);
$('tabs').onclick=e=>{const t=e.target.closest('button')?.dataset.tab;if(t)openTab(t)};
if(!connection)addEventListener('hashchange',()=>{if(actor)applyHash()},{signal});

// ---------- rendering ----------
const money=p=>'<td class="n">'+rupees(p)+'</td>';
const bankLabel=b=>[b?.name||'बैंक',b?.accountNo].filter(Boolean).join(' — ');
const headLabel=h=>(h.code?h.code+' ':'')+h.name;
const typeName=t=>VOUCHER_TYPES[t]?.name??t;
function renderAll(){if(!book)return;renderHome();renderAudit();renderPayroll();renderStock();renderRegisters();renderTypes();renderVoucherList();renderSettings();fillReportControls();if(!$('accountsWork').hidden&&!root.querySelector('[data-panel=reports]').hidden)renderReport()}
// Duties of the current month first, then the whole year.
function renderGuide(){
 const now=Number(bsToday().split(/[/-]/)[1]),li=a=>'<ul>'+a.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
 $('dutyList').innerHTML=(YEAR_DUTIES[now]?'<div class="next" id="dutyNow"><b>यो महिना ('+esc(MONTH_NAMES[now-1])+')</b>'+li(YEAR_DUTIES[now])+'</div>':'')+'<h3>हरेक दिन</h3>'+li(DAILY_DUTIES)+'<h3>हरेक महिना</h3>'+li(MONTHLY_DUTIES)+'<h3>वर्षभरमा</h3>'+FISCAL_MONTHS.filter(m=>YEAR_DUTIES[m]).map(m=>'<b>'+esc(MONTH_NAMES[m-1])+'</b>'+li(YEAR_DUTIES[m])).join('')+'<p class="hint">'+esc(DUTY_NOTE)+'</p>';
 $('wordList').innerHTML=WORDS.map(([w,m])=>'<tr><td><b>'+esc(w)+'</b></td><td>'+esc(m)+'</td></tr>').join('');
 $('transferRule').textContent=TRANSFER_RULE;
}
renderGuide();
function renderHome(){
 const bal=balances(book,vouchers),bs=balanceSheet(book,vouchers),adv=advanceRegister(book,vouchers),dep=depositRegister(book,vouchers);
 const inc=headMatrix(book,vouchers,'income').reduce((a,r)=>a+r.total,0),exp=headMatrix(book,vouchers,'expense').reduce((a,r)=>a+r.total,0);
 const budget=budgetLedger(book,vouchers),bt=budget.reduce((a,r)=>a+r.budget,0);
 const steps=[['लेखा सुरु गर्ने',exists,'','सुरु गर्ने'],['बैंकको नाम र खाता नं. राख्ने',book.banks.every(b=>b.name&&b.accountNo),'bank','राख्ने'],['गत वर्षबाट आएको पैसा राख्ने',!!(book.opening.cash||Object.values(book.opening.banks).some(Boolean)||vouchers.length),'bank','राख्ने'],['प्रधानाध्यापक, लेखा हेर्ने र अध्यक्षको नाम राख्ने',!!(book.school.headTeacher&&book.school.accountant&&book.school.smcChair),'school','राख्ने'],['वि.व्य.स. ले पास गरेको बजेट राख्ने',bt>0,'budget','राख्ने']];
 const left=steps.filter(x=>!x[1]),step=left[0];
 $('homeSteps').innerHTML=step?'<div class="next"><span class="hint">सुरुको तयारी: '+nepaliDigits(steps.length-left.length)+' / '+nepaliDigits(steps.length)+' सकियो</span><b>'+esc(step[0])+'</b><button type="button" data-step="'+step[2]+'">'+esc(step[3])+'</button></div>':'';
 const cards=list=>list.map(([k,v])=>'<div class="card">'+esc(k)+'<b>रु. '+rupees(v)+'</b></div>').join(''),spent=budget.reduce((a,r)=>a+r.spent,0);
 $('homeCards').innerHTML=(list=>list.map(([k,v])=>'<div>'+esc(k)+'<b>रु. '+rupees(v)+'</b></div>').join(''))([['बैंक मौज्दात',bs.assets.bank],['नगद मौज्दात',bs.assets.cash],['यो वर्षको आम्दानी',inc],['यो वर्षको खर्च',exp]]);
 $('homeMore').innerHTML=cards([['स्वीकृत बजेट',bt],['बाँकी बजेट',bt-spent],['फर्छ्योट गर्न बाँकी पेश्की',adv.outstanding],['फिर्ता गर्न बाँकी धरौटी',dep.total],['दाखिला गर्न बाँकी कर (TDS)',bs.liabilities.tds]]);
 const banks=bankSummary(book,vouchers);$('homeBanks').hidden=banks.length<2;
 $('homeBankRows').innerHTML=banks.map(b=>'<tr><td>'+esc(bankLabel(b.bank))+'</td>'+money(b.closing)+'</tr>').join('')+'<tr><th>जम्मा</th>'+money(banks.reduce((a,b)=>a+b.closing,0))+'</tr>';
 const warn=[];if(bs.assets.cash<0)warn.push('हातमा भएकोभन्दा बढी नगद खर्च लेखियो। लेखेको जाँच्नुहोस्।');for(const b of book.banks)if((bal.get('bank:'+b.id)||0)<0)warn.push((b.name||'बैंक')+'मा भएकोभन्दा बढी पैसा खर्च लेखियो। सुरुको रकम वा लेखेको जाँच्नुहोस्।');
 for(const r of budget)if(r.budget&&r.remaining<0)warn.push(headLabel(r.head)+': बजेटभन्दा रु. '+rupees(-r.remaining)+' बढी खर्च।');
 $('homeWarn').innerHTML=warn.length?'<div class="warn">'+warn.map(esc).join('<br>')+'</div>':vouchers.length?'<span class="ok">✓ हिसाब मिलेको छ।</span>':'';
 $('recentRows').innerHTML=sortVouchers(vouchers).slice(-5).reverse().map(v=>'<tr class="'+(v.status==='cancelled'?'cancel':'')+'"><td>'+esc(nepaliDigits(v.date))+'</td><td>'+what(v)+'</td>'+signed(v)+'</tr>').join('')||'<tr><td colspan="3" class="hint">अहिलेसम्म केही लेखिएको छैन।</td></tr>';
}
const headOf=v=>book.heads.income.find(x=>x.id===v.headId)??book.heads.expense.find(x=>x.id===v.headId);
// With several accounts every line says which one was used.
const where=v=>{if(book.banks.length<2||v.type==='deposit_forfeit')return '';const n=id=>book.banks.find(b=>b.id===id)?.name||'बैंक';return '<br><span class="hint">'+esc(v.type==='bank_transfer'?n(v.bankId)+' → '+n(v.toBankId):v.mode==='cash'?'नगद':n(v.bankId))+'</span>'};
const what=v=>('<b>'+esc(easyName(v.type))+'</b>'+(v.party?' — '+esc(v.party):'')+(headOf(v)?'<br><span class="hint">'+esc(headOf(v).name)+'</span>':(v.lines||[]).length?'<br><span class="hint">बिल '+v.lines.length+'</span>':''))+where(v);
// Money really received or paid; tax held back is not paid yet.
function signed(v){let n=0;try{for(const l of journalLines(v))if(l.acct==='cash'||l.acct.startsWith('bank:'))n+=l.dr-l.cr}catch{}
 return '<td class="n '+(n>0?'plus':n<0?'minus':'')+'">'+(n>0?'+':n<0?'−':'')+rupees(v.amount)+'</td>'}
function renderTypes(){$('typePick').hidden=!!entryType;const b=k=>'<button type="button" data-type="'+k+'"'+(k==='income'?' class="in"':k==='expense'?' class="out"':'')+'>'+esc(EASY[k][0])+'<small>'+esc(EASY[k][1])+'</small></button>';
 $('typeButtons').innerHTML=TYPE_GROUPS.map(([name,list])=>'<h4>'+esc(name)+'</h4>'+list.filter(k=>k!=='bank_transfer'||book.banks.length>1).map(b).join('')+(list[0]==='income'?'<button type="button" data-type="payroll">तलब भौचर<small>तलब किताबबाट आफैं बन्ने</small></button>':'')).join('')}
$('typeButtons').onclick=e=>{const t=e.target.closest('button')?.dataset.type;if(t==='payroll')openTab('payroll');else if(t)startEntry(t)};
const openSetting=id=>{openTab('settings');for(const d of root.querySelectorAll('[data-panel=settings]>details'))d.open=d.id==='set-'+id;$('set-'+id)?.scrollIntoView({behavior:'smooth',block:'start'})};
$('homeSteps').onclick=e=>{const id=e.target.dataset.step;if(id==null)return;if(id)openSetting(id);else $('saveSettings').click()};
$('homeGo').onclick=e=>{const d=e.target.closest('button')?.dataset;if(!d)return;openTab('entry');startEntry(d.start)};
$('entryDone').onclick=e=>{const d=e.target.dataset;if(d.print)printVoucher(vouchers.find(x=>x.id===d.print));if(d.again)startEntry(d.again);if(d.list)openTab('vouchers')};

// ---------- entry ----------
const form=$('entryForm'),F=n=>form.elements[n];
function fillSelect(sel,items,value){sel.innerHTML='';for(const [v,l] of items)sel.add(new Option(l,v));if(value!=null)sel.value=value}
function startEntry(type,voucher=null){
 if(!exists){message('पहिले "लेखा सुरु गर्ने" थिच्नुहोस्।','err');openTab('home');return}
 $('entryDone').hidden=true;entryType=type;editing=voucher;renderTypes();form.hidden=false;
 $('entryTitle').textContent=(voucher?'भौचर नं. '+voucher.no+' सच्याउने — ':'')+easyName(type);
 const show=new Set(FIELDS[type]);for(const el of form.querySelectorAll('[data-f]'))el.hidden=!show.has(el.dataset.f);
 form.querySelector('[data-label=party]').textContent=EASY_PARTY[type]??'व्यक्ति / संस्था';
 form.querySelector('[data-label=head]').textContent=type==='expense'?'केमा खर्च भयो?':'केको पैसा हो?';
 fillSelect(F('source'),Object.entries(SOURCES),voucher?.source??lastSource(type));
 fillHeads(F('headId'),type==='expense'?'expense':'income',voucher?.headId??'');
 fillSelect(F('bankId'),book.banks.map(b=>[b.id,[b.name||'बैंक',b.accountNo].filter(Boolean).join(' — ')]),voucher?.bankId??book.banks[0]?.id);
 fillHeads(F('forHead'),'expense',voucher?.forHead??'');
 fillSelect(F('toBankId'),[['','— छान्नुहोस् —'],...book.banks.map(b=>[b.id,bankLabel(b)])],voucher?.toBankId??'');
 form.querySelector('[data-label=bank]').textContent=type==='bank_transfer'?'कुन खाताबाट?':type==='income'||type==='deposit_in'||type==='cash_deposit'?'कुन बैंक खातामा?':'कुन बैंक खाताबाट?';
 const parties=type.startsWith('advance')?advanceRegister(book,vouchers).list.map(a=>a.party):type.startsWith('deposit')?depositRegister(book,vouchers).list.map(a=>a.party):[...new Set(vouchers.map(v=>v.party).filter(Boolean))];
 $('partyList').innerHTML=parties.map(p=>'<option value="'+esc(p)+'">').join('');
 for(const n of ['date','dueDate','party','pan','chequeNo','receiptNo','bankVoucherNo','narration','activityCode','ledgerPage'])F(n).value=voucher?.[n]?(n==='date'||n==='dueDate'?nepaliDigits(voucher[n]):voucher[n]):'';
 if(!voucher)F('date').value=lastDate();
 for(const n of ['amount','tds','returned','extraPaid'])F(n).value=voucher?.[n]?(voucher[n]/100).toFixed(2):'';
 F('mode').value=voucher?.mode??'bank';$('entryMore').open=!!voucher;F('attachments').value=voucher?.attachments??'';
 $('settleLines').innerHTML='';for(const l of voucher?.lines??[{}])addLine(l);
 $('editReasonWrap').hidden=!voucher;$('editReason').value='';
 $('taxKind').value='none';$('taxVat').checked=false;$('taxNote').textContent='';
 touched=!!voucher;showBank();updatePreview();form.scrollIntoView({behavior:'smooth',block:'start'});
}
let touched=false;
// Today when it falls in this fiscal year, otherwise the last entry's date.
function lastDate(){const today=todayAssessmentDate2083(),v=sortVouchers(vouchers.filter(x=>x.status!=='cancelled')).at(-1);if(today&&fy==='2083-84'&&+today.slice(5,7)>=4)return nepaliDigits(today);return v?nepaliDigits(v.date):nepaliDigits(fy.slice(0,4)+'-04-01')}
const lastSource=type=>[...vouchers].sort((a,b)=>b.no-a.no).find(v=>v.type===type&&v.status!=='cancelled'&&!/\[तलब:/.test(v.narration||''))?.source??'internal';
// Heads used before come first; the code stays at the end of the name.
function fillHeads(sel,kind,value){
 const n=new Map();for(const v of vouchers)for(const h of [v.headId,...(v.lines||[]).map(l=>l.headId)])if(h)n.set(h,(n.get(h)||0)+1);
 const list=[...book.heads[kind]].sort((a,b)=>(n.get(b.id)||0)-(n.get(a.id)||0));
 fillSelect(sel,[['','— छान्नुहोस् —'],...list.map(h=>[h.id,h.name+(h.code?' ('+h.code+')':'')])],value)}
function showBank(){const el=form.querySelector('[data-f=bankId]');el.hidden=!FIELDS[entryType].includes('bankId')||book.banks.length<2||(FIELDS[entryType].includes('mode')&&F('mode').value==='cash')}
function addLine(l={}){const tr=document.createElement('tr');tr.innerHTML='<td><select data-line="head"></select></td><td><input data-line="amount" inputmode="decimal" placeholder="बिल रकम"></td><td><button type="button" class="danger" data-line="x">×</button></td>';
 fillHeads(tr.querySelector('select'),'expense',l.headId??'');tr.querySelector('input').value=l.amount?(l.amount/100).toFixed(2):'';$('settleLines').append(tr)}
$('addLine').onclick=()=>addLine();
$('settleLines').onclick=e=>{if(e.target.dataset.line==='x'){e.target.closest('tr').remove();updatePreview()}};
function formInput(){
 const o={type:entryType};for(const n of ['date','source','headId','party','pan','forHead','amount','tds','mode','bankId','toBankId','chequeNo','receiptNo','bankVoucherNo','attachments','returned','extraPaid','narration','activityCode','ledgerPage','dueDate'])o[n]=F(n).value;
 if(!FIELDS[entryType].includes('headId'))delete o.headId;
 o.lines=[...$('settleLines').querySelectorAll('tr')].map(tr=>({headId:tr.querySelector('select').value,amount:tr.querySelector('input').value})).filter(l=>l.headId||l.amount);
 return o;
}
function updatePreview(){
 if(!entryType)return;
 try{const v=normaliseVoucher(formInput(),{fyKey:fy,heads:book.heads,banks:book.banks});rememberParties(book,[...vouchers,v]);
  const L=journalLines(v),say=[];
  for(const l of L){const [k]=l.acct.split(':'),n=esc(k==='cash'?'हातको नगद':k==='bank'?(book.banks.find(b=>'bank:'+b.id===l.acct)?.name||'बैंक'):''),x='<b>रु. '+rupees(l.dr||l.cr)+'</b>';
   if(k==='bank'||k==='cash')say.push(n+(l.dr?'मा '+x+' थपिन्छ':'बाट '+x+' घट्छ'));else if(k==='exp')say.push(x+' खर्च लेखिन्छ');else if(k==='tds')say.push(l.cr?x+' कर पछि बुझाउन बाँकी रहन्छ':'बुझाउन बाँकी कर '+x+' घट्छ');else if(k==='adv')say.push(l.dr?x+' को हिसाब बुझाउन बाँकी रहन्छ':'पेश्की '+x+' घट्छ')}
  const now=balances(book,editing?vouchers.filter(x=>x.id!==editing.id):vouchers),after=new Map();
  for(const l of L)if(l.acct==='cash'||l.acct.startsWith('bank:'))after.set(l.acct,(after.get(l.acct)??now.get(l.acct)??0)+l.dr-l.cr);
  const short=[...after].filter(([a,n])=>n<0&&n<(now.get(a)||0)).map(([a])=>(a==='cash'?'हातमा नगद':bankLabel(book.banks.find(b=>'bank:'+b.id===a))+' मा')+' अहिले रु. '+rupees(now.get(a)||0)+' मात्र छ');
  $('entryPreview').innerHTML=say.join('। ')+'।'+(short.length?'<br><span class="err">⚠ '+esc(short.join('; '))+'। खाता र रकम जाँच्नुहोस्।</span>':'');$('entryPreview').className='';
  $('entryJournal').textContent=L.map(l=>(l.dr?'डेबिट ':'क्रेडिट ')+accountName(l.acct,book)+' रु. '+rupees(l.dr||l.cr)).join(' · ');$('entryBooks').hidden=false;
  if(entryType==='advance_settle'){const a=advanceRegister(book,vouchers).list.find(x=>x.key===partyKey(v.party));$('advanceInfo').textContent=a?'यो व्यक्तिको बाँकी पेश्की: रु. '+rupees(a.balance):'यो व्यक्तिको बाँकी पेश्की भेटिएन।'}
 }catch(e){$('entryPreview').textContent=touched?e.message:'';$('entryPreview').className='hint';$('entryBooks').hidden=true}
}
// The chosen kind of bill fills in the tax held back; the amount stays editable below.
fillSelect($('taxKind'),Object.entries(TAX_KINDS).map(([k,t])=>[k,t.name]));
function fillTax(){let amount=0;try{amount=toPaisa(F('amount').value)}catch{return}
 const t=taxToHold($('taxKind').value,amount,$('taxVat').checked);F('tds').value=t.tds?(t.tds/100).toFixed(2):'';$('taxNote').textContent=(t.tds?'रु. '+rupees(t.tds)+' काटिन्छ। ':'')+t.note}
for(const id of ['taxKind','taxVat'])$(id).addEventListener('change',fillTax);
F('amount').addEventListener('input',()=>{if($('taxKind').value!=='none')fillTax()});
form.addEventListener('input',()=>{touched=true;updatePreview()});form.addEventListener('change',()=>{touched=true;showBank();updatePreview()});
$('entryCancel').onclick=()=>{form.hidden=true;$('entryDone').hidden=true;entryType=null;editing=null;renderTypes()};
form.onsubmit=async e=>{
 e.preventDefault();if(busy)return;
 const input=formInput();
 try{
  const v=normaliseVoucher(input,{fyKey:fy,heads:book.heads,banks:book.banks});
  if(v.type==='advance_settle'){const a=advanceRegister(book,vouchers).list.find(x=>x.key===partyKey(v.party));const cleared=v.amount;if(!a||cleared>a.balance+(editing?.amount??0))throw new Error('बुझाएको हिसाब बाँकी पेश्कीभन्दा बढी भयो।')}
  if(['deposit_out','deposit_forfeit'].includes(v.type)){const d=depositRegister(book,vouchers).list.find(x=>x.key===partyKey(v.party));if(!d||v.amount>d.balance+(editing?.amount??0))throw new Error('फिर्ता रकम बाँकी धरौटीभन्दा बढी भयो।')}
  lock(true);
  let r;
  if(editing)r=await editVoucher({...ctx(),original:editing,input,book,reason:$('editReason').value});
  else r=await addVoucher({...ctx(),input,book});
  const no=editing?editing.no:r.no;applyMonth(v.month,r.vouchers,!editing);
  form.hidden=true;editing=null;const keep=entryType;entryType=null;renderTypes();
  message('भौचर नं. '+no+' Save भयो।','ok');
  const saved=vouchers.find(x=>x.no===no);
  $('entryDone').innerHTML='<b class="ok">✓ लेखियो (भौचर नं. '+no+')</b><button type="button" data-again="'+esc(keep)+'">अर्को लेख्ने</button><button type="button" class="light" data-print="'+esc(saved?.id??'')+'">गोश्वारा भौचर प्रिन्ट</button><button type="button" class="light" data-list="1">लेखेको हेर्ने</button>';$('entryDone').hidden=false;$('entryDone').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(err){message('Save भएन: '+errText(err),'err')}finally{lock(false)}
};

// ---------- salary payments → vouchers ----------
let payrollLoading=false;
async function openPayroll(){
 if(!actor||payrollLoading)return;payrollLoading=true;$('payRows').innerHTML='<tr><td colspan="5" class="hint">Loading…</td></tr>';
 try{salaryBook=undefined;await readSalary();renderPayroll()}catch(e){$('payRows').innerHTML='<tr><td colspan="5" class="err">'+esc(errText(e))+'</td></tr>'}finally{payrollLoading=false}
}
const payPlan=(rec,date)=>salaryVoucherPlan(rec,{date,bankId:$('payBank').value,source:$('paySource').value,chequeNo:$('payCheque').value,heads:book.heads,advances:advanceRegister(book,vouchers).list});
function renderPayroll(){
 if(salaryBook===undefined)return;
 fillSelect($('payBank'),book.banks.map(b=>[b.id,[b.name||'बैंक',b.accountNo].filter(Boolean).join(' — ')]),$('payBank').value||book.banks[0]?.id);
 if(!$('paySource').options.length)fillSelect($('paySource'),Object.entries(SOURCES),'local');
 const list=salaryBook?activePaid(salaryBook):[];
 $('payRows').innerHTML=list.map(p=>{const done=postedParts(p,vouchers),need=payPlan(p,ascii(p.date)),left=need.plan.filter(x=>!done.has(x.part));
  const state=done.size&&!left.length?'<span class="ok">✓ लेखामा छ (भौचर '+[...done.values()].join(', ')+')</span>':done.size?'<span class="err">अपूरो: '+left.length+' भौचर बाँकी</span>':'लेखामा गएको छैन';
  return '<tr><td>'+esc(MONTH_NAMES[p.fromMonth-1]+(p.fromMonth===p.toMonth?'':' – '+MONTH_NAMES[p.toMonth-1]))+'</td><td>'+state+(left.length?'<br><button style="white-space:nowrap" data-post="'+esc(p.id)+'">'+left.length+' भौचर बनाउने</button>'+(book.banks.length>1?'<br><span class="hint">'+esc(bankLabel(book.banks.find(b=>b.id===$('payBank').value)))+' बाट</span>':''):'')+(need.missingAdvances.length&&left.length?'<br><span class="err">पेश्की दर्ता नभएका वा नपुग्ने: '+esc(need.missingAdvances.join(', '))+'</span>':'')+'</td>'+money(Math.round(p.totals.netPayable*100))+'<td>'+p.totals.count+'</td><td>'+esc(p.date)+'</td></tr>'}).join('')||'<tr><td colspan="5" class="hint">भुक्तानी पक्का गरिएको तलब छैन। Salary Setup → तलब हिसाब मा "यो अवधिको भुक्तानी भयो" थिच्नुहोस्।</td></tr>';
}
$('payBank').onchange=()=>renderPayroll();
$('payRows').onclick=async e=>{
 const id=e.target.dataset.post;if(!id||busy)return;
 if(!exists){message('पहिले "लेखा सुरु गर्ने" थिच्नुहोस्।','err');openTab('home');return}
 const rec=activePaid(salaryBook).find(p=>p.id===id);if(!rec)return;
 const made=[];
 try{
  if(settingsDirty)throw new Error('पहिले "सेटिङ र बजेट" Save गर्नुहोस्।');
  // Another Admin may have posted meanwhile: read the vouchers again first.
  lock(true);await refreshVouchers();lock(false);
  const date=ascii($('payDate').value.trim()||rec.date),{plan,missingAdvances}=payPlan(rec,date);
  if(missingAdvances.length)throw new Error('यिनको पेश्की लेखामा दर्ता छैन वा कट्टीभन्दा कम छ: '+missingAdvances.join(', ')+'। पहिले "पेश्की दिने" भौचर वा गत वर्षको पेश्की राख्नुहोस्।');
  const done=postedParts(rec,vouchers),left=plan.filter(x=>!done.has(x.part)).map(x=>({...x,v:normaliseVoucher(x.input,{fyKey:fy,heads:book.heads,banks:book.banks})}));
  if(!left.length)return;
  if(!confirm('मिति '+nepaliDigits(date)+' मा '+left.length+' भौचर बनाउने?\n\n'+left.map(x=>'• '+typeName(x.v.type)+' — '+x.v.party+': रु. '+rupees(x.v.amount)+(x.v.tds?' (कर रु. '+rupees(x.v.tds)+')':'')).join('\n')))return;
  lock(true);
  for(const x of left){const r=await addVoucher({...ctx(),input:x.input,book});made.push(r.no);applyMonth(x.v.month,r.vouchers,true)}
  message(made.length+' भौचर बने: '+made.join(', ')+'।','ok');
 }catch(err){message((made.length?made.length+' भौचर बने ('+made.join(', ')+'), बाँकी फेरि थिचेर बनाउनुहोस्। ':'')+'रोकियो: '+errText(err),'err');renderPayroll()}finally{lock(false)}
};

// ---------- voucher list ----------
function renderVoucherList(){
 if(!$('vMonth').options.length){fillSelect($('vMonth'),[['','सबै महिना'],...FISCAL_MONTHS.map(m=>[m,MONTH_NAMES[m-1]])]);fillSelect($('vType'),[['','सबै प्रकार'],...Object.keys(VOUCHER_TYPES).map(k=>[k,easyName(k)])])}
 fillSelect($('vBank'),[['','सबै'],...book.banks.map(b=>[b.id,bankLabel(b)]),['cash','नगद']],$('vBank').value||'');
 const m=$('vMonth').value,t=$('vType').value,q=$('vSearch').value.trim().toLowerCase();
 const at=$('vBank').value,list=sortVouchers(vouchers).filter(v=>(!m||v.month===+m)&&(!t||v.type===t)&&onBank(v,at)&&(!q||JSON.stringify([v.no,v.party,v.narration,v.chequeNo,v.receiptNo]).toLowerCase().includes(q)));
 $('voucherRows').innerHTML=list.map(v=>{const c=v.status==='cancelled',closed=book.closedMonths.includes(v.month),bank=!c&&journalLines(v).some(l=>l.acct.startsWith('bank:'));
  return '<tr class="'+(c?'cancel':'')+'"><td><label class="pick"><input type="checkbox" data-pick="'+esc(v.id)+'"'+(picked.has(v.id)?' checked':'')+' aria-label="भौचर नं. '+v.no+' छान्ने"> '+esc(nepaliDigits(v.date))+'</label><span class="hint">नं. '+v.no+'</span></td><td>'+what(v)+(c?'<br><span class="err">रद्द: '+esc(v.cancelReason)+'</span>':'')+'</td>'+signed(v)+
  '<td><button class="light" data-print="'+esc(v.id)+'">प्रिन्ट</button><details><summary>थप</summary><button class="light" data-xlsx="'+esc(v.id)+'">Excel</button>'+(v.narration||v.chequeNo?'<span class="hint">'+esc([v.chequeNo?'चेक '+v.chequeNo:'',String(v.narration||'').replace(/\s*\[तलब:[^\]]*\]/g,'')].filter(Boolean).join(' — '))+'</span><br>':'')+(bank?vouchersBanks(v).map(id=>'<label><input type="checkbox" data-clear="'+esc(v.id)+'"'+(v.type==='bank_transfer'&&v.toBankId===id?' data-to':'')+(seenInBank(v,id)?' checked':'')+(closed?' disabled':'')+'> '+(book.banks.length>1?esc(bankLabel(book.banks.find(b=>b.id===id)))+' को स्टेटमेन्टमा मिल्यो':'बैंक स्टेटमेन्टमा मिल्यो')+'</label>').join(''):'')+(receiptTypes.has(v.type)&&!c?'<button class="light" data-receipt="'+esc(v.id)+'">रसिद</button>':'')+(c||closed?'':'<button class="light" data-edit="'+esc(v.id)+'">Edit</button><button class="danger" data-cancel="'+esc(v.id)+'">रद्द</button>')+'</details></td></tr>'}).join('')||'<tr><td colspan="4" class="hint">यहाँ केही छैन।</td></tr>';
 renderPicked();
}
// Ticked entries: each on its own form, or all together on one गोश्वारा भौचर as in the Excel.
const picked=new Set(),pickedList=()=>sortVouchers(vouchers.filter(v=>picked.has(v.id)));
function renderPicked(){
 for(const id of [...picked])if(!vouchers.some(v=>v.id===id))picked.delete(id);
 $('pickBar').hidden=!picked.size;$('pickCount').textContent=nepaliDigits(picked.size)+' वटा छानियो';
}
const shownVouchers=()=>{const m=$('vMonth').value,t=$('vType').value,at=$('vBank').value;return sortVouchers(vouchers).filter(v=>(!m||v.month===+m)&&(!t||v.type===t)&&onBank(v,at))};
function onBank(v,at){if(!at)return true;try{return journalLines(v).some(l=>l.acct===(at==='cash'?'cash':'bank:'+at))}catch{return false}}
// Several entries on one form must belong to one month and still be valid.
function together(list){
 if(list.some(v=>v.status==='cancelled'))throw Error('रद्द भएको भौचर एउटै भौचरमा राख्न मिल्दैन।');
 if(new Set(list.map(v=>v.month)).size>1)throw Error('एउटै भौचरमा एउटै महिनाको कारोबार मात्र राख्नुहोस्।');
 return [list];
}
$('pickBar').onclick=e=>{const a=e.target.closest('button')?.dataset.pickdo;if(!a)return;
 try{const list=pickedList();
  if(a==='clear')picked.clear();else if(a==='one')printVouchers(together(list));else if(a==='oneXlsx')voucherExcel(together(list));else if(a==='each')printVouchers(list.map(v=>[v]));
  if(a==='clear')renderVoucherList()}catch(err){message(errText(err),'err')}};
for(const id of ['vMonth','vType','vBank'])$(id).onchange=renderVoucherList;$('vSearch').oninput=renderVoucherList;
$('voucherRows').onclick=async e=>{
 const b=e.target.closest('button');if(!b)return;const v=vouchers.find(x=>x.id===(b.dataset.print??b.dataset.edit??b.dataset.cancel??b.dataset.receipt??b.dataset.xlsx));if(!v)return;
 if(b.dataset.print)printVoucher(v);
 if(b.dataset.xlsx)voucherExcel([[v]]);
 if(b.dataset.receipt)printReceipt(v);
 if(b.dataset.edit){showTab('entry');startEntry(v.type,v)}
 if(b.dataset.cancel){const reason=prompt('भौचर नं. '+v.no+' रद्द गर्नुको कारण लेख्नुहोस्:');if(!reason)return;lock(true);try{const r=await cancelVoucher({...ctx(),voucher:v,reason});applyMonth(v.month,r.vouchers,false);message('भौचर नं. '+v.no+' रद्द भयो (मेटिएको छैन)।','ok')}catch(err){message(errText(err),'err')}finally{lock(false)}}
};
$('voucherRows').onchange=async e=>{const pick=e.target.dataset.pick;if(pick){e.target.checked?picked.add(pick):picked.delete(pick);renderPicked();return}const id=e.target.dataset.clear;if(!id)return;const v=vouchers.find(x=>x.id===id);lock(true);try{const r=await setCleared({...ctx(),voucher:v,cleared:e.target.checked,to:e.target.dataset.to!=null});applyMonth(v.month,r.vouchers,false)}catch(err){message(errText(err),'err');renderVoucherList()}finally{lock(false)}};

// ---------- printing ----------
function printDoc(title,body,landscape=false){
 openPrintable('<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:A4 '+(landscape?'landscape':'portrait')+';margin:10mm}body{font:11px system-ui,"Noto Sans Devanagari",sans-serif;color:#000}table{border-collapse:collapse;width:100%;margin:6px 0}th,td{border:1px solid #333;padding:2px 4px;vertical-align:top}th{background:#eee}td.n{text-align:right;white-space:nowrap}h2,h3,p{margin:3px 0}.c{text-align:center}.page{page-break-after:always}.page:last-child{page-break-after:auto}tfoot td,.sum-line td{font-weight:700}.many{font-size:8px}.hand td{height:20px}.hand .many td{height:22px}.many th,.many td{padding:1px 2px}td.sec{font-weight:700;background:#f3f3f3}.sign{display:flex;flex-wrap:wrap;gap:30px 8px;justify-content:space-between;margin-top:36px;text-align:center}.sign div{min-width:120px}'+VOUCHER_CSS+'</style></head><body>'+body+'</body></html>',title);
}
const schoolHead=sub=>'<div class="c"><h2>'+esc(book.school.name)+'</h2><p>'+esc(book.school.address)+(book.school.code?' · संकेत नं. '+esc(book.school.code):'')+'</p><h3>'+esc(sub)+'</h3><p>आ.व. '+esc(fyLabel(fy))+'</p></div>';
// The names kept in Settings stand under the signatures that are theirs; other lines are signed by hand.
const signer=n=>/^(तयार गर्ने|पेश गर्ने|लेखा हेर्ने|फाँटवाला|बुझिलिने|स्टोर प्रमुख)$/.test(n)?book.school.accountant:/^(प्रधानाध्यापक|प्र\.अ\. \/ अध्यक्ष|प्रमाणित गर्ने|स्वीकृत गर्ने|आदेश दिने|हस्तान्तरण गर्ने प्रधानाध्यापक)$/.test(n)?book.school.headTeacher:n==='वि.व्य.स. अध्यक्ष'?book.school.smcChair:n==='लेखा प्रमुख'?book.school.accountant:/^वि\.व्य\.स\. सदस्य सचिव/.test(n)?book.school.headTeacher:/^लेखापरीक्षक/.test(n)?[book.school.audit?.text?.auditor,book.school.audit?.text?.auditorFirm].filter(Boolean).join(', '):'';
const signs=(names=['तयार गर्ने','लेखा हेर्ने','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'])=>'<div class="sign">'+names.map(n=>'<div>...................<br>'+esc(n)+'<br>'+esc(signer(n)??'')+'</div>').join('')+'</div>';
// One form per group; a group with several entries becomes one combined form.
const voucherPages=groups=>groups.map(g=>voucherForm(book,g,fyLabel(fy))).join('');
const voucherTitle=groups=>groups.length===1?'गोश्वारा भौचर '+groups[0].map(v=>v.no).join(', '):'गोश्वारा भौचरहरू';
const printVouchers=groups=>printDoc(voucherTitle(groups),voucherPages(groups));
const printVoucher=v=>{if(v)printVouchers([[v]])};
function voucherExcel(groups){download(formOfficeFile(formPagesFromHtml(voucherPages(groups)),'xlsx'),fileBase()+'_Voucher_'+(groups.length===1?groups[0].map(v=>v.no).join('-').slice(0,60):'list')+'.xlsx')}
function printReceipt(v,blank=false){
 const h=book.heads.income.find(x=>x.id===v.headId);
 const one=copy=>'<div style="border:1px dashed #555;padding:8px;margin-bottom:10px">'+schoolHead('नगदी / प्राप्ति रसिद (फाराम ३) — '+copy)+'<p>रसिद नं.: <b>'+esc(blank?'............':v.receiptNo||v.no)+'</b> &nbsp; मिति: <b>'+esc(blank?'..................':nepaliDigits(v.date))+'</b> &nbsp; बुझाउने: <b>'+esc(blank?'........................................':v.party)+'</b></p><table><thead><tr>'+RECEIPT_HEADERS.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+(blank?('<tr>'+'<td>&nbsp;</td>'.repeat(RECEIPT_HEADERS.length)+'</tr>').repeat(3):'<tr><td>1</td><td>'+esc(h?.code??'')+'</td><td>'+esc(h?.name??(v.type==='deposit_in'?'धरौटी':''))+'</td><td>'+esc(v.narration)+'</td><td class="n">'+rupees(v.amount)+'</td><td>'+(v.mode==='cash'?'नगद':'बैंक')+'</td><td>'+esc(v.chequeNo||v.bankVoucherNo)+'</td></tr>')+'</tbody></table><p>अक्षरमा: '+esc(blank?'':amountInNepaliWords(v.amount/100))+'</p>'+signs(['बुझाउने','बुझिलिने'])+'</div>';
 printDoc(blank?'खाली रसिद':'रसिद '+v.no,one('विद्यालय प्रति')+one('बुझाउने प्रति')+one('मुचुल्का प्रति'));
}
const monthForms=use=>{const list=shownVouchers();if(!list.length){message('छानिएको महिनामा भौचर छैन।','err');return}use(list.map(v=>[v]))};
$('printMonthVouchers').onclick=()=>monthForms(printVouchers);
$('excelMonthVouchers').onclick=()=>monthForms(voucherExcel);

// ---------- reports ----------
let reportPicked=false,periodPicked=false;
function fillReportControls(){
 if(!$('reportSelect').options.length)fillSelect($('reportSelect'),REPORTS.map(r=>[r.id,(r.form?r.form+' — ':'')+r.title]));
 fillSelect($('reportBank'),[...(book.banks.length>1?[['','सबै बैंक खाता']]:[]),...book.banks.map(b=>[b.id,bankLabel(b)])],book.banks.length<2?book.banks[0]?.id:$('reportBank').options[0]?.value===''&&book.banks.some(b=>b.id===$('reportBank').value)?$('reportBank').value:'');
 if(!reportPicked){reportPicked=true;$('reportSelect').value='ie_month'}
 setPeriodOptions();
}
function setPeriodOptions(){
 const meta=REPORTS.find(r=>r.id===$('reportSelect').value)??REPORTS[0],sel=$('reportPeriod'),prev=sel.value;
 const months=FISCAL_MONTHS.map(m=>['month:'+m,MONTH_NAMES[m-1]+' महिना']),quarters=QUARTERS.map(q=>['quarter:'+q.id,q.name]),year=[['year:','पूरा आर्थिक वर्ष']];
 const opts=meta.period==='range'?FISCAL_MONTHS.map(m=>['from:'+m,MONTH_NAMES[m-1]+' देखि']):meta.period==='quarter'?quarters:meta.period==='year'?year:[...months,...quarters,...year];
 const latest=sortVouchers(vouchers).at(-1)?.month??4;
 fillSelect(sel,opts,periodPicked&&opts.some(o=>o[0]===prev)?prev:(meta.period==='month'?'month:'+latest:opts[0][0]));
 $('periodWrap').hidden=meta.period==='year';$('bankWrap').hidden=!['cashbook','bankrec'].includes(meta.id);$('reportBlank').hidden=!meta.form;
 $('toWrap').hidden=meta.period!=='range';if(!$('reportTo').options.length)fillSelect($('reportTo'),FISCAL_MONTHS.map(m=>[m,MONTH_NAMES[m-1]+' सम्म']),latest);
 $('headWrap').hidden=meta.id!=='head_month';if(meta.id==='head_month')fillSelect($('reportHead'),[...book.heads.income.map(h=>[h.id,'प्राप्ति: '+[h.code,h.name].filter(Boolean).join(' ')]),...book.heads.expense.map(h=>[h.id,'भुक्तानी: '+[h.code,h.name].filter(Boolean).join(' ')])],[...book.heads.income,...book.heads.expense].some(h=>h.id===$('reportHead').value)?$('reportHead').value:null);
}
const releases=()=>registers.f40?.rows??[];
// Everything the forms draw on besides the period.
const held=()=>({book,vouchers,stock,releases:releases(),lastYear:oldYears?.last??null,land:registers.f34?.rows??[],yearStart:fy.slice(0,4)+'-04-01',posts:new Map(staffList().map(t=>[partyKey(t.name),t.post]))});
function currentReport(id=$('reportSelect').value,bankId=null){
 let [period,value]=$('reportPeriod').value.split(':');
 if(period==='from'){if(fiscalIndex(+$('reportTo').value)<fiscalIndex(+value))$('reportTo').value=value;period='range';value+='-'+$('reportTo').value}
 return buildReport(id,{...held(),period:id===$('reportSelect').value?period:'year',value:value?(period==='range'?value:Number(value)):null,headId:$('reportHead').value||null,asOf:bsToday().replaceAll('/','-'),bankId:['cashbook','bankrec'].includes(id)?bankId??($('reportBank').value||null):null,statements:statementsNow()});
}
// "नगद — डेबिट", "नगद — क्रेडिट" become one heading नगद over two columns, as the manual prints them.
function headHtml(headers,extra=''){
 const parts=headers.map(h=>{const at=h.indexOf(' — ');return at<0?[null,h]:[h.slice(0,at),h.slice(at+3)]});
 if(!parts.some(([g],i)=>g&&g===parts[i+1]?.[0]))return '<tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+extra+'</tr>';
 let top='',low='';for(let i=0;i<parts.length;){const g=parts[i][0];let n=1;while(g&&parts[i+n]?.[0]===g)n++;
  if(n>1){top+='<th colspan="'+n+'">'+esc(g)+'</th>';low+=parts.slice(i,i+n).map(p=>'<th>'+esc(p[1])+'</th>').join('')}else top+='<th rowspan="2">'+esc(headers[i])+'</th>';i+=n}
 return '<tr>'+top+extra.replace('<th','<th rowspan="2"')+'</tr><tr>'+low+'</tr>';
}
function tableHtml(t){
 const cell=c=>c&&typeof c==='object'?'<td class="n">'+(t.blankZero&&!c.money?'':rupees(c.money))+'</td>':'<td'+(String(c).length>24?' class="long"':'')+'>'+esc(/^\d{4}-\d{2}-\d{2}$/.test(String(c))?nepaliDigits(c):c)+'</td>';
 const row=r=>r.section?'<tr><td class="sec" colspan="'+t.headers.length+'">'+esc(r[0])+'</td></tr>':'<tr'+(r.total?' class="sum-line"':'')+'>'+r.map(cell).join('')+'</tr>';
 return '<table'+(t.headers.length>12?' class="many"':'')+'><thead>'+headHtml(t.headers)+'</thead><tbody>'+(t.rows.map(row).join('')||'<tr><td colspan="'+t.headers.length+'">कुनै विवरण छैन।</td></tr>')+'</tbody>'+(t.foot?'<tfoot><tr>'+t.foot.map(cell).join('')+'</tr></tfoot>':'')+'</table>'+(t.note?'<p>'+esc(t.note)+'</p>':'');
}
// ---------- bank reconciliation: every account against its own statement ----------
const typedStatements=new Map();
const recMonth=()=>{const [period,value]=$('reportPeriod').value.split(':');return periodMonths(period,value).at(-1)};
const recKey=(id,m=recMonth())=>fy+':'+m+':'+id;
const savedStatement=(b,m)=>b.statements?.[m]??null;
// What is typed but not saved yet counts at once, so the difference is seen while typing.
function statementsNow(m=recMonth()){const out={};for(const b of book.banks){const key=recKey(b.id,m),n=typedStatements.has(key)?typedStatements.get(key):savedStatement(b,m);if(n!=null)out[b.id]=n}return out}
function renderRec(){
 const on=$('reportSelect').value==='bankrec';$('recBox').hidden=!on;if(!on)return;
 const m=recMonth(),at=$('reportBank').value,now=statementsNow(m),list=book.banks.filter(b=>!at||b.id===at),n=x=>'<td class="n" data-l="'+x[0]+'">'+x[1]+'</td>';
 let ours=0,theirs=0,off=0,missing=0;
 const rows=list.map(b=>{const r=bankReconciliation(book,vouchers,{bankId:b.id,statementBalance:now[b.id]??0,uptoMonth:m,older:oldYears?.last?.vouchers}),known=now[b.id]!=null,diff=0-r.difference;ours+=r.bookBalance;if(known){theirs+=now[b.id];off+=Math.abs(diff)}else missing++;
  return '<tr><td data-l="बैंक खाता">'+esc(bankLabel(b))+'</td>'+n(['हाम्रो लेखामा',rupees(r.bookBalance)+(r.outSum||r.inSum?'<br><span class="hint">बैंकमा देखिनुपर्ने '+rupees(r.bookBalance+r.outSum-r.inSum)+'</span>':'')])+'<td data-l="बैंक स्टेटमेन्टमा"><input data-rec="'+esc(b.id)+'" inputmode="decimal" placeholder="0.00" aria-label="'+esc(bankLabel(b)+' स्टेटमेन्ट रकम')+'" value="'+(known?(now[b.id]/100).toFixed(2):'')+'"></td>'+n(['फरक',!known?'<span class="hint">भर्न बाँकी</span>':diff?'<b class="err">'+rupees(diff)+'</b>':'<b class="ok">✓ मिल्यो</b>'])+'</tr>'}).join('');
 $('recRows').innerHTML=rows+(list.length>1?'<tr class="sum-line"><td>जम्मा</td>'+n(['हाम्रो लेखामा',rupees(ours)])+n(['बैंक स्टेटमेन्टमा',missing?'':rupees(theirs)])+n(['फरक',missing?nepaliDigits(missing)+' खाता भर्न बाँकी':off?'<b class="err">मिलेको छैन</b>':'<b class="ok">✓ सबै मिल्यो</b>'])+'</tr>':'');
}
$('recRows').addEventListener('change',e=>{const id=e.target.dataset.rec;if(!id)return;try{const v=e.target.value.trim();typedStatements.set(recKey(id),v===''?null:toPaisa(v));renderReport()}catch(err){message(errText(err),'err')}});
$('recSave').onclick=async()=>{if(busy)return;const m=recMonth(),values={};for(const b of book.banks)if(typedStatements.has(recKey(b.id,m)))values[b.id]=typedStatements.get(recKey(b.id,m));
 if(!Object.keys(values).length){message('नयाँ रकम लेखिएको छैन।','err');return}
 lock(true);try{const r=await saveStatements({...ctx(),month:m,values});
  // Unsaved settings on this page stay as they are; a change made elsewhere is still found by its version.
  if(r.before===version)version=r.version;for(const b of book.banks){const kept=r.banks.find(x=>x.id===b.id);if(kept?.statements)b.statements=kept.statements;else delete b.statements}
  for(const id of Object.keys(values))typedStatements.delete(recKey(id,m));renderReport();renderAudit();message(MONTH_NAMES[m-1]+' महिनाको बैंक स्टेटमेन्ट रकम Save भयो।','ok')}
 catch(e){message('Save भएन: '+errText(e),'err')}finally{lock(false)}};
const FROM_LAST_YEAR=['ie_year','bankrec','deposit_statement','npsas','npsas_notes','npsas_activity'];
function renderReport(){if(!book)return;renderRec();if(FROM_LAST_YEAR.includes($('reportSelect').value))void ensureOldYears();if($('reportSelect').value==='advance_pending')void ensureStaff();try{const t=currentReport();$('reportTitle').textContent=(t.form?t.form+' — ':'')+t.title;$('reportHelp').textContent=t.period+' · '+(REPORT_HELP[t.id]??'');$('reportHost').innerHTML=tableHtml(t)}catch(e){$('reportHost').textContent=errText(e)}}
$('reportSelect').onchange=()=>{setPeriodOptions();renderReport()};$('reportPeriod').onchange=()=>{periodPicked=true;renderReport()};for(const id of ['reportBank','reportTo','reportHead'])$(id).onchange=renderReport;
const wide=t=>t.headers.length>8;
// Columns and lines the portal cannot fill are written by hand after printing, so these forms get taller lines.
const BY_HAND=['budget','stock_inspection','deposit_statement','balance_sheet','advance_pending'];
const formPage=(t,hand=BY_HAND.includes(t.id))=>'<div class="page'+(hand?' hand':'')+'">'+schoolHead((t.form?t.form+' — ':'')+t.title)+(t.period?'<p class="c">'+esc(t.period)+'</p>':'')+tableHtml(t)+signs(t.sign)+'</div>';
// Form 16 is one sheet for each bank account.
const reportSheets=()=>$('reportSelect').value==='bankrec'&&!$('reportBank').value?book.banks.map(b=>currentReport('bankrec',b.id)):[currentReport()];
$('reportPrint').onclick=()=>{const list=reportSheets();printDoc(list[0].title,list.map(t=>formPage(t)).join(''),wide(list[0]))};
$('reportBlank').onclick=()=>printBlankForm('report:'+$('reportSelect').value);
$('regBlank').onclick=()=>printBlankForm('reg:'+$('regSelect').value);
// Any form of the manual with nothing written in it.
function printBlankForm(to){
 const [kind,id]=to.split(':');if(!book)return;
 if(kind==='receipts')return printReceipt({},true);
 if(kind==='entry')return printDoc('खाली गोश्वारा भौचर',voucherForm(book,[],fyLabel(fy),{blank:id==='income'?'५':'९'}));
 if(kind==='report'){const t=blankReport(id,book);return printDoc(t.title,formPage(t,true),wide(t))}
 const f=REGISTER_FORMS[id],sheet=blankSheet(id,fyLabel(fy));if(sheet)return printSheet(f,sheet,true);
 if(id==='f22')return printDoc(f.title,'<div class="hand">'+schoolHead(f.form+' — '+f.title)+rowSheet(f,()=>'')+signs(f.sign)+'</div>');
 const t=blankRegister(id,book);printDoc(t.title,formPage(t,true),wide(t));
}
const rowSheet=(f,value)=>'<table>'+f.cols.map(c=>'<tr><th style="text-align:left;width:35%">'+esc(c.label)+'</th><td>'+esc(value(c))+'</td></tr>').join('')+'</table>';
function printSheet(f,{head,table,subject,text,after,words},blank=false){
 const pairs=list=>'<div style="display:grid;grid-template-columns:1fr 1fr;gap:'+(blank?8:2)+'px 24px;margin:8px 0">'+list.map(([k,v])=>'<div>'+esc(k)+': <b>'+esc(/^\d{4}-\d{2}-\d{2}$/.test(v)?nepaliDigits(v):v||(blank?'........................':''))+'</b></div>').join('')+'</div>';
 printDoc(f.title,'<div'+(blank?' class="hand"':'')+'>'+schoolHead(f.form+' — '+f.title)+pairs(head)+(subject?'<p class="c" style="margin:10px 0"><b>विषय: '+esc(subject)+'</b></p>':'')+(text?'<p style="margin:10px 0;line-height:1.8">'+esc(text)+'</p>':'')+(table?tableHtml(table):'')+(words!=null?'<p>अक्षरेपी: '+esc(blank?'':amountInNepaliWords(words/100))+'</p>':'')+pairs(after)+signs(f.sign)+'</div>',!!table&&table.headers.length>9);
}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}
const fileBase=()=>'School_Accounts_'+fy;
$('reportExcel').onclick=()=>{const t=currentReport();download(excelWorkbook(t.headers,[...t.rows,...(t.foot?[t.foot]:[])].map(r=>r.map(cellValue)),{sheetName:t.id}),fileBase()+'_'+t.id+'.xlsx')};

// ---------- audit packet ----------
// With several accounts the cash book is printed for all together and for each account.
function packet(){const statements=auditStatements(),land=registers.f34?.rows??[];
 const make=(id,bankId=null)=>yearReport(id,{bankId,statements,...(YEAR_END_MONTH.includes(id)?{period:'month',value:3}:{})});
 return AUDIT_PACKET.flatMap(id=>id==='cashbook'&&book.banks.length>1?[make(id),...book.banks.map(b=>make(id,b.id))]:id==='stock_inspection'&&land.length?[make(id),registerTable('f34',land)]:[make(id)])}
const yearReport=(id,o={})=>buildReport(id,{...held(),period:'year',asOf:bsToday().replaceAll('/','-'),...o});
function auditStatements(){const statements=statementsNow(3);for(const el of $('auditStatements').querySelectorAll('input'))if(el.value.trim())statements[el.dataset.stmt]=toPaisa(el.value);return statements}
// Salary that was paid but is not, or not fully, in the accounts.
function salaryLeft(){
 if(!salaryBook)return null;const out=[];
 for(const p of activePaid(salaryBook)){const when=MONTH_NAMES[p.fromMonth-1]+(p.toMonth!==p.fromMonth?' देखि '+MONTH_NAMES[p.toMonth-1]:''),done=postedParts(p,vouchers);if(!done.size){out.push(when+': लेखामा चढाइएको छैन');continue}
  try{const n=salaryVoucherPlan(p,{date:p.date,bankId:book.banks[0].id,source:'federal',heads:book.heads,advances:[]}).plan.filter(x=>!done.has(x.part)).length;if(n)out.push(when+': '+nepaliDigits(n)+' वटा भौचर बाँकी')}catch{/* a renamed head leaves nothing to compare with */}}
 return out;
}
function renderChecks(){
 let list;try{const h=held();list=accountChecks({...h,statements:auditStatements(),salary:salaryLeft(),build:(id,o)=>yearReport(id,{statements:auditStatements(),...o})})}catch(e){$('auditChecks').innerHTML='<p class="err">'+esc(errText(e))+'</p>';return}
 const bad=list.filter(c=>c.state==='bad'),todo=list.filter(c=>c.state==='todo'),row=c=>'<tr><td class="'+(c.state==='ok'?'ok':'err')+'">'+({ok:'✓ मिल्यो',bad:'✗ मिलेन',todo:'बाँकी'})[c.state]+'</td><td><b>'+esc(c.name)+'</b><br><span class="hint">'+(c.pairs.length?c.pairs.map(([n,a])=>esc(n)+': '+rupees(a)).join(' · '):esc((c.items??[]).join('; ')))+'</span></td></tr>';
 $('auditChecks').innerHTML='<p class="next"><b class="'+(bad.length?'err':'ok')+'">'+(bad.length?'✗ '+nepaliDigits(bad.length)+' ठाउँमा हिसाब मिलेको छैन':'✓ सबै विवरणको हिसाब आपसमा मिल्यो')+'</b>'+(todo.length?'गर्न बाँकी: '+nepaliDigits(todo.length)+' कुरा':'')+'</p>'+([...bad,...todo].length?'<table class="checks"><tbody>'+[...bad,...todo].map(row).join('')+'</tbody></table>':'')
  +'<details class="fold" id="checkList"'+($('checkList')?.open?' open':'')+'><summary>के के मिल्यो हेर्ने ('+nepaliDigits(list.filter(c=>c.state==='ok').length)+')</summary><table class="checks"><tbody>'+list.filter(c=>c.state==='ok').map(row).join('')+'</tbody></table></details>';
}
$('auditStatements').addEventListener('change',()=>{try{renderChecks()}catch(e){message(errText(e),'err')}});
$('auditSave').onclick=async()=>{if(busy)return;const values={};lock(true);try{for(const el of $('auditStatements').querySelectorAll('input'))values[el.dataset.stmt]=el.value.trim()?toPaisa(el.value):null;
  const r=await saveStatements({...ctx(),month:3,values});if(r.before===version)version=r.version;for(const b of book.banks){const kept=r.banks.find(x=>x.id===b.id);if(kept?.statements)b.statements=kept.statements;else delete b.statements;typedStatements.delete(recKey(b.id,3))}renderChecks();message('Save भयो।','ok')}
 catch(e){message('Save भएन: '+errText(e),'err')}finally{lock(false)}};
function renderAudit(){const old=Object.fromEntries([...$('auditStatements').querySelectorAll('input')].map(e=>[e.dataset.stmt,e.value]));
 $('auditStatements').innerHTML=book.banks.map(b=>'<label>'+esc(bankLabel(b))+'<input data-stmt="'+esc(b.id)+'" inputmode="decimal" placeholder="0.00" value="'+esc(old[b.id]||(b.statements?.[3]!=null?(b.statements[3]/100).toFixed(2):''))+'"></label>').join('');if(panelOpen('audit'))renderChecks()}
$('auditPrint').onclick=()=>{
 let ts;try{ts=packet()}catch(e){message(errText(e),'err');return}
 const cover='<div class="page">'+schoolHead('लेखापरीक्षणका लागि वार्षिक आर्थिक विवरण')+'<table><thead><tr><th>क्र.सं.</th><th>फाराम</th><th>विवरण</th></tr></thead><tbody>'+[...ts,...['policy','letter'].map(id=>makeDoc(id))].map((t,i)=>'<tr><td>'+nepaliDigits(i+1)+'</td><td>'+esc(t.form)+'</td><td>'+esc(t.title)+'</td></tr>').join('')+'</tbody></table><p>कुल भौचर: '+vouchers.length+' (रद्द: '+vouchers.filter(v=>v.status==='cancelled').length+') · प्रिन्ट मिति: '+new Date().toLocaleDateString('en-GB',{timeZone:'Asia/Kathmandu'})+'</p>'+signs()+'</div>';
 printDoc('लेखापरीक्षण विवरण '+fy,cover+ts.map(t=>formPage(t)).join('')+['policy','letter'].map(id=>docPage(makeDoc(id))).join(''),true);
};
$('auditExcel').onclick=()=>{
 let ts;try{ts=packet()}catch(e){message(errText(e),'err');return}
 const width=Math.max(...ts.map(t=>t.headers.length)),pad=r=>[...r,...Array(width-r.length).fill('')];
 const rows=[];for(const t of ts){rows.push(pad([(t.form?t.form+' — ':'')+t.title]),pad(t.headers),...[...t.rows,...(t.foot?[t.foot]:[])].map(r=>pad(r.map(cellValue))),pad([]))}
 download(excelWorkbook(pad([book.school.name+' — आ.व. '+fyLabel(fy)+' — लेखापरीक्षण विवरण']),rows,{sheetName:'Audit',maxColumns:width>100?256:100}),fileBase()+'_Audit.xlsx');
};

// ---------- papers with places to write in: policies, letter, findings, social audit ----------
const DOC_HELP={policy:'रकम आफैं आएको छ। सेतो कोठामा विद्यालयको अवस्था लेखेर Save थिच्नुहोस्।',letter:'लेखापरीक्षकलाई विद्यालयको लेटरहेडमा दिने पत्र।',beruju:'लेखापरीक्षण प्रतिवेदनले औंल्याएको कुरा लेख्नुहोस्। मिलाएपछि मिति र रकम भर्नुहोस्। बाँकी बेरुजु अर्को वर्षमा आफैं सर्छ।',social1:'पोर्टलमा भएको विवरण आफैं भरिएको छ। बाँकी लेखेर Save थिच्नुहोस्।',social2:'अङ्क सामाजिक परीक्षण समितिले दिने हो। पोर्टलले जानेको ठाउँमा सुझाव मात्र देखाउँछ।'};
let docOpen='policy',docDraft={},docDirty=false,facts=null;
const panelOpen=id=>!root.querySelector('[data-panel='+id+']').hidden;
const stored=()=>book.school.audit??{};
// What is typed but not saved yet counts at once.
const docBook=()=>{const a=stored(),mix=k=>Object.fromEntries(Object.entries({...a[k],...docDraft[k]}).filter(([,v])=>v!=null));return {...book,school:{...book.school,audit:{beruju:docDraft.beruju??a.beruju??[],text:mix('text'),social:mix('social')}}}};
const docSource=()=>({...held(),book:docBook(),facts:facts?.data??null,schoolYear:Number(fy.slice(0,4)),accountYears:years.length,fyLabel:fyLabel(fy)});
const MAKE_DOC={policy:policyDoc,letter:letterDoc,social1:socialOne,social2:socialTwo};
const makeDoc=(id,blank=false)=>MAKE_DOC[id](blank?{...docSource(),book:{...emptyAccountBook(),school:{...emptyAccountBook().school,name:book.school.name,address:book.school.address}},vouchers:[],stock:emptyStock(),land:[],facts:null,accountYears:0}:docSource());
const docValue=(c,b)=>{const [part,k]=c.k.startsWith('text.')?['text',c.k.slice(5)]:['social',c.k];return b.school.audit?.[part]?.[k]??c.auto??''};
function docHtml(doc,mode){
 const b=docBook(),edit=mode==='edit',blank=mode==='blank';
 const cell=(c,name='')=>{
  if(c==null)return '';if(typeof c!=='object')return esc(c);if('money' in c)return blank?'':rupees(c.money);
  if(c.list)return pairs(c.list);const v=blank?'':docValue(c,b);if(!edit)return '<span class="pre">'+esc(nepaliDigits(v))+'</span>';
  const at=' data-doc="'+c.k+'" data-auto="'+esc(c.auto??'')+'" aria-label="'+esc(name)+'"';
  return c.max?'<input class="mark" inputmode="decimal" data-max="'+c.max+'"'+at+(c.tip!=null?' placeholder="'+nepaliDigits(c.tip)+'"':'')+' value="'+esc(v)+'">':c.long?'<textarea rows="1" maxlength="'+(c.k.startsWith('text.')?1500:600)+'"'+at+'>'+esc(v)+'</textarea>':'<input maxlength="600"'+at+' value="'+esc(v)+'">'};
 const pairs=list=>'<div class="pairs">'+list.map(([n,c])=>edit?'<label>'+esc(n)+cell(c,n)+'</label>':'<div>'+esc(n)+': <b>'+(cell(c)||(blank?'....................':''))+'</b></div>').join('')+'</div>';
 const table=t=>{const cards=edit&&t.rows.some(r=>r.some(c=>c?.k||c?.list)),row=(r,tag='')=>r.section?'<tr><td class="sec" colspan="'+t.headers.length+'">'+esc(r[0])+'</td></tr>':'<tr'+(r.total?' class="sum-line"':tag)+'>'+r.map((c,i)=>'<td'+(c&&typeof c==='object'&&'money' in c?' class="n"':'')+(cards?' data-th="'+esc(t.headers[i])+'"':'')+'>'+cell(c,[r[1]&&typeof r[1]==='string'?r[1]:r[0],t.headers[i]].filter(Boolean).join(', '))+'</td>').join('')+'</tr>';
  return '<div class="scroll"><table'+(cards?' class="cards"':'')+'><thead>'+headHtml(t.headers)+'</thead><tbody>'+t.rows.map(r=>row(r)).join('')+'</tbody>'+(t.foot?'<tfoot>'+row(t.foot)+'</tfoot>':'')+'</table></div>'};
 return doc.blocks.map(x=>(x.h?'<h4>'+esc(x.h)+'</h4>':'')+(x.p?'<p class="pre">'+esc(x.p)+'</p>':'')+(x.center?'<p class="c"><b>'+esc(x.center)+'</b></p>':'')+(x.label&&!x.cell?'<p><b>'+esc(x.label)+'</b></p>':'')+(x.pairs?pairs(x.pairs):'')+(x.list?'<ol>'+x.list.map(l=>'<li>'+esc(l)+'</li>').join('')+'</ol>':'')+(x.table?table(x.table):'')+(x.note&&!blank?'<p class="hint">'+esc(x.note)+'</p>':'')+(x.cell?(edit?'<label>'+esc(x.label??'')+cell(x.cell,x.label??x.h)+'</label>':(x.label?'<p>'+esc(x.label)+':</p>':'')+(blank?'<p>'+'.'.repeat(150)+'<br><br>'+'.'.repeat(150)+'</p>':'<p>'+cell(x.cell)+'</p>')):'')).join('');
}
const DOC_CSS='<style>.pre{white-space:pre-line}h4{margin:12px 0 4px;font-size:12px}.doc p{line-height:1.7}.doc li{margin:5px 0;line-height:1.6}.doc .pairs{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px;margin:6px 0}.doc td .pairs{grid-template-columns:1fr}.doc .hint{font-size:10px}.doc tr{break-inside:avoid}.doc h4{break-after:avoid}</style>';
const docPage=(doc,blank=false)=>'<div class="page doc'+(blank?' hand':'')+'">'+DOC_CSS+schoolHead(doc.form+' — '+doc.title)+docHtml(doc,blank?'blank':'print')+(doc.sign?signs(doc.sign):'')+'</div>';
function berujuHtml(){
 const list=docBook().school.audit.beruju,inp=(r,i,k,w,long)=>'<td data-th="'+esc(BERUJU_HEAD[k])+'">'+(long?'<textarea rows="1" maxlength="300" style="min-width:'+w+'px"':'<input style="min-width:'+w+'px"')+' data-find="'+i+'.'+k+'" aria-label="'+esc(BERUJU_HEAD[k])+'"'+(long?'>'+esc(r[k]??'')+'</textarea>':' value="'+esc(['amount','settled'].includes(k)?rs(r[k]):nepaliDigits(r[k]??''))+'">')+'</td>';
 return '<div class="scroll"><table class="cards"><thead><tr><th>क्र.सं.</th>'+Object.values(BERUJU_HEAD).map(h=>'<th>'+esc(h)+'</th>').join('')+'<th>बाँकी रु.</th><th></th></tr></thead><tbody>'+(list.map((r,i)=>'<tr><td>'+nepaliDigits(i+1)+'</td>'+inp(r,i,'year',80)+inp(r,i,'ref',70)+inp(r,i,'detail',200,true)+inp(r,i,'amount',90)+'<td data-th="प्रकार"><select data-find="'+i+'.kind" aria-label="प्रकार">'+BERUJU_KINDS.map(k=>'<option'+(k===r.kind?' selected':'')+'>'+k+'</option>').join('')+'</select></td>'+inp(r,i,'person',120)+inp(r,i,'action',160,true)+inp(r,i,'date',100)+inp(r,i,'settled',90)+inp(r,i,'note',100)+'<td class="n" data-th="बाँकी रु.">'+rupees(berujuLeft(r))+'</td><td><button class="danger" data-delfind="'+i+'">Delete</button></td></tr>').join('')||'<tr><td colspan="13">बेरुजु लेखिएको छैन।</td></tr>')+'</tbody></table></div>';
}
const BERUJU_HEAD={year:'आर्थिक वर्ष',ref:'बुँदा नं.',detail:'के नमिलेको',amount:'रकम रु.',kind:'प्रकार',person:'जिम्मेवार व्यक्ति',action:'के गरेर मिलाइयो',date:'मिलाएको मिति',settled:'मिलाएको रकम रु.',note:'कैफियत'};
const currentDoc=()=>docOpen==='beruju'?{...yearReport('beruju',{book:docBook()}),blocks:null}:makeDoc(docOpen);
function docMarks(){const on=docOpen==='social2';$('docScore').hidden=!on;if(!on)return;const s=socialScore(docBook().school.audit.social);$('docScore').innerHTML='<b>जम्मा '+nepaliDigits(s.got)+' / '+nepaliDigits(s.full)+'</b>'+(s.left?nepaliDigits(s.left)+' वटा अङ्क राख्न बाँकी':'सबै अङ्क राखियो')}
function docStatus(){$('docState').textContent=docDirty?'● Save बाँकी':'';$('docState').className='err'}
function renderDoc(){
 const d=currentDoc();$('docTitle').textContent=(d.form?d.form+' — ':'')+d.title;$('docHelp').textContent=DOC_HELP[docOpen];$('docTips').hidden=docOpen!=='social2';$('docAdd').hidden=docOpen!=='beruju';$('docBlank').hidden=['policy','letter'].includes(docOpen);
 $('docHost').innerHTML=docOpen==='beruju'?berujuHtml():docHtml(d,'edit');docMarks();docStatus();
}
function openDoc(id){topicOpen='audit';docOpen=id;route.set('#auditdoc');showTab('auditdoc');renderDoc();if(id.startsWith('social'))void ensureFacts()}
// Students, teaching days and marks are read only when a social audit form is opened.
async function ensureFacts(){
 if(facts?.key===fy)return;const mine=facts={key:fy,data:null},host=$('docHost');host.inert=true;$('docHelp').textContent='Loading…';
 try{const data=await loadSchoolFacts({db,api,schoolId:actor.schoolId});if(facts!==mine||!active())return;mine.data=data}catch(e){if(facts===mine){facts=null;message(errText(e),'err')}}
 finally{host.inert=false;if(active()&&panelOpen('auditdoc'))renderDoc()}
}
const docTouch=()=>{docDirty=true;docStatus()};
$('docHost').addEventListener('change',e=>{
 const el=e.target,{doc,find,max,auto}=el.dataset;
 if(doc){const [part,k]=doc.startsWith('text.')?['text',doc.slice(5)]:['social',doc];let v=el.value.trim();
  if(max&&v&&!(/^\d+(\.\d{1,2})?$/.test(ascii(v))&&Number(ascii(v))<=Number(max))){message('यसमा ० देखि '+nepaliDigits(max)+' सम्मको अङ्क राख्नुहोस्।','err');el.value='';v=''}
  docDraft[part]={...docDraft[part],[k]:v&&v!==auto?v:null};docTouch();
  if(max){docMarks();const next=document.createElement('div');next.innerHTML=docHtml(currentDoc(),'edit');const sums=x=>[...x.querySelectorAll('.sum-line td,tfoot td')];const fresh=sums(next);sums($('docHost')).forEach((td,i)=>{td.textContent=fresh[i]?.textContent??''})}
  return}
 if(find){const [i,k]=find.split('.'),list=structuredClone(docBook().school.audit.beruju),r=list[+i];
  try{if(['amount','settled'].includes(k)){r[k]=toPaisa(el.value);if((r.settled||0)>(r.amount||0))throw new RangeError('मिलाएको रकम बेरुजुभन्दा बढी भयो')}else if(k==='date')r.date=el.value.trim()?parseBsDate(el.value).date:'';else r[k]=el.value.trim()}catch(err){message(errText(err),'err');renderDoc();return}
  docDraft.beruju=list;docTouch();if(['amount','settled'].includes(k))renderDoc()}
});
$('docHost').addEventListener('click',e=>{const i=e.target.dataset.delfind;if(i==null||!confirm('यो बेरुजु हटाउने?'))return;docDraft.beruju=docBook().school.audit.beruju.filter((_,k)=>k!==+i);docTouch();renderDoc()});
$('docAdd').onclick=()=>{const y=Number(fy.slice(0,4))-1;docDraft.beruju=[...docBook().school.audit.beruju,{id:newId('q'),year:fyLabel(y+'-'+String((y+1)%100).padStart(2,'0')),ref:'',detail:'',amount:0,kind:BERUJU_KINDS[0],person:'',action:'',date:'',settled:0,note:''}];docTouch();renderDoc()};
$('docTips').onclick=()=>{const tips=Object.entries(suggestedMarks(docSource())),typed=docBook().school.audit.social,add=tips.filter(([k])=>!typed['m_'+k]);if(!add.length){message('राख्न बाँकी सुझाव छैन।');return}docDraft.social={...docDraft.social,...Object.fromEntries(add.map(([k,[n]])=>['m_'+k,String(n)]))};docTouch();renderDoc();message(nepaliDigits(add.length)+' वटा सुझाव अङ्क राखियो। हेरेर Save थिच्नुहोस्।','ok')};
$('docSave').onclick=async()=>{if(busy)return;lock(true);try{const r=await saveAudit({...ctx(),...docDraft,was:stored().beruju??[]});if(r.before===version)version=r.version;const {audit,...school}=book.school;book.school={...school,...(r.audit?{audit:r.audit}:{})};docDraft={};docDirty=false;facts=null;renderDoc();message('Save भयो।','ok')}catch(e){message('Save भएन: '+errText(e),'err')}finally{lock(false)}};
$('docPrint').onclick=()=>{const d=currentDoc();printDoc(d.title,d.blocks?docPage(d):formPage(d),!d.blocks)};
$('docBlank').onclick=()=>docOpen==='beruju'?printBlankForm('report:beruju'):printDoc(makeDoc(docOpen).title,docPage(makeDoc(docOpen,true),true));
$('docExcel').onclick=()=>{
 const d=currentDoc();if(!d.blocks)return download(excelWorkbook(d.headers,[...d.rows,d.foot].map(r=>r.map(cellValue)),{sheetName:d.id}),fileBase()+'_'+d.id+'.xlsx');
 const b=docBook(),plain=c=>c&&typeof c==='object'?('money' in c?cellValue(c):c.list?c.list.map(([n,x])=>n+': '+docValue(x,b)).join(', '):docValue(c,b)):(c??''),rows=[],put=r=>rows.push(r);
 for(const x of d.blocks){if(x.h)put([x.h]);for(const k of ['p','center'])if(x[k])put([x[k]]);if(x.label)put([x.label]);for(const [n,c] of x.pairs??[])put([n,plain(c)]);for(const l of x.list??[])put([l]);if(x.table){put(x.table.headers);for(const r of [...x.table.rows,...(x.table.foot?[x.table.foot]:[])])put(r.map(plain))}if(x.cell)put([plain(x.cell)]);put([''])}
 const width=Math.max(...rows.map(r=>r.length)),pad=r=>[...r,...Array(width-r.length).fill('')];download(excelWorkbook(pad([d.form+' — '+d.title]),rows.map(pad),{sheetName:d.id}),fileBase()+'_'+d.id+'.xlsx');
};
$('socialPrint').onclick=async()=>{lock(true);try{if(!facts?.data)await ensureFacts()}finally{lock(false)}printDoc('सामाजिक परीक्षण '+fy,['social1','social2'].map(id=>docPage(makeDoc(id))).join(''))};

// ---------- settings ----------
const rs=p=>p?(p/100).toFixed(2):'';
function renderSettings(){
 for(const el of root.querySelectorAll('[data-s]')){const [a,b]=el.dataset.s.split('.');if(root.activeElement!==el)el.value=book[a][b]??''}
 for(const el of root.querySelectorAll('[data-money]')){const [a,b]=el.dataset.money.split('.');if(root.activeElement!==el)el.value=rs(book[a][b])}
 $('bankRows').innerHTML=book.banks.map((b,i)=>'<tr><td data-l="बैंकको नाम"><input data-bank="'+i+'.name" value="'+esc(b.name)+'"></td><td data-l="शाखा"><input data-bank="'+i+'.branch" value="'+esc(b.branch)+'"></td><td data-l="खाता नं."><input data-bank="'+i+'.accountNo" value="'+esc(b.accountNo)+'"><label class="pick"><input type="checkbox" data-bankdep="'+i+'"'+(b.deposit?' checked':'')+'> धरौटी खाता</label></td><td data-l="साउन १ को रकम (रु.)"><input data-bankopen="'+esc(b.id)+'" value="'+rs(book.opening.banks[b.id])+'"></td><td>'+(book.banks.length>1&&!vouchers.some(v=>v.bankId===b.id)?'<button class="danger" data-delbank="'+i+'">×</button>':'')+'</td></tr>').join('');
 $('openRows').innerHTML=[...book.opening.advances.map((a,i)=>['advances',i,a,'गत वर्षको पेश्की']),...book.opening.deposits.map((a,i)=>['deposits',i,a,'बाँकी धरौटी'])].map(([k,i,a,l])=>'<tr><td class="wide"><b>'+l+'</b></td><td data-l="नाम"><input data-open="'+k+'.'+i+'.party" value="'+esc(a.party)+'"></td><td data-l="रकम (रु.)"><input data-open="'+k+'.'+i+'.amount" value="'+rs(a.amount)+'"></td><td data-l="कैफियत"><input data-open="'+k+'.'+i+'.note" value="'+esc(a.note)+'"></td><td><button class="danger" data-delopen="'+k+'.'+i+'">×</button></td></tr>').join('');
 const full=$('budgetFull').checked,has=s=>[book.budget,book.incomeEstimate].some(m=>Object.values(m).some(x=>x?.[s])),src=Object.entries(SOURCES).filter(([s])=>full||has(s)||['federal','local','internal'].includes(s)),off=full?'':' hidden';
 const headRows=(kind,list,map)=>list.map((h,i)=>{const used=(book.heads.changes??[]).some(c=>c.head===h.id||c.fromHead===h.id)||vouchers.some(v=>v.headId===h.id||v.forHead===h.id||(v.lines||[]).some(l=>l.headId===h.id));
  return '<tr><td'+off+' data-l="संकेत"><input style="width:80px" data-head="'+kind+'.'+i+'.code" value="'+esc(h.code)+'"></td><td class="wide"><input style="width:220px" data-head="'+kind+'.'+i+'.name" value="'+esc(h.name)+'"></td>'+(kind==='expense'?'<td'+off+' data-l="प्रकार"><select data-head="'+kind+'.'+i+'.kind"><option value="recurrent"'+(h.kind!=='capital'?' selected':'')+'>चालु</option><option value="capital"'+(h.kind==='capital'?' selected':'')+'>पुँजीगत</option></select></td>':'')+
  src.map(([s,label])=>'<td data-l="'+esc(label)+'"><input data-amt="'+kind+'.'+h.id+'.'+s+'" value="'+rs(map[h.id]?.[s])+'"></td>').join('')+'<td>'+(used?'':'<button class="danger" data-delhead="'+kind+'.'+i+'">×</button>')+'</td></tr>'}).join('');
 $('incHead').innerHTML='<tr><th'+off+'>संकेत</th><th>केको आम्दानी</th>'+src.map(([,n])=>'<th>'+esc(n)+'</th>').join('')+'<th></th></tr>';
 $('expHead').innerHTML='<tr><th'+off+'>संकेत</th><th>केमा खर्च</th><th'+off+'>प्रकार</th>'+src.map(([,n])=>'<th>'+esc(n)+'</th>').join('')+'<th></th></tr>';
 $('incRows').innerHTML=headRows('income',book.heads.income,book.incomeEstimate);$('expRows').innerHTML=headRows('expense',book.heads.expense,book.budget);
 renderBudgetChange();renderPast();
 $('closeMonths').innerHTML=FISCAL_MONTHS.map(m=>'<label><input type="checkbox" data-close="'+m+'"'+(book.closedMonths.includes(m)?' checked':'')+'> '+MONTH_NAMES[m-1]+' बन्द</label>').join('');
 $('settingsState').textContent=settingsDirty?'● Save बाँकी':(exists?'✓ सुरक्षित':'');$('settingsState').className=settingsDirty?'err':'ok';
}
// Budget added, cut or moved during the year: the budget above follows, and form 13 shows each kind on its own line.
function renderBudgetChange(){
 const keep=id=>$(id).value,heads=[['','— छान्नुहोस् —'],...book.heads.expense.map(h=>[h.id,headLabel(h)])],sources=Object.entries(SOURCES);
 fillSelect($('chKind'),Object.entries(BUDGET_CHANGES),keep('chKind')||'add');for(const id of ['chHead','chFrom'])fillSelect($(id),heads,keep(id));for(const id of ['chSource','chFromSource'])fillSelect($(id),sources,keep(id)||'federal');
 const kind=$('chKind').value;$('chFromWrap').hidden=kind!=='head';$('chFromSourceWrap').hidden=kind!=='source';$('chHeadLabel').textContent=kind==='cut'?'कुन शीर्षकबाट?':'कुन शीर्षकमा?';$('chSourceLabel').textContent=kind==='source'?'कुन स्रोतमा?':'कुन स्रोत?';
 if(!$('chDate').value)$('chDate').value=lastDate();const name=id=>headLabel(book.heads.expense.find(h=>h.id===id)??{name:'?'});
 $('chRows').innerHTML=(book.heads.changes??[]).map((c,i)=>'<div class="blankrow"><span>'+esc(nepaliDigits(c.date))+' · '+esc(BUDGET_CHANGES[c.kind])+'<br><b>'+esc(c.kind==='head'?name(c.fromHead)+' → '+name(c.head):name(c.head))+'</b> ('+esc(c.kind==='source'?SOURCES[c.fromSource]+' → '+SOURCES[c.source]:SOURCES[c.source])+') रु. '+rupees(c.amount)+(c.note?'<small class="hint"> '+esc(c.note)+'</small>':'')+'</span><button type="button" class="danger" data-delchange="'+i+'">×</button></div>').join('');
}
$('chKind').onchange=renderBudgetChange;
$('chAdd').onclick=()=>{try{const kind=$('chKind').value,c={id:newId('c'),date:parseBsDate($('chDate').value,fy).date,kind,head:$('chHead').value,source:$('chSource').value,...(kind==='head'?{fromHead:$('chFrom').value}:{}),...(kind==='source'?{fromSource:$('chFromSource').value}:{}),amount:toPaisa($('chAmount').value),note:$('chNote').value.trim()};
 book.budget=applyBudgetChange(book,c);book.heads.changes=[...(book.heads.changes??[]),c];$('chAmount').value='';$('chNote').value='';dirty();renderSettings();message('बजेट मिलाइयो। तलको Save थिच्नुहोस्।','ok')}catch(e){message(errText(e),'err')}};
// Amounts of the years before the portal: typed once, and not asked at all when the portal has those years.
function renderPast(){
 const y=Number(fy.slice(0,4)),label=n=>nepaliDigits(n+'/'+String((n+1)%1000).padStart(3,'0')),key=n=>n+'-'+String((n+1)%100).padStart(2,'0'),cols=[['before',label(y-2)+' को यथार्थ',y-2],['budget',label(y-1)+' को संशोधित बजेट',y-1],['actual',label(y-1)+' को यथार्थ',y-1]].filter(c=>!years.includes(key(c[2])));
 $('set-past').hidden=!cols.length;$('pastNote').textContent='पोर्टल सुरु गर्नुअघिका वर्षको रकम एकपटक राख्नुहोस्। फा. १ र फा. २७ मा आफैं आउँछ।';
 $('pastHead').innerHTML='<tr><th>शीर्षक</th>'+cols.map(c=>'<th>'+esc(c[1])+' (रु.)</th>').join('')+'</tr>';
 $('pastRows').innerHTML=['income','expense'].map(k=>'<tr><td class="sec wide" colspan="'+(cols.length+1)+'">'+(k==='income'?'आम्दानी':'खर्च')+'</td></tr>'+book.heads[k].map((h,i)=>'<tr><td class="wide">'+esc(headLabel(h))+'</td>'+cols.map(c=>'<td data-l="'+esc(c[1])+'"><input inputmode="decimal" data-past="'+k+'.'+i+'.'+c[0]+'" aria-label="'+esc(h.name+' '+c[1])+'" value="'+rs(h.past?.[c[0]])+'"></td>').join('')+'</tr>').join('')).join('');
}
const dirty=()=>{settingsDirty=true;$('settingsState').textContent='● Save बाँकी';$('settingsState').className='err'};
const amt=v=>{try{return toPaisa(v)}catch{message('रकम मिलेन: '+v,'err');return 0}};
root.querySelector('[data-panel=settings]').addEventListener('change',e=>{
 const el=e.target,d=el.dataset;if(!book)return;
 if(d.s){const [a,b]=d.s.split('.');book[a][b]=el.value.trim()}
 else if(d.money){const [a,b]=d.money.split('.');book[a][b]=amt(el.value)}
 else if(d.bank){const [i,k]=d.bank.split('.');book.banks[i][k]=el.value.trim()}
 else if(d.bankdep){if(el.checked)book.banks[+d.bankdep].deposit=true;else delete book.banks[+d.bankdep].deposit}
 else if(d.past){const [k,i,f]=d.past.split('.'),h=book.heads[k][i];h.past={...h.past,[f]:amt(el.value)}}
 else if(d.bankopen)book.opening.banks[d.bankopen]=amt(el.value);
 else if(d.open){const [k,i,f]=d.open.split('.');book.opening[k][i][f]=f==='amount'?amt(el.value):el.value.trim()}
 else if(d.head){const [k,i,f]=d.head.split('.');book.heads[k][i][f]=el.value.trim()}
 else if(d.amt){const [k,h,s]=d.amt.split('.'),map=k==='income'?book.incomeEstimate:book.budget;map[h]={...(map[h]||{}),[s]:amt(el.value)}}
 else if(d.close){const m=+d.close;book.closedMonths=el.checked?[...new Set([...book.closedMonths,m])]:book.closedMonths.filter(x=>x!==m)}
 else return;dirty();
});
root.querySelector('[data-panel=settings]').addEventListener('click',e=>{
 const d=e.target.dataset;if(!book)return;
 if(d.delbank!=null){const b=book.banks.splice(+d.delbank,1)[0];delete book.opening.banks[b.id]}
 else if(d.delchange!=null){const c=book.heads.changes[+d.delchange];try{book.budget=applyBudgetChange(book,c,-1)}catch(err){message(errText(err),'err');return}book.heads.changes.splice(+d.delchange,1)}
 else if(d.delopen){const [k,i]=d.delopen.split('.');book.opening[k].splice(+i,1)}
 else if(d.delhead){const [k,i]=d.delhead.split('.');book.heads[k].splice(+i,1)}
 else return;dirty();renderSettings();
});
const newId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,5);
$('addBank').onclick=()=>{const id=newId('b');book.banks.push({id,name:'',branch:'',accountNo:''});book.opening.banks[id]=0;dirty();renderSettings()};
$('addOpenAdv').onclick=()=>{book.opening.advances.push({party:'',amount:0,note:''});dirty();renderSettings()};
$('addOpenDep').onclick=()=>{book.opening.deposits.push({party:'',amount:0,note:''});dirty();renderSettings()};
$('addOfficial').onclick=()=>{const add=missingOfficialHeads(book.heads),n=add.income.length+add.expense.length;if(!n){message('सबै सरकारी शीर्षक पहिले नै छन्।','ok');return}book.heads.income.push(...add.income);book.heads.expense.push(...add.expense);dirty();renderSettings();message(n+' शीर्षक थपियो। तलको Save थिच्नुहोस्।','ok')};
$('addInc').onclick=()=>{book.heads.income.push({id:newId('i'),code:'',name:'नयाँ आम्दानी शीर्षक'});dirty();renderSettings()};
$('addExp').onclick=()=>{book.heads.expense.push({id:newId('e'),code:'',name:'नयाँ खर्च शीर्षक',kind:'recurrent'});dirty();renderSettings()};
$('budgetFull').onchange=()=>renderSettings();
$('saveSettings').onclick=async()=>{
 if(busy)return;
 const bad=[...book.opening.advances,...book.opening.deposits].filter(a=>!a.party.trim()&&a.amount);if(bad.length){message('शुरु पेश्की/धरौटीमा नाम लेख्नुहोस्।','err');return}
 lock(true);try{const r=await saveAccountSettings({...ctx(),book,expectedVersion:version});version=r.version;book=r.book;exists=true;settingsDirty=false;
  if(!years.includes(fy)){years=[...years,fy];const o=$('yearSelect').selectedOptions[0];if(o)o.text=fyLabel(fy)}
  renderAll();message('Save भयो।','ok')}catch(e){message('Save भएन: '+errText(e),'err')}finally{lock(false)}
};
addEventListener('beforeunload',e=>{if(settingsDirty&&exists||docDirty){e.preventDefault();e.returnValue=''}},{signal});
$('exportBackup').onclick=()=>download(new Blob([JSON.stringify({format:'smss-v47-school-accounts-1',schoolId:actor.schoolId,fiscalYear:fy,exportedAt:new Date().toISOString(),book,vouchers,stock},null,1)],{type:'application/json'}),fileBase()+'_Backup.json');

// ---------- other forms / registers ----------
const AUTO={f1:'फा. १ — वार्षिक बजेट तर्जुमा फाराम',f2:'फा. २ — शिक्षक तलब माग फाराम'};
const infoTable=(text)=>({id:'f2',form:'फा. २',title:'शिक्षक तलब माग फाराम',headers:['सूचना'],rows:[[text]],foot:null,note:''});
function regTable(){
 const id=$('regSelect').value;
 if(id==='f1')return budgetForm(book,oldYears??{});
 if(id==='f2')return salaryForm??infoTable('Loading…');
 return registerTable(id,registers[id]?.rows??[]);
}
// Form 1 also shows the two years before the budget year, when the portal has them.
let oldYears=null;
async function ensureOldYears(){
 if(oldYears)return;const year=fy,start=Number(fy.slice(0,4)),key=n=>n+'-'+String((n+1)%100).padStart(2,'0'),mine=oldYears={};
 try{const get=async k=>years.includes(k)?loadAccountYear({db,api,schoolId:actor.schoolId,fy:k}):null;
  const [last,before]=await Promise.all([get(key(start-1)),get(key(start-2))]);if(fy!==year||oldYears!==mine||!active())return;
  if(last?.exists)mine.last=last;if(before?.exists)mine.before=before;if((mine.last||mine.before)){if(!root.querySelector('[data-panel=registers]').hidden)renderRegisters();if(panelOpen('audit'))renderAudit();if(FROM_LAST_YEAR.includes($('reportSelect').value)&&!root.querySelector('[data-panel=reports]').hidden)renderReport()}}
 catch{if(oldYears===mine)oldYears=null}
}
let salaryLoading=false;
async function ensureSalaryForm(){
 if(salaryForm||salaryLoading)return;salaryLoading=true;
 try{const r=await loadSalaryBook({db,api,schoolId:actor.schoolId,fyKey:fy});
  if(!r.exists)salaryForm=infoTable('यो आर्थिक वर्षको तलब किताब छैन। पहिले "Salary Setup" मा कर्मचारी विवरण Save गर्नुहोस्।');
  else{const c=calculateBook(r.book);salaryForm=salaryDemandForm(c,c.months,{dress:r.book.settings.festivalOption==='dress'});salaryForm.note+=' अवधि: '+MONTH_NAMES[r.book.settings.fromMonth-1]+' देखि '+MONTH_NAMES[r.book.settings.toMonth-1]+' सम्म ('+c.months+' महिना)।'}}
 catch(e){salaryForm=infoTable(errText(e))}finally{salaryLoading=false}
 renderRegisters();
}
function renderRegisters(){
 if(!$('regSelect').options.length){fillSelect($('regSelect'),[...Object.entries(AUTO),...Object.entries(REGISTER_FORMS).map(([k,f])=>[k,f.form+' — '+f.title])]);}
 const id=$('regSelect').value,auto=!!AUTO[id];
 if(id==='f2'&&!root.querySelector('[data-panel=registers]').hidden)ensureSalaryForm();
 if(id==='f1'&&!root.querySelector('[data-panel=registers]').hidden)ensureOldYears();
 for(const b of ['regAdd','regSave'])$(b).hidden=auto;
 if(!auto&&!root.querySelector('[data-panel=registers]').hidden)void ensureStaff();
 $('regBring').hidden=!BRING[id];$('regBring').textContent=BRING[id]??'';$('regClassWrap').hidden=id!=='f8';if(!$('regClass').options.length)fillSelect($('regClass'),SCHOOL_CLASSES.map(c=>[c,c]));
 $('regState').textContent=regDirty?'● Save बाँकी':'';$('regState').className='err';
 $('regHelp').textContent=REGISTER_HELP[id]??'';$('regTitle').textContent=AUTO[id]??REGISTER_FORMS[id].form+' — '+REGISTER_FORMS[id].title;topicOpen=topicOf('reg:'+id)??topicOpen;
 if(auto){const t=regTable();$('regNote').textContent=(t.note||'')+' (यो फाराम आफैं बन्छ।)';$('regHost').innerHTML=tableHtml(t);return}
 const f=REGISTER_FORMS[id],rows=computedRows(id,regRows(id)),cols=f.cols.filter(c=>c.type!=='blank');
 $('regNote').textContent=f.note||'हरेक पङ्क्ति भरेर Save गर्नुहोस्। रकम रुपैयाँमा, मिति वि.सं. मा (जस्तै २०८३-०४-१५)।';
 const inp=(r,i,c)=>{if(c.type==='calc')return '<td class="n">'+(r[c.key]!=null?rupees(r[c.key]):'')+'</td>';const v=r[c.key];if(c.pick&&book.banks.length>1){const list=book.banks.map(b=>pickValue(c,b));return '<td><select data-reg="'+i+'.'+c.key+'" aria-label="'+esc(c.label)+'"><option value="">— छान्नुहोस् —</option>'+(v&&!list.includes(v)?'<option selected>'+esc(v)+'</option>':'')+book.banks.map((b,k)=>'<option value="'+esc(list[k])+'" data-account="'+esc(b.accountNo)+'"'+(list[k]===v&&(c.pick!=='bank'||!r.account||r.account===b.accountNo)?' selected':'')+'>'+esc(bankLabel(b))+'</option>').join('')+'</select></td>'}const val=c.type==='money'?(typeof v==='number'&&v?(v/100).toFixed(2):''):c.type==='date'?nepaliDigits(v??''):(v??'');return '<td><input'+(lists[c.key]?.length?' list="rl_'+c.key+'"':'')+' data-reg="'+i+'.'+c.key+'" value="'+esc(val)+'" style="width:'+(c.type==='text'?'140':'90')+'px"></td>'};
 const lists=choices(id,regSources());$('regLists').innerHTML=Object.entries(lists).filter(([,l])=>l.length).map(([k,l])=>'<datalist id="rl_'+k+'">'+l.slice(0,400).map(v=>'<option value="'+esc(v)+'">').join('')+'</datalist>').join('');
 $('regHost').innerHTML='<table><thead>'+headHtml(['क्र.सं.',...cols.map(c=>c.label)],'<th></th>')+'</thead><tbody>'+rows.map((r,i)=>'<tr><td>'+(i+1)+'</td>'+cols.map(c=>inp(r,i,c)).join('')+'<td>'+(f.perRowPrint?'<button class="light" data-regprint="'+i+'">प्रिन्ट</button>':'')+(f.doc?.cols.length?'<button class="light" data-regmore="'+i+'">+ थप लाइन</button>':'')+'<button class="danger" data-regdel="'+i+'">×</button></td></tr>').join('')+'</tbody></table>'+(rows.length?'':'<p class="hint">अहिलेसम्म पङ्क्ति छैन। "+ नयाँ पङ्क्ति" थिच्नुहोस्।</p>');
}
const branchLabel=b=>[b?.name,b?.branch].filter(Boolean).join(', '),pickValue=(c,b)=>c.pick==='bank'?branchLabel(b):bankLabel(b);
const isoToday=()=>bsToday().replaceAll('/','-');
const regSources=()=>({registers,staff:staffList(),stock,book,parties:[...new Set(vouchers.map(v=>v.party).filter(Boolean))]});
$('regBring').onclick=async()=>{const id=$('regSelect').value,rows=regRows(id);if(busy)return;lock(true);
 try{let next;
  if(id==='f24')next=bringCash(rows,book,vouchers);else if(id==='f38')next=bringBudget(rows,book);
  else{const c=$('regClass').value,s=await api.getDocsFromServer(api.query(api.collection(db,'schools',actor.schoolId,'students'),api.where('class','==',c),api.limit(500))),all=s.docs.map(x=>({...x.data(),id:x.id}));
   if(all.some(x=>x.schoolId!==actor.schoolId))throw Error('अर्को विद्यालयको अभिलेख भेटियो।');
   next=bringPupils(rows,c,withClassRolls(all).filter(x=>x.active!==false).sort(byClassList).map(x=>({id:x.id,roll:x.rollNo,name:x.studentNameNepali||x.name})),vouchers)}
  if(!next.length)message(id==='f38'?'सेटिङमा बजेट राखिएको छैन।':'ल्याउने विवरण भेटिएन।','err');
  else{registers[id].rows=next;regDirty=true;renderRegisters();message('विवरण आयो। हेरेर Save थिच्नुहोस्।','ok')}
 }catch(e){message(errText(e),'err')}finally{lock(false)}};
const regRows=id=>(registers[id]??={version:0,rows:[]}).rows;
$('regSelect').onchange=()=>{if(regDirty&&!confirm('Save नगरिएका परिवर्तन हराउँछन्। जारी राख्ने?'))return;regDirty=false;renderRegisters()};
$('regAdd').onclick=()=>{const id=$('regSelect').value;regRows(id).push(newRow(id,regRows(id),{today:isoToday(),book}));regDirty=true;renderRegisters()};
$('regHost').addEventListener('change',e=>{const k=e.target.dataset.reg;if(!k)return;const [i,key]=k.split('.'),id=$('regSelect').value,c=REGISTER_FORMS[id].cols.find(x=>x.key===key);
 let v=e.target.value;try{if(c.type==='money')v=toPaisa(v||'0');else if(c.type==='number'){if(v.trim()!==''&&!/^\d+(\.\d{1,3})?$/.test(ascii(v).trim()))throw new RangeError(c.label+': संख्या मिलेन');v=v.trim()===''?0:Number(ascii(v))}}catch(err){message(err.message,'err');return}
 regRows(id)[i][key]=v;if(c.pick==='bank'&&e.target.tagName==='SELECT')regRows(id)[i].account=e.target.selectedOptions[0]?.dataset.account??'';fillRow(id,regRows(id)[i],key,{...regSources(),rows:regRows(id)});regDirty=true;renderRegisters()});
$('regHost').addEventListener('click',e=>{const d=e.target.dataset,id=$('regSelect').value;
 if(d.regmore!=null){const list=regRows(id),r=list[+d.regmore],by=REGISTER_FORMS[id].doc.by,last=list.findLastIndex(x=>x===r||r[by]&&x[by]===r[by]);list.splice(last+1,0,sameSheet(id,r));regDirty=true;renderRegisters()}
 if(d.regdel!=null){if(!confirm('यो पङ्क्ति हटाउने?'))return;regRows(id).splice(+d.regdel,1);regDirty=true;renderRegisters()}
 if(d.regprint!=null){const f=REGISTER_FORMS[id],r=computedRows(id,regRows(id))[+d.regprint];
  if(f.doc){const {head,table,subject,text,after,words}=registerSheet(id,regRows(id),+d.regprint,{fy:fyLabel(fy),bank:book.banks.length>1?{}:{...book.banks[0],name:branchLabel(book.banks[0])}});printSheet(f,{head,table,subject,text,after,words});return}
  printDoc(f.title,schoolHead(f.form+' — '+f.title)+rowSheet(f,c=>c.type==='money'||c.type==='calc'?'रु. '+rupees(r[c.key]||0):c.type==='date'?nepaliDigits(r[c.key]??''):(r[c.key]??''))+signs(f.sign??['तयार गर्ने','स्वीकृत गर्ने']))}
});
function printBlank(id,excel=false){const f=BLANK_FORMS[id];if(!f)return;const rows=Array.from({length:18},(_,i)=>[nepaliDigits(i+1),...Array(f.headers.length-1).fill('')]);
 if(excel)return download(excelWorkbook(f.headers,rows,{sheetName:id}),fileBase()+'_'+id+'.xlsx');
 printDoc(f.title,'<style>.blank td{height:22px}</style>'+schoolHead(f.title)+'<div class="blank">'+tableHtml({headers:f.headers,rows})+'</div>'+signs(),true)}
$('regSave').onclick=async()=>{const id=$('regSelect').value;if(AUTO[id])return;lock(true);
 try{const r=await saveRegister({...ctx(),form:id,rows:regRows(id),expectedVersion:registers[id]?.version??0});registers[id]={version:r.version,rows:r.rows};regDirty=false;renderRegisters();message(REGISTER_FORMS[id].form+' Save भयो।','ok')}
 catch(e){message('Save भएन: '+errText(e),'err')}finally{lock(false)}};
$('regPrint').onclick=()=>{const t=regTable();printDoc(t.title,schoolHead(t.form+' — '+t.title)+tableHtml(t)+signs(REGISTER_FORMS[t.id]?.sign??t.sign),t.headers.length>8)};
$('regExcel').onclick=()=>{const t=regTable();download(excelWorkbook(t.headers,[...t.rows,...(t.foot?[t.foot]:[])].map(r=>r.map(cellValue)),{sheetName:t.id}),fileBase()+'_'+t.id+'.xlsx')};

// ---------- stock (जिन्सी) ----------
const mf=$('moveForm'),MF=n=>mf.elements[n];
const EASY_MOVE={in:'सामान आयो (दाखिला)',out:'सामान दियो / खर्च भयो (निकासा)',transfer:'अर्को ठाउँ वा व्यक्तिलाई सारियो (हस्तान्तरण)',writeoff:'बिग्रियो / लिलाम भयो (मिन्हा)'};
function renderStock(){
 if(!MF('type').options.length)fillSelect(MF('type'),Object.entries(EASY_MOVE));
 fillSelect(MF('itemId'),[['','— सामान छान्नुहोस् —'],...stock.items.map(i=>[i.id,i.name+(i.code?' ('+i.code+')':'')+' — '+i.unit])],MF('itemId').value);
 const isIn=MF('type').value==='in';for(const el of mf.querySelectorAll('[data-in]'))el.hidden=!isIn;
 $('movePartyLabel').textContent=isIn?'कसबाट आयो?':'कसलाई दियो?';
 const it=stock.items.find(i=>i.id===MF('itemId').value);$('moveInfo').textContent=it?'अहिले बाँकी: '+qtyText(safeQty(it.id))+' '+it.unit:'';
 $('itemRows').innerHTML=stock.items.map((i,k)=>'<tr><td><input style="width:70px" data-item="'+k+'.code" value="'+esc(i.code)+'"></td><td><input style="width:180px" data-item="'+k+'.name" value="'+esc(i.name)+'"></td><td><input style="width:70px" data-item="'+k+'.unit" value="'+esc(i.unit)+'"></td><td><select data-item="'+k+'.kind">'+Object.entries(STOCK_KINDS).map(([v,l])=>'<option value="'+v+'"'+(i.kind===v?' selected':'')+'>'+l+'</option>').join('')+'</select></td><td><input style="width:100px" data-item="'+k+'.location" value="'+esc(i.location)+'"></td><td><input style="width:70px" data-item="'+k+'.openingQty" value="'+qtyText(i.openingQty)+'"></td><td><input style="width:80px" data-item="'+k+'.openingRate" value="'+(i.openingRate/100).toFixed(2)+'"></td><td>'+qtyText(safeQty(i.id))+'</td><td><input style="width:70px" data-count="'+esc(i.id)+'" value="'+(stock.inspection[i.id]==null?'':qtyText(stock.inspection[i.id]))+'"></td><td>'+(stock.moves.some(m=>m.itemId===i.id)?'':'<button class="danger" data-delitem="'+k+'">×</button>')+'</td></tr>').join('')||'<tr><td colspan="10" class="hint">सामान छैन। "+ नयाँ सामान" थिच्नुहोस्।</td></tr>';
 $('itemMore').innerHTML='<thead><tr><th>सामान</th><th>सम्पत्तिको प्रकार (फा. २८)</th>'+ITEM_DETAILS.map(([,l])=>'<th>'+esc(l)+'</th>').join('')+'</tr></thead><tbody>'+stock.items.map((i,k)=>'<tr><td>'+esc(i.name)+'</td><td>'+(i.kind==='nonconsumable'?'<select aria-label="'+esc(i.name+' सम्पत्तिको प्रकार')+'" data-item="'+k+'.asset">'+Object.entries(ASSET_KINDS).map(([v,l])=>'<option value="'+v+'"'+(assetKind(i)===v?' selected':'')+'>'+l+'</option>').join('')+'</select>':'')+'</td>'+ITEM_DETAILS.map(([f,l])=>'<td><input style="width:110px" aria-label="'+esc(i.name+' '+l)+'" data-item="'+k+'.'+f+'" value="'+esc(i[f]??'')+'"></td>').join('')+'</tr>').join('')+'</tbody>';
 $('itemChecks').innerHTML='<thead><tr><th>सामान</th><th>भेटिएको</th>'+CHECKS.map(([,l])=>'<th>'+esc(l)+'</th>').join('')+'</tr></thead><tbody>'+(stock.items.map((i,k)=>stock.inspection[i.id]==null?'':'<tr><td>'+esc(i.name)+'</td><td>'+qtyText(stock.inspection[i.id])+'</td>'+CHECKS.map(([f,l])=>'<td><input style="width:80px" inputmode="decimal" aria-label="'+esc(i.name+' '+l)+'" data-check="'+k+'.'+f+'" value="'+(i.check?.[f]?qtyText(i.check[f]):'')+'"></td>').join('')+'</tr>').join('')||'<tr><td colspan="'+(CHECKS.length+2)+'" class="hint">निरीक्षणमा गनेको सामान छैन।</td></tr>')+'</tbody>';
 $('itemState').textContent=itemsDirty?'● Save बाँकी':'';$('itemState').className='err';
 $('moveRows').innerHTML=[...stock.moves].sort((a,b)=>b.no-a.no).map(m=>{const i=stock.items.find(x=>x.id===m.itemId),c=m.status==='cancelled';return '<tr class="'+(c?'cancel':'')+'"><td>'+m.no+'</td><td>'+esc(nepaliDigits(m.date))+'</td><td>'+esc(EASY_MOVE[m.type]??m.type)+'</td><td>'+esc(i?.name)+'</td><td>'+qtyText(m.qty)+' '+esc(i?.unit)+'</td><td class="n">'+(m.type==='in'?rupees(m.rate):'')+'</td><td>'+esc(m.party)+'</td><td>'+esc([m.demandNo&&'माग '+m.demandNo,m.orderNo&&'आदेश '+m.orderNo,m.voucherNo&&'भौचर '+m.voucherNo,m.note].filter(Boolean).join(', '))+(c?'<br><span class="err">रद्द: '+esc(m.cancelReason)+'</span>':'')+'</td><td>'+(c?'':'<button class="danger" data-mcancel="'+esc(m.id)+'">रद्द</button>')+'</td></tr>'}).join('')||'<tr><td colspan="9" class="hint">कारोबार छैन।</td></tr>';
}
function safeQty(id){try{return itemLedger(stock,id).qty}catch{return 0}}
mf.addEventListener('change',e=>{if(['type','itemId'].includes(e.target.name))renderStock()});
$('addItem').onclick=()=>{stock.items.push(cleanItem({name:'नयाँ सामान'}));itemsDirty=true;renderStock()};
root.querySelector('[data-panel=stock]').addEventListener('change',e=>{
 const d=e.target.dataset;
 if(d.item){const [k,f]=d.item.split('.');try{stock.items[k][f]=f==='openingQty'?toQty(e.target.value||'0'):f==='openingRate'?toPaisa(e.target.value||'0'):e.target.value.trim();itemsDirty=true}catch(err){message(err.message,'err')}renderStock()}
 if(d.check){const [k,f]=d.check.split('.'),i=stock.items[k];try{const v=e.target.value.trim(),n=v===''?0:toQty(v);if(n>stock.inspection[i.id])throw new RangeError('भेटिएको संख्याभन्दा बढी भयो');i.check={...i.check,[f]:n};itemsDirty=true}catch(err){message(err.message,'err')}renderStock()}
 if(d.count!=null){try{const v=e.target.value.trim();if(v==='')delete stock.inspection[d.count];else stock.inspection[d.count]=toQty(v);itemsDirty=true}catch(err){message(err.message,'err')}renderStock()}
});
root.querySelector('[data-panel=stock]').addEventListener('click',async e=>{
 const d=e.target.dataset;
 if(d.delitem!=null){stock.items.splice(+d.delitem,1);itemsDirty=true;renderStock()}
 if(d.mcancel){const reason=prompt('रद्द गर्नुको कारण:');if(!reason)return;lock(true);try{const r=await cancelStockMove({...ctx(),expectedVersion:stockVersion,moveId:d.mcancel,reason});stock=r.stock;stockVersion=r.version;renderStock();message('सामानको विवरण रद्द भयो।','ok')}catch(err){message(errText(err),'err')}finally{lock(false)}}
});
$('saveItems').onclick=async()=>{lock(true);try{const items=stock.items,insp=stock.inspection;const r=await updateStock({...ctx(),expectedVersion:stockVersion,change:s=>({...s,items,inspection:insp})});stock=r.stock;stockVersion=r.version;itemsDirty=false;renderStock();message('सामान सूची Save भयो।','ok')}catch(e){message('Save भएन: '+errText(e),'err')}finally{lock(false)}};
mf.onsubmit=async e=>{e.preventDefault();if(busy)return;
 if(itemsDirty){message('पहिले "सामान सूची Save" गर्नुहोस्।','err');return}
 const input=Object.fromEntries(['type','itemId','date','qty','rate','vat','other','party','demandNo','orderNo','voucherNo','note'].map(n=>[n,MF(n).value]));
 lock(true);try{const r=await addStockMove({...ctx(),expectedVersion:stockVersion,input});stock=r.stock;stockVersion=r.version;for(const n of ['qty','rate','vat','other','party','demandNo','orderNo','voucherNo','note'])MF(n).value='';renderStock();message('सामानको विवरण Save भयो।','ok')}catch(err){message('Save भएन: '+errText(err),'err')}finally{lock(false)}};

if(connection||location.pathname.endsWith('/accounts.html'))queueMicrotask(()=>{if(active())$('connect').click()});
return {openHash(){if(!actor)return false;applyHash();return true},
 mayLeave:()=>!(settingsDirty&&exists||itemsDirty&&!itemsCarried||regDirty)||!actor||confirm('Save नगरिएका परिवर्तन हराउँछन्। यो पेज छोड्ने?'),
 dispose(){resetWork();ending.abort();unsubscribe?.()}};
}
if(location.pathname.endsWith('/accounts.html'))mountAccounts();
