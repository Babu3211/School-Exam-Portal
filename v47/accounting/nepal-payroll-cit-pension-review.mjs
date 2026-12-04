// CIT voluntary Citizen Pension Scheme: internal contribution review, not a
// certified official import format. Official program describes monthly,
// quarterly, half-yearly and annual contributions; amended procedure text
// and current rates/eligibility remain unverified.
// https://www.nlk.org.np/program/citizen-pension-scheme
const fail=()=>{throw Error('नागरिक पेन्सन योगदान रुजु विवरण मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const c=a+b;if(!money(c))fail();return c;};
const paisa=x=>{if(typeof x!=='number'||!Number.isFinite(x))fail();const p=Math.round(x*100);if(!money(p)||Math.abs(x-p/100)>1e-9)fail();return p;};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9/-]{0,79}$/.test(x);
const text=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const date=x=>typeof x==='string'&&/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x);
const monthIndex=x=>typeof x==='string'&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(x)?Number(x.slice(0,4))*12+Number(x.slice(5))-1:NaN;
const periods={monthly:1,quarterly:3,halfYearly:6,yearly:12};
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export function citizenPensionContributionReview({report,month,details,deposit=null}){
 if(report?.fundId!=='citPension'||report.filename!=='entry-draft-citPension-'+month+'.xlsx'||!/^2083-(0[4-9]|1[0-2])$|^2084-0[1-3]$/.test(month)||report.officialImportVerified!==false||report.uploadReady!==false||report.postingAuthorized!==false||report.paymentAuthorized!==false||!Array.isArray(report.rows)||!report.rows.length||report.rows.length>200||report.participantCount!==report.rows.length||report.identifierCount!==report.rows.length||report.missingIdentifierCount!==0||!Array.isArray(details)||details.length!==report.rows.length||![report.employeePaisa,report.employerPaisa,report.totalPaisa].every(money))fail();
 const directory=new Map();
 for(const d of details){
  if(!exact(d,['memberId','frequency','fromMonth','toMonth','consentedPaisa','consentReference','employerAuthorization'])||!id(d.memberId)||directory.has(d.memberId.toUpperCase())||!Object.hasOwn(periods,d.frequency)||!money(d.consentedPaisa)||!text(d.consentReference)||!(d.employerAuthorization===''||text(d.employerAuthorization)))fail();
  const first=monthIndex(d.fromMonth),last=monthIndex(d.toMonth),selected=monthIndex(month);
  if(!Number.isFinite(first)||!Number.isFinite(last)||last-first+1!==periods[d.frequency]||selected<first||selected>last)fail();
  directory.set(d.memberId.toUpperCase(),d);
 }
 let employee=0,employer=0;const seen=new Set();
 const rows=report.rows.map((r,i)=>{
  if(!Array.isArray(r)||r.length!==7||r[0]!==i+1||!text(r[2])||!id(r[3])||seen.has(r[3].toUpperCase()))fail();
  const key=r[3].toUpperCase(),d=directory.get(key);seen.add(key);if(!d||d.memberId!==r[3])fail();
  const [e,o,t]=r.slice(4).map(paisa);if(!t||add(e,o)!==t||e!==d.consentedPaisa||o>0&&!text(d.employerAuthorization))fail();
  employee=add(employee,e);employer=add(employer,o);
  return [r[3],r[2],d.frequency,d.fromMonth,d.toMonth,e/100,o/100,t/100,d.consentReference,d.employerAuthorization];
 });
 const total=add(employee,employer);if(employee!==report.employeePaisa||employer!==report.employerPaisa||total!==report.totalPaisa)fail();
 if(deposit!==null&&(!exact(deposit,['depositDate','confirmedPaisa','reference'])||!date(deposit.depositDate)||deposit.depositDate.slice(0,7)<month||deposit.confirmedPaisa!==total||!text(deposit.reference)))fail();
 const metadata=['परीक्षण रुजु मात्र — प्रत्यक्ष Import वा भुक्तानी होइन।','तलब कट्टी महिना: '+month+' | स्वीकृत रकम रु. '+total/100,'योगदान अवधि प्रमाणबाट राखिएको छ; अन्य महिनाको रकम स्वतः गुणा वा जोड गरिएको छैन।','नागरिक पेन्सन र सरकारी योगदानमा आधारित निवृत्तभरण अलग हुन्।','रोजगारदाता योगदान भए लिखित स्वीकृति आवश्यक; यसले वैधानिक पात्रता प्रमाणित गर्दैन।','हालको दर, पात्रता, संशोधित कार्यविधि र पोर्टल नमुना पुष्टि बाँकी।'];
 if(deposit)metadata.push('दाखिला मिति: '+deposit.depositDate+' | प्रमाण: '+deposit.reference);
 else metadata.push('दाखिला प्रमाण बाँकी।');
 return {format:'smss-cit-pension-contribution-review-v1',title:'नागरिक पेन्सन — स्वैच्छिक योगदान रुजु मस्यौदा',month,headers:['पेन्सन सदस्य नं.','कर्मचारी','योगदान आवृत्ति','अवधि सुरु','अवधि अन्त्य','कर्मचारी कट्टी रु.','संस्था योगदान रु.','जम्मा रु.','मञ्जुरी प्रमाण','संस्था योगदान स्वीकृति'],rows,metadata,sheetName:'Citizen pension review',filename:'cit-pension-'+(deposit?'deposit-review-':'entry-review-')+month+'.xlsx',employeePaisa:employee,employerPaisa:employer,totalPaisa:total,participantCount:rows.length,stage:deposit?'deposit-review':'entry-review',calendarVerified:false,statutoryRatesVerified:false,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false};
}
