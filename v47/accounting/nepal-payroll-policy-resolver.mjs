import {makePayroll2083Draft,monthIndex} from './nepal-payroll-2083.mjs';
// Server-owned profile selection. Browser cannot override the approved basic
// pay, grade, recurring benefits or employer contribution calculation.
export function resolvePayroll2083({schoolId,fiscalYear,config,input,requireFunding=true}){
 const fail=()=>{throw Error('२०८३/८४ को स्वीकृत तलब प्रोफाइल मिलेन।');};
 if(config?.payrollPolicy!=='nepal-2083-v1'||config.schoolId!==schoolId||config.fiscalYear!==fiscalYear||fiscalYear!=='2083/84'||!input||input.schoolId!==schoolId||input.fiscalYear!==fiscalYear||Object.keys(input).some(k=>!['schoolId','fiscalYear','month','staffId','reference','profileId','profileVersion','period','adjustments','funding'].includes(k))||!Array.isArray(config.profiles)||config.profiles.length>500||!Array.isArray(config.staff))fail();
 const staff=config.staff.find(s=>s.id===input.staffId),i=monthIndex(input.month);
 const applicable=config.profiles.filter(p=>p.staffId===input.staffId&&p.active===true&&p.schoolId===schoolId&&p.fiscalYear===fiscalYear&&monthIndex(p.fromMonth)<=i&&monthIndex(p.toMonth)>=i);
 if(applicable.length!==1||applicable[0].id!==input.profileId||applicable[0].version!==input.profileVersion)fail();
 const profile=applicable[0];
 // Monthly additions/corrections must be separately evidenced. The preview
 // engine prohibits overriding a recurring component, grade or incentive.
 const draft=makePayroll2083Draft({schoolId,fiscalYear,month:input.month,staff,profile,period:input.period,reference:input.reference,adjustments:input.adjustments??[],funding:input.funding??[],requireFunding});
 return {source:{...draft.entry,policyInput:{schoolId,fiscalYear,month:input.month,staffId:input.staffId,reference:input.reference,profileId:profile.id,profileVersion:profile.version,period:draft.period,adjustments:input.adjustments??[],funding:draft.funding}},components:draft.components,row:draft.row,profileId:profile.id,profileVersion:profile.version,appointment:profile.appointment,funding:draft.funding,statutoryRatesVerified:false};
}
