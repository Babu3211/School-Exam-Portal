// Explicitly page-scoped, nonofficial auxiliary report export.
export function auxiliaryExcelPage(page){
 if(!page||page.format!=='smss-auxiliary-page-v1'||page.emulatorOnly!==true||page.postingAuthorized!==false||page.paymentAuthorized!==false||page.view!=='register'||!['inventory','payroll'].includes(page.module)||!/^\d{9}$/.test(page.schoolId)||!/^\d{4}\/\d{2}$/.test(page.fiscalYear)||!Number.isSafeInteger(page.revision)||!Array.isArray(page.rows)||page.rows.length>50)throw Error('स्वीकृत परीक्षण रिपोर्ट आवश्यक छ।');
 const prefix=['परीक्षण — हालको पृष्ठ मात्र; आधिकारिक होइन',page.schoolId,page.fiscalYear,page.revision];
 const money=p=>{if(!Number.isSafeInteger(p)||p<0)throw Error('रकम मिलेन।');return p/100;};
 const quantity=q=>{if(!Number.isSafeInteger(q)||q<0)throw Error('परिमाण मिलेन।');return q;};
 if(page.module==='inventory')return {headers:['स्थिति','विद्यालय','आर्थिक वर्ष','संशोधन','सामान','एकाइ','स्टोरमा','जिम्मामा','कुल बाँकी','खपत','मिनाहा','खरिद रु.'],rows:page.rows.map(r=>[...prefix,r.name,r.unit,...['warehouseQty','assignedQty','totalOnHandQty','consumedQty','disposedQty'].map(k=>quantity(r[k])),money(r.purchasePaisa)]),sheetName:'Inventory page',filename:'inventory-page-'+page.fiscalYear.replace('/','-')+'.xlsx'};
 return {headers:['स्थिति','विद्यालय','आर्थिक वर्ष','संशोधन','महिना','कर्मचारी','तलब रु.','भत्ता रु.','कुल रु.','कट्टी रु.','खुद तलब रु.','विद्यालय योगदान रु.','कुल लागत रु.'],rows:page.rows.map(r=>[...prefix,r.month,r.staffName,...['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'].map(k=>money(r[k]))]),sheetName:'Payroll page',filename:'payroll-page-'+page.fiscalYear.replace('/','-')+'.xlsx'};
}
