// Display-only journal report, amounts are in NPR, never actual postings.
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const roles={'salary-expense':'कुल तलब खर्च','employer-contribution-expense':'संस्थागत योगदान खर्च','net-salary-payable':'खुद तलब दायित्व','bank-clearing':'बैंक फर्छ्योट'};
const reasons={'bank-evidence-not-approved':'बैंक प्रमाण स्वीकृति बाँकी','fund-evidence-not-approved':'कोष प्रमाण स्वीकृति बाँकी','accounting-treatment-unverified':'लेखा शीर्षक पुष्टि बाँकी'};
function name(r){if(Object.hasOwn(roles,r))return roles[r];const f=FUND_SCHEDULES.find(f=>'deduction-payable:'+f.id===r);if(!f)throw Error('खाता भूमिका मिलेन।');return f.name+' — दायित्व';}
export function payrollJournalSheet(d){
 if(d?.format!=='smss-payroll-journal-preview-v1'||d.emulatorOnly!==true||d.postingAuthorized!==false||d.paymentAuthorized!==false||d.accountMappingVerified!==false||!Array.isArray(d.settlements)||!Array.isArray(d.outstanding))throw Error('तलब भौचर मिलेन।');
 const rows=[];
 for(const v of [d.recognition,...d.settlements]){
  rows.push(...v.lines.map((l,i)=>[i?'':v.id,i?'':v.date??'मिति पुष्टि बाँकी',i?'':v.description,name(l.accountRole),l.debitPaisa/100,l.creditPaisa/100,'']));
  rows.push(['','','भौचर जम्मा','',v.totalDebitPaisa/100,v.totalCreditPaisa/100,'']);
 }
 for(const r of d.outstanding)rows.push(['','','फर्छ्योट बाँकी',name(r.accountRole),'','',r.amountPaisa/100+' — '+(reasons[r.reason]??'पुष्टि बाँकी')]);
 const fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
 return {title:'तलब गोश्वारा भौचर — परीक्षण मस्यौदा',headers:['मस्यौदा सन्दर्भ','मिति','विवरण','प्रस्तावित खाता भूमिका','डेबिट रु.','क्रेडिट रु.','बाँकी / कैफियत'],rows,metadata:['कुल तलब लागत रु. '+fmt(d.totalCostPaisa),'स्वीकृत प्रमाणअनुसार प्रस्तावित फर्छ्योट रु. '+fmt(d.settledPaisa),'फर्छ्योट बाँकी रु. '+fmt(d.outstandingPaisa),'दायित्वमा आधारित अवधारणात्मक हिसाब मात्र — सरकारी खाता कोड, लेखा आधार र वास्तविक भुक्तानी पुष्टि बाँकी।',...d.blockers],sheetName:'Payroll journal draft',filename:'payroll-journal-draft-'+d.month+'.xlsx'};
}
