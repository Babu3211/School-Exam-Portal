// Synthetic parity check against the observed reference application's arithmetic.
// Not a statutory payroll calculator; no school, staff, payment or database inputs.
const round=x=>Math.round(x*100)/100;
const amount=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=100000000;
const rate=x=>amount(x)&&x<=100;
export function compareReferenceSalary(input){
 const {scale,gradeCount,gradeRate,permanent,insuranceSelected,daysWorked,epfPercent,citType,citValue,incentive,headship,dearness,local,months,allowance,dressAmount,advance,gender}=input??{};
 if(input?.syntheticOnly!==true||![scale,gradeRate,citValue,incentive,headship,dearness,local,dressAmount,advance].every(amount)||!Number.isInteger(gradeCount)||gradeCount<0||gradeCount>30||typeof permanent!=='boolean'||typeof insuranceSelected!=='boolean'||!Number.isInteger(daysWorked)||daysWorked<0||daysWorked>30||!rate(epfPercent)||!['amount','percent'].includes(citType)||citType==='percent'&&!rate(citValue)||!Number.isInteger(months)||months<1||months>12||!['festival','dress','none'].includes(allowance)||!['पुरुष','महिला','महिला (छुट सहित)','महिला (छुट बाहेक)'].includes(gender))throw Error('Invalid synthetic reference salary input');
 const grade=Math.round(gradeCount*gradeRate),basic=Math.round(scale+grade),ratio=daysWorked/30;
 const hasInsurance=insuranceSelected&&scale>30000;
 const epfEmployer=permanent?round(basic*.1):0,insuranceEmployer=hasInsurance?400:0;
 const monthlyGross=round(round(basic+epfEmployer+insuranceEmployer+incentive+headship+dearness+local)*ratio);
 const epfMonthly=round(round(basic*epfPercent/100)*ratio);
 const citMonthly=round((citType==='percent'?round(basic*citValue/100):citValue)*ratio);
 const insuranceMonthly=round((hasInsurance?800:0)*ratio);
 const periodDeduction=round((epfMonthly+citMonthly+insuranceMonthly)*months);
 const allowanceAmount=allowance==='festival'?round(basic*ratio):allowance==='dress'?dressAmount:0;
 const taxable=round(monthlyGross*months+allowanceAmount-periodDeduction);
 // Deliberately model the observed literal gender condition, not legal eligibility.
 const taxRate=gender==='महिला'?.009:.01,tax=round(taxable*taxRate),net=round(taxable-tax-advance);
 return {grade,basic,epfEmployer,insuranceEmployer,monthlyGross,epfMonthly,citMonthly,insuranceMonthly,periodDeduction,allowanceAmount,taxable,taxRate,tax,advance,net,
  sourceWarnings:['reference uses a 30-day denominator','reference EPF export is monthly even for a multi-month period','reference export recalculates with festival allowance regardless of chosen option','reference tax condition does not recognize the displayed महिला (छुट सहित) option','reference tax is a flat percentage, not certified tax withholding'],
  syntheticOnly:true,referenceOnly:true,statutoryRatesVerified:false,postingAuthorized:false,executionAllowed:false};
}
