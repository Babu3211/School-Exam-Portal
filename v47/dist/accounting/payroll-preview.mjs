// Monthly payroll arithmetic only. All amounts supplied manually in integer paisa; no statutory rate calculation, payment, journal posting or employee-data access.
export function previewPayroll({schoolId,fiscalYear,month,staff,components,entries}){
 const fail=m=>{throw Error(m)},id=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x,txt=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500,amt=x=>Number.isSafeInteger(x)&&x>=0;
 const add=(a,b)=>{const n=a+b;if(!amt(n))fail("रकमको सीमा नाघ्यो।");return n};
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)fail("विद्यालय वा आर्थिक वर्ष मिलेन।");
 const yr=Number(fiscalYear.slice(0,4));
 if(typeof month!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))fail("तलबको महिना छान्नुहोस्।");
 const [y,m]=month.split("-").map(Number);if(!((y===yr&&m>=4)||(y===yr+1&&m<=3)))fail("महिना आर्थिक वर्षभित्र हुनुपर्छ।");
 if(![staff,components,entries].every(Array.isArray))fail("तलब विवरण मिलेन।");
 const people=new Map(),catalog=new Map();
 for(const p of staff){if(!p||!id(p.id)||people.has(p.id)||p.schoolId!==schoolId||p.active!==true||!txt(p.name))fail("यस विद्यालयको सक्रिय कर्मचारी छान्नुहोस्।");people.set(p.id,p)}
 for(const c of components){if(!c||!id(c.id)||catalog.has(c.id)||c.schoolId!==schoolId||c.fiscalYear!==fiscalYear||c.active!==true||!txt(c.name)||!["earning","deduction","employerContribution"].includes(c.type))fail("तलब शीर्षक मिलेन।");catalog.set(c.id,c)}
 const seen=new Set(),rows=[],totals={basicPaisa:0,allowancePaisa:0,grossPaisa:0,deductionPaisa:0,netPaisa:0,employerContributionPaisa:0,totalEmployerCostPaisa:0};
 for(const e of entries){
  if(!e||e.schoolId!==schoolId||e.fiscalYear!==fiscalYear||e.month!==month||!people.has(e.staffId)||seen.has(e.staffId)||!amt(e.basicPaisa)||!Array.isArray(e.lines)||!txt(e.reference))fail("कर्मचारीको मासिक तलब विवरण मिलेन।");
  seen.add(e.staffId);let allowancePaisa=0,deductionPaisa=0,employerContributionPaisa=0;const used=new Set(),lines=[];
  for(const l of e.lines){
   const c=catalog.get(l?.componentId);
   if(!c||used.has(c.id)||!amt(l.amountPaisa))fail("तलब वा कट्टी शीर्षक दोहोरियो वा रकम मिलेन।");
   used.add(c.id);
   if(c.type==="earning")allowancePaisa=add(allowancePaisa,l.amountPaisa);
   if(c.type==="deduction")deductionPaisa=add(deductionPaisa,l.amountPaisa);
   if(c.type==="employerContribution")employerContributionPaisa=add(employerContributionPaisa,l.amountPaisa);
   lines.push({componentId:c.id,name:c.name,type:c.type,amountPaisa:l.amountPaisa});
  }
  const grossPaisa=add(e.basicPaisa,allowancePaisa);
  if(deductionPaisa>grossPaisa)fail("कट्टी कुल तलबभन्दा बढी हुन मिल्दैन।");
  const netPaisa=grossPaisa-deductionPaisa,totalEmployerCostPaisa=add(grossPaisa,employerContributionPaisa);
  const row={staffId:e.staffId,staffName:people.get(e.staffId).name,reference:e.reference,basicPaisa:e.basicPaisa,allowancePaisa,grossPaisa,deductionPaisa,netPaisa,employerContributionPaisa,totalEmployerCostPaisa,lines,status:"draft"};
  for(const k of Object.keys(totals))totals[k]=add(totals[k],row[k]);
  rows.push(row);
 }
 return {schoolId,fiscalYear,month,previewOnly:true,postingAuthorized:false,paymentAuthorized:false,officialReport:false,statutoryRatesVerified:false,rows,totals,missingStaffIds:[...people.keys()].filter(x=>!seen.has(x))};
}
