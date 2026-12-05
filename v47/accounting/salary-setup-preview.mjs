import {mountSalaryDraftLookup} from './finance-hosted-salary-draft-lookup-ui.mjs';
import {mountReferenceMasterImport} from './salary-reference-import-ui.mjs';
import {mountReferenceScaleTable} from './salary-reference-scale-ui.mjs';
import {renderFundTemplateDirectory} from './fund-export-readiness-display.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
// Only a verified School Admin may see this sample workspace.
// All calculations and profile drafts remain in browser memory.
import {mountPayrollSettings} from './nepal-payroll-settings-ui.mjs';
import {createSalarySetupSample,SAMPLE_SALARY_SCOPE} from './salary-setup-sample.mjs';
import {TEACHER_SCALE_2083,PAYROLL_COMPONENTS,resolveTeacherScale2083} from './nepal-payroll-2083.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
import {projectRegisteredSalaryStaff} from './salary-registered-staff.mjs';
import {mountSampleSalaryReports,resolveLetterSigners} from './salary-document-sample.mjs';
export async function openSalarySetup({schoolId,readStaff,readProfile,draftAccess=null,draftLookup=null,restrictedMaker=false}){
 const reviewer=draftLookup?.session.role==='approver';
 if(reviewer&&['','#staff','#reference-dashboard','#reference-school'].includes(location.hash)){
  const workspace=document.getElementById('accountingWorkspace'),overview=document.getElementById('salaryStaffOverview'),notice=workspace.querySelector(':scope > .notice');
  for(const child of [...workspace.children])if(child!==overview&&child!==notice)child.remove();
  notice.textContent='समीक्षा अधिकारी — सुरक्षित मस्यौदा ID बाट रुजु वा फिर्ता मात्र। वास्तविक तलब स्वीकृति र भुक्तानी हुँदैन।';
  const heading=document.createElement('h2');heading.textContent='Salary Draft Review — तलब मस्यौदा समीक्षा';
  overview.replaceChildren(heading);overview.hidden=false;workspace.dataset.salaryPage='staff';
  mountSalaryDraftLookup({root:overview,lookup:draftLookup});
  overview.querySelector('details').open=true;
  return;
 }
 const status=document.getElementById('staffRosterStatus'),staffLink=document.getElementById('salaryStaffLink');
 staffLink.href='../staff.html?schoolId='+encodeURIComponent(schoolId);
 document.getElementById('salaryReloadStaff').addEventListener('click',()=>{if(confirm('सूची पुनः खोल्दा नमुना मस्यौदा हट्छ। जारी राख्ने?'))location.reload();});
 let roster,staffDocuments;
 try{staffDocuments=await readStaff();roster=projectRegisteredSalaryStaff({schoolId,staffDocuments});}
 catch{
  status.textContent='Teacher & Staff सूची रुजु भएन। पुनः खोल्नुहोस्।';
  if(restrictedMaker||draftAccess||draftLookup?.session.role==='accountant')throw Error('Verified salary roster unavailable');
  // Never show uninitialized sample controls when the school roster cannot be read.
  const workspace=document.getElementById('accountingWorkspace'),overview=document.getElementById('salaryStaffOverview');
  for(const child of [...workspace.children])if(child!==overview&&!child.classList.contains('notice'))child.remove();
  overview.hidden=false;return;
 }
 status.textContent='Teacher & Staff दर्ता: '+roster.sourceCount+' · तलब सेटिङमा छान्न मिल्ने: '+roster.staff.length+' · विवरण रुजु गर्नुपर्ने: '+roster.excludedCount;
 if(!roster.staff.length){status.textContent+='। कर्मचारी नभए पनि नमुना तलबमान तालिका मिलाउन सकिन्छ।';}
 const demo=createSalarySetupSample({registeredStaff:roster.staff,backupSchoolId:schoolId}),count=document.getElementById('sampleCount');
 document.getElementById('scaleRevisionPanel').hidden=false;
let busy=false,sampleReports=null;
const liveDraft=!!draftAccess;
const context=liveDraft?{scope:{schoolId,fiscalYear:'2083/84'},session:draftAccess.session}:{scope:SAMPLE_SALARY_SCOPE,session:{role:'accountant'}};
if(liveDraft){const notice=document.querySelector('#accountingWorkspace > .notice');notice.textContent='तलब मस्यौदा सुरक्षित गर्ने अनुमति छ। Teacher & Staff मा मात्र वास्तविक मस्यौदा राख्नुहोस्; अन्य तलब मेनुहरू अझै नमुना हुन्। मस्यौदा स्वीकृत वा भुक्तानी भएको होइन।';document.getElementById('salaryReloadStaff').hidden=true;}
const refreshCount=()=>{count.textContent=liveDraft?'मस्यौदा अनुमति सक्रिय — स्वीकृत तलब सूची उपलब्ध छैन।':'नमुना सेटिङ: '+demo.count()+' / '+demo.staffCount+' दर्ता भएका कर्मचारी';};
const staffScaleHints=Object.fromEntries(staffDocuments.flatMap(({id,data})=>{const scaleId=resolveTeacherScale2083(data.levelCategory,data.position,data.scaleId);return scaleId?[[id,scaleId]]:[];}));
const ui=mountPayrollSettings({sampleOnly:!liveDraft,draftInboxOnly:liveDraft,saveFullSalaryDraft:draftAccess?.save,reconcileFullSalaryDraft:draftAccess?.reconcile,staffScaleHints,getContext:()=>context,isBusy:()=>busy,lock:value=>{busy=value;for(const el of document.querySelectorAll('#payrollSettings button'))el.disabled=value;},request:async(route,input)=>{if(liveDraft){if(route!=='payroll/profile/read'||input.schoolId!==schoolId||input.fiscalYear!=='2083/84'||input.view!=='own'||input.cursor!==null)throw Error('Draft only');return {format:'smss-payroll-profile-page-v1',...context.scope,role:'accountant',view:'own',yearStatus:'open',staff:roster.staff.map(p=>({...p,schoolId})),appointments:demo.request(route,{...SAMPLE_SALARY_SCOPE,view:'own',pageSize:25,cursor:null}).appointments,scales:TEACHER_SCALE_2083,components:PAYROLL_COMPONENTS,rows:[],nextCursor:null};}const result=demo.request(route,input);refreshCount();if(route==='payroll/profile/transaction'){clearPeriod();const monthly=document.getElementById('simpleMonthly');if(monthly.open){monthly.open=false;document.getElementById('simpleResult').replaceChildren();}}return result;}});
ui.show();document.getElementById('payrollSettings').open=true;refreshCount();await ui.load();
if(draftLookup&&!reviewer)mountSalaryDraftLookup({root:document.getElementById('salaryStaffOverview'),lookup:draftLookup});
// Assigned teacher-accountant: only this existing Staff Salary form, no sample
// reports, backup, imports, salary menus or links to academic staff editing.
if(restrictedMaker){
 if(!liveDraft||draftLookup?.session.role!=='accountant')throw Error('Finance assignment required');
 const workspace=document.getElementById('accountingWorkspace'),keep=new Set(['salaryStaffOverview','payrollSettings']);
 for(const child of [...workspace.children])if(!keep.has(child.id)&&!child.classList.contains('notice'))child.remove();
 document.getElementById('salaryStaffLink').hidden=true;
 document.getElementById('salaryReloadStaff').hidden=true;
 workspace.dataset.salaryPage='staff';
 workspace.querySelector(':scope > .notice').textContent='तोकिएको लेखापाल — तलब मस्यौदा Save र रुजु मात्र। शैक्षिक वा भुक्तानी अधिकार परिवर्तन भएको छैन।';
 return;
}

const el=id=>document.getElementById(id),money=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function option(parent,value,label){const o=document.createElement('option');o.value=value;o.textContent=label;parent.append(o);}
for(let i=1;i<12;i++){const month=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');option(el('scaleRevisionMonth'),month,month);}
const scaleRows=new Map();
function showScale(){
 const body=el('scaleRevisionRows');body.replaceChildren();scaleRows.clear();
 for(const level of TEACHER_SCALE_2083){
  const scale=demo.scaleForMonth(level.id,el('scaleRevisionMonth').value),tr=document.createElement('tr');tr.dataset.scaleId=level.id;
  const label=document.createElement('td');label.textContent=level.name;tr.append(label);
  const fields={};
  for(const [key,value,title] of [['base',scale.basePaisa/100,'मूल तलब'],['grade',scale.gradePaisa/100,'ग्रेड दर'],['max',scale.maxGrades,'अधिकतम ग्रेड']]){
   const td=document.createElement('td'),input=document.createElement('input');input.value=String(value);input.dataset.scaleField=key;input.inputMode=key==='max'?'numeric':'decimal';input.setAttribute('aria-label',level.name+' '+title);td.append(input);tr.append(td);fields[key]=input;
  }
  const total=document.createElement('output');const action=tr.lastElementChild,maxInput=fields.max,details=document.createElement('details'),summary=document.createElement('summary'),labelMax=document.createElement('label');summary.textContent='सच्याउनुहोस्';labelMax.textContent='अधिकतम ग्रेड';labelMax.append(maxInput);details.className='scale-row-edit';details.append(summary,labelMax,total);action.append(details);
  const update=()=>{try{const r=readScale(fields);total.textContent=money(r.basePaisa+r.gradePaisa*r.maxGrades);tr.classList.toggle('changed',r.basePaisa!==scale.basePaisa||r.gradePaisa!==scale.gradePaisa||r.maxGrades!==scale.maxGrades);}catch{total.textContent='रकम जाँच्नुहोस्';tr.classList.add('changed');}};
  Object.values(fields).forEach(input=>input.addEventListener('input',update));update();body.append(tr);scaleRows.set(level.id,{fields,scale});
 }
 el('scaleRevisionReference').value='';
}
function readScale(fields){const g=fields.grade.value.trim(),max=fields.max.value.trim(),basePaisa=amountToPaisa(fields.base.value.trim()),gradePaisa=/^(?:0|0\.0{1,2})$/.test(g)?0:amountToPaisa(g);if(!/^\d{1,2}$/.test(max)||Number(max)>30||!Number.isSafeInteger(basePaisa+gradePaisa*Number(max)))throw Error('तलब वा ग्रेड सीमा मिलेन।');return {basePaisa,gradePaisa,maxGrades:Number(max)};}
function showHistory(){const root=el('scaleRevisionHistory');root.replaceChildren();for(const row of demo.scaleHistory()){const p=document.createElement('p');p.textContent=row.name+' · '+row.effectiveMonth+' · मूल रु. '+money(row.basePaisa)+' · प्रति ग्रेड रु. '+money(row.gradePaisa)+' · अधिकतम '+row.maxGrades+' ग्रेड · संस्करण '+row.revision;root.append(p);}}
el('scaleRevisionMonth').addEventListener('change',showScale);el('scaleRevisionReset').addEventListener('click',showScale);
el('scaleRevisionForm').addEventListener('submit',e=>{e.preventDefault();if(busy)return;try{const effectiveMonth=el('scaleRevisionMonth').value,reference=el('scaleRevisionReference').value.trim(),updates=[];for(const [scaleId,{fields,scale}] of scaleRows){const row=readScale(fields);if(row.basePaisa!==scale.basePaisa||row.gradePaisa!==scale.gradePaisa||row.maxGrades!==scale.maxGrades)updates.push({scaleId,effectiveMonth,reference,...row});}if(!updates.length)throw Error('कुनै तलबमान परिवर्तन भएको छैन।');if(!confirm(updates.length+' तहको नमुना तलबमान थप्ने हो? खुला तलब फारम पुनः खुल्छ; पुराना सुरक्षित हिसाब बदलिँदैनन्।'))return;demo.addScaleRevisions(updates);clearPeriod();el('simpleMonthly').open=false;el('simpleResult').replaceChildren();showHistory();showScale();el('scaleRevisionMessage').textContent='नयाँ नमुना संस्करण थपियो। '+updates.length+' तह संशोधन भयो। पहिलेको तलबमान यथावत् छ।';el('psLoad').click();}catch(e){el('scaleRevisionMessage').textContent=e.message;}});
showScale();showHistory();
const importPanel=document.createElement('details');importPanel.id='referenceSalaryImportPanel';const importSummary=document.createElement('summary');importSummary.textContent='Excel Import — २६ स्तम्भ';const importRoot=document.createElement('div');importPanel.append(importSummary,importRoot);mountReferenceMasterImport(importRoot);
const master=el('salaryMasterTables'),masterBody=el('salaryMasterTableBody');masterBody.append(el('scaleRevisionPanel'),el('psCategoryTemplates'));master.hidden=false;
// Merge the existing live input rows, not copies, into a single master table.
// Both save actions keep their original validation and revision semantics.
const scaleBody=el('scaleRevisionRows'),categoryBody=el('psTemplateRows'),scaleWrap=scaleBody.closest('.salary-table-wrap'),categoryWrap=categoryBody.closest('.salary-table-wrap');
const masterWrap=document.createElement('div');masterWrap.className='salary-table-wrap';masterWrap.id='unifiedSalaryMasterWrap';masterWrap.tabIndex=0;
const masterTable=document.createElement('table');masterTable.className='salary-table unified-salary-master';masterTable.id='unifiedSalaryMasterTable';
const head=document.createElement('thead'),header=document.createElement('tr');
for(const name of ['दर्जा / नियुक्ति प्रकार','तलब स्केल रु.','ग्रेड दर रु.','कार्य']){const th=document.createElement('th');th.textContent=name;header.append(th);}head.append(header);
function band(label){const tbody=document.createElement('tbody'),tr=document.createElement('tr'),th=document.createElement('th');th.colSpan=4;th.textContent=label;th.className='master-band';tr.append(th);tbody.append(tr);return tbody;}
masterTable.append(head,band('सरकारी तहगत तलबमान'),scaleBody,band('नियुक्ति प्रकारअनुसार निश्चित तलब'),categoryBody);masterWrap.append(masterTable);
scaleWrap.remove();categoryWrap.remove();masterBody.prepend(masterWrap);
const referencePanel=document.createElement('section');referencePanel.id='referenceSalaryScalePanel';masterBody.prepend(referencePanel);const referenceScaleUI=mountReferenceScaleTable(referencePanel);
// A single visible scale table at a time. The reference catalogue is not
// equivalent to the verified salary scale used by the calculation engine.
const scaleModeBar=document.createElement('div');scaleModeBar.className='actions';scaleModeBar.id='salaryScaleMode';
const referenceMode=document.createElement('button'),officialMode=document.createElement('button');
referenceMode.type=officialMode.type='button';referenceMode.textContent='सन्दर्भ स्केल (१५)';officialMode.textContent='सरकारी तथा नियुक्ति स्केल';
scaleModeBar.append(referenceMode,officialMode);masterBody.prepend(scaleModeBar);
function setScaleMode(mode){
 const official=mode==='official';
 referencePanel.hidden=official;masterWrap.hidden=!official;el('scaleRevisionPanel').hidden=!official;el('psCategoryTemplates').hidden=!official;
 referenceMode.setAttribute('aria-pressed',String(!official));officialMode.setAttribute('aria-pressed',String(official));
 if(official){el('scaleRevisionPanel').open=true;el('psCategoryTemplates').open=true;}
}
referenceMode.addEventListener('click',()=>setScaleMode('reference'));officialMode.addEventListener('click',()=>setScaleMode('official'));setScaleMode('reference');
el('salaryColumnControls').hidden=true;
master.parentElement.insertBefore(el('salaryNavToggle'),master);master.parentElement.insertBefore(el('salarySubmenu'),master);
const panel=el('simpleMonthly');panel.hidden=false;
for(let i=0;i<12;i++){const month=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');option(el('simpleMonth'),month,month);}
function clearMonthly(){el('simpleResult').replaceChildren();el('simpleMessage').textContent='';}
function loadMonthlyStaff(){const selected=el('simpleStaff').value,month=el('simpleMonth').value,data=demo.request('payroll/profile/read',{...SAMPLE_SALARY_SCOPE,view:'own',pageSize:25,cursor:null});el('simpleStaff').replaceChildren();for(const r of data.rows.filter(r=>r.profile.fromMonth<=month&&r.profile.toMonth>=month))option(el('simpleStaff'),r.profile.staffId,r.staffName);if([...el('simpleStaff').options].some(o=>o.value===selected))el('simpleStaff').value=selected;clearMonthly();if(!el('simpleStaff').options.length)el('simpleMessage').textContent='यस महिनामा नमुना तलब सेटिङ भएका कर्मचारी छैनन्।';}
function periodFields(){const full=el('simpleUnit').value==='month';if(full){el('simpleFull').value='1';el('simplePaid').value='1';}el('simpleFull').readOnly=full;el('simplePaid').readOnly=full;el('simplePaid').max=el('simpleFull').value;el('simpleRatio').textContent='तलब पाउने अवधि: '+el('simplePaid').value+' / '+el('simpleFull').value;}
panel.addEventListener('toggle',()=>{if(panel.open)loadMonthlyStaff();});
el('simpleMonth').addEventListener('change',loadMonthlyStaff);
el('simpleMonthlyForm').addEventListener('input',()=>{clearMonthly();periodFields();});el('simpleUnit').addEventListener('change',periodFields);
el('simpleMonthlyForm').addEventListener('submit',e=>{e.preventDefault();clearMonthly();try{const month=el('simpleMonth').value,ref=el('simpleAdjustmentRef').value.trim(),adjustments=[];for(const [id,componentId] of [['simpleAdvance','loan'],['simpleFestival','festival'],['simpleDress','dress'],['simpleArrears','arrears']]){const raw=el(id).value.trim(),amount=/^(?:0|0\.0{1,2})$/.test(raw)?0:amountToPaisa(raw);if(amount){if(!ref)throw Error('थपघट निर्णय प्रमाण आवश्यक छ।');adjustments.push({componentId,method:'fixed',amountPaisa:amount,reference:ref,prorate:false,month});}}
const result=demo.calculateMonth({staffId:el('simpleStaff').value,month,period:{unit:el('simpleUnit').value,fullUnits:Number(el('simpleFull').value),paidUnits:Number(el('simplePaid').value),reference:el('simplePeriodRef').value.trim()},adjustments}),r=result.row;
const table=document.createElement('table');table.className='salary-table';const body=document.createElement('tbody');for(const [name,p] of [['मूल तलब',r.basicPaisa],['ग्रेड तथा भत्ता',r.allowancePaisa],['कुल तलब',r.grossPaisa],['कट्टी',r.deductionPaisa],['खुद तलब',r.netPaisa],['संस्थागत योगदान',r.employerContributionPaisa],['कुल लागत',r.totalEmployerCostPaisa],...r.lines.map(x=>[x.name,x.amountPaisa])]){const tr=document.createElement('tr'),label=document.createElement('td'),amount=document.createElement('td');label.textContent=name;amount.textContent=money(p);tr.append(label,amount);body.append(tr);}table.append(body);const wrap=document.createElement('div');wrap.className='salary-table-wrap';wrap.append(table);el('simpleResult').append(wrap);el('simpleMessage').textContent='नमुना हिसाब मिल्यो। कुनै भुक्तानी वा स्थायी Save भएको छैन।';}catch(e){el('simpleMessage').textContent=e.message;}});
periodFields();
// Reference-style month range and staff selection, using only saved sample profiles.
const periodFrom=el('periodFrom'),periodTo=el('periodTo'),periodStaff=el('periodStaff');
const nepaliMonths=['साउन','भदौ','असोज','कार्तिक','मंसिर','पुस','माघ','फागुन','चैत','बैशाख','जेठ','असार'];
for(const [i,o] of [...el('simpleMonth').options].entries()){option(periodFrom,o.value,nepaliMonths[i]+' ('+o.value+')');option(periodTo,o.value,nepaliMonths[i]+' ('+o.value+')');}
const allowance=el('periodAllowance'),allowanceMonth=el('periodAllowanceMonth'),dress=el('periodDress'),allowanceRef=el('periodAllowanceRef');
function refreshAllowance(){
 const active=allowance.value!=='none',old=allowanceMonth.value;
 el('periodAllowanceMonthField').hidden=!active;el('periodDressField').hidden=allowance.value!=='dress';el('periodAllowanceRefField').hidden=!active;
 allowanceMonth.required=active;allowanceRef.required=active;dress.required=allowance.value==='dress';
 allowanceMonth.replaceChildren();
 for(const o of periodFrom.options)if(o.value>=periodFrom.value&&o.value<=periodTo.value)option(allowanceMonth,o.value,o.textContent);
 if([...allowanceMonth.options].some(o=>o.value===old))allowanceMonth.value=old;else allowanceMonth.value=periodTo.value;
}
function clearPeriod(){el('periodResult').replaceChildren();el('periodStatus').textContent='';sampleReports?.clearCalculatedRange();}
// Staff/month adjustment editor. Changes remain local to this sample session.
const periodChanges=new Map(),changeBox=document.createElement('section');changeBox.id='periodAdjustmentEditor';changeBox.hidden=true;
let adjustmentMode=null;
const changeHeading=document.createElement('h2'),changeHint=document.createElement('p');
changeHint.textContent='सम्बन्धित कर्मचारी र महिना छान्नुहोस्। यहाँ मिलाएको विवरण सामूहिक तलब हिसाबमा लागू हुन्छ। नमुना मात्र।';
const changeFields=document.createElement('div');changeFields.className='fields';
function adjustmentField(label,tag,id,value=''){const l=document.createElement('label'),n=document.createElement(tag);l.textContent=label;n.id=id;if(tag==='input'){n.value=value;n.type='text';}l.append(n);changeFields.append(l);return n;}
const changeStaff=adjustmentField('कर्मचारी','select','periodChangeStaff'),changeMonth=adjustmentField('महिना','select','periodChangeMonth'),changeFull=adjustmentField('पूर्ण दिन','input','periodChangeFull','30'),changePaid=adjustmentField('पाउने दिन','input','periodChangePaid','30'),changeAdvance=adjustmentField('पेश्की कट्टी रु.','input','periodChangeAdvance','0'),changeRef=adjustmentField('निर्णय प्रमाण (नमुना)','input','periodChangeReference');changeRef.maxLength=300;changeFull.inputMode=changePaid.inputMode='numeric';changeAdvance.inputMode='decimal';
const changeActions=document.createElement('div');changeActions.className='actions';const changeApply=document.createElement('button');changeApply.type='button';changeApply.id='periodChangeApply';changeApply.textContent='लागू गर्नुहोस्';changeActions.append(changeApply);
const changeStatus=document.createElement('p');changeStatus.setAttribute('role','status');const changeList=document.createElement('div');changeList.className='salary-table-wrap';changeBox.append(changeHeading,changeHint,changeFields,changeActions,changeStatus,changeList);el('accountingWorkspace').append(changeBox);
const periodChangeSummary=document.createElement('p');periodChangeSummary.id='periodChangeSummary';el('periodReference').closest('label').before(periodChangeSummary);
const selectedPeriodIds=()=>[...periodStaff.querySelectorAll('input:checked')].map(x=>x.value);
const activePeriodChanges=()=>[...periodChanges.values()].filter(a=>selectedPeriodIds().includes(a.staffId)&&a.month>=periodFrom.value&&a.month<=periodTo.value);
function adjustmentRows(){const result=[];let cursor=null;do{const p=demo.request('payroll/profile/read',{...SAMPLE_SALARY_SCOPE,view:'own',pageSize:25,cursor});result.push(...p.rows);cursor=p.nextCursor??null;}while(cursor&&result.length<200);return result;}
function syncAdjustmentFields(){const v=periodChanges.get(changeStaff.value+'|'+changeMonth.value);changeFull.value=String(v?.fullDays??30);changePaid.value=String(v?.paidDays??30);changeAdvance.value=String((v?.advancePaisa??0)/100);changeRef.value=v?.reference??'';changeApply.disabled=!changeStaff.value||!changeMonth.value;}
function refreshPeriodChanges(){
 const count=activePeriodChanges().length;periodChangeSummary.textContent=count?count+' कर्मचारी/महिनाको पेश्की वा दिन मिलान लागू हुन्छ।':'पेश्की कट्टी र दिन मिलान सम्बन्धित मेनुबाट गर्नुहोस्।';
 if(!adjustmentMode)return;
 const oldStaff=changeStaff.value,oldMonth=changeMonth.value;changeStaff.replaceChildren();changeMonth.replaceChildren();
 const rows=adjustmentRows();for(const r of rows)option(changeStaff,r.profile.staffId,r.staffName);
 if([...changeStaff.options].some(o=>o.value===oldStaff))changeStaff.value=oldStaff;
 const person=rows.find(r=>r.profile.staffId===changeStaff.value);
 if(person)for(const o of periodFrom.options)if(o.value>=person.profile.fromMonth&&o.value<=person.profile.toMonth)option(changeMonth,o.value,o.textContent);
 if([...changeMonth.options].some(o=>o.value===oldMonth))changeMonth.value=oldMonth;
 syncAdjustmentFields();
 const table=document.createElement('table');table.className='salary-table';const head=document.createElement('thead'),body=document.createElement('tbody'),hr=document.createElement('tr');
 const days=adjustmentMode==='days';
 for(const name of ['कर्मचारी','महिना',days?'पाउने दिन / पूर्ण दिन':'पेश्की रु.','कार्य']){const th=document.createElement('th');th.textContent=name;hr.append(th);}head.append(hr);
 for(const a of periodChanges.values()){
  if(days?a.paidDays===a.fullDays:!a.advancePaisa)continue;
  const tr=document.createElement('tr'),key=a.staffId+'|'+a.month;
  for(const value of [a.staffName,a.month,days?a.paidDays+'/'+a.fullDays:money(a.advancePaisa)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}
  const action=document.createElement('td'),remove=document.createElement('button');remove.type='button';remove.textContent='हटाउनुहोस्';remove.addEventListener('click',()=>{if(busy)return;const next=days?{...a,paidDays:a.fullDays}:{...a,advancePaisa:0};if(next.paidDays===next.fullDays&&!next.advancePaisa)periodChanges.delete(key);else periodChanges.set(key,next);clearPeriod();refreshPeriodChanges();});action.append(remove);tr.append(action);body.append(tr);
 }
 table.append(head,body);changeList.replaceChildren(table);changeStatus.textContent=body.childElementCount+' मिलान सुरक्षित (नमुना)';
}
changeStaff.addEventListener('change',refreshPeriodChanges);changeMonth.addEventListener('change',syncAdjustmentFields);
changeApply.addEventListener('click',()=>{try{
 if(!adjustmentMode||busy) return;
 const staffId=changeStaff.value,month=changeMonth.value,key=staffId+'|'+month,previous=periodChanges.get(key);
 const days=adjustmentMode==='days',fullDays=days?Number(changeFull.value):(previous?.fullDays??30),paidDays=days?Number(changePaid.value):(previous?.paidDays??fullDays);
 const raw=changeAdvance.value.trim(),advancePaisa=days?(previous?.advancePaisa??0):(/^(?:0|0\.0{1,2})$/.test(raw)?0:amountToPaisa(raw));
 const reference=changeRef.value.trim(),person=adjustmentRows().find(r=>r.profile.staffId===staffId);
 if(!person||month<person.profile.fromMonth||month>person.profile.toMonth||!month||days&&(!/^\d{1,2}$/.test(changeFull.value)||!/^\d{1,2}$/.test(changePaid.value))||fullDays<1||fullDays>31||paidDays<0||paidDays>fullDays||!reference||reference.length>300)throw Error('कर्मचारी, महिना, दिन वा निर्णय प्रमाण मिलेन।');
 const next={staffId,staffName:person.staffName,month,fullDays,paidDays,advancePaisa,reference};
 demo.calculateRange({staffIds:[staffId],fromMonth:month,toMonth:month,reference,staffAdjustments:[next]});
 if(fullDays===paidDays&&!advancePaisa)periodChanges.delete(key);else periodChanges.set(key,next);
 clearPeriod();refreshPeriodChanges();
 }catch(e){changeStatus.textContent=e.message;}
});
function openAdjustment(mode){adjustmentMode=mode;changeBox.hidden=false;const days=mode==='days';changeHeading.textContent=days?'दिन मिलान':'पेश्की कट्टी';changeFull.parentElement.hidden=!days;changePaid.parentElement.hidden=!days;changeAdvance.parentElement.hidden=days;refreshPeriodChanges();}
function loadPeriodStaff(){
 const previous=[...periodStaff.querySelectorAll('input')],old=new Set(previous.filter(x=>x.checked).map(x=>x.value)),allSelected=previous.every(x=>x.checked);periodStaff.replaceChildren();clearPeriod();refreshAllowance();
 if(periodFrom.value>periodTo.value){el('periodCount').textContent='सुरु र अन्त्य महिना मिलाउनुहोस्।';refreshPeriodChanges();return;}
 el('periodCount').textContent=String(periodTo.selectedIndex-periodFrom.selectedIndex+1)+' महिना';
 const data=demo.request('payroll/profile/read',{...SAMPLE_SALARY_SCOPE,view:'own',pageSize:25,cursor:null}),eligible=data.rows.filter(r=>r.profile.fromMonth<=periodFrom.value&&r.profile.toMonth>=periodTo.value);
 for(const r of eligible){const label=document.createElement('label'),input=document.createElement('input'),name=document.createElement('span');input.type='checkbox';input.value=r.profile.staffId;input.checked=allSelected||old.has(input.value);name.textContent=r.staffName;label.append(input,name);periodStaff.append(label);}
 refreshPeriodChanges();
 const excluded=demo.staffCount-eligible.length;el('periodCount').textContent+=' · सेटिङ पूरा: '+eligible.length+' / '+demo.staffCount+' जना'+(excluded?' · '+excluded+' जनाको यस अवधिको सेटिङ बाँकी':'');
 if(!eligible.length)el('periodStatus').textContent='यस अवधिको पूर्ण नमुना तलब सेटिङ छैन।';
}
panel.addEventListener('toggle',()=>{if(panel.open)loadPeriodStaff();});
for(const e of [periodFrom,periodTo])e.addEventListener('change',loadPeriodStaff);
el('periodAll').addEventListener('click',()=>{for(const input of periodStaff.querySelectorAll('input'))input.checked=true;clearPeriod();refreshPeriodChanges();});el('periodNone').addEventListener('click',()=>{for(const input of periodStaff.querySelectorAll('input'))input.checked=false;clearPeriod();refreshPeriodChanges();});
periodStaff.addEventListener('change',()=>{clearPeriod();refreshPeriodChanges();});el('periodReference').addEventListener('input',clearPeriod);allowance.addEventListener('change',()=>{refreshAllowance();clearPeriod();});for(const field of [allowanceMonth,dress,allowanceRef])field.addEventListener('input',clearPeriod);refreshAllowance();
el('salaryPeriodForm').addEventListener('submit',e=>{e.preventDefault();clearPeriod();try{
 const oneTimeAllowance=allowance.value==='none'?null:{componentId:allowance.value,month:allowanceMonth.value,reference:allowanceRef.value,...(allowance.value==='dress'?{amountPaisa:amountToPaisa(dress.value.trim())}:{})};
 const result=demo.calculateRange({oneTimeAllowance,staffAdjustments:activePeriodChanges(),staffIds:[...periodStaff.querySelectorAll('input:checked')].map(x=>x.value),fromMonth:periodFrom.value,toMonth:periodTo.value,reference:el('periodReference').value});
 const wrap=document.createElement('div'),table=document.createElement('table'),head=document.createElement('thead'),body=document.createElement('tbody'),foot=document.createElement('tfoot');wrap.className='salary-table-wrap';table.className='salary-table';
 function appendRow(root,values,tag='td'){const tr=document.createElement('tr');for(const value of values){const cell=document.createElement(tag);cell.textContent=String(value);tr.append(cell);}root.append(tr);}
 const amounts=r=>[r.basicPaisa,r.allowancePaisa,r.grossPaisa,r.deductionPaisa,r.netPaisa].map(money);
 appendRow(head,['क्र.सं.','शिक्षक तथा कर्मचारी','मूल तलब','ग्रेड तथा भत्ता','कुल तलब','जम्मा कट्टी','खुद पाउने'],'th');
 result.rows.forEach((r,i)=>appendRow(body,[i+1,r.staffName,...amounts(r)]));appendRow(foot,['','जम्मा',...amounts(result.totals)]);table.append(head,body,foot);wrap.append(table);el('periodResult').append(wrap);sampleReports.setCalculatedRange(result);const receipt=document.createElement('button');receipt.type='button';receipt.textContent='तलबी भरपाई हेर्नुहोस्';receipt.addEventListener('click',()=>salaryView('salary-sheet'));el('periodResult').append(receipt);// The six primary reports already have dedicated sidebar entries. Do not
 // repeat their buttons below every calculation. Keep supplementary reports
 // grouped on demand so existing fund/export functions remain available.
 const extraReports=document.createElement('details');extraReports.className='salary-extra-reports';
 const extraTitle=document.createElement('summary');extraTitle.textContent='थप आवश्यक फाराम';extraReports.append(extraTitle);
 const extraActions=document.createElement('div');extraActions.className='actions';
 for(const [key,label] of [['restricted-savingsFatwari','बचत वृद्धि'],['restricted-citPensionReview','नागरिक पेन्सन'],['restricted-ssfCollection','सामाजिक सुरक्षा कोष'],['bank-list','बैंक जम्मा सूची']]){
  const report=document.createElement('button');report.type='button';report.textContent=label;report.addEventListener('click',()=>salaryView(key));extraActions.append(report);
 }
 extraReports.append(extraActions);el('periodResult').append(extraReports);el('periodStatus').textContent=result.months.length+' महिना · '+result.rows.length+' जना — नमुना हिसाब मात्र।';
 }catch(error){el('periodStatus').textContent=error.message;}});
const salaryMenu=el('salarySubmenu'),workspace=el('accountingWorkspace'),navToggle=el('salaryNavToggle');salaryMenu.hidden=false;workspace.dataset.navOpen='false';function toggleNav(open){workspace.dataset.navOpen=String(open);navToggle.setAttribute('aria-expanded',String(open));}navToggle.addEventListener('click',()=>toggleNav(workspace.dataset.navOpen!=='true'));let reportProfile={};try{reportProfile=await readProfile();}catch{status.textContent+=' · School Profile रुजु भएन। नमुना शीर्षक मात्र।';}const signers=resolveLetterSigners(schoolId,staffDocuments);sampleReports=mountSampleSalaryReports(reportProfile,signers);
const citMenu=document.createElement('button');citMenu.type='button';citMenu.dataset.salaryView='reference-cit';citMenu.textContent='Citizen Investment Trust';const citLabel=document.createElement('span');citLabel.className='salary-menu-ne';citLabel.lang='ne';citLabel.textContent='नागरिक लगानी कोष (सामान्य)';citMenu.append(citLabel,salaryMenu.querySelector('[data-salary-view="restricted-savingsFatwari"] .finance-menu-icon').cloneNode(true));salaryMenu.querySelector('[data-salary-view="restricted-savingsFatwari"]').before(citMenu);
const tdsMenu=document.createElement('button');tdsMenu.type='button';tdsMenu.dataset.salaryView='reference-tds';tdsMenu.textContent='TDS Reconciliation';const tdsLabel=document.createElement('span');tdsLabel.className='salary-menu-ne';tdsLabel.lang='ne';tdsLabel.textContent='पारिश्रमिक कर कट्टी रुजु';tdsMenu.append(tdsLabel,salaryMenu.querySelector('[data-salary-view="restricted-irdReview"] .finance-menu-icon').cloneNode(true));salaryMenu.querySelector('[data-salary-view="restricted-irdReview"]').before(tdsMenu);
// Primary navigation follows the reference salary website; retain every existing
// advanced route and guard rather than deleting supported payroll components.
const oldGroups=[...salaryMenu.querySelectorAll(':scope > details')];


const findRoute=key=>salaryMenu.querySelector('[data-salary-view="'+key+'"]');
const makeRoute=(key,en,ne,iconKey)=>{const b=document.createElement('button');b.type='button';b.dataset.salaryView=key;b.textContent=en;const span=document.createElement('span');span.className='salary-menu-ne';span.lang='ne';span.textContent=ne;b.append(span,findRoute(iconKey).querySelector('.finance-menu-icon').cloneNode(true));return b;};
const primaryRoutes=[
 findRoute('staff'),findRoute('scale'),
 makeRoute('reference-import','Excel Import','एक्सेल आयात','staff'),
 findRoute('monthly'),findRoute('salary-sheet'),findRoute('monthly-advance'),findRoute('paid-period')
];
const formRoutes=[findRoute('restricted-epfFatwari'),findRoute('restricted-insuranceFatwari'),findRoute('reference-cit'),findRoute('reference-tds'),findRoute('bank-letter'),makeRoute('reference-backup','Backup / Restore','नमुना स्केल ब्याकअप','scale')];

// Preserve existing deep links for compatibility without extra visible menu items.
const legacyRoutes=new Map(oldGroups.flatMap(group=>[...group.querySelectorAll('button[data-salary-view]')].map(b=>[b.dataset.salaryView,b])));
salaryMenu.replaceChildren(...primaryRoutes,...formRoutes);
const visibleRoutes=new Map([...primaryRoutes,...formRoutes].map(b=>[b.dataset.salaryView,b]));
const routes=new Map([...legacyRoutes,...visibleRoutes]);
// Keep main portal and workspace labels consistent, bilingual and concise.
const labels={
 staff:['Teacher & Staff Main Data','शिक्षक तथा कर्मचारी मूल विवरण'],
 scale:['Salary Scale Setup','तलबमान निर्धारण'],
 'reference-import':['Excel Import','एक्सेल आयात'],
 monthly:['Salary Calculation','तलब हिसाब'],
 'salary-sheet':['Salary Sheet','तलबी भरपाई'],
 'monthly-advance':['Advance Deduction','पेश्की कट्टी'],
 'paid-period':['Paid Days','दिन मिलान'],
 'restricted-epfFatwari':['Provident Fund','कर्मचारी सञ्चय कोष'],
 'restricted-insuranceFatwari':['Teacher Insurance','शिक्षक बिमा'],
 'reference-cit':['Citizen Investment Trust','नागरिक लगानी कोष'],
 'reference-tds':['Social Security Tax','सामाजिक सुरक्षा कर'],
 'bank-letter':['Bank Letter','बैंक पत्र'],
 'reference-backup':['Backup / Restore','ब्याकअप / पुनर्स्थापना']
};
for(const [key,[en,ne]] of Object.entries(labels)){const button=visibleRoutes.get(key);const icon=button.querySelector('.finance-menu-icon'),label=button.querySelector('.salary-menu-ne');label.textContent=ne;button.replaceChildren(document.createTextNode(en),label,icon);}
// Keep the same working controls; place Backup in its own page, not a duplicate scale menu.
const backupArea=document.createElement('section');backupArea.id='referenceBackupPage';backupArea.hidden=true;backupArea.append(referenceScaleUI.backupPanel);workspace.append(backupArea);
const draftBackupSection=document.createElement('section');draftBackupSection.id='salaryDraftBackup';
const draftBackupHeading=document.createElement('h3');draftBackupHeading.textContent='Salary Backup / Restore — नमुना तलब ब्याकअप';
const draftBackupNote=document.createElement('p');draftBackupNote.textContent='सुरक्षित नमुना कर्मचारी तलब सेटिङ, सरकारी स्केल संशोधन र पेश्की/दिन मिलान। विद्यालयको पूर्ण डाटा, वास्तविक भुक्तानी, सन्दर्भ स्केल र सुरक्षित नभएका फारम यस फाइलमा पर्दैनन्। कर्मचारी ID र तलब विवरण हुन सक्ने भएकाले फाइल निजी राख्नुहोस्।';
const draftBackupActions=document.createElement('div');draftBackupActions.className='actions';
const draftBackupDownload=document.createElement('button');draftBackupDownload.type='button';draftBackupDownload.textContent='तलब सेटिङ Backup डाउनलोड (नमुना)';
const draftRestoreLabel=document.createElement('label');draftRestoreLabel.textContent='तलब सेटिङ Backup खोल्नुहोस्';
const draftRestoreFile=document.createElement('input');draftRestoreFile.type='file';draftRestoreFile.accept='.json,application/json';draftRestoreFile.setAttribute('aria-label','तलब सेटिङ Backup खोल्नुहोस्');draftRestoreLabel.append(draftRestoreFile);
const draftBackupStatus=document.createElement('p');draftBackupStatus.setAttribute('role','status');draftBackupActions.append(draftBackupDownload,draftRestoreLabel);draftBackupSection.append(draftBackupHeading,draftBackupNote,draftBackupActions,draftBackupStatus);backupArea.prepend(draftBackupSection);
let draftBackupUrl=null,draftRestoreRevision=0;
function revokeDraftBackup(){if(draftBackupUrl){URL.revokeObjectURL(draftBackupUrl);draftBackupUrl=null;}}
draftBackupDownload.addEventListener('click',()=>{
 if(busy||backupArea.hidden)return;
 try{revokeDraftBackup();draftBackupUrl=URL.createObjectURL(new Blob([demo.backup([...periodChanges.values()].map(({staffName,...a})=>a))],{type:'application/json'}));const a=document.createElement('a');a.href=draftBackupUrl;a.download='SMSS_Salary_Settings_SAMPLE_2083.json';a.click();draftBackupStatus.textContent='निजी नमुना Backup तयार भयो।';}catch(e){draftBackupStatus.textContent=e.message;}
});
draftRestoreFile.addEventListener('change',async()=>{
 const revision=++draftRestoreRevision,file=draftRestoreFile.files?.[0];if(!file)return;
 try{
  if(busy||backupArea.hidden||!/\.json$/i.test(file.name)||file.size>4000000)throw Error('Backup फाइल वा हालको अवस्था मिलेन।');
  const content=await file.text();if(revision!==draftRestoreRevision||backupArea.hidden||busy)return;
  if(!confirm('हालको नमुना तलब सेटिङ, सरकारी स्केल संशोधन र पेश्की/दिन मिलान Backup बाट बदल्ने हो? पुरानो गणना हट्छ। वास्तविक विद्यालयको डाटा बदलिँदैन।'))return;
  const result=demo.restore(content);
  periodChanges.clear();for(const a of result.staffAdjustments)periodChanges.set(a.staffId+'|'+a.month,{...a,staffName:roster.staff.find(p=>p.id===a.staffId).name});clearPeriod();el('simpleResult').replaceChildren();refreshCount();showScale();showHistory();loadPeriodStaff();await ui.load();
  draftBackupStatus.textContent=result.profileCount+' नमुना तलब सेटिङ र '+result.scaleCount+' स्केल संशोधन तथा '+result.staffAdjustments.length+' पेश्की/दिन मिलान खोलियो। वास्तविक डाटा यथावत् छ।';
 }catch(e){if(revision===draftRestoreRevision)draftBackupStatus.textContent=e.message;}
 finally{if(revision===draftRestoreRevision)draftRestoreFile.value='';}
});
window.addEventListener('pagehide',()=>{draftRestoreRevision++;revokeDraftBackup();});

const referenceArea=document.createElement('section');referenceArea.id='referenceSalaryPage';referenceArea.hidden=true;workspace.append(referenceArea);
function renderReferencePage(view){
 referenceArea.hidden=false;referenceArea.replaceChildren();
 const heading=document.createElement('h2');heading.textContent='Excel Import — शिक्षक तथा कर्मचारी Main Data';referenceArea.append(heading,importPanel);importPanel.open=true;
}
const salarySections={staff:['payrollSettings','psStaffMaster'],profile:['payrollSettings','psForm'],scale:['scaleRevisionPanel','scaleRevisionPanel'],category:['payrollSettings','psCategoryTemplates'],deductions:['payrollSettings','psComponentCatalog'],'scale-history':['scaleRevisionPanel','scaleRevisionHistory'],monthly:['simpleMonthly','simpleMonthly'],'paid-period':['simpleMonthly','simpleUnit'],'monthly-advance':['simpleMonthly','simpleAdvance'],'monthly-festival':['simpleMonthly','simpleFestival'],'monthly-dress':['simpleMonthly','simpleDress'],'monthly-arrears':['simpleMonthly','simpleArrears']};
function salaryView(view,scroll=true){
 // Old bookmarks remain usable without exposing duplicate pages.
 if(view==='reference-dashboard'||view==='reference-school')view='staff';
 // Reviewers use a fresh verified staff-review screen, never the sample form.
 if(reviewer&&view==='staff'){location.hash='#staff';location.reload();return;}
 const button=routes.get(view);
 if(!button)return;
 if(location.hash.slice(1)!==view)history.replaceState(null,'',location.pathname+location.search+'#'+view);
 adjustmentMode=null;changeBox.hidden=true;
 const isReference=view==='reference-import';referenceArea.hidden=true;backupArea.hidden=true;
 if(view==='reference-backup'){workspace.dataset.salaryPage='backup';toggleNav(false);for(const b of visibleRoutes.values())b.setAttribute('aria-pressed',String(b===button));sampleReports.hide();backupArea.hidden=false;if(scroll)backupArea.scrollIntoView({block:'start'});return;}
 if(isReference){workspace.dataset.salaryPage='reference';toggleNav(false);for(const b of salaryMenu.querySelectorAll('button[data-salary-view]'))b.setAttribute('aria-pressed',String(b===button));sampleReports.hide();renderReferencePage(view);if(scroll)referenceArea.scrollIntoView({block:'start'});return;}
 if(['paid-period','monthly-advance'].includes(view)){workspace.dataset.salaryPage='adjustment';toggleNav(false);for(const b of visibleRoutes.values())b.setAttribute('aria-pressed',String(b===button));sampleReports.hide();openAdjustment(view==='paid-period'?'days':'advance');if(scroll)changeBox.scrollIntoView({block:'start'});return;}
 const isReport=sampleReports.supports(view),isFund=view.startsWith('restricted-'),isScale=['scale','category','scale-history'].includes(view),isMonthly=view==='monthly',isIndividual=['paid-period','monthly-advance','monthly-festival','monthly-dress','monthly-arrears'].includes(view);workspace.dataset.salaryPage=isReport?'report':isFund?'fund':isScale?'scale':isMonthly?'monthly':isIndividual?'individual':'staff';toggleNav(false);el('salaryCalculationHeading').textContent=isIndividual?(view==='paid-period'?'Partial Days — दिन मिलान':view==='monthly-advance'?'Advance Deduction — पेश्की कट्टी':'Individual Salary — व्यक्तिगत मिलान'):'Salary Calculation — तलब हिसाब';
 for(const b of salaryMenu.querySelectorAll('button[data-salary-view]'))b.setAttribute('aria-pressed',String(b===button));
 for(let group=button.closest('details');group&&salaryMenu.contains(group);group=group.parentElement?.closest('details'))group.open=true;
 el('salaryRestrictedReport').hidden=true;el('salaryFundTemplate').replaceChildren();el('salaryFundTemplate').hidden=true;
 if(!sampleReports.supports(view))sampleReports.hide();
 for(const row of document.querySelectorAll('.salary-component-selected'))row.classList.remove('salary-component-selected');
 if(sampleReports.supports(view)){sampleReports.show(view,scroll);return;}
 if(view.startsWith('restricted-')){el('salaryRestrictedTitle').textContent=button.childNodes[0].textContent+' — '+button.querySelector('.salary-menu-ne').textContent;el('salaryRestrictedReport').hidden=false;renderFundTemplateDirectory(el('salaryFundTemplate'),view.slice('restricted-'.length),{workbook:excelWorkbook});if(scroll)el('salaryRestrictedReport').scrollIntoView({block:'start'});return;}
 if(['reference-cit','reference-tds'].includes(view)){el('salaryRestrictedTitle').textContent=view==='reference-cit'?'नागरिक लगानी कोष':'TDS कर कट्टी रुजु';el('salaryRestrictedReport').hidden=false;workspace.dataset.salaryPage='fund';const p=document.createElement('p');p.textContent='पहिले सामूहिक तलब हिसाब गर्नुहोस्।';el('salaryFundTemplate').append(p);el('salaryFundTemplate').hidden=false;return;}
 if(view.startsWith('component-')){
 const id=view.slice(10);if(!PAYROLL_COMPONENTS.some(c=>c.id===id))return;
 el('payrollSettings').open=true;el('psComponentCatalog').open=true;
 const row=[...el('psComponentRows').children].find(r=>r.dataset.componentId===id);
 if(row){row.classList.add('salary-component-selected');if(scroll)row.scrollIntoView({block:'center'});}else if(scroll)el('psComponentCatalog').scrollIntoView({block:'start'});
 return;
 }
 if(['scale','category','scale-history'].includes(view)){scaleModeBar.after(referencePanel);setScaleMode(view==='scale'?'reference':'official');if(scroll)(view==='scale-history'?el('scaleRevisionHistory'):master).scrollIntoView({block:'start'});return;}
 const pair=salarySections[view];if(!pair)return;
 const parent=el(pair[0]),target=el(pair[1]);parent.open=true;if(isMonthly)loadPeriodStaff();if(isIndividual)loadMonthlyStaff();if(target.tagName==='DETAILS')target.open=true;
 if(view==='scale-history')target.closest('details').open=true;
 if(scroll)target.scrollIntoView({block:'start'});
}
for(const b of salaryMenu.querySelectorAll('button'))b.addEventListener('click',()=>salaryView(b.dataset.salaryView));const initial=location.hash.slice(1);
function openDefault(){salaryView('staff',false);}
if(initial){salaryView(initial,false);if(initial!=='staff')requestAnimationFrame(()=>salaryView(initial));}else openDefault();
window.addEventListener('hashchange',()=>{const view=location.hash.slice(1);if(view)salaryView(view);else openDefault();});
}
