import {todayAssessmentDate2083,validAssessmentDate2083} from '../assessment-date-2083.mjs';
// Local-only document workspace: reads approved month afresh before every export.
// No bank transmission, real payment or certificate generation.
import {payrollCashBookDraft,payrollCashBookSheet} from './nepal-payroll-cashbook-draft.mjs';
import {payrollJournalSheet} from './nepal-payroll-journal-report.mjs';
import {annualPayrollSheet} from './nepal-payroll-annual-summary.mjs';
import {salaryDemandDraft} from './nepal-salary-demand-draft.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
import {salarySheet,monthlyFundSheet,individualFundSheet,bankDepositSheet,bankLetterDraft,bankLetterDocx,payslip,selectedPayrollBatch,selectedPayrollSalarySheet,selectedPayrollBankSheet,selectedPayrollBankLetter,selectedPayrollBankLetterDocx} from './nepal-payroll-monthly-documents.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {citizenPensionContributionReview} from './nepal-payroll-cit-pension-review.mjs';
import {savingsGrowthFatwariReview} from './nepal-payroll-savings-growth-fatwari-review.mjs';
import {teacherInsuranceFatwariReview} from './nepal-payroll-teacher-insurance-fatwari-review.mjs';
import {ssfCollectionReview} from './nepal-payroll-ssf-collection-review.mjs';
import {epfFatwariReview,epfFatwariReviewWorkbook} from './nepal-payroll-epf-fatwari-review.mjs';
import {irdHistoricalLayoutReview,irdHistoricalLayoutWorkbook} from './nepal-payroll-ird-historical-layout-review.mjs';
import {legacyExcelReviewWorkbook} from './nepal-legacy-excel-review.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
import {fundExportReadiness,renderFundTemplateDirectory} from './fund-export-readiness-display.mjs';
const el=id=>document.getElementById(id),val=id=>el(id).value;
const node=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
const fmt=x=>x.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'].map((name,i)=>({id:(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'),name}));
export function mountPayrollDocuments({request,getContext,isBusy,lock}){
 const root=el('payrollDocuments');root.innerHTML=`<summary>Salary Reports — तलबी भरपाई तथा बैंक पत्र</summary><p>पूर्ण महिनाका स्वीकृत अभिलेख मात्र। परीक्षण मस्यौदा — भुक्तानी होइन।</p>
 <h3>कागजात छान्नुहोस्</h3><div id="pdQuickReports"><p>तलब र बैंक</p><div class="actions"><button type="button" data-pd-kind="salary">तलबी भरपाई</button><button type="button" data-pd-kind="slip">तलब पर्चा</button><button type="button" data-pd-kind="bank">बैंक खातागत सूची</button><button type="button" data-pd-kind="letter">बैंक पत्र</button><button type="button" data-pd-kind="demand">तलब माग</button><button type="button" data-pd-kind="annual">वार्षिक विवरण</button></div><p>कोष तथा कर</p><div class="actions"><button type="button" data-pd-kind="funds">सबै कोष</button><button type="button" data-pd-kind="epfFatwari">सञ्चयकोष</button><button type="button" data-pd-kind="insuranceFatwari">शिक्षक बीमा</button><button type="button" data-pd-kind="savingsFatwari">बचत वृद्धि</button><button type="button" data-pd-kind="citPensionReview">नागरिक पेन्सन</button><button type="button" data-pd-kind="ssfCollection">सामाजिक सुरक्षा कोष</button><button type="button" data-pd-kind="irdReview">सामाजिक सुरक्षा कर / e-TDS</button><button type="button" data-pd-kind="fundIndividual">अन्य कोष / Excel</button></div><p>लेखा विवरण</p><div class="actions"><button type="button" data-pd-kind="cashbook">बैंक नगदी किताब</button><button type="button" data-pd-kind="journal">गोश्वारा भौचर</button><button type="button" data-pd-kind="ledgerProjection">तलबसहित लेखा रिपोर्ट</button></div></div>
 <div class="fields"><label>महिना<select id="pdMonth"></select></label><label>कागजात<select id="pdKind"><option value="salary">तलबी भरपाई</option><option value="cashbook">तलब बैंक नगदी किताब (मस्यौदा)</option><option value="journal">तलब गोश्वारा भौचर (मस्यौदा)</option><option value="demand">शिक्षक तलब माग फाराम</option><option value="annual">वार्षिक तलब विवरण (छानिएको महिनासम्म)</option><option value="slip">व्यक्तिगत तलब पर्चा</option><option value="funds">कोष कट्टी विवरण</option><option value="fundIndividual">छुट्टाछुट्टै कोष Excel / Online Entry</option><option value="epfFatwari">सञ्चयकोष Fatwari (.xls) रुजु</option><option value="ssfCollection">सामाजिक सुरक्षा कोष Collection रुजु</option><option value="insuranceFatwari">शिक्षक बीमा फाँटवारी रुजु</option><option value="savingsFatwari">बचत वृद्धि फाँटवारी रुजु</option><option value="citPensionReview">नागरिक पेन्सन योगदान रुजु</option><option value="irdReview">IRD e-TDS कारोबार रुजु</option><option value="ledgerProjection">तलबसहित लेखा रिपोर्ट (परीक्षण)</option><option value="bank">बैंक खातागत सूची</option><option value="letter">बैंक पत्र</option></select></label>
 <section id="pdBatchChoice" hidden><label><input type="checkbox" id="pdBatch"> एक वा धेरै महिना / छानिएका कर्मचारी</label><div id="pdBatchFields" hidden><label>महिना<select id="pdBatchMonths" multiple size="6"></select></label><p id="pdBatchMonthsLabel"></p><button type="button" id="pdBatchAll">All — सबै</button><button type="button" id="pdBatchNone">Clear</button><div id="pdBatchStaff"></div><p>पहिले महिना छानेर कागजात खोल्नुहोस्। कर्मचारी सूची आएपछि छानेर पुनः खोल्नुहोस्।</p></div></section><p id="pdBatchSummary" hidden></p><label id="pdFundField" hidden>कोष / कर<select id="pdFund"></select></label><label id="pdAnnualField" hidden>वार्षिक स्वीकृत रकम रु.<input id="pdAnnual" inputmode="decimal"></label><label id="pdReleasedField" hidden>हालसम्म निकासा रु.<input id="pdReleased" inputmode="decimal" value="0"></label><label id="pdBudgetRefField" hidden>बजेट / निकासा प्रमाण<input id="pdBudgetRef" maxlength="200"></label><label id="pdStaffField" hidden>शिक्षक/कर्मचारी<select id="pdStaff"></select></label><label id="pdDateField" hidden>पत्र मिति (वि.सं.)<input id="pdDate" placeholder="2083-04-30"></label><label id="pdDispatchField" hidden>चलानी नम्बर<input id="pdDispatch" maxlength="100"></label></div>
 <section id="pdExportReadiness" hidden aria-label="Export readiness — निर्यात तयारी"><h3 id="pdReadinessTitle"></h3><p id="pdReadinessFile"></p><p id="pdReadinessEvidence"></p><p><strong>प्रत्यक्ष Import / भुक्तानी अनुमति छैन।</strong></p><h4>रुजु गर्न आवश्यक प्रमाण</h4><ul id="pdReadinessRequirements"></ul><div id="pdFundTemplate" hidden></div></section>
 <div class="actions"><button type="button" id="pdLoad">कागजात खोल्नुहोस्</button><button type="button" id="pdPrint" disabled>Print / PDF</button><button type="button" id="pdExcel" disabled>Excel Export</button><button type="button" id="pdWord" hidden disabled>Word (.docx) — मस्यौदा</button><button type="button" id="pdEpf" hidden disabled>Fatwari .xls — Review Draft</button><button type="button" id="pdLegacy" hidden disabled>Excel 97–2003 (.xls) — Review Draft</button><button type="button" id="pdHistorical" hidden disabled>IRD 7 Column .xls — REVIEW ONLY</button></div>
 <div id="citInput" hidden><p>स्वैच्छिक योगदानको रुजु मात्र। सरकारी निवृत्तभरण अलग हो। प्रत्यक्ष Import वा भुक्तानी होइन।</p><div class="actions"><button type="button" id="citReload">कर्मचारी सूची पुनः खोल्नुहोस्</button></div><div class="fields"><label>चरण<select id="citStage"><option value="entry">प्रविष्टि तयारी</option><option value="deposit">दाखिला रुजु</option></select></label></div><div id="citRows"></div><div id="citDeposit" hidden class="fields"><label>दाखिला मिति (BS)<input id="citDate" maxlength="10" placeholder="2083-05-01"></label><label>प्रमाणित रकम रु.<input id="citAmount" inputmode="decimal" maxlength="15"></label><label>दाखिला प्रमाण<input id="citReference" maxlength="200" autocomplete="off"></label></div></div><div id="kbbInput" hidden><p>मञ्जुरी र कोष प्रविष्टि प्रमाण रुजु। परीक्षण मात्र; वास्तविक प्रविष्टि वा भुक्तानी होइन।</p><div class="actions"><button type="button" id="kbbReload">कर्मचारी सूची पुनः खोल्नुहोस्</button></div><div class="fields"><label>कार्यालय कोड<input id="kbbOffice" maxlength="80" autocomplete="off"></label><label>चरण<select id="kbbStage"><option value="entry">Online Entry तयारी</option><option value="deposit">Deposit रुजु</option></select></label></div><div id="kbbRows"></div><div id="kbbDeposit" hidden class="fields"><label>ई-सर्भिस प्रविष्टि नम्बर<input id="kbbEntry" maxlength="80" autocomplete="off"></label><label>दाखिला मिति (BS)<input id="kbbDate" maxlength="10" placeholder="2083-05-01"></label><label>भौचर प्रमाण<input id="kbbVoucher" maxlength="200" autocomplete="off"></label><label>दाखिला रकम रु.<input id="kbbAmount" inputmode="decimal" maxlength="15"></label><label>माध्यम<select id="kbbMethod"><option value="">छान्नुहोस्</option><option>CGAS</option><option>SUTRA</option><option>Corporate Pay</option><option>Connect IPS</option><option>NCHL</option><option>Other verified</option></select></label></div></div><div id="insInput" hidden><p>अनुसूची २ का आधारमा परीक्षण मस्यौदा। प्रमाणित विवरण मात्र भर्नुहोस्। प्रत्यक्ष Import वा भुक्तानी होइन।</p><div class="actions"><button type="button" id="insReload">कर्मचारी सूची पुनः खोल्नुहोस्</button></div><div class="fields"><label>कार्यालय कोड<input id="insOfficeCode" maxlength="40" autocomplete="off"></label><label>फोन<input id="insPhone" maxlength="40" autocomplete="off"></label><label>फाँटवारी मिति (BS)<input id="insFormDate" maxlength="10" placeholder="2083-05-02"></label><label>दाखिला मिति (BS)<input id="insDepositDate" maxlength="10" placeholder="2083-05-01"></label><label>बैंक<input id="insBank" maxlength="200" autocomplete="off"></label><label>प्रमाणित दाखिला रकम रु.<input id="insAmount" inputmode="decimal" maxlength="15"></label><label>भौचर प्रमाण<input id="insReference" maxlength="200" autocomplete="off"></label></div><div id="insRows"></div></div><div id="ssfInput" hidden><p>परीक्षण रुजु मात्र। पोर्टलको रकम प्रमाणबाट भर्नुहोस्। प्रत्यक्ष Import वा भुक्तानी हुँदैन।</p><div class="actions"><button type="button" id="ssfReload">कर्मचारी सूची पुनः खोल्नुहोस्</button></div><div id="ssfRows"></div><div class="fields"><label>जरिवाना रु.<input id="ssfPenalty" inputmode="decimal" maxlength="15" autocomplete="off" value="0"></label><label>बक्यौता रु.<input id="ssfArrears" inputmode="decimal" maxlength="15" autocomplete="off" value="0"></label><label>SOSYS Grand Total रु.<input id="ssfGrand" inputmode="decimal" maxlength="15" autocomplete="off"></label><label>रुजु प्रमाण सन्दर्भ<input id="ssfReference" maxlength="200" autocomplete="off"></label></div></div><div id="epfInput" hidden><p>आधिकारिक नमुनाको संरचनामा परीक्षण मस्यौदा मात्र। वास्तविक दाखिला नगर्नुहोस्। कार्यालय कोड र रकम प्रमाणबाट रुजु गर्नुहोस्।</p><div class="fields"><label>EPF Office Code<input id="epfOffice" inputmode="numeric" maxlength="7" autocomplete="off"></label><label>दाखिला मिति (वि.सं.)<input id="epfDate" maxlength="10" placeholder="2083-04-30" autocomplete="off"></label><label>प्रमाणित दाखिला रकम रु.<input id="epfAmount" inputmode="decimal" maxlength="15" autocomplete="off"></label></div></div><div id="ledgerInput" hidden><p>छानिएको अवधिका पूर्ण स्वीकृत तलब र प्रमाण मात्र। बैंक निकास लेखा मितिसम्म समावेश हुन्छ। खाता मिलान परीक्षणका लागि हो; वास्तविक Posting हुँदैन।</p><label>अवधि<select id="ledgerPeriod"><option value="month">छानिएको महिना मात्र</option><option value="through">साउनदेखि छानिएको महिनासम्म</option></select></label><label>रिपोर्ट<select id="ledgerReport"><option value="monthly">मासिक तलब खर्च</option><option value="budget">बजेट खाता</option><option value="bank">बैंक मौज्दात</option><option value="trial">सन्तुलन परीक्षण</option><option value="accountMonthly">मासिक खातागत विवरण</option></select></label><div id="ledgerMapping" class="fields"></div><div class="actions"><button id="ledgerReload" type="button">खाता सूची पुनः खोल्नुहोस्</button></div></div><div id="irdInput" hidden><div class="actions"><button type="button" id="irdReload">कर्मचारी सूची पुनः खोल्नुहोस्</button></div><p>परीक्षण विवरण मात्र। IRD को भुक्तानी रकम करसहितको हुन्छ, खुद बैंक जम्मा रकम होइन। भुक्तानी प्रमाणबाट रकम, मिति र TDS प्रकार रुजु गरी भर्नुहोस्।</p><div id="irdRows"></div><details id="irdHistoricalSettings"><summary>IRD सात स्तम्भको ऐतिहासिक ढाँचा — परीक्षण मात्र</summary><p>हालको Import नमुना प्रमाणित छैन। IRD मा Upload नगर्नुहोस्। TDS प्रकारको प्रमाणित सङ्ख्यात्मक कोड प्रयोग गर्नुहोस्। पुरानो ढाँचाको परीक्षणसँग प्रमाणसहितको पूर्ण रुजु फाइल सुरक्षित राख्नुहोस्।</p><div class="fields"><label>कर कट्टी गर्ने कार्यालयको PAN<input id="irdWithholder" maxlength="9" inputmode="numeric" autocomplete="off"></label><label>TDS प्रकार प्रमाण सन्दर्भ<input id="irdCodeEvidence" maxlength="200" autocomplete="off"></label></div><button type="button" id="irdHistoricalPreview" disabled>सात स्तम्भ रुजु गर्नुहोस्</button><p id="irdHistoricalStatus" role="status"></p><div id="irdHistoricalTable" style="overflow:auto"></div></details></div><p id="pdStatus" role="status"></p><div id="pdPreview" style="overflow:auto"></div><details id="fiSettings"><summary>Fund Member Settings — कोष सदस्य नम्बर</summary><p>परीक्षण नम्बर मात्र राख्नुहोस्। स्वीकृत भएपछि मात्रै Export मा समावेश हुन्छ।</p><div class="fields"><label>कोष<select id="fiKind"></select></label><label>कर्मचारी<select id="fiStaff"></select></label><label>सदस्य नम्बर / PAN<input id="fiNumber" maxlength="40" autocomplete="off"></label><label>रुजु प्रमाण सन्दर्भ<input id="fiEvidence" maxlength="200" autocomplete="off"></label></div><div class="actions"><button type="button" id="fiList">कर्मचारी खोल्नुहोस्</button><button type="button" id="fiRead">सेटिङ खोल्नुहोस्</button><button type="button" id="fiSave" disabled>Save Draft</button><button type="button" id="fiSubmit" disabled>Submit</button><button type="button" id="fiApprove" disabled>Approve</button><button type="button" id="fiReturn" disabled>Return</button></div><p id="fiStatus" role="status"></p></details>`;
 const printRoot=node('div');printRoot.id='payrollPrintRoot';printRoot.hidden=true;document.body.append(printRoot);
 let doc=null,report=null,fiState=null,irdState=null,ledgerState=null,epfState=null,ssfState=null,ssfFingerprint=null,insState=null,insFingerprint=null,kbbState=null,kbbFingerprint=null,citState=null,citFingerprint=null,irdHistoricalFingerprint=null;
 const msg=t=>el('pdStatus').textContent=t;
 function options(id,rows,selected){const s=el(id);s.replaceChildren(...rows.map(r=>{const n=node('option',r.name);n.value=r.id;return n;}));if(selected)s.value=selected;}
 options('pdMonth',months,'2083-04');options('pdBatchMonths',months,'2083-04');options('pdFund',FUND_SCHEDULES,'epf');options('fiKind',FUND_SCHEDULES,'epf');
 function clear(){citClear();kbbClear();insClear();ssfClear();epfClear();ledgerClear();irdClear();doc=null;report=null;el('pdPreview').replaceChildren();printRoot.replaceChildren();printRoot.hidden=true;el('pdStaff').replaceChildren();msg('');buttonState();}
 function reset(){clear();el('pdBatch').checked=false;el('pdBatchStaff').replaceChildren();options('pdBatchMonths',months,'2083-04');fiClear();el('fiStaff').replaceChildren();el('fiSettings').open=false;root.hidden=true;root.open=false;el('pdMonth').value='2083-04';el('pdKind').value='salary';el('ledgerPeriod').value='month';el('pdFund').value='epf';el('pdDate').value=todayAssessmentDate2083();el('pdDispatch').value='';el('pdAnnual').value='';el('pdReleased').value='0';el('pdBudgetRef').value='';fields();}
 function show(){const c=getContext();root.hidden=!c||c.scope.fiscalYear!=='2083/84';el('fiSettings').hidden=!c||!['accountant','approver'].includes(c.session.role);fiButtons();}
 function showExportReadiness(kind){renderFundTemplateDirectory(el('pdFundTemplate'),kind,{workbook:excelWorkbook});const r=fundExportReadiness(kind),panel=el('pdExportReadiness');panel.hidden=!r;el('pdReadinessTitle').textContent=r?.title??'';el('pdReadinessFile').textContent=r?.fileType??'';el('pdReadinessEvidence').textContent=r?.evidenceStatus??'';el('pdReadinessRequirements').replaceChildren(...(r?.requirements??[]).map(t=>node('li',t)));}
 function fields(){const kind=val('pdKind');if(kind==='letter'&&!val('pdDate'))el('pdDate').value=todayAssessmentDate2083();el('pdBatchChoice').hidden=kind!=='salary';el('pdBatchFields').hidden=!el('pdBatch').checked;el('pdBatchSummary').hidden=!el('pdBatch').checked||!['salary','bank','letter'].includes(kind);if(!el('pdBatchSummary').hidden)batchSummary();el('pdMonth').closest('label').hidden=el('pdBatch').checked&&['salary','bank','letter'].includes(kind);showExportReadiness(kind);for(const b of el('pdQuickReports').querySelectorAll('[data-pd-kind]'))b.setAttribute('aria-pressed',String(b.dataset.pdKind===kind));el('citInput').hidden=kind!=='citPensionReview';el('citDeposit').hidden=val('citStage')!=='deposit';el('kbbInput').hidden=kind!=='savingsFatwari';el('kbbDeposit').hidden=val('kbbStage')!=='deposit';el('insInput').hidden=kind!=='insuranceFatwari';el('ssfInput').hidden=kind!=='ssfCollection';el('epfInput').hidden=el('pdEpf').hidden=kind!=='epfFatwari';el('ledgerInput').hidden=kind!=='ledgerProjection';el('irdInput').hidden=kind!=='irdReview';el('pdHistorical').hidden=el('pdLegacy').hidden=kind!=='irdReview';el('pdLoad').textContent=kind==='citPensionReview'?(citState?'योगदान रुजु गर्नुहोस्':'कर्मचारी सूची खोल्नुहोस्'):kind==='savingsFatwari'?(kbbState?'फाँटवारी रुजु गर्नुहोस्':'कर्मचारी सूची खोल्नुहोस्'):kind==='insuranceFatwari'?(insState?'फाँटवारी रुजु गर्नुहोस्':'कर्मचारी सूची खोल्नुहोस्'):kind==='ssfCollection'?(ssfState?'रकम रुजु गर्नुहोस्':'कर्मचारी सूची खोल्नुहोस्'):kind==='irdReview'?(irdState?'रुजु विवरण जाँच्नुहोस्':'कर्मचारी विवरण खोल्नुहोस्'):kind==='ledgerProjection'?(ledgerState?'रिपोर्ट जाँच्नुहोस्':'खाता सूची खोल्नुहोस्'):'कागजात खोल्नुहोस्';el('pdFundField').hidden=kind!=='fundIndividual';el('pdStaffField').hidden=kind!=='slip';el('pdDateField').hidden=el('pdDispatchField').hidden=kind!=='letter';for(const id of ['pdAnnualField','pdReleasedField','pdBudgetRefField'])el(id).hidden=kind!=='demand';}
 function buttonState(){fiButtons();for(const x of el('pdBatchChoice').querySelectorAll('input,select,button'))x.disabled=isBusy();for(const b of el('pdQuickReports').querySelectorAll('button'))b.disabled=isBusy();for(const id of ['irdWithholder','irdCodeEvidence'])el(id).disabled=isBusy();el('irdHistoricalPreview').disabled=isBusy()||val('pdKind')!=='irdReview'||report?.format!=='smss-ird-transaction-draft-v1';el('pdHistorical').disabled=isBusy()||val('pdKind')!=='irdReview'||!irdHistoricalFingerprint||report?.format!=='smss-ird-transaction-draft-v1';el('citReload').disabled=isBusy();for(const input of el('citInput').querySelectorAll('input,select'))input.disabled=isBusy();el('kbbReload').disabled=isBusy();for(const input of el('kbbInput').querySelectorAll('input,select'))input.disabled=isBusy();el('insReload').disabled=isBusy();for(const input of el('insInput').querySelectorAll('input,select'))input.disabled=isBusy();el('ssfReload').disabled=isBusy();for(const input of el('ssfInput').querySelectorAll('input'))input.disabled=isBusy();for(const id of ['epfOffice','epfDate','epfAmount'])el(id).disabled=isBusy();el('pdEpf').disabled=isBusy()||val('pdKind')!=='epfFatwari'||!epfState||!report;el('ledgerReload').disabled=isBusy();el('ledgerReport').disabled=isBusy();el('ledgerPeriod').disabled=isBusy();for(const s of el('ledgerMapping').querySelectorAll('select'))s.disabled=isBusy();el('irdReload').disabled=isBusy();for(const input of el('irdRows').querySelectorAll('input'))input.disabled=isBusy();el('pdWord').hidden=val('pdKind')!=='letter';el('pdWord').disabled=isBusy()||val('pdKind')!=='letter'||!report?.draftOnly||!report?.body;el('pdPrint').disabled=isBusy()||!report;el('pdExcel').disabled=isBusy()||val('pdKind')==='epfFatwari'||!report||!report.filename;el('pdLegacy').disabled=isBusy()||val('pdKind')!=='irdReview'||report?.format!=='smss-ird-transaction-draft-v1'||report.uploadReady!==false;}
 function makeTable(headers,rows,{ownerBank=false}={}){const table=node('table');table.className='payroll-doc-table';const head=node('thead'),hr=node('tr');for(const h of headers)hr.append(node('th',h));head.append(hr);table.append(head);const body=node('tbody');for(const row of rows){const tr=node('tr');if(ownerBank&&headers.length===6&&row[1]==='जम्मा'){const total=node('td','जम्मा');total.colSpan=4;tr.append(total,node('td',fmt(row[4])),node('td',String(row[5]??'')));}else for(const v of row)tr.append(node('td',typeof v==='number'?fmt(v):String(v??'')));body.append(tr);}table.append(body);return table;}
 function documentBody(d,r){
  const body=node('div');body.className='payroll-doc-body';const h=node('h2',d.schoolName);body.append(h,node('p',d.schoolAddress+' · IEMIS: '+d.schoolId),node('h3',r.title),node('p','आर्थिक वर्ष '+d.fiscalYear+' · '+d.monthName+' · अभिलेख संशोधन '+d.revision),node('p','परीक्षण मस्यौदा — आधिकारिक हस्ताक्षर, दर तथा भुक्तानी पुष्टि बाँकी।'));
  for(const line of r.metadata??[])body.append(node('p',line));
  if(r.layout==='owner-bank-letter-v1'&&r.sheet){body.append(node('p','च.नं.: '+r.dispatchNo+'                              मिति: '+r.letterDate),node('p',r.to),node('p',r.bankName),node('p',r.bankBranch),node('p',r.body),node('p','अक्षरेपी: '+r.amountWords),node('p',r.attachment),node('p',r.warning),makeTable(r.sheet.headers,r.sheet.rows,{ownerBank:true}));}
  else if(r.body){body.append(node('p','च.नं.: '+r.dispatchNo+'                              मिति: '+r.letterDate),node('p',r.to),node('p','महोदय,'),node('p',r.body),node('p','अक्षरेपी: '+(r.amountWords??'.................................................................')),node('p',r.attachment),node('p',r.warning),makeTable((r.sheet??bankDepositSheet(d)).headers,(r.sheet??bankDepositSheet(d)).rows));}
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
 const batchMonths=()=>[...el('pdBatchMonths').selectedOptions].map(o=>o.value),batchStaff=()=>[...el('pdBatchStaff').querySelectorAll('input:checked')].map(o=>o.value);
 function batchSummary(){const period=months.filter(m=>batchMonths().includes(m.id)).map(m=>m.name).join(', ');el('pdBatchMonthsLabel').textContent='छानिएका महिना: '+period;el('pdBatchSummary').textContent='तलबी भरपाईबाट: '+period+' · '+batchStaff().length+' जना';}
 async function freshBatch(c,kind){const chosen=batchMonths(),ids=batchStaff(),fingerprint=JSON.stringify([chosen,ids]);if(!chosen.length)throw Error('महिना छान्नुहोस्');const documents=[];for(const month of chosen){const d=await request('payroll/monthly/documents',{...c.scope,month});if(d.format!=='smss-monthly-payroll-documents-v1'||d.schoolId!==c.scope.schoolId||d.fiscalYear!==c.scope.fiscalYear||d.month!==month||d.role!==c.session.role||d.paymentAuthorized!==false||d.officialReport!==false||kind!==val('pdKind')||!el('pdBatch').checked||JSON.stringify([batchMonths(),batchStaff()])!==fingerprint)throw Error('scope');documents.push(d);}
 if(!el('pdBatchStaff').children.length){if(kind!=='salary')throw Error('पहिले तलबी भरपाईबाट कर्मचारी छान्नुहोस्');const people=new Map();for(const d of documents)for(const r of [...d.rows.map(r=>({staffId:r.staffId,name:r.staffName})),...d.missing])people.set(r.staffId,r.name);for(const [id,name] of people){const label=node('label'),input=node('input');input.type='checkbox';input.value=id;input.checked=true;label.append(input,node('span',name));el('pdBatchStaff').append(label);}batchSummary();doc=null;report=null;el('pdPreview').replaceChildren();msg('कर्मचारी छानेर कागजात पुनः खोल्नुहोस्।');return false;}
 const now=getContext();if(!now||now.scope.schoolId!==c.scope.schoolId||now.scope.fiscalYear!==c.scope.fiscalYear||now.session.role!==c.session.role)throw Error('scope');const b=selectedPayrollBatch({...c.scope,months:chosen,staffIds:ids,documents});doc=b;report=kind==='salary'?selectedPayrollSalarySheet(b):kind==='letter'?selectedPayrollBankLetter(b,{letterDate:val('pdDate').trim(),dispatchNo:val('pdDispatch').trim()}):selectedPayrollBankSheet(b);el('pdPreview').replaceChildren(documentBody(doc,report));msg('छानिएका '+b.months.length+' महिना · '+b.rows.length+' जना · खुद तलब रु. '+fmt(b.totals.netPaisa/100));return true;}
 async function fresh(){
  const c=getContext(),month=val('pdMonth'),kind=val('pdKind'),selected=val('pdStaff'),fund=val('pdFund');
  if(!c)throw Error('login');
  if(el('pdBatch').checked&&['salary','bank','letter'].includes(kind))return freshBatch(c,kind);
  if(kind==='citPensionReview')return freshCit(c,month);
  if(kind==='savingsFatwari')return freshKbb(c,month);
  if(kind==='insuranceFatwari')return freshInsurance(c,month);
  if(kind==='ssfCollection')return freshSsf(c,month);
  if(kind==='epfFatwari')return freshEpf(c,month);
  if(kind==='irdReview')return freshIrd(c,month);
  if(kind==='ledgerProjection')return freshLedger(c,month);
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
   const ready=s.readiness;if(!ready||ready.fundId!==fund||ready.uploadReady!==false||ready.officialImportVerified!==false||!Array.isArray(ready.blockers)||ready.identifierCount!==s.report.identifierCount)throw Error('readiness');
   doc=s;report={...s.report,metadata:[...s.report.metadata,'आवश्यक फाइल: '+ready.format,...ready.blockers]};const preview=documentBody(doc,report);
   for(const [label,url] of [['सम्बन्धित पोर्टल',ready.portal],['आधिकारिक नमुना / निर्देशिका',ready.source]])if(typeof url==='string'&&/^https:\/\/(?:[a-z0-9-]+\.)*(?:ird\.gov\.np|epf\.org\.np|ssf\.gov\.np|nlk\.org\.np)\//i.test(url)){const link=node('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';const p=node('p');p.append(link);preview.append(p);}
   el('pdPreview').replaceChildren(preview);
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
   const wordSelection=action==='word'?JSON.stringify([val('pdKind'),val('pdMonth'),val('pdDate'),val('pdDispatch'),el('pdBatch').checked,batchMonths(),batchStaff(),getContext()?.scope,getContext()?.session.role]):null;
   if(action==='word'&&(val('pdKind')!=='letter'||!report?.draftOnly||!report?.body))throw Error('letter not reviewed');
   const reviewedEpf=action==='epf'?epfState:null;
   const reviewedHistorical=action==='historical'?irdHistoricalFingerprint:null;
   const reviewedCit=['excel','print'].includes(action)&&val('pdKind')==='citPensionReview'?citFingerprint:null;
   const reviewedKbb=['excel','print'].includes(action)&&val('pdKind')==='savingsFatwari'?kbbFingerprint:null;
   const reviewedIns=['excel','print'].includes(action)&&val('pdKind')==='insuranceFatwari'?insFingerprint:null;
   const reviewedSsf=['excel','print'].includes(action)&&val('pdKind')==='ssfCollection'?ssfFingerprint:null;
   const ok=await fresh();if(!ok)return;
   if(action==='word'){
    if(wordSelection!==JSON.stringify([val('pdKind'),val('pdMonth'),val('pdDate'),val('pdDispatch'),el('pdBatch').checked,batchMonths(),batchStaff(),getContext()?.scope,getContext()?.session.role])||!report?.draftOnly||!report?.body)throw Error('stale letter');
    const {blob,filename}=(doc.format==='smss-selected-payroll-batch-v1'?selectedPayrollBankLetterDocx:bankLetterDocx)(doc,{letterDate:val('pdDate').trim(),dispatchNo:val('pdDispatch').trim()});const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=filename;document.body.append(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
   }
   if(['excel','print'].includes(action)&&val('pdKind')==='citPensionReview'&&(!reviewedCit||reviewedCit!==citFingerprint))throw Error('stale citizen pension review');
   if(['excel','print'].includes(action)&&val('pdKind')==='savingsFatwari'&&(!reviewedKbb||reviewedKbb!==kbbFingerprint))throw Error('stale KBB review');
   if(['excel','print'].includes(action)&&val('pdKind')==='insuranceFatwari'&&(!reviewedIns||reviewedIns!==insFingerprint))throw Error('stale insurance review');
   if(['excel','print'].includes(action)&&val('pdKind')==='ssfCollection'&&(!reviewedSsf||reviewedSsf!==ssfFingerprint))throw Error('stale SSF review');
   if(action==='epf'){
    if(val('pdKind')!=='epfFatwari'||!reviewedEpf||!epfState||reviewedEpf.fingerprint!==epfState.fingerprint)throw Error('stale EPF review');
    const {blob,review}=epfFatwariReviewWorkbook(epfState.input);const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=review.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }
   if(action==='excel'&&val('pdKind')!=='epfFatwari'&&report.filename){const width=report.headers.length,metadata=['परीक्षण मस्यौदा — भुक्तानी होइन',doc.schoolName,doc.schoolId,doc.fiscalYear,doc.month,doc.format==='smss-annual-payroll-summary-v1'?(doc.complete?'सम्पूर्ण वर्ष':'अपूर्ण वर्ष'):(doc.complete?'सम्पूर्ण महिना':'अपूर्ण महिना')].join(' | '),rows=[[metadata,...Array(width-1).fill('')],...(report.metadata??[]).map(m=>[m,...Array(width-1).fill('')]),report.headers,...report.rows];const blob=excelWorkbook(rows[0],rows.slice(1),{sheetName:report.sheetName});const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=report.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
   if(action==='historical-preview'||action==='historical'){
    if(val('pdKind')!=='irdReview'||report?.format!=='smss-ird-transaction-draft-v1')throw Error('historical scope');
    const input={review:report,withholderPan:val('irdWithholder').trim(),codeEvidenceReference:val('irdCodeEvidence').trim()};
    const h=irdHistoricalLayoutReview(input),fingerprint=JSON.stringify(input);
    if(action==='historical'&&(!reviewedHistorical||reviewedHistorical!==fingerprint))throw Error('stale historical review');
    if(action==='historical-preview'){
     irdHistoricalFingerprint=fingerprint;const table=node('table'),head=node('tr');for(const col of h.headers)head.append(node('th',col));table.append(head);for(const row of h.rows){const tr=node('tr');for(const value of row)tr.append(node('td',String(value)));table.append(tr);}el('irdHistoricalTable').replaceChildren(table);el('irdHistoricalStatus').textContent='सात स्तम्भ रुजु मस्यौदा · TDS रु. '+fmt(h.tdsPaisa/100)+' · हालको Import प्रमाणित छैन।';
    }else{
     const {blob,review}=irdHistoricalLayoutWorkbook(input);const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=review.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
   }
   if(action==='legacy'){
    if(val('pdKind')!=='irdReview'||report.format!=='smss-ird-transaction-draft-v1'||report.uploadReady!==false||report.officialImportVerified!==false)throw Error('draft only');
    const width=report.headers.length,metadata=['परीक्षण मस्यौदा — IRD Import फाइल होइन।',doc.schoolName+' | '+doc.schoolId+' | '+doc.fiscalYear+' | '+doc.month,...report.metadata],rows=[...metadata.slice(1).map(m=>[m,...Array(width-1).fill('')]),report.headers,...report.rows];const blob=legacyExcelReviewWorkbook([metadata[0],...Array(width-1).fill('')],rows,{sheetName:'IRD review draft'});const url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download='ird-review-draft-'+doc.month+'.xls';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   }
   if(action==='print'){printRoot.replaceChildren(documentBody(doc,report));printRoot.hidden=false;document.body.classList.add('printing-payroll-document');try{window.print();}finally{document.body.classList.remove('printing-payroll-document');printRoot.hidden=true;printRoot.replaceChildren();}}
  }catch{irdHistoricalInvalidate();citFingerprint=null;kbbFingerprint=null;insFingerprint=null;ssfFingerprint=null;epfState=null;report=null;doc=null;el('pdPreview').replaceChildren();msg('कागजात बनाउन अनुमति, महिना, पत्र मिति वा आवश्यक विवरण मिलेन।');}finally{lock(false);buttonState();}
 }



 function citClear(){citState=null;citFingerprint=null;el('citRows').replaceChildren();for(const id of ['citDate','citAmount','citReference'])el(id).value='';el('citStage').value='entry';el('citDeposit').hidden=true;}
 async function freshCit(c,month){
  if(!['accountant','approver'].includes(c.session.role))throw Error('role');
  const s=await request('payroll/fund-sheet/read',{...c.scope,month,fundId:'citPension'});
  if(s.format!=='smss-identified-fund-sheet-v1'||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.month!==month||s.role!==c.session.role||s.complete!==true||s.paymentAuthorized!==false||s.report?.fundId!=='citPension'||s.report.postingAuthorized!==false||s.report.uploadReady!==false||s.report.officialImportVerified!==false||getContext()?.scope.schoolId!==c.scope.schoolId||getContext()?.session.role!==c.session.role||val('pdKind')!=='citPensionReview'||val('pdMonth')!==month||!Array.isArray(s.report.rows)||s.report.rows.length>200||!Number.isSafeInteger(s.revision))throw Error('scope');
  if(!s.report.participantCount||s.report.missingIdentifierCount!==0){citClear();fields();doc=null;report=null;el('pdPreview').replaceChildren();msg('नागरिक पेन्सन: कर्मचारी वा प्रमाणित सदस्य नम्बर बाँकी।');return false;}
  const fingerprint=JSON.stringify([s.schoolId,s.fiscalYear,s.month,s.role,s.revision,s.report,s.schoolName,s.schoolAddress]);
  if(citState&&citState.fingerprint!==fingerprint){citClear();fields();throw Error('stale citizen pension source');}
  if(!citState){
   citState={fingerprint};el('citRows').replaceChildren();
   for(const r of s.report.rows){const a=node('article');a.dataset.memberId=r[3];const title=node('p',r[2]+' · '+r[3]+' · कट्टी रु. '+fmt(r[4])+' · संस्था योगदान रु. '+fmt(r[5]));const grid=node('div');grid.className='fields';
    const label=node('label','योगदान आवृत्ति'),select=node('select');select.dataset.field='frequency';for(const [v,t] of [['','छान्नुहोस्'],['monthly','मासिक'],['quarterly','त्रैमासिक'],['halfYearly','अर्धवार्षिक'],['yearly','वार्षिक']]){const o=node('option',t);o.value=v;select.append(o);}label.append(select);
    grid.append(label,irdField('अवधि सुरु (BS)','from',month,7),irdField('अवधि अन्त्य (BS)','to',month,7),irdField('मञ्जुरी रकम रु.','consent','',15),irdField('मञ्जुरी प्रमाण','reference','',200),irdField('संस्था योगदान स्वीकृति','employer','',200));grid.querySelector('[data-field="consent"]').inputMode='decimal';a.append(title,grid);el('citRows').append(a);}
   fields();report=null;doc=null;el('pdPreview').replaceChildren();msg('नागरिक पेन्सन योगदान अवधि र मञ्जुरी प्रमाण भर्नुहोस्।');return false;
  }
  const details=[...el('citRows').querySelectorAll('article')].map(a=>{const get=k=>a.querySelector('[data-field="'+k+'"]').value.trim();return {memberId:a.dataset.memberId,frequency:get('frequency'),fromMonth:get('from'),toMonth:get('to'),consentedPaisa:ssfMoney(get('consent')),consentReference:get('reference'),employerAuthorization:get('employer')};});
  const stage=val('citStage');if(!['entry','deposit'].includes(stage))throw Error('stage');
  const deposit=stage==='entry'?null:{depositDate:val('citDate').trim(),confirmedPaisa:amountToPaisa(val('citAmount').trim()),reference:val('citReference').trim()};
  const input={report:s.report,month,details,deposit};report=citizenPensionContributionReview(input);citFingerprint=JSON.stringify([fingerprint,input]);doc=s;el('pdPreview').replaceChildren(documentBody(doc,report));msg('नागरिक पेन्सन '+(deposit?'दाखिला रुजु':'प्रविष्टि तयारी')+' मस्यौदा · '+report.participantCount+' जना · जम्मा रु. '+fmt(report.totalPaisa/100)+' · प्रत्यक्ष Import होइन');return true;
 }
 el('citReload').addEventListener('click',()=>{if(isBusy()||val('pdKind')!=='citPensionReview')return;clear();void load();});
 for(const event of ['input','change'])el('citInput').addEventListener(event,()=>{citFingerprint=null;doc=null;report=null;el('pdPreview').replaceChildren();fields();buttonState();});
 function kbbClear(){kbbState=null;kbbFingerprint=null;el('kbbRows').replaceChildren();for(const id of ['kbbOffice','kbbEntry','kbbDate','kbbVoucher','kbbAmount','kbbMethod'])el(id).value='';el('kbbStage').value='entry';el('kbbDeposit').hidden=true;}
 async function freshKbb(c,month){
  if(!['accountant','approver'].includes(c.session.role))throw Error('role');
  const s=await request('payroll/fund-sheet/read',{...c.scope,month,fundId:'savingsGrowth'});
  if(s.format!=='smss-identified-fund-sheet-v1'||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.month!==month||s.role!==c.session.role||s.complete!==true||s.paymentAuthorized!==false||s.report?.fundId!=='savingsGrowth'||s.report.postingAuthorized!==false||s.report.uploadReady!==false||s.report.officialImportVerified!==false||getContext()?.scope.schoolId!==c.scope.schoolId||getContext()?.session.role!==c.session.role||val('pdKind')!=='savingsFatwari'||val('pdMonth')!==month||!Array.isArray(s.report.rows)||s.report.rows.length>200||!Number.isSafeInteger(s.revision))throw Error('scope');
  if(!s.report.participantCount||s.report.missingIdentifierCount!==0){kbbClear();fields();doc=null;report=null;el('pdPreview').replaceChildren();msg('बचत वृद्धि: कर्मचारी वा प्रमाणित सदस्य नम्बर बाँकी।');return false;}
  if(s.report.employerPaisa!==0){kbbClear();fields();doc=null;report=null;el('pdPreview').replaceChildren();msg('बचत वृद्धि: रोजगारदाता योगदानको छुट्टै प्रमाणित नियम आवश्यक।');return false;}
  const fingerprint=JSON.stringify([s.schoolId,s.fiscalYear,s.month,s.role,s.revision,s.report,s.schoolName,s.schoolAddress]);
  if(kbbState&&kbbState.fingerprint!==fingerprint){kbbClear();fields();throw Error('stale KBB source');}
  if(!kbbState){
   kbbState={fingerprint};el('kbbRows').replaceChildren();
   for(const r of s.report.rows){const a=node('article');a.dataset.memberId=r[3];const title=node('p',r[2]+' · '+r[3]+' · कट्टी रु. '+fmt(r[4]));const grid=node('div');grid.className='fields';
    grid.append(irdField('मञ्जुरी रकम रु.','consent','',15),irdField('मञ्जुरी प्रमाण','reference','',200),irdField('सरुवा जानकारी प्रमाण','transfer','',200));grid.querySelector('[data-field="consent"]').inputMode='decimal';
    const label=node('label','सदस्य अवस्था'),select=node('select');select.dataset.field='membership';for(const [v,t] of [['','छान्नुहोस्'],['existing','हालको'],['transfer','सरुवा']]){const o=node('option',t);o.value=v;select.append(o);}label.append(select);grid.append(label);a.append(title,grid);el('kbbRows').append(a);}
   fields();report=null;doc=null;el('pdPreview').replaceChildren();msg('बचत वृद्धि मञ्जुरी प्रमाण भरेर फाँटवारी रुजु गर्नुहोस्।');return false;
  }
  const consents=[...el('kbbRows').querySelectorAll('article')].map(a=>{const get=k=>a.querySelector('[data-field="'+k+'"]').value.trim();return {memberId:a.dataset.memberId,consentedPaisa:ssfMoney(get('consent')),reference:get('reference'),membershipStatus:get('membership'),transferReference:get('transfer')};});
  const stage=val('kbbStage');if(!['entry','deposit'].includes(stage))throw Error('stage');
  const deposit=stage==='entry'?null:{entryNumber:val('kbbEntry').trim(),depositDate:val('kbbDate').trim(),voucherReference:val('kbbVoucher').trim(),confirmedPaisa:amountToPaisa(val('kbbAmount').trim()),transferMethod:val('kbbMethod')};
  const input={report:s.report,month,officeCode:val('kbbOffice').trim(),consents,deposit};
  report=savingsGrowthFatwariReview(input);kbbFingerprint=JSON.stringify([fingerprint,input]);doc=s;el('pdPreview').replaceChildren(documentBody(doc,report));msg('बचत वृद्धि '+(deposit?'दाखिला रुजु':'प्रविष्टि तयारी')+' मस्यौदा · '+report.participantCount+' जना · जम्मा रु. '+fmt(report.totalPaisa/100)+' · प्रत्यक्ष Import होइन');return true;
 }
 el('kbbReload').addEventListener('click',()=>{if(isBusy()||val('pdKind')!=='savingsFatwari')return;clear();void load();});
 for(const event of ['input','change'])el('kbbInput').addEventListener(event,()=>{kbbFingerprint=null;doc=null;report=null;el('pdPreview').replaceChildren();fields();buttonState();});
 function insClear(){insState=null;insFingerprint=null;el('insRows').replaceChildren();for(const id of ['insOfficeCode','insPhone','insFormDate','insDepositDate','insBank','insAmount','insReference'])el(id).value='';}
 async function freshInsurance(c,month){
  if(!['accountant','approver'].includes(c.session.role))throw Error('role');
  const s=await request('payroll/fund-sheet/read',{...c.scope,month,fundId:'teacherInsurance'});
  if(s.format!=='smss-identified-fund-sheet-v1'||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.month!==month||s.role!==c.session.role||s.complete!==true||s.paymentAuthorized!==false||s.report?.fundId!=='teacherInsurance'||s.report.postingAuthorized!==false||s.report.uploadReady!==false||s.report.officialImportVerified!==false||getContext()?.scope.schoolId!==c.scope.schoolId||getContext()?.session.role!==c.session.role||val('pdKind')!=='insuranceFatwari'||val('pdMonth')!==month||!Array.isArray(s.report.rows)||s.report.rows.length>200||!Number.isSafeInteger(s.revision))throw Error('scope');
  if(!s.report.participantCount||s.report.missingIdentifierCount!==0){insClear();fields();doc=null;report=null;el('pdPreview').replaceChildren();msg('शिक्षक बीमा: कर्मचारी वा प्रमाणित बीमा नम्बर बाँकी।');return false;}
  const fingerprint=JSON.stringify([s.schoolId,s.fiscalYear,s.month,s.role,s.revision,s.report,s.schoolName,s.schoolAddress]);
  if(insState&&insState.fingerprint!==fingerprint){insClear();fields();throw Error('stale insurance source');}
  if(!insState){
   insState={fingerprint};el('insRows').replaceChildren();
   for(const r of s.report.rows){const a=node('article');a.dataset.insuranceId=r[3];const title=node('p',r[2]+' · '+r[3]+' · कर्मचारी कट्टी रु. '+fmt(r[4])+' · योगदान रु. '+fmt(r[5]));const grid=node('div');grid.className='fields';
    grid.append(irdField('सिटरोल नं.','roll','',40),irdField('मासिक कट्टी रु.','regular','',15),irdField('थप कट्टी रु.','additional','',15),irdField('कोड','code','',40),irdField('कैफियत','remarks','',200));for(const key of ['regular','additional'])grid.querySelector('[data-field="'+key+'"]').inputMode='decimal';
    const label=node('label','सदस्य अवस्था'),select=node('select');select.dataset.field='membership';for(const [v,t] of [['','छान्नुहोस्'],['existing','हालको'],['new','नयाँ'],['transfer','सरुवा']]){const o=node('option',t);o.value=v;select.append(o);}label.append(select);grid.append(label);a.append(title,grid);el('insRows').append(a);}
   fields();report=null;doc=null;el('pdPreview').replaceChildren();msg('बीमा विवरण प्रमाणबाट भरेर फाँटवारी रुजु गर्नुहोस्।');return false;
  }
  const details=[...el('insRows').querySelectorAll('article')].map(a=>{const get=k=>a.querySelector('[data-field="'+k+'"]').value.trim();return {insuranceId:a.dataset.insuranceId,serviceRoll:get('roll'),regularPaisa:ssfMoney(get('regular')),additionalPaisa:ssfMoney(get('additional')),code:get('code'),remarks:get('remarks'),membershipStatus:get('membership')};});
  const input={report:s.report,month,office:{name:s.schoolName,address:s.schoolAddress,code:val('insOfficeCode').trim(),phone:val('insPhone').trim(),formDate:val('insFormDate').trim(),depositDate:val('insDepositDate').trim(),bankName:val('insBank').trim(),depositPaisa:amountToPaisa(val('insAmount').trim()),voucherReference:val('insReference').trim()},details};
  report=teacherInsuranceFatwariReview(input);insFingerprint=JSON.stringify([fingerprint,input]);doc=s;el('pdPreview').replaceChildren(documentBody(doc,report));msg('बीमा फाँटवारी रुजु मस्यौदा · '+report.participantCount+' जना · जम्मा रु. '+fmt(report.totalPaisa/100)+' · प्रत्यक्ष Import होइन');return true;
 }
 el('insReload').addEventListener('click',()=>{if(isBusy()||val('pdKind')!=='insuranceFatwari')return;clear();void load();});
 for(const event of ['input','change'])el('insInput').addEventListener(event,()=>{insFingerprint=null;doc=null;report=null;el('pdPreview').replaceChildren();buttonState();});
 function ssfClear(){ssfState=null;ssfFingerprint=null;el('ssfRows').replaceChildren();for(const id of ['ssfPenalty','ssfArrears'])el(id).value='0';for(const id of ['ssfGrand','ssfReference'])el(id).value='';}
 const ssfMoney=v=>/^(?:0|0\.0{1,2})$/.test(v.trim())?0:amountToPaisa(v.trim());
 async function freshSsf(c,month){
  if(!['accountant','approver'].includes(c.session.role))throw Error('role');
  const s=await request('payroll/fund-sheet/read',{...c.scope,month,fundId:'ssf'});
  if(s.format!=='smss-identified-fund-sheet-v1'||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.month!==month||s.role!==c.session.role||s.complete!==true||s.paymentAuthorized!==false||s.report?.fundId!=='ssf'||s.report.postingAuthorized!==false||s.report.uploadReady!==false||s.report.officialImportVerified!==false||s.readiness?.collectionManualVerified!==true||s.readiness.collectionImportTemplateVerified!==false||s.readiness.uploadReady!==false||s.readiness.officialImportVerified!==false||getContext()?.scope.schoolId!==c.scope.schoolId||getContext()?.session.role!==c.session.role||val('pdKind')!=='ssfCollection'||val('pdMonth')!==month||!Array.isArray(s.report.rows)||s.report.rows.length>200||!Number.isSafeInteger(s.revision))throw Error('scope');
  if(!s.report.participantCount||s.report.missingIdentifierCount!==0){ssfClear();fields();doc=null;report=null;el('pdPreview').replaceChildren();msg('SSF Collection: कर्मचारी वा प्रमाणित SSFID बाँकी।');return false;}
  const fingerprint=JSON.stringify([s.schoolId,s.fiscalYear,s.month,s.role,s.revision,s.report]);
  if(ssfState&&ssfState.fingerprint!==fingerprint){ssfClear();fields();throw Error('stale SSF source');}
  if(!ssfState){
   ssfState={fingerprint};el('ssfRows').replaceChildren();
   for(const r of s.report.rows){const a=node('article');a.dataset.ssfId=r[0];const title=node('p',r[0]+' · '+r[1]+' · तलब आधार रु. '+fmt(r[2])+' · योगदान रु. '+fmt(r[5]));const grid=node('div');grid.className='fields';grid.append(irdField('SOSYS Basic + Grade रु.','basic','',15),irdField('SOSYS Contribution रु.','contribution','',15));for(const input of grid.querySelectorAll('input'))input.inputMode='decimal';a.append(title,grid);el('ssfRows').append(a);}
   fields();report=null;doc=null;el('pdPreview').replaceChildren();msg('SOSYS बाट रकम भरेर रुजु गर्नुहोस्।');return false;
  }
  const portalRows=[...el('ssfRows').querySelectorAll('article')].map(a=>({ssfId:a.dataset.ssfId,basicGradePaisa:ssfMoney(a.querySelector('[data-field=basic]').value),contributionPaisa:ssfMoney(a.querySelector('[data-field=contribution]').value)}));
  const input={report:s.report,month,portalRows,penaltyPaisa:ssfMoney(val('ssfPenalty')),arrearsPaisa:ssfMoney(val('ssfArrears')),portalGrandTotalPaisa:ssfMoney(val('ssfGrand')),reference:val('ssfReference').trim()};
  report=ssfCollectionReview(input);ssfFingerprint=JSON.stringify([fingerprint,input]);doc=s;el('pdPreview').replaceChildren(documentBody(doc,report));msg('SSF Collection रुजु मस्यौदा · '+report.matchedCount+'/'+report.participantCount+' मिल्यो · '+(report.reconciled?'हिसाब मिल्यो':'फरक वा छुट्टै रुजु आवश्यक')+' · प्रत्यक्ष Import होइन');return true;
 }
 el('ssfReload').addEventListener('click',()=>{if(isBusy()||val('pdKind')!=='ssfCollection')return;clear();void load();});
 el('ssfInput').addEventListener('input',()=>{ssfFingerprint=null;doc=null;report=null;el('pdPreview').replaceChildren();buttonState();});
 function epfClear(){epfState=null;for(const id of ['epfOffice','epfDate','epfAmount'])el(id).value='';}
 async function freshEpf(c,month){
  if(!['accountant','approver'].includes(c.session.role))throw Error('role');
  const s=await request('payroll/fund-sheet/read',{...c.scope,month,fundId:'epf'});
  if(s.format!=='smss-identified-fund-sheet-v1'||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.month!==month||s.role!==c.session.role||s.complete!==true||s.paymentAuthorized!==false||s.report?.fundId!=='epf'||s.report.postingAuthorized!==false||s.readiness?.templateStructureVerified!==true||s.readiness.uploadReady!==false||s.readiness.officialImportVerified!==false||getContext()?.scope.schoolId!==c.scope.schoolId||getContext()?.session.role!==c.session.role||val('pdKind')!=='epfFatwari'||val('pdMonth')!==month)throw Error('scope');
  if(!s.report.participantCount||s.report.missingIdentifierCount!==0){epfState=null;doc=null;report=null;el('pdPreview').replaceChildren();msg('सञ्चयकोष फाँटवारी: कर्मचारी वा प्रमाणित PF नम्बर बाँकी।');return false;}
  if(!val('epfOffice')||!val('epfDate')||!val('epfAmount')){epfState=null;doc=null;report=null;el('pdPreview').replaceChildren();msg('सञ्चयकोष जम्मा रु. '+fmt(s.report.totalPaisa/100)+' · कार्यालय कोड, मिति र प्रमाणित रकम भर्नुहोस्।');return false;}
  const input={report:s.report,month,schoolName:s.schoolName,officeCode:val('epfOffice').trim(),depositDate:val('epfDate').trim(),confirmedPaisa:amountToPaisa(val('epfAmount').trim())};
  const r=epfFatwariReview(input);epfState={input,fingerprint:JSON.stringify([s.revision,input])};doc=s;report={title:r.title,headers:r.grid[14],rows:r.grid.slice(15).map(x=>x.map((v,i)=>i===0||i===3?String(v):v)),metadata:['परीक्षण मस्यौदा — प्रत्यक्ष Import प्रमाणित छैन।','Office Code: '+input.officeCode+' · दाखिला मिति: '+input.depositDate,'कुल दाखिला रु. '+fmt(r.totalPaisa/100)]};
  el('pdPreview').replaceChildren(documentBody(doc,report));msg('EPF Fatwari रुजु मस्यौदा · '+r.participantCount+' जना · जम्मा रु. '+fmt(r.totalPaisa/100)+' · प्रत्यक्ष Import होइन');return true;
 }
 for(const id of ['epfOffice','epfDate','epfAmount'])el(id).addEventListener('input',()=>{epfState=null;doc=null;report=null;el('pdPreview').replaceChildren();buttonState();});
 el('pdEpf').addEventListener('click',()=>void load('epf'));
 function ledgerClear(){ledgerState=null;el('ledgerMapping').replaceChildren();}
 function ledgerScope(s,c,month,format){
  if(s.format!==format||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.role!==c.session.role||s.month!==month||s.period!==val('ledgerPeriod')||!Array.isArray(s.sourceMonths)||s.sourceMonths.at(-1)!==month||s.syntheticOnly!==true||s.officialReport!==false||s.postingAuthorized!==false||s.paymentAuthorized!==false||val('pdKind')!=='ledgerProjection'||val('pdMonth')!==month)throw Error('scope');
 }
 const roleLabel=r=>({'bank-clearing':'बैंक खाता','salary-expense':'तलब खर्च','employer-contribution-expense':'संस्थाको योगदान खर्च'}[r]??(FUND_SCHEDULES.find(f=>'deduction-payable:'+f.id===r)?.name??r)+' — कट्टी दायित्व');
 async function freshLedger(c,month){
  if(!ledgerState){
   const s=await request('payroll/ledger/read',{...c.scope,month,period:val('ledgerPeriod'),action:'read'});ledgerScope(s,c,month,'smss-payroll-ledger-input-v1');
   if(!Array.isArray(s.choices)||s.choices.length>20||!Array.isArray(s.missingAccountRoles))throw Error('mapping');
   ledgerState=s;el('ledgerMapping').replaceChildren();
   for(const r of s.choices){const label=node('label',roleLabel(r.role)),select=node('select');select.dataset.role=r.role;const blank=node('option','खाता छान्नुहोस्');blank.value='';select.append(blank);for(const a of r.accounts){const o=node('option',a.name+' ('+a.id+')');o.value=a.id;select.append(o);}label.append(select);el('ledgerMapping').append(label);}
   fields();report=null;doc=null;el('pdPreview').replaceChildren();msg(s.missingAccountRoles.length?'आवश्यक खाता छैन: '+s.missingAccountRoles.map(roleLabel).join(', '):'खाता छनोट गरी रिपोर्ट जाँच्नुहोस्।');return false;
  }
  const mapping=[...el('ledgerMapping').querySelectorAll('select')].map(s=>({role:s.dataset.role,accountId:s.value}));
  if(ledgerState.missingAccountRoles.length||mapping.some(r=>!r.accountId)||new Set(mapping.map(r=>r.accountId)).size!==mapping.length)throw Error('mapping');
  const s=await request('payroll/ledger/read',{...c.scope,month,period:val('ledgerPeriod'),action:'preview',baseRevision:ledgerState.baseRevision,payrollRevision:ledgerState.payrollRevision,mapping});ledgerScope(s,c,month,'smss-payroll-ledger-output-v1');
  const p=s.projection;if(p?.syntheticOnly!==true||p.postingAuthorized!==false||p.officialReport!==false||p.paymentAuthorized!==false||p.baseRevision!==ledgerState.baseRevision||s.payrollRevision!==ledgerState.payrollRevision||!p.reports||!p.dashboard?.trialBalanced)throw Error('projection');
  report=p.reports[val('ledgerReport')];if(!report||!Array.isArray(report.rows)||!Array.isArray(report.headers))throw Error('report');
  doc={...s,revision:s.baseRevision,monthName:s.monthName+' · कारोबार मिति '+s.asOf+' सम्म'};el('pdPreview').replaceChildren(documentBody(doc,report));
  msg('तलबसहित लेखा मस्यौदा · '+s.sourceMonths.length+' महिना · कुल खर्च रु. '+fmt(p.dashboard.totalExpensePaisa/100)+' · कट्टी बाँकी रु. '+fmt(p.dashboard.outstandingPaisa/100)+' · Posting होइन');return true;
 }
 el('ledgerPeriod').addEventListener('change',clear);
 el('ledgerReload').addEventListener('click',()=>{if(isBusy()||val('pdKind')!=='ledgerProjection')return;clear();void load();});
 for(const id of ['ledgerMapping','ledgerReport'])el(id).addEventListener('change',()=>{report=null;doc=null;el('pdPreview').replaceChildren();buttonState();});
 function irdHistoricalInvalidate(){irdHistoricalFingerprint=null;el('irdHistoricalTable').replaceChildren();el('irdHistoricalStatus').textContent='';}
 function irdClear(){irdHistoricalInvalidate();el('irdWithholder').value='';el('irdCodeEvidence').value='';el('irdHistoricalSettings').open=false;irdState=null;el('irdRows').replaceChildren();fields();}
 function irdField(label,key,placeholder,max){
  const wrap=node('label',label),input=node('input');input.dataset.field=key;input.placeholder=placeholder;input.maxLength=max;input.autocomplete='off';if(key==='payment')input.inputMode='decimal';wrap.append(input);return wrap;
 }
 function irdScope(s,c,month,format){
  if(s.format!==format||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.month!==month||s.role!==c.session.role||s.complete!==true||s.paymentAuthorized!==false||s.postingAuthorized!==false||val('pdKind')!=='irdReview'||val('pdMonth')!==month)throw Error('scope');
 }
 async function freshIrd(c,month){
  if(!['accountant','approver'].includes(c.session.role))throw Error('role');
  if(!irdState){
   const s=await request('payroll/ird-review/read',{...c.scope,month,action:'read'});irdScope(s,c,month,'smss-ird-review-input-v1');
   if(!Array.isArray(s.rows)||s.rows.length>200||!Number.isSafeInteger(s.revision)||!Number.isSafeInteger(s.missingPanCount))throw Error('input');
   irdState=s;el('irdRows').replaceChildren();
   for(const r of s.rows){
    const a=node('article');a.dataset.staffId=r.staffId;const title=node('p',r.staffName+' · कुल तलब रु. '+fmt(r.grossPaisa/100)+' · TDS रु. '+fmt(r.tdsPaisa/100)+' · '+(r.panReady?'PAN स्वीकृत':'PAN बाँकी'));const grid=node('div');grid.className='fields';
    grid.append(irdField('भुक्तानी मिति (BS)','date','2083-04-30',10),irdField('प्रमाणित करसहित भुक्तानी रकम रु.','payment','',15),irdField('TDS प्रकार (रुजु)','type','',80),irdField('भुक्तानी प्रमाण','reference','',200));a.append(title,grid);el('irdRows').append(a);
   }
   fields();report=null;doc=null;el('pdPreview').replaceChildren();msg(s.rows.length===0?'कर कट्टी भएका कर्मचारी छैनन्।':s.missingPanCount?s.missingPanCount+' कर्मचारीको PAN स्वीकृत गर्न बाँकी छ।':'भुक्तानी विवरण भरेर रुजु विवरण जाँच्नुहोस्।');return false;
  }
  if(irdState.month!==month||irdState.schoolId!==c.scope.schoolId||irdState.missingPanCount||!irdState.rows.length)throw Error('missing PAN');
  const rows=[...el('irdRows').querySelectorAll('article')].map(a=>{
   const get=k=>a.querySelector('[data-field="'+k+'"]').value.trim();return {staffId:a.dataset.staffId,paymentDate:get('date'),paymentPaisa:amountToPaisa(get('payment')),tdsType:get('type'),paymentReference:get('reference')};
  });
  const details={...c.scope,month,payrollRevision:irdState.revision,syntheticOnly:true,rows};
  if(new TextEncoder().encode(JSON.stringify({...c.scope,month,action:'preview',details})).length>32768){report=null;doc=null;el('pdPreview').replaceChildren();msg('एकपटकमा विवरणको आकार सीमा नाघ्यो।');return false;}
  const s=await request('payroll/ird-review/read',{...c.scope,month,action:'preview',details});irdScope(s,c,month,'smss-ird-review-output-v1');
  if(s.revision!==irdState.revision||s.report?.format!=='smss-ird-transaction-draft-v1'||s.report.uploadReady!==false||s.report.officialImportVerified!==false||s.report.paymentAuthorized!==false||s.report.postingAuthorized!==false)throw Error('preview');
  doc=s;report=s.report;el('pdPreview').replaceChildren(documentBody(doc,report));msg('IRD रुजु मस्यौदा · TDS रु. '+fmt(report.tdsPaisa/100)+' · प्रत्यक्ष Import होइन');return true;
 }
 el('irdReload').addEventListener('click',()=>{if(isBusy()||val('pdKind')!=='irdReview')return;clear();void load();});
 for(const id of ['irdWithholder','irdCodeEvidence'])el(id).addEventListener('input',()=>{irdHistoricalInvalidate();buttonState();});
 el('irdHistoricalPreview').addEventListener('click',()=>void load('historical-preview'));
 el('pdHistorical').addEventListener('click',()=>void load('historical'));
 el('irdRows').addEventListener('input',()=>{irdHistoricalInvalidate();report=null;doc=null;el('pdPreview').replaceChildren();buttonState();});
 function fiClear(){fiState=null;el('fiNumber').value='';el('fiEvidence').value='';el('fiStatus').textContent='';fiButtons();}
 function fiButtons(){
  const c=getContext(),r=fiState?.record,active=!!c&&!isBusy()&&['accountant','approver'].includes(c.session.role),open=active&&fiState?.yearStatus==='open';
  const maker=open&&c.session.role==='accountant'&&(!r||r.own&&['draft','returned'].includes(r.status)),checker=open&&c.session.role==='approver'&&r?.status==='submitted'&&!r.own;
  el('fiList').disabled=!active;el('fiRead').disabled=!active||!val('fiStaff');
  el('fiNumber').disabled=el('fiEvidence').disabled=!maker;
  el('fiSave').disabled=!maker;el('fiSubmit').disabled=!(maker&&r&&r.status==='draft');el('fiApprove').disabled=el('fiReturn').disabled=!checker;
 }
 function fiAssert(s,c,kind,staffId,format){
  if(s.format!==format||s.schoolId!==c.scope.schoolId||s.fiscalYear!==c.scope.fiscalYear||s.role!==c.session.role||s.kind!==kind||kind!==val('fiKind')||staffId!==null&&(s.staffId!==staffId||staffId!==val('fiStaff')))throw Error('scope');
 }
 async function fiReadInternal(){
  const c=getContext(),kind=val('fiKind'),staffId=val('fiStaff');if(!c||!staffId)throw Error('staff');
  const s=await request('payroll/fund-id/read',{...c.scope,kind,staffId});fiAssert(s,c,kind,staffId,'smss-fund-id-page-v1');
  fiState=s;el('fiNumber').value=s.record?.number??'';el('fiEvidence').value=s.record?.evidenceReference??'';
  el('fiStatus').textContent=s.record?'अवस्था: '+s.record.status+' · '+(s.record.maskedNumber?'अन्तिम अंक: '+s.record.maskedNumber:''):'नयाँ सदस्य सेटिङ।';
 }
 async function fiRun(action){
  if(isBusy()||!getContext())return;lock(true);try{
   const c=getContext(),kind=val('fiKind'),staffId=val('fiStaff');
   if(action==='list'){
    fiClear();const s=await request('payroll/fund-id/read',{...c.scope,kind,staffId:null});fiAssert(s,c,kind,null,'smss-fund-id-staff-v1');options('fiStaff',s.staff);if(val('fiStaff'))await fiReadInternal();
   }else if(action==='read'){fiClear();await fiReadInternal();}
   else{
    if(!fiState||fiState.staffId!==staffId||fiState.kind!==kind)throw Error('stale');
    const r=fiState.record,step=action==='save'?(r?'edit':'draft'):action;
    if(step==='submit'&&(val('fiNumber')!==r.number||val('fiEvidence')!==r.evidenceReference))throw Error('Save corrections before submit');
    const proposal=['draft','edit'].includes(step)?{number:val('fiNumber').trim(),evidenceReference:val('fiEvidence').trim()}:null;
    const receipt=await request('payroll/fund-id/transaction',{...c.scope,staffId,kind,action:step,expectedRevision:r?.revision??0,proposal});
    if(receipt.format!=='smss-fund-id-receipt-v1'||receipt.staffId!==staffId||receipt.kind!==kind)throw Error('receipt');
    clear();await fiReadInternal();
   }
  }catch{fiClear();el('fiStatus').textContent='सदस्य नम्बर, प्रमाण, अनुमति वा संशोधन मिलेन। पुनः खोल्नुहोस्।';}finally{lock(false);fiButtons();}
 }
 el('fiKind').addEventListener('change',()=>{fiClear();el('fiStaff').replaceChildren();fiButtons();});
 el('fiStaff').addEventListener('change',fiClear);
 for(const [id,action] of [['fiList','list'],['fiRead','read'],['fiSave','save'],['fiSubmit','submit'],['fiApprove','approve'],['fiReturn','return']])el(id).addEventListener('click',()=>void fiRun(action));
 for(const b of el('pdQuickReports').querySelectorAll('[data-pd-kind]'))b.addEventListener('click',()=>{if(isBusy())return;el('pdKind').value=b.dataset.pdKind;el('pdKind').dispatchEvent(new Event('change'));});
 function invalidateBatch(){doc=null;report=null;el('pdPreview').replaceChildren();msg('');batchSummary();fields();buttonState();}
 el('pdBatch').addEventListener('change',invalidateBatch);el('pdBatchMonths').addEventListener('change',()=>{el('pdBatchStaff').replaceChildren();invalidateBatch();});el('pdBatchStaff').addEventListener('change',invalidateBatch);for(const [id,checked] of [['pdBatchAll',true],['pdBatchNone',false]])el(id).addEventListener('click',()=>{for(const x of el('pdBatchStaff').querySelectorAll('input'))x.checked=checked;invalidateBatch();});
 el('pdMonth').addEventListener('change',clear);el('pdKind').addEventListener('change',()=>{citClear();kbbClear();insClear();ssfClear();epfClear();ledgerClear();irdClear();fields();report=null;el('pdPreview').replaceChildren();msg('');buttonState();});
 for(const id of ['pdFund','pdStaff','pdDate','pdDispatch','pdAnnual','pdReleased','pdBudgetRef'])el(id).addEventListener('input',()=>{report=null;el('pdPreview').replaceChildren();buttonState();});
 el('pdLoad').addEventListener('click',()=>void load());el('pdPrint').addEventListener('click',()=>void load('print'));el('pdExcel').addEventListener('click',()=>void load('excel'));el('pdWord').addEventListener('click',()=>void load('word'));el('pdLegacy').addEventListener('click',()=>void load('legacy'));
 return {reset,show,buttonState};
}
