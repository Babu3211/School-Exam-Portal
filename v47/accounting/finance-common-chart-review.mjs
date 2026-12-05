import {readV47StudentXlsx} from '../read-v47-student-xlsx.mjs';
// School-specific chart onboarding. No default economic codes, no writes.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {boundedSummary} from './finance-bounded-ordinary.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=()=>{throw Error('खाता, स्रोतगत बजेट वा प्रमाण मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const ref=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const code=x=>typeof x==='string'&&/^\d{5}$/.test(x);
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!money(n))fail();return n;};
const funds=FUND_SCHEDULES.filter(x=>!['loan','other','citLegacy'].includes(x.id));
const roles=new Map([['expense:basePlusGrade','expense'],...PAYROLL_COMPONENTS.filter(x=>x.id!=='grade'&&['earning','employerContribution'].includes(x.type)).map(x=>['expense:'+x.id,'expense']),['bank:netSalary','bank'],...funds.flatMap(f=>[['payable:'+f.id,'liability'],['bank:remit:'+f.id,'bank']])]);
export const COMMON_MAPPING_HEADERS=Object.freeze(['role','accountId','economicCode','fundingSourceId','evidenceReference']);
export const COMMON_BUDGET_HEADERS=Object.freeze(['accountId','economicCode','fundingSourceId','availablePaisa','evidenceReference']);
export const COMMON_BUDGET_RUPEE_HEADERS=Object.freeze(['accountId','economicCode','fundingSourceId','availableRupees','evidenceReference']);
const scope=year=>{boundedSummary(year);if(year.fiscalYear!=='2083/84')fail();return {schoolId:year.schoolId,fiscalYear:year.fiscalYear};};
const tuple=(row,width)=>Array.isArray(row)&&row.length===width;
const key=(a,c,f)=>a+'/'+c+'/'+f;
export function commonChartSetupTemplates(year){
 const s=scope(year),rows=[...roles.keys()].map(r=>[r,'','','','']);
 const budgets=year.budgets.map(b=>[b.accountId,'','','','']);
 const accounts=year.accounts.filter(a=>['expense','bank','liability'].includes(a.type)).map(a=>[a.id,a.name,a.type]);
 const prefix='chart-review-'+s.schoolId+'-2083-84-';
 return { ...s,files:[
  {filename:prefix+'mapping.xlsx',blob:excelWorkbook(COMMON_MAPPING_HEADERS,rows,{sheetName:'Mapping'})},
  {filename:prefix+'budget-rupees.xlsx',blob:excelWorkbook(COMMON_BUDGET_RUPEE_HEADERS,budgets,{sheetName:'Budget'})},
  {filename:prefix+'accounts.xlsx',blob:excelWorkbook(['accountId','name','type'],accounts,{sheetName:'Accounts'})}
 ],instructions:'Review only. Enter approved economic codes as text, budget in rupees (up to two decimal places); existing availablePaisa templates retain integer paisa, and source references. Blank mapping rows may be omitted; repeat an expense account in Budget for each distinct code/source. Never upload this template to a government portal.',previewOnly:true,officialMappingVerified:false,executionAllowed:false};
}
export function reviewCommonChartRows({year,mappingRows,budgetRows,classificationReference,budgetReference,accountingBasisReference}){
 const s=scope(year);
 if(![classificationReference,budgetReference,accountingBasisReference].every(ref)||!Array.isArray(mappingRows)||mappingRows.length>100||!Array.isArray(budgetRows)||budgetRows.length>150)fail();
 const accounts=year.accounts.filter(a=>a.active===true&&['expense','bank','liability'].includes(a.type)).map(a=>({accountId:a.id,schoolId:s.schoolId,type:a.type,active:true})),byAccount=new Map(accounts.map(a=>[a.accountId,a]));
 const mappings=[],budgets=[],seenRoles=new Set(),seenBudgets=new Set(),usedBudget=new Set(),accountAllocated=new Map();
 for(const row of budgetRows){
  if(!tuple(row,5))fail();
  const [accountId,economicCode,fundingSourceId,availablePaisa,evidenceReference]=row;
  if(byAccount.get(accountId)?.type!=='expense'||!code(economicCode)||!id(fundingSourceId)||!money(availablePaisa)||!ref(evidenceReference))fail();
  const k=key(accountId,economicCode,fundingSourceId);
  if(seenBudgets.has(k))fail();seenBudgets.add(k);
  accountAllocated.set(accountId,add(accountAllocated.get(accountId)??0,availablePaisa));
  budgets.push({accountId,economicCode,fundingSourceId,availablePaisa,evidenceReference});
 }
 for(const [accountId,allocated] of accountAllocated){
  const b=year.budgets.find(x=>x.accountId===accountId),t=year.totals.find(x=>x.accountId===accountId);
  if(!b||!t||allocated>b.approvedPaisa-t.debitPaisa)fail();
 }
 for(const row of mappingRows){
  if(!tuple(row,5))fail();
  const [role,accountId,rawCode,rawSource,evidenceReference]=row;
  if(!roles.has(role)||seenRoles.has(role)||byAccount.get(accountId)?.type!==roles.get(role)||!ref(evidenceReference))fail();
  seenRoles.add(role);
  const expense=roles.get(role)==='expense',economicCode=expense?rawCode:null,fundingSourceId=expense?rawSource:null;
  if(expense){
   if(!code(economicCode)||!id(fundingSourceId)||!seenBudgets.has(key(accountId,economicCode,fundingSourceId)))fail();
   usedBudget.add(key(accountId,economicCode,fundingSourceId));
  }else if(!['',null].includes(rawCode)||!['',null].includes(rawSource))fail();
  mappings.push({role,accountId,economicCode,fundingSourceId,evidenceReference});
 }
 if([...seenBudgets].some(k=>!usedBudget.has(k))||!seenRoles.has('expense:basePlusGrade')||!seenRoles.has('bank:netSalary'))fail();
 const chart={...s,basis:'school-cash-payment',classificationReference,budgetReference,accountingBasisReference,accounts,mappings,budgets};
 return {chart,unmappedRoles:[...roles.keys()].filter(r=>!seenRoles.has(r)),ordinaryRevision:year.revision,previewOnly:true,officialMappingVerified:false,approvalVerified:false,postingAuthorized:false,executionAllowed:false};
}

// Reuse the bounded V47 XLSX parser; never silently round or pad economic codes.
async function chartSheet(file,headers,maxDataRows,alternateHeaders=null){
 if(typeof file?.name!=='string'||!/\.xlsx$/i.test(file.name))fail();
 const table=await readV47StudentXlsx(file,{columns:headers.length,maxDataRows,textColumns:[headers.indexOf('economicCode')+1]});
 const matches=expected=>expected&&table[0].length===expected.length&&table[0].every((x,i)=>x===expected[i]);
 const selected=matches(headers)?headers:matches(alternateHeaders)?alternateHeaders:null;
 if(!selected)fail();
 // Template rows with only the role/account populated are unused placeholders.
 // Any other partially filled row goes through strict review and is rejected.
 return {headers:selected,rows:table.slice(1).filter(row=>row.slice(1).some(x=>x!==''))};
}
export async function reviewCommonChartFiles({year,mappingFile,budgetFile,classificationReference,budgetReference,accountingBasisReference}){
 const {rows:mappingRows}=await chartSheet(mappingFile,COMMON_MAPPING_HEADERS,100);
 const budgetSheet=await chartSheet(budgetFile,COMMON_BUDGET_HEADERS,150,COMMON_BUDGET_RUPEE_HEADERS);
 const inRupees=budgetSheet.headers===COMMON_BUDGET_RUPEE_HEADERS;
 const budgetRows=budgetSheet.rows.map(row=>{
  const raw=row[3];
  if(typeof raw!=='string'||raw.length>19)fail();
  // The exact header selects the unit. Never infer it from a value or filename.
  // Decimal text is converted by integer arithmetic, not rounded binary floats.
  if(!(inRupees?/^(0|[1-9]\d*)(\.\d{1,2})?$/:/^(0|[1-9]\d*)$/).test(raw))fail();
  const [whole,fraction='']=raw.split('.');
  const paisa=inRupees?BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0')):BigInt(whole);
  if(paisa>BigInt(Number.MAX_SAFE_INTEGER))fail();
  const value=Number(paisa);if(!money(value))fail();
  return [...row.slice(0,3),value,row[4]];
 });
 return reviewCommonChartRows({year,mappingRows,budgetRows,classificationReference,budgetReference,accountingBasisReference});
}
