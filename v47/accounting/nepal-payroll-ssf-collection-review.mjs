// SOSYS Collection reconciliation only, not an import template or payment.
// Source: https://sosys.ssf.gov.np/manual/collection_manual.pdf
// Portal-calculated amounts are entered from evidence, never guessed from
// an assumed contribution rate. Penalty/arrears are separate review items.
const fail=()=>{throw Error('सामाजिक सुरक्षा कोषको रुजु विवरण मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const c=a+b;if(!money(c))fail();return c;};
const paisa=x=>{if(typeof x!=='number'||!Number.isFinite(x))fail();const p=Math.round(x*100);if(!money(p)||Math.abs(x-p/100)>1e-9)fail();return p;};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9/-]{0,39}$/.test(x);
const text=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export function ssfCollectionReview({report,month,portalRows,penaltyPaisa,arrearsPaisa,portalGrandTotalPaisa,reference}){
 if(report?.fundId!=='ssf'||report.filename!=='entry-draft-ssf-'+month+'.xlsx'||!/^2083-(0[4-9]|1[0-2])$|^2084-0[1-3]$/.test(month)||report.officialImportVerified!==false||report.uploadReady!==false||report.postingAuthorized!==false||report.paymentAuthorized!==false||!Array.isArray(report.rows)||!report.rows.length||report.rows.length>200||report.participantCount!==report.rows.length||report.identifierCount!==report.rows.length||report.missingIdentifierCount!==0||!Array.isArray(portalRows)||portalRows.length!==report.rows.length||![penaltyPaisa,arrearsPaisa,portalGrandTotalPaisa,report.employeePaisa,report.employerPaisa,report.totalPaisa].every(money)||!text(reference))fail();
 const portal=new Map();
 for(const r of portalRows){if(!exact(r,['ssfId','basicGradePaisa','contributionPaisa'])||!id(r.ssfId)||portal.has(r.ssfId.toUpperCase())||!money(r.basicGradePaisa)||!money(r.contributionPaisa))fail();portal.set(r.ssfId.toUpperCase(),r);}
 const seen=new Set();let employee=0,employer=0,calculated=0,matched=0;
 const rows=report.rows.map(r=>{
  if(!Array.isArray(r)||r.length!==6||!id(r[0])||!text(r[1])||seen.has(r[0].toUpperCase()))fail();
  const key=r[0].toUpperCase(),p=portal.get(key);seen.add(key);if(!p||p.ssfId!==r[0])fail();
  const [basic,e,o,total]=r.slice(2).map(paisa);if(!basic||!total||add(e,o)!==total)fail();
  employee=add(employee,e);employer=add(employer,o);calculated=add(calculated,p.contributionPaisa);
  const same=basic===p.basicGradePaisa&&total===p.contributionPaisa;if(same)matched++;
  return [r[0],r[1],basic/100,p.basicGradePaisa/100,e/100,o/100,total/100,p.contributionPaisa/100,(p.contributionPaisa-total)/100,same?'मिल्यो':'फरक'];
 });
 if(employee!==report.employeePaisa||employer!==report.employerPaisa||add(employee,employer)!==report.totalPaisa)fail();
 const expectedGrand=add(add(calculated,penaltyPaisa),arrearsPaisa);
 const grandMatches=expectedGrand===portalGrandTotalPaisa;
 const contributionMatches=matched===rows.length;
 const requiresSeparateReview=penaltyPaisa>0||arrearsPaisa>0;
 return {format:'smss-ssf-collection-review-v1',title:'SSF Collection — रकम रुजु मस्यौदा',month,headers:['SSFID','Contributor Name','Basic + Grade (Payroll)','Basic + Grade (SOSYS)','Employee','Employer','Payroll Amount','SOSYS Amount','Difference','Review'],rows,metadata:['परीक्षण रुजु मात्र। SOSYS मा Import वा भुक्तानी नगर्नुहोस्।','रुजु प्रमाण: '+reference,'स्वीकृत तलब कट्टी रु. '+report.totalPaisa/100,'पोर्टल योगदान रु. '+calculated/100,'जरिवाना रु. '+penaltyPaisa/100+' | बक्यौता रु. '+arrearsPaisa/100,'पोर्टल Grand Total रु. '+portalGrandTotalPaisa/100+' | रुजु गणना रु. '+expectedGrand/100,'जरिवाना र बक्यौता तलब खर्चमा स्वतः थपिएका छैनन्।'],sheetName:'SSF Collection review',filename:'ssf-collection-review-'+month+'.xlsx',matchedCount:matched,participantCount:rows.length,payrollPaisa:report.totalPaisa,portalContributionPaisa:calculated,penaltyPaisa,arrearsPaisa,portalGrandTotalPaisa,expectedGrandPaisa:expectedGrand,grandMatches,contributionMatches,requiresSeparateReview,reconciled:grandMatches&&contributionMatches&&!requiresSeparateReview,officialImportVerified:false,uploadReady:false,paymentAuthorized:false,postingAuthorized:false};
}
