// Only a verified School Admin may see this sample workspace.
// All calculations and profile drafts remain in browser memory.
import {mountPayrollSettings} from './nepal-payroll-settings-ui.mjs';
import {createSalarySetupSample,SAMPLE_SALARY_SCOPE} from './salary-setup-sample.mjs';
import {TEACHER_SCALE_2083,PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
import {projectRegisteredSalaryStaff} from './salary-registered-staff.mjs';
import {mountSampleSalaryReports,resolveLetterSigners} from './salary-document-sample.mjs';
export async function openSalarySetup({schoolId,readStaff,readProfile}){
 const status=document.getElementById('staffRosterStatus'),staffLink=document.getElementById('salaryStaffLink');
 staffLink.href='../staff.html?schoolId='+encodeURIComponent(schoolId);
 document.getElementById('salaryReloadStaff').addEventListener('click',()=>{if(confirm('सूची पुनः खोल्दा नमुना मस्यौदा हट्छ। जारी राख्ने?'))location.reload();});
 let roster,staffDocuments;
 try{staffDocuments=await readStaff();roster=projectRegisteredSalaryStaff({schoolId,staffDocuments});}
 catch{status.textContent='Teacher & Staff सूची रुजु भएन। पुनः खोल्नुहोस्।';return;}
 status.textContent='Teacher & Staff दर्ता: '+roster.sourceCount+' · तलब सेटिङमा छान्न मिल्ने: '+roster.staff.length+' · विवरण रुजु गर्नुपर्ने: '+roster.excludedCount;
 if(!roster.staff.length){status.textContent+='। कर्मचारी नभए पनि नमुना तलबमान तालिका मिलाउन सकिन्छ।';}
 const demo=createSalarySetupSample({registeredStaff:roster.staff}),count=document.getElementById('sampleCount');
 document.getElementById('scaleRevisionPanel').hidden=false;
let busy=false;
const context={scope:SAMPLE_SALARY_SCOPE,session:{role:'accountant'}};
const refreshCount=()=>{count.textContent='नमुना सेटिङ: '+demo.count()+' / '+demo.staffCount+' दर्ता भएका कर्मचारी';};
const staffScaleHints=Object.fromEntries(staffDocuments.flatMap(({id,data})=>{const values=[data.levelCategory,data.position,data.scaleId].filter(v=>typeof v==='string').map(v=>v.trim().normalize('NFKC'));const matches=TEACHER_SCALE_2083.filter(s=>values.includes(s.id)||values.includes(s.name.normalize('NFKC')));return matches.length===1?[[id,matches[0].id]]:[];}));
const ui=mountPayrollSettings({sampleOnly:true,staffScaleHints,getContext:()=>context,isBusy:()=>busy,lock:value=>{busy=value;for(const el of document.querySelectorAll('#payrollSettings button'))el.disabled=value;},request:async(route,input)=>{const result=demo.request(route,input);refreshCount();if(route==='payroll/profile/transaction'){const monthly=document.getElementById('simpleMonthly');if(monthly.open){monthly.open=false;document.getElementById('simpleResult').replaceChildren();}}return result;}});
ui.show();document.getElementById('payrollSettings').open=true;refreshCount();await ui.load();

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
  const total=document.createElement('td');tr.append(total);for(let i=0;i<PAYROLL_COMPONENTS.length-1;i++){const td=document.createElement('td');td.textContent='—';tr.append(td);}
  const update=()=>{try{const r=readScale(fields);total.textContent=money(r.basePaisa+r.gradePaisa*r.maxGrades);tr.classList.toggle('changed',r.basePaisa!==scale.basePaisa||r.gradePaisa!==scale.gradePaisa||r.maxGrades!==scale.maxGrades);}catch{total.textContent='रकम जाँच्नुहोस्';tr.classList.add('changed');}};
  Object.values(fields).forEach(input=>input.addEventListener('input',update));update();body.append(tr);scaleRows.set(level.id,{fields,scale});
 }
 el('scaleRevisionReference').value='';
}
function readScale(fields){const g=fields.grade.value.trim(),max=fields.max.value.trim(),basePaisa=amountToPaisa(fields.base.value.trim()),gradePaisa=/^(?:0|0\.0{1,2})$/.test(g)?0:amountToPaisa(g);if(!/^\d{1,2}$/.test(max)||Number(max)>30||!Number.isSafeInteger(basePaisa+gradePaisa*Number(max)))throw Error('तलब वा ग्रेड सीमा मिलेन।');return {basePaisa,gradePaisa,maxGrades:Number(max)};}
function showHistory(){const root=el('scaleRevisionHistory');root.replaceChildren();for(const row of demo.scaleHistory()){const p=document.createElement('p');p.textContent=row.name+' · '+row.effectiveMonth+' · मूल रु. '+money(row.basePaisa)+' · प्रति ग्रेड रु. '+money(row.gradePaisa)+' · अधिकतम '+row.maxGrades+' ग्रेड · संस्करण '+row.revision;root.append(p);}}
el('scaleRevisionMonth').addEventListener('change',showScale);el('scaleRevisionReset').addEventListener('click',showScale);
el('scaleRevisionForm').addEventListener('submit',e=>{e.preventDefault();if(busy)return;try{const effectiveMonth=el('scaleRevisionMonth').value,reference=el('scaleRevisionReference').value.trim(),updates=[];for(const [scaleId,{fields,scale}] of scaleRows){const row=readScale(fields);if(row.basePaisa!==scale.basePaisa||row.gradePaisa!==scale.gradePaisa||row.maxGrades!==scale.maxGrades)updates.push({scaleId,effectiveMonth,reference,...row});}if(!updates.length)throw Error('कुनै तलबमान परिवर्तन भएको छैन।');if(!confirm(updates.length+' तहको नमुना तलबमान थप्ने हो? खुला तलब फारम पुनः खुल्छ; पुराना सुरक्षित हिसाब बदलिँदैनन्।'))return;demo.addScaleRevisions(updates);el('simpleMonthly').open=false;el('simpleResult').replaceChildren();showHistory();showScale();el('scaleRevisionMessage').textContent='नयाँ नमुना संस्करण थपियो। '+updates.length+' तह संशोधन भयो। पहिलेको तलबमान यथावत् छ।';el('psLoad').click();}catch(e){el('scaleRevisionMessage').textContent=e.message;}});
showScale();showHistory();
const master=el('salaryMasterTables'),masterBody=el('salaryMasterTableBody');masterBody.append(el('scaleRevisionPanel'),el('psCategoryTemplates'));master.hidden=false;
// Merge the existing live input rows, not copies, into a single master table.
// Both save actions keep their original validation and revision semantics.
const scaleBody=el('scaleRevisionRows'),categoryBody=el('psTemplateRows'),scaleWrap=scaleBody.closest('.salary-table-wrap'),categoryWrap=categoryBody.closest('.salary-table-wrap');
const masterWrap=document.createElement('div');masterWrap.className='salary-table-wrap';masterWrap.id='unifiedSalaryMasterWrap';masterWrap.tabIndex=0;
const masterTable=document.createElement('table');masterTable.className='salary-table unified-salary-master';masterTable.id='unifiedSalaryMasterTable';
const head=document.createElement('thead'),header=document.createElement('tr');
const topupIds=['municipalTopup','provinceTopup','schoolTopup'],componentIds=[...topupIds,...PAYROLL_COMPONENTS.filter(c=>!['grade','incentive',...topupIds].includes(c.id)).map(c=>c.id)];
for(const name of ['तह / नियुक्ति प्रकार','मूल तलब रु.','ग्रेड दर रु.','अधिकतम ग्रेड','ग्रेडसहित अधिकतम रु.',...componentIds.map(id=>PAYROLL_COMPONENTS.find(c=>c.id===id).name),'निर्णय प्रमाण']){const th=document.createElement('th');th.textContent=name;header.append(th);}head.append(header);
function band(label){const tbody=document.createElement('tbody'),tr=document.createElement('tr'),th=document.createElement('th');th.colSpan=header.children.length;th.textContent=label;th.className='master-band';tr.append(th);tbody.append(tr);return tbody;}
masterTable.append(head,band('सरकारी तहगत तलबमान'),scaleBody,band('नियुक्ति प्रकारअनुसार मूल तलब, भत्ता, कट्टी र कोष'),categoryBody);masterWrap.append(masterTable);
scaleWrap.remove();categoryWrap.remove();masterBody.prepend(masterWrap);
// One editable table, with responsive column groups. Inputs remain mounted and
// retain their values when the mobile display changes. Desktop always shows all.
const groups={basic:[0,1,2,3,4,5,6,7,header.children.length-1],earn:[0,1,header.children.length-1],deduct:[0,1,header.children.length-1],employer:[0,1,header.children.length-1]};
for(const [i,id] of componentIds.entries()){const type=PAYROLL_COMPONENTS.find(c=>c.id===id).type;groups[type==='earning'?'earn':type==='deduction'?'deduct':'employer'].push(i+5);}
const style=document.createElement('style');
style.textContent='@media screen and (max-width: 600px){'+Object.entries(groups).map(([mode,cols])=>{const hidden=Array.from({length:header.children.length},(_,i)=>i).filter(i=>!cols.includes(i));return hidden.map(i=>'#unifiedSalaryMasterTable[data-column-mode="'+mode+'"] thead tr > :nth-child('+(i+1)+'),#unifiedSalaryMasterTable[data-column-mode="'+mode+'"] #scaleRevisionRows tr > :nth-child('+(i+1)+'),#unifiedSalaryMasterTable[data-column-mode="'+mode+'"] #psTemplateRows tr > :nth-child('+(i+1)+')').join(',')+'{display:none!important}';}).join('')+'}';
document.head.append(style);
const group=el('salaryColumnGroup'),phone=window.matchMedia('(max-width: 600px)');
function displayColumns(){const mode=phone.matches?group.value:'all';masterTable.dataset.columnMode=mode;const n=groups[mode]?.length??header.children.length;for(const th of masterTable.querySelectorAll('.master-band'))th.colSpan=n;masterWrap.scrollLeft=0;el('salaryColumnHint').textContent=mode==='all'?'सबै स्तम्भ · दायाँ–बायाँ सार्नुहोस्।':'छानिएको शीर्षक समूह · बाँकी स्तम्भ सुरक्षित छन्।';}
group.addEventListener('change',displayColumns);if(phone.addEventListener)phone.addEventListener('change',displayColumns);else phone.addListener(displayColumns);displayColumns();
master.parentElement.insertBefore(el('salarySubmenu'),master);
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
const salaryMenu=el('salarySubmenu');salaryMenu.hidden=false;let reportProfile={};try{reportProfile=await readProfile();}catch{status.textContent+=' · School Profile रुजु भएन। नमुना शीर्षक मात्र।';}const signers=resolveLetterSigners(schoolId,staffDocuments);const sampleReports=mountSampleSalaryReports(reportProfile,signers);
const salarySections={staff:['payrollSettings','psStaffMaster'],profile:['payrollSettings','psForm'],scale:['scaleRevisionPanel','scaleRevisionPanel'],category:['payrollSettings','psCategoryTemplates'],deductions:['payrollSettings','psComponentCatalog'],'scale-history':['scaleRevisionPanel','scaleRevisionHistory'],monthly:['simpleMonthly','simpleMonthly'],'paid-period':['simpleMonthly','simpleUnit'],'monthly-advance':['simpleMonthly','simpleAdvance'],'monthly-festival':['simpleMonthly','simpleFestival'],'monthly-dress':['simpleMonthly','simpleDress'],'monthly-arrears':['simpleMonthly','simpleArrears']};
function salaryView(view,scroll=true){
 const button=[...salaryMenu.querySelectorAll('button[data-salary-view]')].find(b=>b.dataset.salaryView===view);
 if(!button)return;
 for(const b of salaryMenu.querySelectorAll('button[data-salary-view]'))b.setAttribute('aria-pressed',String(b===button));
 button.closest('details').open=true;
 el('salaryRestrictedReport').hidden=true;
 if(!sampleReports.supports(view))sampleReports.hide();
 for(const row of document.querySelectorAll('.salary-component-selected'))row.classList.remove('salary-component-selected');
 if(view.startsWith('restricted-')){el('salaryRestrictedTitle').textContent=button.childNodes[0].textContent+' — '+button.querySelector('.salary-menu-ne').textContent;el('salaryRestrictedReport').hidden=false;if(scroll)el('salaryRestrictedReport').scrollIntoView({block:'start'});return;}
 if(sampleReports.supports(view)){sampleReports.show(view,scroll);return;}
 if(view.startsWith('component-')){
 const id=view.slice(10);if(!PAYROLL_COMPONENTS.some(c=>c.id===id))return;
 el('payrollSettings').open=true;el('psComponentCatalog').open=true;
 const row=[...el('psComponentRows').children].find(r=>r.dataset.componentId===id);
 if(row){row.classList.add('salary-component-selected');if(scroll)row.scrollIntoView({block:'center'});}else if(scroll)el('psComponentCatalog').scrollIntoView({block:'start'});
 return;
 }
 if(view==='scale'||view==='category'){el('scaleRevisionPanel').open=true;el('psCategoryTemplates').open=true;if(scroll)master.scrollIntoView({block:'start'});return;}
 const pair=salarySections[view];if(!pair)return;
 const parent=el(pair[0]),target=el(pair[1]);parent.open=true;if(target.tagName==='DETAILS')target.open=true;
 if(view==='scale-history')target.closest('details').open=true;
 if(scroll)target.scrollIntoView({block:'start'});
}
for(const b of salaryMenu.querySelectorAll('button'))b.addEventListener('click',()=>salaryView(b.dataset.salaryView));const initial=location.hash.slice(1);
function openDefault(){salaryView('scale',false);el('scaleRevisionPanel').open=true;el('psCategoryTemplates').open=true;}
if(initial){salaryView(initial,false);if(initial!=='staff')requestAnimationFrame(()=>salaryView(initial));}else openDefault();
window.addEventListener('hashchange',()=>{const view=location.hash.slice(1);if(view)salaryView(view);else openDefault();});
}
