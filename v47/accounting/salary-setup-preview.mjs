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
for(const scale of TEACHER_SCALE_2083)option(el('scaleRevisionLevel'),scale.id,scale.name);
for(let i=1;i<12;i++){const month=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');option(el('scaleRevisionMonth'),month,month);}
function showScale(){const scale=demo.scaleForMonth(el('scaleRevisionLevel').value,el('scaleRevisionMonth').value);el('scaleRevisionBase').value=String(scale.basePaisa/100);el('scaleRevisionGrade').value=String(scale.gradePaisa/100);el('scaleRevisionMax').value=String(scale.maxGrades);el('scaleRevisionReference').value='';}
function showHistory(){const root=el('scaleRevisionHistory');root.replaceChildren();for(const row of demo.scaleHistory()){const p=document.createElement('p');p.textContent=row.name+' · '+row.effectiveMonth+' · मूल रु. '+money(row.basePaisa)+' · प्रति ग्रेड रु. '+money(row.gradePaisa)+' · अधिकतम '+row.maxGrades+' ग्रेड · संस्करण '+row.revision;root.append(p);}}
el('scaleRevisionLevel').addEventListener('change',showScale);el('scaleRevisionMonth').addEventListener('change',showScale);
el('scaleRevisionForm').addEventListener('submit',e=>{e.preventDefault();if(busy)return;try{const base=amountToPaisa(el('scaleRevisionBase').value.trim()),g=el('scaleRevisionGrade').value.trim(),grade=/^(?:0|0\.0{1,2})$/.test(g)?0:amountToPaisa(g),max=Number(el('scaleRevisionMax').value),reference=el('scaleRevisionReference').value.trim();if(!confirm('नमुना नयाँ तलबमान थप्दा खुला तलब फारम पुनः खुल्छ। पुराना सुरक्षित नमुना हिसाब बदलिँदैनन्। जारी राख्ने?'))return;demo.addScaleRevision({scaleId:el('scaleRevisionLevel').value,effectiveMonth:el('scaleRevisionMonth').value,basePaisa:base,gradePaisa:grade,maxGrades:max,reference});showHistory();el('scaleRevisionMessage').textContent='नयाँ नमुना संस्करण थपियो। पहिलेको तलबमान यथावत् छ।';el('psLoad').click();}catch(e){el('scaleRevisionMessage').textContent=e.message;}});
showScale();showHistory();

}
