// Based on CEHRD School Accounting Guide 2076, Annex 3 Form 2, printed p.49.
// Text columns verified; original PDF image unavailable. Adapted 2083 draft,
// NOT an official IEMIS form or authorization to request/disburse funds.
export const SOURCE='https://old.cehrd.gov.np/file_data/mediacenter_files/media_file-25-1724363115.pdf';
const money=x=>Number.isSafeInteger(x)&&x>=0;
const plus=(a,b)=>{const n=a+b;if(!money(n))throw Error('रकम सीमा नाघ्यो।');return n;};
export function salaryDemandDraft(d,{annualApprovedPaisa,releasedPaisa,budgetReference}){
 if(d?.format!=='smss-monthly-payroll-documents-v1'||d.emulatorOnly!==true||d.paymentAuthorized!==false||d.officialReport!==false||!d.complete||!d.rows.length||!money(annualApprovedPaisa)||!money(releasedPaisa)||releasedPaisa>annualApprovedPaisa||typeof budgetReference!=='string'||!budgetReference.trim()||budgetReference.length>200)throw Error('पूर्ण स्वीकृत महिना र बजेट प्रमाण आवश्यक छ।');
 const headers=['क्र.सं.','नाम','पद','तह','श्रेणी','किसिम','सुरु तलब','ग्रेड','महँगी भत्ता','स्थानीय भत्ता','प्रधानाध्यापक भत्ता','चाडपर्व खर्च','पोशाक खर्च','योगदानमा आधारित पेन्सन/उपदान (आय)','जम्मा (७–१४)','सञ्चयकोष थप','बीमा थप','पेन्सन/उपदान थप','अन्य (नयाँ भत्ता/योगदान)','कुल जम्मा (१५–१९)','कैफियत'];
 const totals=Array(21).fill(0),sources=new Map(),notes=[];
 const rows=d.rows.map((r,i)=>{
  const a=k=>r.amounts[k]??0;
  const base=[r.basicPaisa,a('grade'),a('dearness'),a('local'),a('headship'),a('festival'),a('dress'),0];
  const subtotal=base.reduce(plus,0),pf=a('pfEmployer'),insurance=['teacherInsuranceEmployer','insuranceEmployer','healthInsuranceEmployer','accidentInsuranceEmployer'].map(a).reduce(plus,0),pension=plus(a('pensionEmployer'),a('gratuityEmployer'));
  const other=r.totalEmployerCostPaisa-subtotal-pf-insurance-pension;
  if(!money(other)||subtotal>r.grossPaisa||!Array.isArray(r.funding)||r.funding.reduce((n,f)=>plus(n,f.amountPaisa),0)!==r.totalEmployerCostPaisa)throw Error('तलब माग रकम मिलेन।');
  const numeric=[...base,subtotal,pf,insurance,pension,other,r.totalEmployerCostPaisa];
  numeric.forEach((v,j)=>totals[j+6]=plus(totals[j+6],v));
  for(const f of r.funding){if(typeof f.type!=='string'||!money(f.amountPaisa))throw Error('स्रोत मिलेन।');sources.set(f.type,plus(sources.get(f.type)??0,f.amountPaisa));}
  if(!r.position||!r.level||!r.rank)notes.push(r.staffName+' — पद/तह/श्रेणी प्रमाणित गर्नुहोस्।');
  return [i+1,r.staffName,r.position,r.level,r.rank,r.appointmentName,...numeric.map(x=>x/100),'अन्य शीर्षक छुट्टै विवरणमा'];
 });
 const demandPaisa=totals[19],cumulative=plus(releasedPaisa,demandPaisa);
 if(demandPaisa!==d.totals.totalEmployerCostPaisa||cumulative>annualApprovedPaisa)throw Error('वार्षिक स्वीकृत बजेटभन्दा बढी माग गर्न मिल्दैन।');
 return {title:'शिक्षक तलब माग फाराम — परीक्षण मस्यौदा (फाराम नं. २ आधारित)',headers,rows:[...rows,['','जम्मा','','','','',...totals.slice(6,20).map(x=>x/100),'']],sheetName:'Salary demand draft',filename:'salary-demand-draft-'+d.month+'.xlsx',metadata:['वार्षिक स्वीकृत रु. '+annualApprovedPaisa/100,'हालसम्म निकासा रु. '+releasedPaisa/100,'पूर्ण मासिक लागत रु. '+demandPaisa/100,'मागसहित जम्मा रु. '+cumulative/100,'बाँकी रु. '+(annualApprovedPaisa-cumulative)/100,'बजेट प्रमाण: '+budgetReference,'स्रोतगत लागत: '+[...sources].map(([k,v])=>k+' रु. '+v/100).join(' | '),'यो कुल लागतको मस्यौदा हो; कुनै एक निकायबाट मागिने वास्तविक अनुदान होइन। अन्य भत्ता/योगदान महल १९ मा समेटिएका छन्। महल १४ मा छुट्टै आय नभएकाले शून्य।',...notes],signatures:['तयार गर्ने','प्रधानाध्यापक'],officialReport:false,postingAuthorized:false,paymentAuthorized:false};
}
