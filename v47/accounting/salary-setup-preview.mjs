// Only a verified School Admin may see this sample workspace.
// All calculations and profile drafts remain in browser memory.
import {mountPayrollSettings} from './nepal-payroll-settings-ui.mjs';
import {createSalarySetupSample,SAMPLE_SALARY_SCOPE} from './salary-setup-sample.mjs';
import {TEACHER_SCALE_2083} from './nepal-payroll-2083.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
import {projectRegisteredSalaryStaff} from './salary-registered-staff.mjs';
export async function openSalarySetup({schoolId,readStaff}){
 const status=document.getElementById('staffRosterStatus'),staffLink=document.getElementById('salaryStaffLink');
 staffLink.href='../staff.html?schoolId='+encodeURIComponent(schoolId);
 document.getElementById('salaryReloadStaff').addEventListener('click',()=>{if(confirm('सूची पुनः खोल्दा नमुना मस्यौदा हट्छ। जारी राख्ने?'))location.reload();});
 let roster;
 try{roster=projectRegisteredSalaryStaff({schoolId,staffDocuments:await readStaff()});}
 catch{status.textContent='Teacher & Staff सूची रुजु भएन। पुनः खोल्नुहोस्।';return;}
 status.textContent='Teacher & Staff दर्ता: '+roster.sourceCount+' · तलब सेटिङमा छान्न मिल्ने: '+roster.staff.length+' · विवरण रुजु गर्नुपर्ने: '+roster.excludedCount;
 if(!roster.staff.length){status.textContent+='। पहिले Teacher & Staff मा कार्यरत कर्मचारी र नियुक्ति प्रकार मिलाउनुहोस्।';return;}
 const demo=createSalarySetupSample({registeredStaff:roster.staff}),count=document.getElementById('sampleCount');
 document.getElementById('scaleRevisionPanel').hidden=false;
let busy=false;
const context={scope:SAMPLE_SALARY_SCOPE,session:{role:'accountant'}};
const refreshCount=()=>{count.textContent='नमुना सेटिङ: '+demo.count()+' / '+demo.staffCount+' दर्ता भएका कर्मचारी';};
const ui=mountPayrollSettings({sampleOnly:true,getContext:()=>context,isBusy:()=>busy,lock:value=>{busy=value;for(const el of document.querySelectorAll('#payrollSettings button'))el.disabled=value;},request:async(route,input)=>{const result=demo.request(route,input);refreshCount();return result;}});
ui.show();document.getElementById('payrollSettings').open=true;refreshCount();document.getElementById('psLoad').click();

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
  const total=document.createElement('td');tr.append(total);
  const update=()=>{try{const r=readScale(fields);total.textContent=money(r.basePaisa+r.gradePaisa*r.maxGrades);tr.classList.toggle('changed',r.basePaisa!==scale.basePaisa||r.gradePaisa!==scale.gradePaisa||r.maxGrades!==scale.maxGrades);}catch{total.textContent='रकम जाँच्नुहोस्';tr.classList.add('changed');}};
  Object.values(fields).forEach(input=>input.addEventListener('input',update));update();body.append(tr);scaleRows.set(level.id,{fields,scale});
 }
 el('scaleRevisionReference').value='';
}
function readScale(fields){const g=fields.grade.value.trim(),max=fields.max.value.trim(),basePaisa=amountToPaisa(fields.base.value.trim()),gradePaisa=/^(?:0|0\.0{1,2})$/.test(g)?0:amountToPaisa(g);if(!/^\d{1,2}$/.test(max)||Number(max)>30||!Number.isSafeInteger(basePaisa+gradePaisa*Number(max)))throw Error('तलब वा ग्रेड सीमा मिलेन।');return {basePaisa,gradePaisa,maxGrades:Number(max)};}
function showHistory(){const root=el('scaleRevisionHistory');root.replaceChildren();for(const row of demo.scaleHistory()){const p=document.createElement('p');p.textContent=row.name+' · '+row.effectiveMonth+' · मूल रु. '+money(row.basePaisa)+' · प्रति ग्रेड रु. '+money(row.gradePaisa)+' · अधिकतम '+row.maxGrades+' ग्रेड · संस्करण '+row.revision;root.append(p);}}
el('scaleRevisionMonth').addEventListener('change',showScale);el('scaleRevisionReset').addEventListener('click',showScale);
el('scaleRevisionForm').addEventListener('submit',e=>{e.preventDefault();if(busy)return;try{const effectiveMonth=el('scaleRevisionMonth').value,reference=el('scaleRevisionReference').value.trim(),updates=[];for(const [scaleId,{fields,scale}] of scaleRows){const row=readScale(fields);if(row.basePaisa!==scale.basePaisa||row.gradePaisa!==scale.gradePaisa||row.maxGrades!==scale.maxGrades)updates.push({scaleId,effectiveMonth,reference,...row});}if(!updates.length)throw Error('कुनै तलबमान परिवर्तन भएको छैन।');if(!confirm(updates.length+' तहको नमुना तलबमान थप्ने हो? खुला तलब फारम पुनः खुल्छ; पुराना सुरक्षित हिसाब बदलिँदैनन्।'))return;demo.addScaleRevisions(updates);showHistory();showScale();el('scaleRevisionMessage').textContent='नयाँ नमुना संस्करण थपियो। '+updates.length+' तह संशोधन भयो। पहिलेको तलबमान यथावत् छ।';el('psLoad').click();}catch(e){el('scaleRevisionMessage').textContent=e.message;}});
showScale();showHistory();

}
