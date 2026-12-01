// Only a verified School Admin may see this sample workspace.
// All calculations and profile drafts remain in browser memory.
import {mountPayrollSettings} from './nepal-payroll-settings-ui.mjs';
import {createSalarySetupSample,SAMPLE_SALARY_SCOPE} from './salary-setup-sample.mjs';
const demo=createSalarySetupSample(),count=document.getElementById('sampleCount');
let busy=false;
const context={scope:SAMPLE_SALARY_SCOPE,session:{role:'accountant'}};
const refreshCount=()=>{count.textContent='नमुना सेटिङ: '+demo.count()+' / '+demo.staffCount+' कर्मचारी वर्ग';};
const ui=mountPayrollSettings({sampleOnly:true,getContext:()=>context,isBusy:()=>busy,lock:value=>{busy=value;for(const el of document.querySelectorAll('#payrollSettings button'))el.disabled=value;},request:async(route,input)=>{const result=demo.request(route,input);refreshCount();return result;}});
ui.show();document.getElementById('payrollSettings').open=true;refreshCount();document.getElementById('psLoad').click();
