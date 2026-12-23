// V47 simple salary book: pure calculations, same formulas as the school's earlier
// "शिक्षक तलब व्यवस्थापन" system (calculateTeacherSalary), so totals match exactly.
// No Firestore access here.

export const NEPALI_MONTHS=Object.freeze(['बैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुष','माघ','फागुन','चैत']);
export const APPOINTMENT_TYPES=Object.freeze(['स्थायी','अस्थायी','अस्थायी (करार)','करार','राहत','निजी स्रोत']);
export const GENDERS=Object.freeze(['पुरुष','महिला','महिला (छुट बाहेक)']);
export const POSTS=Object.freeze(['प्रधानाध्यापक','शिक्षक','लेखापाल','कार्यालय सहयोगी','अन्य कर्मचारी']);
export const DEFAULT_SCALES=Object.freeze({
 'मा. शि. प्र.':{basic:62466,gradeRate:2082},
 'मा. शि. द्वि.':{basic:53611,gradeRate:1787},
 'मा. शि. तृ.':{basic:48058,gradeRate:1602},
 'नि. मा. शि. प्र.':{basic:50448,gradeRate:1682},
 'नि. मा. शि. द्वि.':{basic:48058,gradeRate:1602},
 'नि. मा. शि. तृ.':{basic:38203,gradeRate:1273},
 'प्रा. शि. प्र.':{basic:48058,gradeRate:1602},
 'प्रा. शि. द्वि.':{basic:38203,gradeRate:1273},
 'प्रा. शि. तृ.':{basic:36192,gradeRate:1206},
 'श्रेणीविहिन':{basic:26000,gradeRate:867}
});
export const FESTIVAL_OPTIONS=Object.freeze({festival:'चाडपर्व भत्ता',dress:'पोशाक भत्ता',no:'समावेश नगर्ने'});

const r2=n=>Math.round(n*100)/100;
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0};

// Number of months from fromMonth to toMonth inclusive (wraps across Chaitra→Baishakh).
export function periodMonths(fromMonth,toMonth){
 const f=Number(fromMonth),t=Number(toMonth);
 if(!Number.isInteger(f)||!Number.isInteger(t)||f<1||f>12||t<1||t>12)throw new RangeError('महिना १–१२ मात्र');
 let m=t-f+1;if(m<=0)m+=12;return m;
}
export function periodText(fromMonth,toMonth){
 const a=NEPALI_MONTHS[fromMonth-1],b=NEPALI_MONTHS[toMonth-1];
 return fromMonth===toMonth?a+' महिना':a+' देखि '+b+' सम्म';
}
// Last day used by the earlier system for TDS / bank letter date: YYYY.MM.30.
// Baishakh–Asar (1–3) fall in the second calendar year of the fiscal year.
export function periodEndDate(fiscalYear,toMonth){
 const first=String(fiscalYear||'').split('/')[0],nepali=/[०-९]/.test(first);
 const value=Number(first.replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))))+(Number(toMonth)<=3?1:0);
 const year=nepali?String(value).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]):String(value);
 return year+'.'+String(toMonth).padStart(2,'0')+'.30';
}

// ---------- promotion: a new rank and scale from a given date ----------
// The staff row always holds the newest rate. rateHistory holds the earlier ones, each with
// the date (month, day) on which it was replaced. Every month counts as 30 days, like "दिन (३० मध्ये)".
export const RATE_FIELDS=Object.freeze(['rank','scale','gradeCount','gradeRate','incentive']);
export const fiscalIndex=month=>(Number(month)+8)%12;
const byDate=(a,b)=>fiscalIndex(a.month)-fiscalIndex(b.month)||a.day-b.day;
const rateOf=t=>Object.fromEntries(RATE_FIELDS.map(k=>[k,k==='rank'?String(t[k]??''):num(t[k])]));
export function rateTimeline(t){
 const past=[...(t.rateHistory??[])].sort(byDate),rates=[...past.map(rateOf),rateOf(t)];
 return {start:rates[0],changes:past.map((h,i)=>({month:h.month,day:h.day,...rates[i+1]}))};
}
export function withRateTimeline(t,{start,changes}){
 const list=[...changes].sort(byDate),rates=[rateOf(start),...list.map(rateOf)];
 if(list.some((c,i)=>i&&byDate(c,list[i-1])===0))throw new Error('एउटै मितिमा दुई पटक दर्जा परिवर्तन राख्न मिल्दैन।');
 const {rateHistory,...rest}=t;
 return {...rest,...rates.at(-1),...(list.length?{rateHistory:list.map((c,i)=>({month:c.month,day:c.day,...rates[i]}))}:{})};
}
// Days (of 30) at each rate in one month.
export function monthRates(t,month){
 const {start,changes}=rateTimeline(t),at=fiscalIndex(month);
 let rate=start,used=0,from=1;const out=[];
 for(const c of changes){
  const i=fiscalIndex(c.month);if(i>at)break;
  if(i===at){const until=Math.min(30,c.day-1);if(until>used)out.push({days:until-used,from,rate});used=Math.max(used,until);from=c.day}
  rate=rateOf(c);
 }
 if(used<30)out.push({days:30-used,from,rate});
 return out;
}
const SPLIT_FIELDS=['scale','gradeAmount','gradeInclusiveBasic','epfAdd','insAdd','incAdd','monthlyGross','epfDedMonthly','citDedMonthly','insDedMonthly'];
function salaryForPeriod(t,options){
 const {fromMonth,months}=options;
 if(!t.rateHistory?.length||!fromMonth)return calculateSalary(t,options);
 const {rateHistory,...plain}=t,one=r=>calculateSalary({...plain,...r},{...options,months:1});
 const perMonth=Array.from({length:months},(_,i)=>{
  const month=(fromMonth-1+i)%12+1,parts=monthRates(t,month).map(p=>({...p,calc:one(p.rate)}));
  return {month,parts,...Object.fromEntries(SPLIT_FIELDS.map(k=>[k,r2(parts.reduce((a,p)=>a+p.calc[k]*p.days,0)/30)]))};
 });
 // Only one rate in this period: the ordinary calculation at that rate.
 const all=perMonth.flatMap(m=>m.parts),same=(a,b)=>RATE_FIELDS.every(k=>a[k]===b[k]),last=all.at(-1).rate;
 if(all.every(p=>same(p.rate,last)))return {...calculateSalary({...plain,...rateOf(last)},options),rateHistory};
 // Monthly figures become the (unrounded) average of the period; period figures are the exact month-by-month sum.
 const total=k=>r2(perMonth.reduce((a,m)=>a+m[k],0)),avg=Object.fromEntries(SPLIT_FIELDS.map(k=>[k,total(k)/months]));
 const end=one(last),epfPeriod=total('epfDedMonthly'),citPeriod=total('citDedMonthly'),insPeriod=total('insDedMonthly');
 const periodTotalDed=r2(epfPeriod+citPeriod+insPeriod),festivalAllowance=end.festivalAllowance;
 const taxableGross=r2(total('monthlyGross')+festivalAllowance-periodTotalDed),taxAmount=r2(taxableGross*end.taxRate);
 const segments=[];
 for(const m of perMonth)for(const p of m.parts){const s=segments.at(-1);if(s&&same(s.rate,p.rate))s.days+=p.days;else segments.push({rate:p.rate,calc:p.calc,days:p.days,from:{month:m.month,day:p.from}})}
 return {...end,...avg,incentive:avg.incAdd,rateHistory,hasBima:all.some(p=>p.calc.hasBima),
  epfPeriod,citPeriod,insPeriod,periodTotalDed,festivalAllowance,taxableGross,taxAmount,
  netPayable:r2(taxableGross-taxAmount-end.advanceDed),rateSplit:{perMonth,segments}};
}

export function calculateSalary(t,{months=3,festivalOption='festival',dressAmount=5000}={}){
 const gradeCount=num(t.gradeCount),gradeRate=num(t.gradeRate),scale=num(t.scale);
 const gradeAmount=Math.round(gradeCount*gradeRate);
 const gradeInclusiveBasic=Math.round(scale+gradeAmount);
 const isPermanent=String(t.appType||'').trim()==='स्थायी';
 const hasBima=(t.bima==='Yes'||t.bima===true)&&num(t.scale)>30000;
 const daysWorked=t.partialDays!==undefined&&t.partialDays!==null&&t.partialDays!==''?num(t.partialDays):30;
 const daysRatio=daysWorked/30;
 const epfAdd=isPermanent?r2(gradeInclusiveBasic*0.10):0;
 const insAdd=hasBima?400:0;
 const incAdd=num(t.incentive),ht=num(t.ht),local=num(t.local);
 const mahangi=t.mahangi!==undefined&&t.mahangi!==null&&t.mahangi!==''?num(t.mahangi):5000;
 const monthlyGrossRaw=r2(gradeInclusiveBasic+epfAdd+insAdd+incAdd+ht+mahangi+local);
 const monthlyGross=r2(monthlyGrossRaw*daysRatio);
 const epfPercent=num(t.epfPercent);
 const epfDedMonthly=r2((epfPercent>0?r2(gradeInclusiveBasic*(epfPercent/100)):0)*daysRatio);
 const citVal=num(t.citVal),citType=t.citType||(citVal>50?'amount':'percent');
 const citRaw=citType==='percent'&&citVal>0?r2(gradeInclusiveBasic*(citVal/100)):citVal;
 const citDedMonthly=r2(citRaw*daysRatio);
 const insDedMonthly=r2((hasBima?800:0)*daysRatio);
 const periodTotalDed=r2((epfDedMonthly+citDedMonthly+insDedMonthly)*months);
 const festivalAllowance=festivalOption==='festival'?r2(gradeInclusiveBasic*daysRatio):festivalOption==='dress'?num(dressAmount):0;
 const advanceDed=num(t.advanceDed);
 const taxableGross=r2((monthlyGross*months+festivalAllowance)-periodTotalDed);
 const femaleExempt=t.gender==='महिला';
 const taxRate=femaleExempt?0.009:0.01;
 const taxAmount=r2(taxableGross*taxRate);
 const netPayable=r2(taxableGross-taxAmount-advanceDed);
 return {...t,gradeAmount,gradeInclusiveBasic,epfAdd,insAdd,incAdd,incentive:incAdd,mahangi,ht,local,monthlyGross,
  epfDedMonthly,citDedMonthly,insDedMonthly,periodTotalDed,festivalAllowance,taxableGross,taxRate,taxAmount,advanceDed,
  netPayable,daysWorked,hasBima,isPermanent,
  epfPeriod:r2(epfDedMonthly*months),citPeriod:r2(citDedMonthly*months),insPeriod:r2(insDedMonthly*months)};
}

export function calculateBook(book){
 const s=book.settings,months=periodMonths(s.fromMonth,s.toMonth);
 const rows=(book.staff||[]).map(t=>salaryForPeriod(t,{fromMonth:Number(s.fromMonth),months,festivalOption:s.festivalOption,dressAmount:s.dressAmount}));
 const sum=k=>r2(rows.reduce((n,r)=>n+(r.included===false?0:r[k]),0));
 const included=rows.filter(r=>r.included!==false);
 return {months,rows,included,totals:{
  count:included.length,monthlyGross:sum('monthlyGross'),periodTotalDed:sum('periodTotalDed'),festivalAllowance:sum('festivalAllowance'),
  taxableGross:sum('taxableGross'),taxAmount:sum('taxAmount'),advanceDed:sum('advanceDed'),netPayable:sum('netPayable'),
  epfPeriod:sum('epfPeriod'),citPeriod:sum('citPeriod'),insPeriod:sum('insPeriod')}};
}

// EPF (कर्मचारी सञ्चय कोष) form: half employee, half employer, as in the earlier system.
export function epfSplit(total){const ep=r2(total/2);return {total:r2(total),employee:ep,employer:r2(total-ep)}}

// ---------- Nepali words (correct for any amount below 1 kharba) ----------
const ONES=['','एक','दुई','तीन','चार','पाँच','छ','सात','आठ','नौ','दश','एघार','बाह्र','तेह्र','चौध','पन्ध्र','सोह्र','सत्र','अठार','उन्नाइस','बीस','एक्काइस','बाइस','तेइस','चौबीस','पच्चीस','छब्बीस','सत्ताइस','अठाइस','उनन्तीस','तीस','एकतीस','बत्तीस','तेत्तीस','चौंतीस','पैंतीस','छत्तीस','सैंतीस','अठतीस','उनन्चालीस','चालीस','एकचालीस','बयालीस','त्रियालीस','चवालीस','पैंतालीस','छयालीस','सतचालीस','अठचालीस','उनन्चास','पचास','एकाउन्न','बाउन्न','त्रिपन्न','चवन्न','पचपन्न','छपन्न','सन्ताउन्न','अन्ठाउन्न','उनन्साठी','साठी','एकसट्ठी','बयसट्ठी','त्रिसट्ठी','चौंसट्ठी','पैंसट्ठी','छैंसट्ठी','सतसट्ठी','अठसट्ठी','उनन्सत्तरी','सत्तरी','एकहत्तर','बहत्तर','त्रिहत्तर','चौहत्तर','पचहत्तर','छयहत्तर','सतहत्तर','अठहत्तर','उनासी','असी','एकासी','बयासी','त्रियासी','चौरासी','पचासी','छयासी','सतासी','अठासी','उनान्नब्बे','नब्बे','एकान्नब्बे','बयान्नब्बे','त्रियान्नब्बे','चौरान्नब्बे','पन्चान्नब्बे','छयान्नब्बे','सन्तान्नब्बे','अन्ठान्नब्बे','उनन्सय'];
export function nepaliWords(n){
 n=Math.floor(Math.abs(Number(n)||0));
 if(n===0)return 'शून्य';
 const parts=[];
 const units=[[1e9,'अर्ब'],[1e7,'करोड'],[1e5,'लाख'],[1e3,'हजार'],[1e2,'सय']];
 for(const [size,label] of units){const q=Math.floor(n/size);if(q){parts.push(nepaliWords(q)+' '+label);n%=size;}}
 if(n)parts.push(ONES[n]);
 return parts.join(' ');
}
export function amountInNepaliWords(amount){
 const v=Math.round(Math.abs(Number(amount)||0)*100);
 const rupees=Math.floor(v/100),paisa=v%100;
 return 'रुपैयाँ '+nepaliWords(rupees)+(paisa?' र पैसा '+nepaliWords(paisa):'')+' मात्र';
}
export const money=n=>(Number(n)||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
