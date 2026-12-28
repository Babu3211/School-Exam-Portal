// V47 simple salary book: pure calculations, same formulas as the school's earlier
// "शिक्षक तलब व्यवस्थापन" system (calculateTeacherSalary), so totals match exactly.
// No Firestore access here.

export const NEPALI_MONTHS=Object.freeze(['बैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुष','माघ','फागुन','चैत']);
export const APPOINTMENT_TYPES=Object.freeze(['स्थायी','अस्थायी','अस्थायी (करार)','करार','राहत','निजी स्रोत','शिक्षण सहयोग अनुदान','बालविकास','प्राविधिक धार','कक्षा ११–१२ अनुदान','विद्यालय कर्मचारी','विशेष शिक्षा','प्रदेश अनुदान','नगरपालिका अनुदान','गाउँपालिका अनुदान','अन्य']);
export const GENDERS=Object.freeze(['पुरुष','महिला','महिला (छुट बाहेक)']);
export const POSTS=Object.freeze(['प्रधानाध्यापक','शिक्षक','लेखापाल','कार्यालय सहयोगी','अन्य कर्मचारी']);
// Salary types: what the staff form fills in when a type is chosen. Teacher scale effective
// Shrawan 1, 2083 (Ministry of Finance, 2083/04/20). Teaching grant, ECD, school assistant and
// helper: Cabinet decision 2083/05/03 (federal grant only; a local level may add more).
// basic 0 = the payer decides the amount (every province and local level sets its own).
const T_=(basic,gradeRate,appType,{source='संघ',post='शिक्षक',mahangi=0,incentivePct=0,epfPercent=0}={})=>Object.freeze({source,basic,gradeRate,appType,post,mahangi,incentivePct,epfPercent});
const PERMANENT={mahangi:5000,incentivePct:10,epfPercent:20},DEARNESS={mahangi:5000};// owner, 2083/09/08: incentive allowance is for permanent teachers only; others are filled in when needed
const THIRD=[['मा. शि. तृ.',48058],['नि. मा. शि. तृ.',38203],['प्रा. शि. तृ.',36192]];
export const MAX_SCALES=150;
// Who pays: federal, province, municipality, rural municipality, the school itself, others.
export const SCALE_SOURCES=Object.freeze(['संघ','प्रदेश','नगरपालिका','गाउँपालिका','विद्यालय निजी स्रोत','अन्य']);
const OPEN_ROWS=[['शिक्षक (कक्षा ११–१२)'],['शिक्षक (कक्षा ९–१०)'],['शिक्षक (कक्षा ६–८)'],['शिक्षक (कक्षा १–५)'],['बालविकास सहजकर्ता'],['विद्यालय कर्मचारी (लेखा)','लेखापाल'],['विद्यालय सहयोगी','कार्यालय सहयोगी']];
const openRows=(source,appType,extra)=>Object.fromEntries([...OPEN_ROWS,...extra].map(([name,post='शिक्षक'])=>[source+' '+name,T_(0,0,appType,{source,post})]));
const OTHER_ROWS=[['सट्टा शिक्षक'],['स्वयंसेवक शिक्षक'],['धार्मिक विद्यालय शिक्षक (मदरसा, गुम्बा, गुरुकुल)'],['संघसंस्था/अभिभावक सहयोगको शिक्षक'],
 ...['कम्प्युटर/IT कर्मचारी','पुस्तकालय कर्मचारी','प्रयोगशाला सहायक','विद्यालय नर्स','छात्रावास वार्डेन','विद्यालय भान्छे','सुरक्षा गार्ड','सरसफाइ कर्मचारी','सवारी चालक','सामुदायिक परिचालक'].map(k=>[k,'अन्य कर्मचारी'])];
export const DEFAULT_SCALES=Object.freeze({
 'मा. शि. प्र.':T_(62466,2082,'स्थायी',PERMANENT),
 'मा. शि. द्वि.':T_(53611,1787,'स्थायी',PERMANENT),
 'मा. शि. तृ.':T_(48058,1602,'स्थायी',PERMANENT),
 'नि. मा. शि. प्र.':T_(50448,1682,'स्थायी',PERMANENT),
 'नि. मा. शि. द्वि.':T_(48058,1602,'स्थायी',PERMANENT),
 'नि. मा. शि. तृ.':T_(38203,1273,'स्थायी',PERMANENT),
 'प्रा. शि. प्र.':T_(48058,1602,'स्थायी',PERMANENT),
 'प्रा. शि. द्वि.':T_(38203,1273,'स्थायी',PERMANENT),
 'प्रा. शि. तृ.':T_(36192,1206,'स्थायी',PERMANENT),
 'प्रा. शि. (२ विषयसम्म SLC अनुत्तीर्ण)':T_(30373,1012,'स्थायी',PERMANENT),
 'प्रा. शि. (२ भन्दा बढी विषय SLC अनुत्तीर्ण)':T_(28690,956,'स्थायी',PERMANENT),
 ...Object.fromEntries(['अस्थायी','राहत','करार'].flatMap(type=>THIRD.map(([rank,basic])=>[type+' '+rank,T_(basic,0,type,DEARNESS)]))),
 'अनुदान शिक्षक (कक्षा ९–१०)':T_(48058,0,'शिक्षण सहयोग अनुदान'),
 'अनुदान शिक्षक (कक्षा ६–८)':T_(38203,0,'शिक्षण सहयोग अनुदान'),
 // Technical stream: paid at the starting scale of the matching third class.
 'प्राविधिक धार प्रशिक्षक':T_(48058,0,'प्राविधिक धार',DEARNESS),
 'प्राविधिक धार सहायक प्रशिक्षक':T_(38203,0,'प्राविधिक धार',DEARNESS),
 'कक्षा ११–१२ अनुदान शिक्षक':T_(0,0,'कक्षा ११–१२ अनुदान'),
 'बालविकास सहजकर्ता (ECD)':T_(17000,0,'बालविकास'),
 'विद्यालय कर्मचारी (लेखा)':T_(20000,0,'विद्यालय कर्मचारी',{post:'लेखापाल'}),
 'विद्यालय सहयोगी':T_(15000,0,'विद्यालय कर्मचारी',{post:'कार्यालय सहयोगी'}),
 'विशेष शिक्षा शिक्षक':T_(0,0,'विशेष शिक्षा'),
 'स्रोत कक्षा शिक्षक':T_(0,0,'विशेष शिक्षा'),
 ...openRows('प्रदेश','प्रदेश अनुदान',[['स्वयंसेवक शिक्षक']]),
 ...openRows('नगरपालिका','नगरपालिका अनुदान',[['स्वयंसेवक शिक्षक']]),
 ...openRows('गाउँपालिका','गाउँपालिका अनुदान',[['स्वयंसेवक शिक्षक']]),
 ...Object.fromEntries(Object.entries(openRows('विद्यालय निजी स्रोत','निजी स्रोत',[['आंशिक/घण्टी शिक्षक']])).map(([k,v])=>[k.replace('विद्यालय निजी स्रोत विद्यालय','विद्यालय निजी स्रोत'),v])),
 ...Object.fromEntries(OTHER_ROWS.map(([name,post='शिक्षक'])=>[name,T_(0,0,'अन्य',{source:'अन्य',post})])),
 'श्रेणीविहिन':Object.freeze({basic:26000,gradeRate:867})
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
const SPLIT_FIELDS=['scale','gradeAmount','gradeInclusiveBasic','epfAdd','insAdd','ssfAdd','incAdd','monthlyGross','epfDedMonthly','citDedMonthly','insDedMonthly','ssfDedMonthly'];

// ---------- income tax on salary for the year ----------
// Inland Revenue Department, rates and exemptions for natural persons, 2083/84 (published 2083/04/22), linked from
// https://ird.gov.np/content/13609 : slabs; no 1% for contributors to the contributory pension or social security
// fund; retirement contributions deductible up to Rs 5 lakh or a third of the income; 10% less tax for a woman
// whose only income is salary. A new year's rates need a new table.
export const TAX_SLABS=Object.freeze([[1_000_000,.01],[1_500_000,.10],[2_500_000,.20],[4_000_000,.27],[Infinity,.29]]);
export const RETIREMENT_LIMIT=500_000,INSURANCE_LIMIT=40_000;
export function yearTax({income,retirement=0,insurance=0,otherRelief=0,noSst=false,female=false}){
 const allowed=Math.min(retirement,RETIREMENT_LIMIT,income/3);
 const taxable=r2(Math.max(0,income-allowed-Math.min(insurance,INSURANCE_LIMIT)-otherRelief)),factor=female?.9:1;
 let tax=0,sst=0,from=0;
 TAX_SLABS.forEach(([to,rate],i)=>{const part=Math.max(0,Math.min(taxable,to)-from)*(i===0&&noSst?0:rate);tax+=part;if(i===0)sst=part;from=to});
 return {income:r2(income),taxable,tax:r2(tax*factor),sst:r2(sst*factor)};
}
// A full year at today's figures: twelve months, one festival allowance and one dress allowance. The year's tax
// is spread evenly over the pay, so every month carries its share.
function yearOf(t,dressAmount){
 const full=r=>monthFigures({...t,...r}),months=NEPALI_MONTHS.map((_,i)=>{
  const parts=t.rateHistory?.length?monthRates(t,i+1).map(p=>({part:p.days/30,...full(p.rate)})):[{part:1,...full({})}];
  return {last:parts.at(-1).gradeInclusiveBasic,...Object.fromEntries(['gross','epfDed','citDed','insDed','ssfDed'].map(k=>[k,parts.reduce((a,p)=>a+p[k]*p.part,0)]))};
 });
 const total=k=>months.reduce((a,m)=>a+m[k],0),noSst=t.noSst==='Yes'||t.ssf==='Yes',female=t.gender==='महिला';
 const income=total('gross')+months[5].last+num(dressAmount),retirement=total('epfDed')+total('citDed')+total('ssfDed'),insurance=total('insDed'),otherRelief=num(t.taxFree);
 const year=yearTax({income,retirement,insurance,otherRelief,noSst,female}),paid=income-retirement-insurance;
 // Within the first slab with everything deductible the rate is simply 1% (0.9%, or none).
 const plain=year.taxable<=TAX_SLABS[0][0]&&Math.abs(year.taxable-paid)<.01||paid<=0;
 return {...year,rate:plain?(noSst?0:female?.009:.01):year.tax/paid,sstShare:year.tax>0?year.sst/year.tax:1};
}

function salaryForPeriod(t,options){
 const {fromMonth,months}=options;
 if(!t.rateHistory?.length||!fromMonth)return calculateSalary(t,options);
 const {rateHistory,...plain}=t,year=yearOf(t,options.dressAmount??5000);
 options={...options,year};
 const one=r=>calculateSalary({...plain,...r},{...options,months:1});
 const perMonth=Array.from({length:months},(_,i)=>{
  const month=(fromMonth-1+i)%12+1,parts=monthRates(t,month).map(p=>({...p,calc:one(p.rate)}));
  return {month,parts,...Object.fromEntries(SPLIT_FIELDS.map(k=>[k,r2(parts.reduce((a,p)=>a+p.calc[k]*p.days,0)/30)]))};
 });
 // Only one rate in this period: the ordinary calculation at that rate.
 const all=perMonth.flatMap(m=>m.parts),same=(a,b)=>RATE_FIELDS.every(k=>a[k]===b[k]),last=all.at(-1).rate;
 if(all.every(p=>same(p.rate,last)))return {...calculateSalary({...plain,...rateOf(last)},options),rateHistory};
 // Monthly figures become the (unrounded) average of the period; period figures are the exact month-by-month sum.
 const total=k=>r2(perMonth.reduce((a,m)=>a+m[k],0)),avg=Object.fromEntries(SPLIT_FIELDS.map(k=>[k,total(k)/months]));
 const end=one(last),epfPeriod=total('epfDedMonthly'),citPeriod=total('citDedMonthly'),insPeriod=total('insDedMonthly'),ssfPeriod=total('ssfDedMonthly');
 const periodTotalDed=r2(epfPeriod+citPeriod+insPeriod+ssfPeriod),festivalAllowance=end.festivalAllowance;
 const taxableGross=r2(total('monthlyGross')+festivalAllowance-periodTotalDed),taxAmount=r2(taxableGross*end.taxRate);
 const segments=[];
 for(const m of perMonth)for(const p of m.parts){const s=segments.at(-1);if(s&&same(s.rate,p.rate))s.days+=p.days;else segments.push({rate:p.rate,calc:p.calc,days:p.days,from:{month:m.month,day:p.from}})}
 return {...end,...avg,incentive:avg.incAdd,rateHistory,hasBima:all.some(p=>p.calc.hasBima),
  epfPeriod,citPeriod,insPeriod,ssfPeriod,periodTotalDed,festivalAllowance,taxableGross,taxAmount,
  netPayable:r2(taxableGross-taxAmount-end.advanceDed),rateSplit:{perMonth,segments}};
}

// One full month, before the days worked are taken into account.
function monthFigures(t){
 const gradeCount=num(t.gradeCount),gradeRate=num(t.gradeRate),scale=num(t.scale);
 const gradeAmount=Math.round(gradeCount*gradeRate);
 const gradeInclusiveBasic=Math.round(scale+gradeAmount);
 const isPermanent=String(t.appType||'').trim()==='स्थायी';
 const hasBima=(t.bima==='Yes'||t.bima===true)&&(num(t.scale)>30000||isPermanent);// the teacher insurance fund is for every permanent teacher
 const hasSsf=t.ssf==='Yes';// contributory social security fund: employer 20%, staff member 11% of the basic pay
 const epfAdd=isPermanent?r2(gradeInclusiveBasic*0.10):0;
 const insAdd=hasBima?400:0,ssfAdd=hasSsf?r2(gradeInclusiveBasic*0.20):0;
 const incAdd=num(t.incentive),ht=num(t.ht),local=num(t.local);
 const mahangi=t.mahangi!==undefined&&t.mahangi!==null&&t.mahangi!==''?num(t.mahangi):5000;
 const gross=r2(gradeInclusiveBasic+epfAdd+insAdd+ssfAdd+incAdd+ht+mahangi+local);
 const epfPercent=num(t.epfPercent);
 const epfDed=epfPercent>0?r2(gradeInclusiveBasic*(epfPercent/100)):0;
 const citVal=num(t.citVal),citType=t.citType||(citVal>50?'amount':'percent');
 const citDed=citType==='percent'&&citVal>0?r2(gradeInclusiveBasic*(citVal/100)):citVal;
 return {gradeAmount,gradeInclusiveBasic,isPermanent,hasBima,hasSsf,epfAdd,insAdd,ssfAdd,incAdd,ht,mahangi,local,gross,epfDed,citDed,insDed:hasBima?800:0,ssfDed:hasSsf?r2(gradeInclusiveBasic*0.31):0};
}
export function calculateSalary(t,{months=3,festivalOption='festival',dressAmount=5000,year=yearOf(t,dressAmount)}={}){
 const m=monthFigures(t),{gradeAmount,gradeInclusiveBasic,isPermanent,hasBima,hasSsf,epfAdd,insAdd,ssfAdd,incAdd,ht,mahangi,local}=m;
 const daysWorked=t.partialDays!==undefined&&t.partialDays!==null&&t.partialDays!==''?num(t.partialDays):30;
 const daysRatio=daysWorked/30,share=v=>r2(v*daysRatio);
 const monthlyGross=share(m.gross),epfDedMonthly=share(m.epfDed),citDedMonthly=share(m.citDed),insDedMonthly=share(m.insDed),ssfDedMonthly=share(m.ssfDed);
 const periodTotalDed=r2((epfDedMonthly+citDedMonthly+insDedMonthly+ssfDedMonthly)*months);
 const festivalAllowance=festivalOption==='festival'?r2(gradeInclusiveBasic*daysRatio):festivalOption==='dress'?num(dressAmount):0;
 const advanceDed=num(t.advanceDed);
 const taxableGross=r2((monthlyGross*months+festivalAllowance)-periodTotalDed);
 const taxRate=year.rate;
 const taxAmount=r2(taxableGross*taxRate);
 const netPayable=r2(taxableGross-taxAmount-advanceDed);
 return {...t,gradeAmount,gradeInclusiveBasic,epfAdd,insAdd,ssfAdd,incAdd,incentive:incAdd,mahangi,ht,local,monthlyGross,
  epfDedMonthly,citDedMonthly,insDedMonthly,ssfDedMonthly,periodTotalDed,festivalAllowance,taxableGross,taxRate,year,taxAmount,advanceDed,
  netPayable,daysWorked,hasBima,hasSsf,isPermanent,
  epfPeriod:r2(epfDedMonthly*months),citPeriod:r2(citDedMonthly*months),insPeriod:r2(insDedMonthly*months),ssfPeriod:r2(ssfDedMonthly*months)};
}

export function calculateBook(book){
 const s=book.settings,months=periodMonths(s.fromMonth,s.toMonth);
 const rows=(book.staff||[]).map(t=>salaryForPeriod(t,{fromMonth:Number(s.fromMonth),months,festivalOption:s.festivalOption,dressAmount:s.dressAmount}));
 const sum=k=>r2(rows.reduce((n,r)=>n+(r.included===false?0:r[k]),0));
 const included=rows.filter(r=>r.included!==false);
 return {months,rows,included,totals:{
  count:included.length,monthlyGross:sum('monthlyGross'),periodTotalDed:sum('periodTotalDed'),festivalAllowance:sum('festivalAllowance'),
  taxableGross:sum('taxableGross'),taxAmount:sum('taxAmount'),advanceDed:sum('advanceDed'),netPayable:sum('netPayable'),
  epfPeriod:sum('epfPeriod'),citPeriod:sum('citPeriod'),insPeriod:sum('insPeriod'),ssfPeriod:sum('ssfPeriod')}};
}

// EPF (कर्मचारी सञ्चय कोष) form: half employee, half employer, as in the earlier system.
// Staff without the employer's addition (not permanent) pay the whole deposit from their own salary.
export function epfSplit(total,added=true){const ep=added?r2(total/2):r2(total);return {total:r2(total),employee:ep,employer:r2(total-ep)}}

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
