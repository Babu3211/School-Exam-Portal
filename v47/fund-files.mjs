// Files the school uploads to the provident fund, Citizen Investment Trust (CIT and teacher insurance) and
// Inland Revenue portals, laid out as those bodies publish them. Pure functions; nothing is sent from here.
// EPF  : https://epf.org.np/resources/fatwari-data-import-format-excel-file/ (.xls; B6..B10, columns from row 15)
// CIT  : https://nlk.org.np/media/Online_Phatwari_Collection_manual_LhW0LpgcyD.pdf, figures 7 and 8
// IRD  : https://giwmscdnone.gov.np/media/pdf_upload/tds6_yeq4vj3.pdf, page 5 ("TDS Transaction Upload Sample File.xls")
import {epfSplit,TAX_SLABS} from './salary-calc.mjs?v=payroll-8';
import {toAsciiDigits} from './salary-book-store.mjs?v=payroll-8';
import {bsWeekday} from './bs-today.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {legacyExcelReviewWorkbook as xlsWorkbook} from './xls-workbook.mjs';

export const TDS_TYPE=33,REMUNERATION_TAX_TYPE=20;// 33: the 1% social security tax, as in the IRD sample; 20: remuneration tax (https://saralbooks.com/docs/accounts/tds-revenue-code)
const POST_EN={'प्रधानाध्यापक':'Head Teacher','शिक्षक':'Teacher','लेखापाल':'Accountant','कार्यालय सहयोगी':'Office Assistant','अन्य कर्मचारी':'Other Staff'};// the fund's sample is in English
const r2=n=>Math.round(n*100)/100,pad=n=>String(n).padStart(2,'0');
const plain=v=>toAsciiDigits(v).replace(/[\s-]/g,''),nameOf=t=>t.nameEn||t.name;
const sum=(rows,i)=>r2(rows.reduce((a,r)=>a+r[i],0));
// '२०८३/९/५', '2083.09.05' -> '2083-09-05'; '' when there is no such day.
export function bsDate(value){
 const m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(toAsciiDigits(value).trim()),date=m?m[1]+'-'+pad(m[2])+'-'+pad(m[3]):'';
 if(!date||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>32)return '';
 // Month lengths are known for 2083-2089; in other years only the form of the date is checked.
 return +m[1]<2083||+m[1]>2089||bsWeekday(date)!==null?date:'';
}
// Shrawan (4) to Chaitra (12) fall in the first year of the fiscal year, Baishakh to Asar in the second.
const yearOf=(fyKey,month)=>Number(fyKey.slice(0,4))+(Number(month)<=3?1:0);
// Day 30 of the period's last month, or day 29 when the month is that short.
export function periodLastDate(fyKey,toMonth){
 const month=yearOf(fyKey,toMonth)+'-'+pad(toMonth)+'-';return bsDate(month+'30')||bsDate(month+'29')||month+'30';
}
const people=list=>list.map(nameOf).join(', ');

// The deposit of the whole period; one month is chosen in the monthly salary when the fund wants one month.
export function epfFile(rows,{fyKey,fromMonth,toMonth,schoolName,officeCode,depositDate}){
 const list=rows.filter(t=>t.epfPeriod>0),code=plain(officeCode),date=bsDate(depositDate),problems=[];
 const number=t=>/^\d{1,10}$/.test(plain(t.epfNo))?Number(plain(t.epfNo)):'';
 const body=list.map((t,i)=>{const x=epfSplit(t.epfPeriod,t.epfAdd>0);return [i+1,POST_EN[t.post||'शिक्षक']??t.post,nameOf(t),number(t),'',x.total,x.employee,x.employer]});
 const missing=list.filter(t=>number(t)===''),seen=new Set(),twice=list.filter(t=>{const v=number(t);if(v==='')return false;const had=seen.has(v);seen.add(v);return had});
 if(!list.length)problems.push('यो अवधिमा सञ्चय कोष कट्टी भएका कोही छैनन्।');
 if(!/^\d{7}$/.test(code))problems.push('कार्यालय कोड (सञ्चय कोषले दिएको ७ अङ्क) भर्नुहोस्।');
 if(!date)problems.push('दाखिला मिति २०८३-०९-१५ जस्तो भर्नुहोस्।');
 if(missing.length)problems.push('क.सं.कोष नं. नभएका वा नमिलेका: '+people(missing)+'।');
 if(twice.length)problems.push('क.सं.कोष नं. दोहोरिएका: '+people(twice)+'।');
 const line=(a='',b='')=>[a,b,'','','','','',''],month=m=>yearOf(fyKey,m)%100*100+Number(m);
 const grid=[line('EMPLOYEES PROVIDENT FUND'),line(),line('Organization: '+schoolName),line(),line(),
  line('OFFICE CODE',code?Number(code)||code:''),line('Total Amount :',sum(body,5)),line('FROM MONTH',month(fromMonth)),line('TO MONTH',month(toMonth)),line('DEPOSIT DATE',date?Number(date.replaceAll('-','')):''),
  line(),line(),line(),line(),['Sno','Designation','Name','PF Number','','Total Fund Deducted','PF Deducted from Employee','PF Contribution by Employeer'],...body];
 return {problems,grid,count:body.length,total:sum(body,5),extension:'xls',blob:()=>xlsWorkbook(grid[0],grid.slice(1),{sheetName:'Sheet1',skipEmptyCells:true})};
}
// CIT retirement fund and teacher insurance: one template for every scheme of the Trust's collection sheet.
export const CIT_COLUMNS=Object.freeze(['AC_NO','OLD_AC_NO','EMP_SERIAL_NO','AMOUNT','CUSTOMER_NAME']);
export function citFile(rows,kind){
 const insurance=kind==='insurance',list=rows.filter(t=>insurance?t.insPeriod>0:t.citPeriod>0),account=t=>toAsciiDigits(insurance?t.bimaCard:t.citNo).trim();
 const body=list.map(t=>[account(t),'','',insurance?t.insPeriod:t.citPeriod,nameOf(t)]),missing=list.filter(t=>!account(t)),problems=[];
 if(!list.length)problems.push('यो अवधिमा यो कट्टी भएका कोही छैनन्।');
 if(missing.length)problems.push((insurance?'बिमा परिचयपत्र नं.':'ना.ल.कोष नं.')+' नभएका: '+people(missing)+'।');
 return {problems,grid:[[...CIT_COLUMNS],...body],count:body.length,total:sum(body,3),extension:'xlsx',blob:()=>excelWorkbook([...CIT_COLUMNS],body,{sheetName:'Sheet1'})};
}
export const TDS_COLUMNS=Object.freeze(['Pan','Name','T Date','Date Type','Payment Amount','TDS Amount','TDS Type']);
// Pay and tax of one person by tax type. Above the first slab the 1% part and the rest go under their own codes,
// and the pay is divided the way the year's income is divided.
export function tdsLines(t){
 if(!(t.taxAmount>0))return [];
 const share=t.year?.sstShare??1;if(share>=1)return [[t.taxableGross,t.taxAmount,TDS_TYPE]];
 const tax=r2(t.taxAmount*share),pay=r2(t.taxableGross*Math.min(1,TAX_SLABS[0][0]/t.year.taxable));
 return [...(tax>0?[[pay,tax,TDS_TYPE]]:[]),[r2(t.taxableGross-(tax>0?pay:0)),r2(t.taxAmount-tax),REMUNERATION_TAX_TYPE]];
}
export function tdsFile(rows,{date}){
 const list=rows.filter(t=>t.taxAmount>0),day=bsDate(date),good=t=>/^\d{9}$/.test(plain(t.pan)),problems=[];
 // The sample holds PAN as a number; one that starts with 0 stays text so that no digit is lost.
 const pan=t=>good(t)?(plain(t.pan)[0]==='0'?plain(t.pan):Number(plain(t.pan))):'';
 const body=list.flatMap(t=>tdsLines(t).map(x=>[pan(t),nameOf(t),day.replaceAll('-','.'),'BS',...x]));
 const none=list.filter(t=>!plain(t.pan)),wrong=list.filter(t=>plain(t.pan)&&!good(t));
 if(!list.length)problems.push('यो अवधिमा कर लागेका कोही छैनन्।');
 if(!day)problems.push('भुक्तानी मिति २०८३-०९-३० जस्तो भर्नुहोस्।');
 if(none.length)problems.push('PAN नभएका: '+people(none)+'।');
 if(wrong.length)problems.push('PAN ९ अङ्कको नभएका: '+people(wrong)+'।');
 return {problems,grid:[[...TDS_COLUMNS],...body],count:list.length,total:sum(body,5),extension:'xls',blob:()=>xlsWorkbook([...TDS_COLUMNS],body,{sheetName:'Sheet1',skipEmptyCells:true,emptySheetNames:['Sheet2','Sheet3']})};
}
