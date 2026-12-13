// Review table based on CIT life insurance management procedure, Annex 2.
// Printed form fields, NOT an approved portal import schema. No rates inferred.
// Keep additional premium distinct from employee regular withholding.
const fail=()=>{throw Error('शिक्षक बीमा फाँटवारीको रुजु विवरण मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const c=a+b;if(!money(c))fail();return c;};
const paisa=x=>{if(typeof x!=='number'||!Number.isFinite(x))fail();const p=Math.round(x*100);if(!money(p)||Math.abs(x-p/100)>1e-9)fail();return p;};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9/-]{0,39}$/.test(x);
const text=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export function teacherInsuranceFatwariReview({report,month,office,details}){
 if(report?.fundId!=='teacherInsurance'||report.filename!=='entry-draft-teacherInsurance-'+month+'.xlsx'||!/^2083-(0[4-9]|1[0-2])$|^2084-0[1-3]$/.test(month)||report.officialImportVerified!==false||report.uploadReady!==false||report.postingAuthorized!==false||report.paymentAuthorized!==false||!Array.isArray(report.rows)||!report.rows.length||report.rows.length>200||report.participantCount!==report.rows.length||report.identifierCount!==report.rows.length||report.missingIdentifierCount!==0||!exact(office,['name','address','code','phone','formDate','depositDate','bankName','depositPaisa','voucherReference'])||!['name','address','phone','bankName','voucherReference'].every(k=>text(office[k]))||!id(office.code)||!money(office.depositPaisa)||!office.depositPaisa||![office.formDate,office.depositDate].every(d=>typeof d==='string'&&/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(d))||office.depositDate.slice(0,7)<month||office.formDate<office.depositDate||!Array.isArray(details)||details.length!==report.rows.length||![report.employeePaisa,report.employerPaisa,report.totalPaisa].every(money))fail();
 const directory=new Map(),rolls=new Set();
 for(const d of details){
  if(!exact(d,['insuranceId','serviceRoll','regularPaisa','additionalPaisa','code','remarks','membershipStatus'])||!id(d.insuranceId)||directory.has(d.insuranceId.toUpperCase())||!id(d.serviceRoll)||rolls.has(d.serviceRoll.toUpperCase())||!id(d.code)||!money(d.regularPaisa)||!money(d.additionalPaisa)||!['existing','new','transfer'].includes(d.membershipStatus)||!(d.remarks===''||text(d.remarks))||d.membershipStatus!=='existing'&&!text(d.remarks))fail();
  directory.set(d.insuranceId.toUpperCase(),d);rolls.add(d.serviceRoll.toUpperCase());
 }
 let employee=0,employer=0,regular=0,extra=0;const seen=new Set();
 const rows=report.rows.map((r,i)=>{
  if(!Array.isArray(r)||r.length!==7||r[0]!==i+1||!text(r[1])||!text(r[2])||!id(r[3])||seen.has(r[3].toUpperCase()))fail();
  const key=r[3].toUpperCase(),d=directory.get(key);seen.add(key);if(!d||d.insuranceId!==r[3])fail();
  const [e,o,total]=r.slice(4).map(paisa);if(!total||add(e,o)!==total||add(d.regularPaisa,d.additionalPaisa)!==e)fail();
  employee=add(employee,e);employer=add(employer,o);regular=add(regular,d.regularPaisa);extra=add(extra,d.additionalPaisa);
  return [i+1,r[1],r[2],d.serviceRoll,r[3],d.regularPaisa/100,d.additionalPaisa/100,o/100,total/100,d.code,d.remarks];
 });
 const total=add(employee,employer);if(employee!==report.employeePaisa||employer!==report.employerPaisa||total!==report.totalPaisa||office.depositPaisa!==total)fail();
 return {format:'smss-teacher-insurance-fatwari-review-v1',title:'सावधिक जीवन बीमा कोष — अनुसूची २ रुजु मस्यौदा',month,headers:['सि. नं.','पद','नाम, थर','सिटरोल नं.','बीमा परिचयपत्र नं.','मासिक कट्टी रु.','थप कट्टी रु.','सरकारी योगदान रु.','जम्मा रु.','कोड','कैफियत'],rows:[...rows,['','','जम्मा','','',regular/100,extra/100,employer/100,total/100,'','']],metadata:['परीक्षण मस्यौदा — प्रत्यक्ष Import वा भुक्तानी होइन।','कार्यालय: '+office.name+' | '+office.address,'कार्यालय कोड: '+office.code+' | फोन: '+office.phone,'फाँटवारी मिति: '+office.formDate+' | कट्टी महिना: '+month,'बैंक: '+office.bankName+' | दाखिला मिति: '+office.depositDate,'बैंक दाखिला रकम रु. '+total/100+' | प्रमाण: '+office.voucherReference,'थप बीमा शुल्क छुट्टै रुजु गरिएको छ; दर स्वतः कायम गरिएको छैन।'],signatures:['तयार गर्ने','लेखापाल','सदर गर्ने कार्यालय प्रमुख'],sheetName:'Insurance Annex 2 review',filename:'teacher-insurance-fatwari-review-'+month+'.xlsx',regularPaisa:regular,additionalPaisa:extra,employerPaisa:employer,totalPaisa:total,participantCount:rows.length,printedFieldsVerified:true,calendarVerified:false,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false};
}
