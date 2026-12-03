// Read-only bridge for the direct Spark monthly salary records.
// Never writes a voucher, reserves quota, or certifies an official economic code.
// The caller must obtain the source records and school-specific approved chart
// through independently verified server reads before any future executor uses it.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const deny=()=>{throw Error('तलब, बैंक प्रमाण, बजेट वा लेखा शीर्षक मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const school=x=>typeof x==='string'&&/^\d{9}$/.test(x);
const ref=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!money(n))deny();return n;};
const sum=a=>a.reduce(add,0);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const fy='2083/84';
const componentTypes=new Map(PAYROLL_COMPONENTS.filter(c=>c.id!=='grade').map(c=>[c.id,c.type]));
const mapKeys=(o,type)=>o&&Object.getPrototypeOf(o)===Object.prototype&&Object.entries(o).every(([k,v])=>componentTypes.get(k)===type&&money(v));
const scoped=(a,m)=>a?.schoolId===m.schoolId&&a.fiscalYear===m.fiscalYear&&a.monthId===m.monthId&&a.makerUid===m.makerUid&&a.approverUid===m.approverUid;
const periodStart=p=>['2083-04','2083-05','2083-06','2083-07','2083-08','2083-09','2083-10','2083-11','2083-12','2084-01','2084-02','2084-03'][p-1];
export const PAYROLL_MAPPING_REQUIRED_COLUMNS=Object.freeze(['role','accountId','economicCode','fundingSourceId','evidenceReference']);
export function projectDirectPayrollVoucher({month:m,review:r,bankEvidence:b,bankReview:br,chart}){
 if(m?.schema!=='browser-salary-month-proposal-v1'||!school(m.schoolId)||m.fiscalYear!==fy||!id(m.staffId)||!id(m.makerUid)||!id(m.approverUid)||m.makerUid===m.approverUid||!Number.isInteger(m.period)||m.period<1||m.period>12)deny();
 const base='2083-84-'+m.staffId+'-'+String(m.period).padStart(2,'0');
 if(![base,...[1,2,3].map(i=>base+'-r'+i)].includes(m.monthId)||!scoped(r,m)||r.schema!=='browser-salary-month-review-v1'||r.decision!=='approve'||!scoped(b,m)||b.schema!=='browser-salary-bank-evidence-v1'||b.evidenceId!==base||b.staffId!==m.staffId||b.period!==m.period||!ref(b.bankReference)||!scoped(br,m)||br.schema!=='browser-salary-bank-evidence-review-v1'||br.evidenceId!==base||br.decision!=='approve')deny();
 if(typeof b.depositDate!=='string'||!/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(b.depositDate)||b.depositDate<periodStart(m.period)+'-01')deny();
 if(!['basePlusGradePaisa','earningPaisa','deductionPaisa','employerPaisa','grossPaisa','netPaisa','totalCostPaisa'].every(k=>money(m[k]))||!m.basePlusGradePaisa||!m.netPaisa||b.amountPaisa!==m.netPaisa||!mapKeys(m.earnings,'earning')||!mapKeys(m.deductions,'deduction')||!mapKeys(m.employer,'employerContribution'))deny();
 if(sum(Object.values(m.earnings))!==m.earningPaisa||sum(Object.values(m.deductions))!==m.deductionPaisa||sum(Object.values(m.employer))!==m.employerPaisa||add(m.basePlusGradePaisa,m.earningPaisa)!==m.grossPaisa||add(m.netPaisa,m.deductionPaisa)!==m.grossPaisa||add(m.grossPaisa,m.employerPaisa)!==m.totalCostPaisa)deny();
 // A generic salary label is insufficient: every used expense component needs
 // its own approved account/source mapping. Base+grade is indivisible here.
 if(chart?.schoolId!==m.schoolId||chart.fiscalYear!==fy||!ref(chart.classificationReference)||!ref(chart.budgetReference)||!ref(chart.accountingBasisReference)||chart.basis!=='school-cash-payment'||!Array.isArray(chart.accounts)||chart.accounts.length>150||!Array.isArray(chart.mappings)||chart.mappings.length>100||!Array.isArray(chart.budgets)||chart.budgets.length>150)deny();
 const accounts=new Map(),mappings=new Map(),budgets=new Map();
 for(const a of chart.accounts){
  if(!exact(a,['accountId','schoolId','type','active'])||!id(a.accountId)||accounts.has(a.accountId)||a.schoolId!==m.schoolId||a.active!==true||!['expense','bank','liability'].includes(a.type))deny();accounts.set(a.accountId,a);
 }
 for(const row of chart.mappings){
  if(!exact(row,PAYROLL_MAPPING_REQUIRED_COLUMNS)||!ref(row.role)||mappings.has(row.role)||!accounts.has(row.accountId)||!ref(row.evidenceReference))deny();
  const type=accounts.get(row.accountId).type;
  if(type==='expense'?(!/^[0-9]{5}$/.test(row.economicCode)||!id(row.fundingSourceId)):(row.economicCode!==null||row.fundingSourceId!==null))deny();
  mappings.set(row.role,row);
 }
 for(const budget of chart.budgets){
  if(!exact(budget,['accountId','economicCode','fundingSourceId','availablePaisa','evidenceReference'])||accounts.get(budget.accountId)?.type!=='expense'||!/^\d{5}$/.test(budget.economicCode)||!id(budget.fundingSourceId)||!money(budget.availablePaisa)||!ref(budget.evidenceReference))deny();
  const k=budget.accountId+'/'+budget.economicCode+'/'+budget.fundingSourceId;if(budgets.has(k))deny();budgets.set(k,budget.availablePaisa);
 }
 const lines=[],used=new Map();
 function line(role,type,amount){
  if(!amount)return;const a=mappings.get(role);if(!a||accounts.get(a.accountId)?.type!==type)deny();
  if(type==='expense'){
   const k=a.accountId+'/'+a.economicCode+'/'+a.fundingSourceId,n=add(used.get(k)??0,amount);if(!budgets.has(k)||n>budgets.get(k))deny();used.set(k,n);
  }
  lines.push({role,accountId:a.accountId,economicCode:a.economicCode,fundingSourceId:a.fundingSourceId,debitPaisa:type==='expense'?amount:0,creditPaisa:type==='expense'?0:amount});
 }
 line('expense:basePlusGrade','expense',m.basePlusGradePaisa);
 for(const [k,v] of Object.entries(m.earnings))line('expense:'+k,'expense',v);
 for(const [k,v] of Object.entries(m.employer))line('expense:'+k,'expense',v);
 line('bank:netSalary','bank',m.netPaisa);
 let assignedD=0,assignedE=0;
 for(const f of FUND_SCHEDULES){
  const d=sum(f.employee.map(k=>m.deductions[k]??0)),e=sum(f.employer.map(k=>m.employer[k]??0));
  if(!d&&!e)continue;
  // A generic loan/other/legacy CIT label cannot establish liability treatment.
  if(['loan','other','citLegacy'].includes(f.id))deny();
  assignedD=add(assignedD,d);assignedE=add(assignedE,e);line('payable:'+f.id,'liability',add(d,e));
 }
 if(assignedD!==m.deductionPaisa||assignedE!==m.employerPaisa||sum(lines.map(l=>l.debitPaisa))!==m.totalCostPaisa||sum(lines.map(l=>l.creditPaisa))!==m.totalCostPaisa)deny();
 return {format:'smss-direct-payroll-voucher-candidate-v1',schoolId:m.schoolId,fiscalYear:fy,monthId:m.monthId,voucherKey:base,date:b.depositDate,lines,totalDebitPaisa:m.totalCostPaisa,totalCreditPaisa:m.totalCostPaisa,bankCreditPaisa:m.netPaisa,remainingPayablesPaisa:add(m.deductionPaisa,m.employerPaisa),balanced:true,previewOnly:true,sourceRecordsIndependentlyVerified:false,officialMappingVerified:false,bankEvidenceExternallyVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
