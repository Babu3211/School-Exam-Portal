/** Class 9 Mathematics — question order, marks and levels follow the CDC 2078
 * specification grid and Class 9 model question (16 questions, 75 marks). Original numbers and contexts.
 * The printed CDC model adds up to 74; its Arithmetic area is one mark short of the
 * Grid (13). The dividend question part (ख) therefore carries 2 marks here. */
import {rs,num} from './cdc-model-engine.mjs';
const P=(m,l,ne,en,a)=>({m,l,ne,en,a});
const people=[['रमेश','Ramesh','उनी'],['सीता','Sita','उनी'],['विमला','Bimala','उनी'],['हरि','Hari','उनी'],['सुनिता','Sunita','उनी'],['कमल','Kamal','उनी']];
const uniq=a=>[...new Set(a)].sort((x,y)=>x-y);
const setText=a=>a.length?'{'+a.join(', ')+'}':'φ';
const minus=(a,b)=>a.filter(x=>!b.includes(x)),join=(...x)=>uniq(x.flat()),meet=(a,b)=>a.filter(x=>b.includes(x));
const isPrime=n=>n>1&&[...Array(n).keys()].slice(2).every(d=>n%d);

function sets(identity){return t=>{
 const n=t.pick([10,12,15]),U=Array.from({length:n},(_,i)=>i+1),k=t.pick([2,3,4]),f=t.pick(n===10?[6,8,10]:n===12?[6,8,12]:[6,12,15]);
 const third=t.pick(k===2?[['रूढ सङ्ख्याहरू','Prime numbers',isPrime]]:[['बिजोर सङ्ख्याहरू','Odd numbers',x=>x%2===1],['रूढ सङ्ख्याहरू','Prime numbers',isPrime],['जोर सङ्ख्याहरू','Even numbers',x=>x%2===0]]);
 const A=U.filter(x=>x%k===0),B=U.filter(x=>f%x===0),C=U.filter(third[2]),not=x=>minus(U,x);
 const forms=[
  ['A – (B ∪ C) = (A – B) ∩ (A – C)',minus(A,join(B,C)),meet(minus(A,B),minus(A,C)),'B ∪ C = '+setText(join(B,C))+'; A – B = '+setText(minus(A,B))+'; A – C = '+setText(minus(A,C))],
  ['A – (B ∩ C) = (A – B) ∪ (A – C)',minus(A,meet(B,C)),join(minus(A,B),minus(A,C)),'B ∩ C = '+setText(meet(B,C))+'; A – B = '+setText(minus(A,B))+'; A – C = '+setText(minus(A,C))],
  ['(A ∪ B)′ = A′ ∩ B′',not(join(A,B)),meet(not(A),not(B)),'A ∪ B = '+setText(join(A,B))+'; A′ = '+setText(not(A))+'; B′ = '+setText(not(B))]];
 const x=forms[identity];
 if(JSON.stringify(x[1])!==JSON.stringify(x[2]))throw Error('set identity');
 const ask=identity===1?['A ∩ B ∩ C','A ∩ B']:['A ∪ B ∪ C','B ∪ C'];
 const bigger=identity===1?ask[1]:ask[0],smaller=identity===1?ask[0]:ask[1];
 return {ne:`यदि सर्वव्यापक समूह U = {1 देखि ${n} सम्मका पूर्ण सङ्ख्याहरू} का उपसमूहहरू A = {${k} का अपवर्त्यहरू}, B = {${f} का गुणनखण्डहरू} र C = {${third[0]}} छन् भने,`,
  en:`If the subsets of the universal set U = {Whole numbers from 1 to ${n}} are A = {Multiples of ${k}}, B = {Factors of ${f}} and C = {${third[1]}} then,`,
  parts:[P(1,'K','U को गणनात्मकता कति हुन्छ, लेख्नुहोस् ।','What is the cardinality of the set U? Write.','n(U) = '+n),
   P(1,'U','माथिको जानकारीलाई भेनचित्रमा देखाउनुहोस् ।','Show the above information in a Venn-diagram.',`A = ${setText(A)}, B = ${setText(B)}, C = ${setText(C)}; तीनओटा समूह भएको सही भेनचित्र`),
   P(3,'A','प्रमाणित गर्नुहोस् : '+x[0],'Prove that : '+x[0],x[3]+'; दुवै पक्ष = '+setText(x[1])),
   P(1,'H',`${ask[0]} र ${ask[1]} कस्ता समूह हुन्, कारणसहित लेख्नुहोस् ।`,`What is the relationship between the sets ${ask[0]} and ${ask[1]}? Write with reason.`,`${smaller} ⊆ ${bigger}; ${smaller} का सबै सदस्य ${bigger} मा पर्छन् ।`)]};
};}
const slabs=[[500000,.01],[200000,.10],[300000,.20],[1000000,.30],[Infinity,.36]];
const tax=x=>{let left=x,sum=0,how=[];for(const [w,r] of slabs){const s=Math.min(left,w);if(s<=0)break;sum+=s*r;how.push('रु. '+rs(s)+' × '+Math.round(r*100)+'%');left-=s;}return [sum,how.join(' + ')];};
const taxTable={head:['आम्दानी (Income)','करको दर (Rate of tax)'],rows:[['Up to Rs. 5,00,000','1%'],['Rs. 5,00,001 to Rs. 7,00,000','10%'],['Rs. 7,00,001 to Rs. 10,00,000','20%'],['Rs. 10,00,001 to Rs. 20,00,000','30%'],['Above Rs. 20,00,000','36%']]};
const salary=t=>{
 const p=t.pick(people),S=t.int(41000,64000,500),D=t.pick([2000,2500,3000]),c=t.pick([1000,1500,2000,3000]);
 const income=13*S+12*D,epf=12*S*.1,taxable=income-epf-12*c,[x,how]=tax(taxable);
 return {ne:`${p[0]} अविवाहित शिक्षक हुन् । ${p[2]}को मासिक तलब रु. ${rs(S)} छ । ${p[2]}ले मासिक रु. ${rs(D)} महँगी भत्ता र वर्षमा एक पटक एक महिनाको तलब चाडपर्व खर्चबापत पाउँछन् । ${p[2]}को मासिक तलबको 10% रकम कर्मचारी सञ्चयकोषमा जम्मा हुन्छ । कोषमा जम्मा भएको रकममा कर लाग्दैन । अविवाहित व्यक्तिका लागि करको दर तलको तालिकामा छ ।`,
  en:`${p[1]} is an unmarried teacher whose monthly salary is Rs. ${rs(S)}. The teacher gets Rs. ${rs(D)} monthly as dearness allowance and a salary of one month as festival allowance once a year. 10% of the monthly salary is deposited in the Employee Provident Fund. No tax is charged on the amount deposited in a fund. The rate of tax for an unmarried person is given in the table.`,
  table:taxTable,parts:[P(1,'K','आयकर भन्नाले के बुझिन्छ, लेख्नुहोस् ।','What is meant by income tax? Write.','व्यक्ति वा संस्थाको आम्दानीमा नियमअनुसार राज्यलाई तिर्नुपर्ने कर'),
   P(2,'U','चाडपर्व खर्च र भत्तासहित वर्षभरिमा जम्मा कति आम्दानी हुन्छ, पत्ता लगाउनुहोस् ।','Find the total yearly income including festival and dearness allowance.',`13 × ${rs(S)} + 12 × ${rs(D)} = रु. ${rs(income)}`),
   P(2,'A',`मासिक रु. ${rs(c)} नागरिक लगानी कोषमा पनि जम्मा गर्दा वार्षिक कति आयकर तिर्नुपर्छ, पत्ता लगाउनुहोस् ।`,`If Rs. ${rs(c)} is also deposited monthly in the Citizen Investment Fund, how much yearly income tax should be paid?`,`करयोग्य आय = ${rs(income)} – ${rs(epf)} – ${rs(12*c)} = रु. ${rs(taxable)}; कर = ${how} = रु. ${rs(x)}`)]};
};
const commission=t=>{
 const p=t.pick(people),S=t.int(38000,48000,1000),r=t.pick([1,2]),sales=t.int(500000,900000,50000),com=sales*r/100,year=12*(S+com),[x,how]=tax(year);
 return {ne:`${p[0]} एउटा सहकारी पसलका अविवाहित कर्मचारी हुन् । ${p[2]}ले मासिक रु. ${rs(S)} तलब र मासिक बिक्रीको ${r}% कमिसन पाउँछन् । हरेक महिना रु. ${rs(sales)} को बिक्री हुन्छ । अविवाहित व्यक्तिका लागि करको दर तलको तालिकामा छ ।`,
  en:`${p[1]} is an unmarried employee of a co-operative shop who gets a monthly salary of Rs. ${rs(S)} and a commission of ${r}% on the monthly sales. The sales of every month are Rs. ${rs(sales)}. The rate of tax for an unmarried person is given in the table.`,
  table:taxTable,parts:[P(1,'K','कमिसन भन्नाले के बुझिन्छ, लेख्नुहोस् ।','What is meant by commission? Write.','बिक्री गरिदिएबापत बिक्री रकमको निश्चित प्रतिशतका रूपमा पाइने पारिश्रमिक'),
   P(2,'U','कमिसनसहित एक महिनाको जम्मा आम्दानी कति हुन्छ, पत्ता लगाउनुहोस् ।','Find the total income of a month including commission.',`कमिसन = रु. ${rs(com)}; जम्मा = रु. ${rs(S+com)}`),
   P(2,'A','वार्षिक कति आयकर तिर्नुपर्छ, पत्ता लगाउनुहोस् ।','How much yearly income tax should be paid? Find.',`वार्षिक आय = रु. ${rs(year)}; कर = ${how} = रु. ${rs(x)}`)]};
};
const dividend=t=>{
 const kitta=t.pick([200000,400000,500000,800000]),profit=t.pick([8000000,10000000,12000000]),pct=t.pick([5,8,10,12]),cash=kitta*100*pct/100,own=t.pick([500,800,1200,1500]),up=t.pick([1.5,2]);
 if(cash>profit)return dividend(t);
 return {ne:`केही युवाहरूले स्थानीय बासिन्दाको आर्थिक उन्नतिका लागि एउटा जलविद्युत् कम्पनी खोले । कम्पनीले प्रतिकित्ता रु. 100 का दरले ${rs(kitta)} कित्ता साधारण सेयर बिक्री गरी काम सुरु गर्‍यो । पहिलो वर्ष कम्पनीले रु. ${rs(profit)} खुद मुनाफा गर्‍यो । सञ्चालक समितिले मुनाफाबाट रु. ${rs(cash)} नगद लाभांश वितरण गर्ने निर्णय गर्‍यो ।`,
  en:`A group of youths opened a hydropower company for the financial improvement of local residents. The company started by selling ${rs(kitta)} kitta ordinary shares at Rs. 100 per kitta. In the first year it earned a net profit of Rs. ${rs(profit)}. The board decided to distribute Rs. ${rs(cash)} from the profit as cash dividend.`,
  parts:[P(1,'K','नगद लाभांश कुन रकमबाट वितरण गरिन्छ ?','From which amount is the cash dividend distributed?','कम्पनीको खुद मुनाफाबाट'),
   P(2,'A','सेयर पुँजीको कति प्रतिशत नगद लाभांश वितरण गरिएको रहेछ ?','What percent of the share capital was distributed as cash dividend?',`${rs(cash)} ÷ ${rs(kitta*100)} × 100% = ${pct}%`),
   P(1,'H',`मुनाफा रु. ${rs(profit*up)} भएको भए मुनाफाको उही अनुपातमा लाभांश दिँदा ${rs(own)} कित्ता सेयर किनेकी सञ्जीवनीले कति रकम पाउँथिन् ?`,`If the profit had been Rs. ${rs(profit*up)} and the dividend were given in the same ratio of the profit, how much would Sanjivani, who holds ${rs(own)} kitta shares, get?`,`लाभांश दर = ${num(pct*up)}%; रकम = ${rs(own)} × 100 × ${num(pct*up)}% = रु. ${rs(own*100*pct*up/100)}`)]};
};
const bills=t=>{
 const km=t.int(8,16),f=14,per=39,taxi=f+per*km,units=t.int(1100,1700,50),water=62240+(units-881)*71,limit=t.pick([800,1000,1200,1500]),calls=175+(limit-200);
 return {ne:`पानी प्रशोधन गर्ने एउटा उद्योगमा 3 इन्चको पाइपबाट पानी आउँछ । व्यवसायीले व्यापारिक सञ्चारका लागि एउटा टेलिफोन पनि जडान गरेका छन् । उनी आफ्नो घरबाट ${km} किलोमिटर टाढा रहेको उद्योगमा जान ट्याक्सी प्रयोग गर्छन् । तलको नियमका आधारमा प्रश्नको उत्तर दिनुहोस् :`,
  en:`In a water purifying company water is supplied through a 3-inch pipe. The owner has also joined a telephone for business contact and goes to the company, ${km} km far from home, by taxi. Answer the questions on the basis of the given rules:`,
  table:{head:['ट्याक्सी भाडा (Taxi fare)','3" पानीको पाइप, मासिक (Water, monthly)','टेलिफोन (Telephone)'],rows:[['न्यूनतम शुल्क (Minimum) Rs. 14','न्यूनतम 881 युनिटसम्म (up to 881 units) Rs. 62,240','पहिलो 175 कल (first 175 calls) Rs. 200'],['प्रति कि.मि. (per km) Rs. 39','थप प्रति युनिट (additional per unit) Rs. 71 (1 unit = 1000 litres)','थप प्रति कल (additional per call) Rs. 1']]},
  parts:[P(1,'U','घरबाट उद्योगसम्म एक पटक जाँदा कति ट्याक्सी भाडा तिर्नुपर्छ ?','How much taxi fare should be paid for travelling once from home to the company?',`14 + 39 × ${km} = रु. ${rs(taxi)}`),
   P(2,'A',`एक महिनामा ${rs(units*1000)} लिटर पानी प्रयोग गर्दा कति महसुल बुझाउनुपर्छ ?`,`How much should be paid for using ${rs(units*1000)} litres of water in a month?`,`${units} युनिट; 62240 + (${units} – 881) × 71 = रु. ${rs(water)}`),
   P(1,'H',`टेलिफोन खर्च रु. ${rs(limit)} नबढ्ने गरी एक महिनामा अधिकतम कति कल गर्न सकिन्छ ?`,`At most how many calls can be made in a month so that the telephone charge does not exceed Rs. ${rs(limit)}?`,`175 + (${limit} – 200) ÷ 1 = ${calls} कल`)]};
};
const electricity=t=>{
 const u=t.int(75,95),u2=t.int(24,30),w=t.pick([1000,1500,2000]),h=t.pick([1,2]),bill=x=>50+(x<=20?x*3:60+(Math.min(x,30)-20)*6.5+Math.max(0,x-30)*9.5),extra=w*h*30/1000;
 return {ne:`एउटा घरमा जडान भएको विद्युत् मिटरको मासिक महसुल दर तलको तालिकामा दिइएको छ । सो घरमा असोज महिनामा ${u2} युनिट र कात्तिक महिनामा ${u} युनिट विद्युत् खपत भयो ।`,
  en:`The monthly electricity tariff of a house is given in the table. The house consumed ${u2} units in Ashoj and ${u} units in Kartik.`,
  table:{head:['खपत युनिट (Units consumed)','दर प्रति युनिट (Rate per unit)'],rows:[['0 – 20','Rs. 3.00'],['21 – 30','Rs. 6.50'],['30 भन्दा माथि (above 30)','Rs. 9.50'],['मासिक न्यूनतम सेवा शुल्क (Service charge)','Rs. 50']]},
  parts:[P(1,'U','असोज महिनाको विद्युत् महसुल कति हुन्छ ?','What is the electricity charge of Ashoj?',`50 + 20 × 3 + ${u2-20} × 6.5 = रु. ${rs(bill(u2))}`),
   P(2,'A','कात्तिक महिनाको विद्युत् महसुल पत्ता लगाउनुहोस् ।','Find the electricity charge of Kartik.',`50 + 60 + 65 + ${u-30} × 9.5 = रु. ${rs(bill(u))}`),
   P(1,'H',`मङ्सिर (30 दिन) मा कात्तिकको खपतका अतिरिक्त ${w} वाटको हिटर दैनिक ${h} घण्टा चलाउँदा महसुल कति बढ्छ ?`,`If, in addition to the consumption of Kartik, a ${w} watt heater is used ${h} hour(s) daily in Mangsir (30 days), by how much does the charge increase?`,`थप युनिट = ${extra}; थप महसुल = ${extra} × 9.5 = रु. ${rs(extra*9.5)}`)]};
};
const room=t=>{
 const l=t.int(6,10),b=t.int(4,l-1),h=t.pick([3,3.5,4]),door=t.pick([2,3]),win=t.pick([1.5,2,2.25]),area=2*h*(l+b),net=area-door-2*win,r1=t.pick([150,175,180]),r2=r1+t.pick([50,75,100]);
 return {ne:`एउटा विद्यालयको आयताकार कोठाको चार भित्ताको क्षेत्रफल ${num(area)} वर्गमिटर छ । उक्त कोठाको लम्बाइ र चौडाइ क्रमशः ${l} मिटर र ${b} मिटर छ । कोठामा ${door} वर्गमिटर क्षेत्रफल भएको एउटा ढोका र प्रत्येक ${win} वर्गमिटर क्षेत्रफल भएका 2 ओटा झ्याल छन् ।`,
  en:`The area of four walls of a rectangular room of a school is ${num(area)} sq. metre. Its length and breadth are ${l} m and ${b} m respectively. The room has a door of area ${door} sq. metre and two windows of area ${win} sq. metre each.`,fig:{type:'box',l:l+' m',b:b+' m',h:'h'},
  parts:[P(1,'K','चार भित्ताको क्षेत्रफल पत्ता लगाउने सूत्र लेख्नुहोस् ।','Write the formula for finding the area of four walls.','A = 2h(l + b)'),
   P(1,'U','उक्त कोठाको उचाइ पत्ता लगाउनुहोस् ।','Find the height of that room.',`h = ${num(area)} ÷ [2(${l} + ${b})] = ${h} m`),
   P(2,'A',`झ्याल ढोकाबाहेक चार भित्तामा रङ लगाउन प्रति वर्गमिटर रु. ${r1} का दरले जम्मा कति खर्च लाग्छ ?`,`Find the total cost of colouring the four walls except the door and windows at Rs. ${r1} per sq. metre.`,`${num(net)} × ${r1} = रु. ${rs(net*r1)}`),
   P(1,'H',`यदि प्रति वर्गमिटर रु. ${r2} का दरले कागज टाँसियो भने रङ लगाउँदाभन्दा कति रुपियाँ बढी पर्छ, तुलना गर्नुहोस् ।`,`If paper is pasted at Rs. ${r2} per sq. metre instead, how much more does it cost than colouring? Compare.`,`${num(net)} × (${r2} – ${r1}) = रु. ${rs(net*(r2-r1))} बढी`)]};
};
const cylinder=(ask)=>t=>{
 const r=t.pick([7,14,10.5]),h=t.pick([10,12,15,20,24].filter(x=>x!==r)),c=2*22/7*r*h,v=22/7*r*r*h,b=22/7*r*r;
 const given=ask===0?[`भित्री अर्धव्यास र उचाइको योगफल ${r+h} से.मि. र वक्रसतहको क्षेत्रफल ${num(c)} वर्ग से.मि. छ । (उचाइ अर्धव्यासभन्दा ${h>r?'बढी':'कम'} छ ।)`,`The sum of its inner radius and height is ${r+h} cm and its curved surface area is ${num(c)} sq. cm. (The height is ${h>r?'more':'less'} than the radius.)`]:
  [`आधारको परिधि ${num(2*22/7*r)} से.मि. र उचाइ ${h} से.मि. छ ।`,`The circumference of its base is ${num(2*22/7*r)} cm and its height is ${h} cm.`];
 return {ne:'चित्रमा एउटा बेलनाकार बट्टा देखाइएको छ । '+given[0],en:'A cylindrical can is shown in the figure. '+given[1],fig:{type:'cylinder',r:'r',h:'h'},
  parts:[P(1,'K',ask===0?'बेलनाको वक्रसतहको क्षेत्रफल पत्ता लगाउने सूत्र लेख्नुहोस् ।':'बेलनाको आयतन पत्ता लगाउने सूत्र लेख्नुहोस् ।',ask===0?'Write the formula for finding the curved surface area of a cylinder.':'Write the formula for finding the volume of a cylinder.',ask===0?'2πrh':'V = πr^{2}h'),
   P(3,'A','उक्त बट्टामा कति लिटर तेल अटाउँछ, पत्ता लगाउनुहोस् । (π = [[22|7]])','Find how many litres of oil the can holds. (π = [[22|7]])',`${ask===0?`rh = ${num(r*h)}, r + h = ${r+h} ⇒ `:''}r = ${r} cm, h = ${h} cm; V = [[22|7]] × ${r}^{2} × ${h} = ${num(v)} cm^{3} = ${num(v/1000,3)} लिटर`)]};
};
const tent=t=>{
 const a=t.pick([6,8,10,12]),L=t.int(12,18),tri=Math.sqrt(3)/2*a*a,L2=L+t.pick([-2,2,3,4]),cloth=tri+3*a*L2;
 return {ne:`चित्रमा समबाहु त्रिभुजाकार आधार भएको प्रिज्म आकारको टेन्ट देखाइएको छ । त्रिभुजाकार सतहको किनाराको लम्बाइ ${a} फिट र टेन्टको लम्बाइ ${L} फिट छ । (√3 = 1.732)`,en:`An equilateral triangular prism shaped tent is shown in the figure. The side of the triangular surface is ${a} ft and the length of the tent is ${L} ft. (√3 = 1.732)`,fig:{type:'prism',side:a+' ft',len:L+' ft'},
  parts:[P(2,'U','उक्त टेन्टका त्रिभुजाकार सतहहरूको जम्मा क्षेत्रफल पत्ता लगाउनुहोस् ।','Find the total area of the triangular surfaces of the tent.',`2 × [[√3|4]] × ${a}^{2} = ${num(1.732/2*a*a)} वर्ग फिट`),
   P(2,'H',`त्रिभुजाकार सतह उही नापको रहने गरी भुइँसमेत ढाक्न जम्मा ${num(1.732/2*a*a+3*a*L2)} वर्ग फिट कपडा प्रयोग गर्दा टेन्टको लम्बाइ पहिलेको भन्दा कति बढी वा घटी हुन्छ ?`,`If ${num(1.732/2*a*a+3*a*L2)} square feet of cloth is used in all, floor included, keeping the triangular surfaces the same, how much more or less is the new length than the previous one?`,`3 × ${a} × L = ${3*a*L2} ⇒ L = ${L2} फिट; ${Math.abs(L2-L)} फिट ${L2>L?'बढी':'घटी'}`)]};
};
const box=t=>{
 const l=t.pick([40,50,60]),b=t.pick([20,30]),h=t.pick([25,35,40]),v=l*b*h,tsa=2*(l*b+b*h+l*h),up=t.pick([10,20]);
 return {ne:`चित्रमा एउटा आयताकार प्रिज्म आकारको पानी ट्याङ्की देखाइएको छ । यसको लम्बाइ ${l} से.मि., चौडाइ ${b} से.मि. र उचाइ ${h} से.मि. छ ।`,en:`A rectangular prism shaped water tank is shown in the figure. Its length, breadth and height are ${l} cm, ${b} cm and ${h} cm respectively.`,fig:{type:'box',l:l+' cm',b:b+' cm',h:h+' cm'},
  parts:[P(2,'U','उक्त ट्याङ्कीको पूरा सतहको क्षेत्रफल पत्ता लगाउनुहोस् ।','Find the total surface area of the tank.',`2(lb + bh + lh) = ${rs(tsa)} cm^{2}`),
   P(2,'H',`आधार उही राखी उचाइ ${up} से.मि. बढाउँदा पहिलेको भन्दा कति लिटर बढी पानी अटाउँछ ?`,`If the height is increased by ${up} cm keeping the base the same, how many litres more water will it hold?`,`${l} × ${b} × ${up} = ${rs(l*b*up)} cm^{3} = ${num(l*b*up/1000)} लिटर`)]};
};
const sequence=t=>{
 const a=t.int(-3,12),d=t.pick([-5,-4,-3,3,4,5,6]),n=t.int(9,20),k=a+(n-1)*d;
 return {ne:`यहाँ एउटा अङ्कगणितीय अनुक्रम दिइएको छ : ${a}, ${a+d}, ${a+2*d}, …`,en:`An arithmetic sequence is given here : ${a}, ${a+d}, ${a+2*d}, …`,
  parts:[P(1,'K','अङ्कगणितीय अनुक्रमको साधारण पद पत्ता लगाउने सूत्र लेख्नुहोस् ।','Write the formula for finding the general term of an arithmetic sequence.','t_{n} = a + (n – 1)d'),
   P(1,'U','दिइएको अनुक्रमको समान अन्तर पत्ता लगाउनुहोस् ।','Find the common difference of the given sequence.','d = '+d),
   P(2,'A',`उक्त अनुक्रमको कतिऔँ पद ${k} हुन्छ, पत्ता लगाउनुहोस् ।`,`Which term of the sequence is ${k}? Find.`,`${k} = ${a} + (n – 1)(${d}) ⇒ n = ${n}`)]};
};
const geometric=t=>{
 const a=t.pick([1,2,3,5]),r=t.pick([2,3]),n=t.int(6,8),k=a*r**(n-1);
 return {ne:`यहाँ एउटा ज्यामितीय अनुक्रम दिइएको छ : ${a}, ${a*r}, ${a*r*r}, …`,en:`A geometric sequence is given here : ${a}, ${a*r}, ${a*r*r}, …`,
  parts:[P(1,'K','ज्यामितीय अनुक्रमको साधारण पद पत्ता लगाउने सूत्र लेख्नुहोस् ।','Write the formula for finding the general term of a geometric sequence.','t_{n} = ar^{n–1}'),
   P(1,'U','दिइएको अनुक्रमको समान अनुपात पत्ता लगाउनुहोस् ।','Find the common ratio of the given sequence.','r = '+r),
   P(2,'A',`उक्त अनुक्रमको कतिऔँ पद ${k} हुन्छ, पत्ता लगाउनुहोस् ।`,`Which term of the sequence is ${k}? Find.`,`${k} = ${a} × ${r}^{n–1} ⇒ n = ${n}`)]};
};
const simp=t=>t.pick([
 ['([[x^{a}|x^{b}]])^{a^{2}+ab+b^{2}} × ([[x^{b}|x^{c}]])^{b^{2}+bc+c^{2}} × ([[x^{c}|x^{a}]])^{c^{2}+ca+a^{2}}','x^{a³–b³+b³–c³+c³–a³} = x^{0} = 1'],
 ['([[x^{a}|x^{b}]])^{a+b} × ([[x^{b}|x^{c}]])^{b+c} × ([[x^{c}|x^{a}]])^{c+a}','x^{a²–b²+b²–c²+c²–a²} = x^{0} = 1'],
 ['([[x^{l}|x^{m}]])^{l+m–n} × ([[x^{m}|x^{n}]])^{m+n–l} × ([[x^{n}|x^{l}]])^{n+l–m}','x^{l²–m²–ln+mn+m²–n²–lm+ln+n²–l²–mn+lm} = x^{0} = 1']]);
const hcf=lcm=>t=>{
 const k=t.pick([1,2,3,4,5]),k2=k*k,k3=k2*k,k4=k3*k,[s,sa]=simp(t),c=n=>n===1?'':n;
 const p1=`x^{3} + ${k3}`,p2=`x^{4} + ${c(k2)}x^{2} + ${k4}`;
 return {ne:'दिइएका बीजीय अभिव्यञ्जकका आधारमा उत्तर दिनुहोस् ।',en:'Answer on the basis of the given algebraic expressions.',
  parts:[P(3,'U',`${lcm?'ल.स.':'म.स.'} पत्ता लगाउनुहोस् : ${p1} र ${p2}`,`Find the ${lcm?'L.C.M.':'H.C.F.'} of : ${p1} and ${p2}`,`${p1} = (x + ${k})(x^{2} – ${c(k)}x + ${k2}); ${p2} = (x^{2} + ${c(k)}x + ${k2})(x^{2} – ${c(k)}x + ${k2}); `+(lcm?`ल.स. = (x + ${k})(${p2})`:`म.स. = x^{2} – ${c(k)}x + ${k2}`)),
   P(3,'A','सरल गर्नुहोस् : '+s,'Simplify : '+s,sa)]};
};
const simul=t=>{
 const d=t.int(140,170,5),diff=t.pick([10,15,20]),p=d+diff,m=t.pick([10,15]),n=t.pick([20,25,30]),total=m*p+n*d,up=10,p2=p*1.1,d2=d*1.1,q=t.int(5,12),sum=q*(p2+d2);
 return {ne:`कुनै दिन एक लिटर पेट्रोलको मूल्य एक लिटर डिजेलको मूल्यभन्दा रु. ${diff} ले बढी थियो । उक्त दिन रमेशले रु. ${rs(total)} मा ${m} लिटर पेट्रोल र ${n} लिटर डिजेल किनेका थिए ।`,en:`On a certain day the price of 1 litre of petrol was Rs. ${diff} more than the price of 1 litre of diesel. On that day Ramesh bought ${m} litres of petrol and ${n} litres of diesel for Rs. ${rs(total)}.`,
  parts:[P(1,'U','दिइएको कथनलाई रेखीय समीकरणका रूपमा प्रस्तुत गर्नुहोस् ।','Express the given statement in the form of linear equations.',`x – y = ${diff}; ${m}x + ${n}y = ${total} (x = पेट्रोल, y = डिजेल)`),
   P(2,'A','डिजेल र पेट्रोलको प्रतिलिटर मूल्य कति कति रहेछ, पत्ता लगाउनुहोस् ।','Find the price of diesel and petrol per litre.',`डिजेल रु. ${d}, पेट्रोल रु. ${p}`),
   P(2,'H',`यदि दुवैको मूल्यमा ${up}% ले वृद्धि भयो भने रमेशले रु. ${rs(sum)} मा दुवै बराबर परिमाणमा कति कति लिटर किन्न सक्छन् ?`,`If the price of each is increased by ${up}%, how many litres of each can Ramesh buy for Rs. ${rs(sum)} so that the quantity of both is the same?`,`${num(p2)}q + ${num(d2)}q = ${num(sum)} ⇒ q = ${q} लिटर`)]};
};
const pens=t=>{
 const c=t.int(40,60,5),p=t.int(15,30,5),a=t.int(3,6),b=t.int(2,5),a2=a+t.int(1,3),b2=b+t.int(4,6),off=t.pick([10,20]),q=t.int(4,9);
 const T1=a*c+b*p,T2=a2*c+b2*p,T3=q*(c+p)*(1-off/100);
 return {ne:`एउटा स्टेसनरीमा ${a} ओटा कापी र ${b} ओटा कलमको मूल्य रु. ${rs(T1)} तथा ${a2} ओटा कापी र ${b2} ओटा कलमको मूल्य रु. ${rs(T2)} पर्छ ।`,en:`In a stationery shop ${a} copies and ${b} pens cost Rs. ${rs(T1)} whereas ${a2} copies and ${b2} pens cost Rs. ${rs(T2)}.`,
  parts:[P(1,'U','दिइएको कथनलाई रेखीय समीकरणका रूपमा प्रस्तुत गर्नुहोस् ।','Express the given statement in the form of linear equations.',`${a}x + ${b}y = ${T1}; ${a2}x + ${b2}y = ${T2} (x = कापी, y = कलम)`),
   P(2,'A','एउटा कापी र एउटा कलमको मूल्य पत्ता लगाउनुहोस् ।','Find the price of a copy and a pen.',`कापी रु. ${c}, कलम रु. ${p}`),
   P(2,'H',`दुवैमा ${off}% छुट दिँदा रु. ${rs(T3)} मा कापी र कलम बराबर सङ्ख्यामा कति कति ओटा किन्न सकिन्छ ?`,`If ${off}% discount is given on both, how many copies and pens in equal number can be bought for Rs. ${rs(T3)}?`,`(${num(c*(1-off/100))} + ${num(p*(1-off/100))})q = ${num(T3)} ⇒ q = ${q}`)]};
};
const triangle1={ne:'त्रिभुज ABC को एउटा भुजालाई लम्ब्याइएको अवस्थामा,',en:'In the condition of extending any one side of a triangle ABC,',
 parts:[P(3,'A','दुईओटा फरक फरक नापका त्रिभुज ABC को चित्र बनाई त्रिभुजको बाहिरी कोण र त्यससँग अनासन्न दुई भित्री कोणको योगफलको सम्बन्धलाई प्रयोगात्मक रूपमा परीक्षण गर्नुहोस् ।','Verify experimentally, by drawing two triangles of different sizes, that the exterior angle of a triangle is equal to the sum of the two non-adjacent interior angles.','2 ओटा चित्र (१), कोण नापी तालिका (१), निष्कर्ष ∠ACD = ∠BAC + ∠ABC (१)'),
  P(2,'H','यदि ∆ABC समबाहु त्रिभुज भएको अवस्थामा AC लाई AC = CD हुने गरी D सम्म लम्ब्याई B र D जोड्दा ∠ABC र ∠CBD को अनुपात कति हुन्छ, गणना गर्नुहोस् ।','If ∆ABC is an equilateral triangle, AC is produced to D such that AC = CD and B, D are joined, find the ratio of ∠ABC and ∠CBD.','∠BCD = 120°, BC = CD ⇒ ∠CBD = 30°; 60° : 30° = 2 : 1')]};
const triangle2={ne:'समद्विबाहु त्रिभुज ABC मा AB = AC छ ।',en:'In an isosceles triangle ABC, AB = AC.',
 parts:[P(3,'A','दुईओटा फरक फरक नापका समद्विबाहु त्रिभुज बनाई आधारका कोणहरू बराबर हुन्छन् भन्ने तथ्यलाई प्रयोगात्मक रूपमा परीक्षण गर्नुहोस् ।','Verify experimentally, by drawing two isosceles triangles of different sizes, that the base angles are equal.','2 ओटा चित्र (१), नापको तालिका (१), निष्कर्ष ∠ABC = ∠ACB (१)'),
  P(2,'H','यदि ∠BAC को मान आधारको एउटा कोणको दोब्बर भए त्रिभुजका तीनै कोण पत्ता लगाई यो कस्तो त्रिभुज हो, कारणसहित लेख्नुहोस् ।','If ∠BAC is double of a base angle, find all three angles and state with reason what type of triangle it is.','x + x + 2x = 180° ⇒ 45°, 45°, 90°; एउटा कोण 90° भएकाले समकोणी समद्विबाहु त्रिभुज')]};
const triangle3={ne:'एउटा त्रिभुज ABC का भुजाहरूको नापका सम्बन्धमा,',en:'About the lengths of the sides of a triangle ABC,',
 parts:[P(3,'A','दुईओटा फरक फरक नापका त्रिभुज बनाई कुनै दुई भुजाको योगफल तेस्रो भुजाभन्दा बढी हुन्छ भन्ने तथ्यलाई प्रयोगात्मक रूपमा परीक्षण गर्नुहोस् ।','Verify experimentally, by drawing two triangles of different sizes, that the sum of any two sides of a triangle is greater than the third side.','2 ओटा चित्र (१), भुजाको नाप र योगफलको तालिका (१), निष्कर्ष AB + BC > AC (१)'),
  P(2,'H','दुई भुजा 5 cm र 9 cm भएको त्रिभुजको तेस्रो भुजा x को सम्भावित मान कुन कुन सीमाभित्र पर्छ, कारणसहित लेख्नुहोस् ।','Two sides of a triangle are 5 cm and 9 cm. Between which limits does the third side x lie? Write with reason.','9 – 5 < x < 9 + 5 ⇒ 4 cm < x < 14 cm; दुई भुजाको योग तेस्रोभन्दा बढी हुनुपर्छ')]};
const rhombus=t=>{
 const m=t.int(4,9),a=t.pick([1,2,3]),AB=2*m-a,b=AB-m,ac=t.pick([5,6,7]),bd=ac+t.pick([1,2,3]);
 return {ne:'समबाहु चतुर्भुज ABCD को चित्र दिइएको छ ।',en:'The figure of a rhombus ABCD is given.',fig:{type:'rhombus'},
  parts:[P(1,'K','समबाहु चतुर्भुजका विकर्णहरूको सम्बन्ध कस्तो हुन्छ ?','What is the relation between the diagonals of a rhombus?','विकर्णहरू परस्पर समकोणमा समद्विभाजित हुन्छन् ।'),
   P(1,'U',`यदि AB = (2m – ${a}) से.मि. र BC = (m ${b<0?'– '+-b:'+ '+b}) से.मि. भए m को मान पत्ता लगाउनुहोस् ।`,`If AB = (2m – ${a}) cm and BC = (m ${b<0?'– '+-b:'+ '+b}) cm then find the value of m.`,'m = '+m),
   P(2,'A',`विकर्ण AC = ${ac} से.मि. र विकर्ण BD = ${bd} से.मि. भएको समबाहु चतुर्भुज ABCD को रचना गर्नुहोस् ।`,`Construct a rhombus ABCD in which diagonal AC = ${ac} cm and BD = ${bd} cm.`,'AC को लम्बार्धक खिची दुवैतिर '+bd/2+' cm लिएर B, D जोडेको सही रचना')]};
};
const parallelogram=t=>{
 const x=t.int(20,35),k=t.int(5,15),ang=2*x+k,k2=ang-x,AB=t.pick([5,6]),BC=t.pick([4,4.5]),A=t.pick([45,60,75]);
 return {ne:'समानान्तर चतुर्भुज ABCD को चित्र दिइएको छ ।',en:'The figure of a parallelogram ABCD is given.',fig:{type:'parallelogram',a:'',c:''},
  parts:[P(1,'K','समानान्तर चतुर्भुजका सम्मुख कोणहरूको सम्बन्ध कस्तो हुन्छ ?','What is the relation between the opposite angles of a parallelogram?','सम्मुख कोणहरू बराबर हुन्छन् ।'),
   P(1,'U',`यदि ∠A = (2x + ${k})° र ∠C = (x + ${k2})° भए x को मान पत्ता लगाउनुहोस् ।`,`If ∠A = (2x + ${k})° and ∠C = (x + ${k2})° then find the value of x.`,'x = '+x),
   P(2,'A',`AB = ${AB} से.मि., BC = ${BC} से.मि. र ∠ABC = ${A}° भएको समानान्तर चतुर्भुज ABCD को रचना गर्नुहोस् ।`,`Construct a parallelogram ABCD in which AB = ${AB} cm, BC = ${BC} cm and ∠ABC = ${A}°.`,'दिइएको नापअनुसारको सही रचना (आधार र कोण १, पूर्ण चित्र १)')]};
};
const chord=t=>{
 const [op,half,r]=t.pick([[6,8,10],[3,4,5],[5,12,13],[9,12,15],[8,15,17]]),less=half-1;
 return {ne:'केन्द्रबिन्दु O भएको वृत्तमा केन्द्रबाट जीवा AB मा खिचिएको लम्ब रेखा OP छ ।',en:'In the circle with centre O, perpendicular OP is drawn on the chord AB.',fig:{type:'chord'},
  parts:[P(1,'K','OAB कस्तो प्रकारको त्रिभुज हो ?','What type of triangle is ∆OAB?','समद्विबाहु त्रिभुज (OA = OB)'),
   P(2,'U',`जीवा AB = ${2*half} cm र OP = ${op} cm भए उक्त वृत्तको अर्धव्यास कति हुन्छ, पत्ता लगाउनुहोस् ।`,`If the chord AB = ${2*half} cm and OP = ${op} cm then find the radius of the circle.`,`AP = ${half} cm; r = √(${op}^{2} + ${half}^{2}) = ${r} cm`),
   P(1,'H',`के बिन्दु A र B बाट जाने ${less} cm अर्धव्यासको वृत्त खिच्न सकिन्छ ? कारणसहित लेख्नुहोस् ।`,`Can a circle of radius ${less} cm passing through A and B be drawn? Write with reason.`,`सकिँदैन; व्यास ${2*less} cm जीवा AB = ${2*half} cm भन्दा छोटो हुन्छ, जुन असम्भव छ ।`)]};
};
const chord2=t=>{
 const [op,half,r]=t.pick([[6,8,10],[5,12,13],[9,12,15],[8,15,17],[12,16,20]]);
 return {ne:'केन्द्रबिन्दु O भएको वृत्तमा केन्द्रबाट जीवा AB मा खिचिएको लम्ब रेखा OP छ ।',en:'In the circle with centre O, perpendicular OP is drawn on the chord AB.',fig:{type:'chord'},
  parts:[P(1,'K','OP ले जीवा AB लाई कसरी विभाजन गर्छ ?','How does OP divide the chord AB?','दुई बराबर भागमा (AP = PB)'),
   P(2,'U',`वृत्तको अर्धव्यास ${r} cm र OP = ${op} cm भए जीवा AB को लम्बाइ पत्ता लगाउनुहोस् ।`,`If the radius of the circle is ${r} cm and OP = ${op} cm, find the length of the chord AB.`,`AP = √(${r}^{2} – ${op}^{2}) = ${half}; AB = ${2*half} cm`),
   P(1,'H',`केन्द्रबाट ${op} cm कै दुरीमा रहेको अर्को जीवा CD को लम्बाइ कति हुन्छ ? कारणसहित लेख्नुहोस् ।`,`What is the length of another chord CD which is also ${op} cm from the centre? Write with reason.`,`${2*half} cm; केन्द्रबाट बराबर दुरीमा रहेका जीवाहरू बराबर हुन्छन् ।`)]};
};
const stats=t=>{
 const step=10,start=t.pick([10,20,30]),x=[0,1,2,3,4,5].map(i=>start+i*step);let f;
 do f=x.map(()=>t.int(2,6));while(f.reduce((a,b)=>a+b)%2===0||f[5]+f[4]<3);
 const N=f.reduce((a,b)=>a+b),cf=f.map((_,i)=>f.slice(0,i+1).reduce((a,b)=>a+b)),pos=(N+1)/2,mi=cf.findIndex(c=>c>=pos),med=x[mi];
 if(mi>=5)return stats(t);
 const hi=x.map((v,i)=>[v,f[i]]).slice(mi+1),n=hi.reduce((a,b)=>a+b[1],0),s=hi.reduce((a,b)=>a+b[0]*b[1],0);
 return {ne:`कक्षा 9 को गणित विषयको परीक्षामा ${N} जना विद्यार्थीले प्राप्त गरेको अङ्क तलको तालिकामा दिइएको छ । उक्त तथ्याङ्कका आधारमा सोधिएका प्रश्नको उत्तर दिनुहोस् :`,en:`The marks obtained by ${N} students of class 9 in a mathematics exam are given in the table. Answer the following questions on the basis of the data:`,
  table:{rows:[['प्राप्ताङ्क (Marks obtained)',...x],['विद्यार्थी सङ्ख्या (No. of students)',...f]]},
  parts:[P(1,'K','दिइएको तथ्याङ्कलाई कुन श्रेणीमा प्रस्तुत गरिएको छ ?','In which series is the given data presented?','खण्डित श्रेणी (Discrete series)'),
   P(1,'U','दिइएको तथ्याङ्कका आधारमा सञ्चित बारम्बारता तालिका निर्माण गर्नुहोस् ।','Construct a cumulative frequency table from the given data.','सञ्चित बारम्बारता : '+cf.join(', ')),
   P(2,'A','विद्यार्थीहरूको मध्यिका प्राप्ताङ्क कति रहेछ, पत्ता लगाउनुहोस् ।','Find the median of the marks.',`([[N+1|2]]) = ${pos} औँ पद; मध्यिका = ${med}`),
   P(1,'H','मध्यिकाभन्दा बढी अङ्क प्राप्त गर्ने विद्यार्थीको औसत प्राप्ताङ्क गणना गर्नुहोस् ।','Calculate the average marks of the students who got more than the median.',`${s} ÷ ${n} = ${num(s/n)}`)]};
};
const cards=t=>{
 const n=t.pick([20,25,30]),a=t.pick([3,4,6,7]),b=t.pick([5,8,9]),ca=Math.floor(n/a),cb=Math.floor(n/b);
 return {ne:`1 देखि ${n} सम्म लेखिएका सङ्ख्यापत्तीहरू दिइएका छन् ।`,en:`The number cards numbered from 1 to ${n} are given.`,
  parts:[P(1,'K','n(E) ले अनुकूल परिणाम सङ्ख्या र n(S) ले कुल परिणाम सङ्ख्या जनाउँछ भने P(E) पत्ता लगाउने सूत्र लेख्नुहोस् ।','If n(E) is the number of favourable outcomes and n(S) the number of possible outcomes, write the formula for P(E).','P(E) = [[n(E)|n(S)]]'),
   P(2,'U',`पत्तीलाई राम्ररी फिटेर एउटा पत्ती थुत्दा ${a} ले निःशेष भाग जाने सङ्ख्या आउने सम्भाव्यता कति हुन्छ ?`,`A card is drawn after shuffling. Find the probability of getting a number divisible by ${a}.`,`n(E) = ${ca}; P = [[${ca}|${n}]]`),
   P(2,'A',`पत्तीलाई राम्ररी फिटेर एउटा पत्ती थुत्दा ${b} ले निःशेष भाग नजाने सङ्ख्या आउने सम्भाव्यता कति हुन्छ ?`,`A card is drawn after shuffling. Find the probability of getting a number not divisible by ${b}.`,`1 – [[${cb}|${n}]] = [[${n-cb}|${n}]]`),
   P(1,'H','कुन अवस्थामा सम्भाव्यताको अधिकतम मान प्राप्त हुन्छ ? कारणसहित लेख्नुहोस् ।','In what condition is the maximum value of probability obtained? Write with reason.','घटना निश्चित हुँदा n(E) = n(S) भएकाले P(E) = 1')]};
};
const balls=t=>{
 const r=t.int(3,7),b=t.int(2,6),g=t.int(2,5),n=r+b+g;
 return {ne:`एउटा झोलामा उस्तै आकारका ${r} ओटा राता, ${b} ओटा निला र ${g} ओटा हरिया बल छन् ।`,en:`A bag contains ${r} red, ${b} blue and ${g} green balls of the same size.`,
  parts:[P(1,'K','सम्भाव्यताको मान कतिदेखि कतिसम्म हुन्छ ?','What is the range of the value of probability?','0 देखि 1 सम्म'),
   P(2,'U','नहेरी एउटा बल निकाल्दा रातो बल पर्ने सम्भाव्यता कति हुन्छ ?','If a ball is drawn at random, what is the probability of getting a red ball?',`[[${r}|${n}]]`),
   P(2,'A','नहेरी एउटा बल निकाल्दा निलो बल नपर्ने सम्भाव्यता कति हुन्छ ?','If a ball is drawn at random, what is the probability of not getting a blue ball?',`1 – [[${b}|${n}]] = [[${n-b}|${n}]]`),
   P(1,'H','उक्त झोलाबाट पहेँलो बल पर्ने सम्भाव्यता कति हुन्छ ? कारणसहित लेख्नुहोस् ।','What is the probability of getting a yellow ball from the bag? Write with reason.','0; झोलामा पहेँलो बल नभएकाले n(E) = 0 (असम्भव घटना)')]};
};
const trig=t=>{
 const [p,b,h]=t.pick([[3,4,5],[5,12,13],[8,15,17]]),k=t.pick([2,3]),which=t.pick(['cos','sin']);
 const len=which==='cos'?b*k:p*k,side=which==='cos'?['आधार QR','base QR','QR']:['लम्ब PQ','perpendicular PQ','PQ'],top=which==='cos'?b:p;
 return {ne:'दिइएको समकोणी त्रिभुज PQR मा ∠PQR = 90° र ∠PRQ = θ सन्दर्भ कोण भए तलका प्रश्नहरूको उत्तर दिनुहोस् :',en:'In the given right angled triangle PQR, ∠PQR = 90° and the reference angle ∠PRQ = θ, answer the following questions:',fig:{type:'right'},
  parts:[P(1,'K','[[PQ|PR]] को अनुपातले कुन त्रिकोणमितीय अनुपात जनाउँछ ?','Which trigonometric ratio does [[PQ|PR]] represent?','sin θ'),
   P(1,'U','sin^{2}θ + cos^{2}θ को मान कति हुन्छ, पत्ता लगाउनुहोस् ।','What is the value of sin^{2}θ + cos^{2}θ? Find.','[[PQ^{2} + QR^{2}|PR^{2}]] = 1'),
   P(1,'A',`यदि ${which} θ = [[${top}|${h}]] र PR = ${h*k} एकाइ भए ${side[0]} को लम्बाइ कति होला ?`,`If ${which} θ = [[${top}|${h}]] and PR = ${h*k} units, find the length of the ${side[1]}.`,`${side[2]} = ${len} एकाइ`),
   P(1,'H','यदि PR को लम्बाइ PQ को लम्बाइको दोब्बर भए θ को मान कति डिग्री हुन्छ ?','If the length of PR is double the length of PQ, what is the value of θ in degrees?','sin θ = [[1|2]] ⇒ θ = 30°')]};
};
const trig2=t=>{
 const [p,b,h]=t.pick([[3,4,5],[5,12,13],[8,15,17]]),k=t.pick([2,3,4]);
 return {ne:'दिइएको समकोणी त्रिभुज PQR मा ∠PQR = 90° र ∠PRQ = θ सन्दर्भ कोण भए तलका प्रश्नहरूको उत्तर दिनुहोस् :',en:'In the given right angled triangle PQR, ∠PQR = 90° and the reference angle ∠PRQ = θ, answer the following questions:',fig:{type:'right'},
  parts:[P(1,'K','[[PQ|QR]] को अनुपातले कुन त्रिकोणमितीय अनुपात जनाउँछ ?','Which trigonometric ratio does [[PQ|QR]] represent?','tan θ'),
   P(1,'U',`यदि PQ = ${p*k} cm र QR = ${b*k} cm भए PR को लम्बाइ पत्ता लगाउनुहोस् ।`,`If PQ = ${p*k} cm and QR = ${b*k} cm, find the length of PR.`,`√(${p*k}^{2} + ${b*k}^{2}) = ${h*k} cm`),
   P(1,'A','माथिको नापका आधारमा sin θ + cos θ को मान पत्ता लगाउनुहोस् ।','Find the value of sin θ + cos θ from the above measurements.',`[[${p}|${h}]] + [[${b}|${h}]] = [[${p+b}|${h}]]`),
   P(1,'H','यदि PQ र QR को लम्बाइ बराबर भए θ को मान कति डिग्री हुन्छ ? कारण दिनुहोस् ।','If the lengths of PQ and QR are equal, what is the value of θ in degrees? Give reason.','tan θ = 1 ⇒ θ = 45°')]};
};
const S=(u,m,v)=>({u,m,v});
export default {key:'g9-math',grade:9,subject:'math',lang:'both',digits:'en',titleNe:'गणित',titleEn:'Mathematics',fullMarks:75,timeNe:'3 घण्टा',timeEn:'3 hrs',
 note:'सबै प्रश्नहरू अनिवार्य छन् । (All the questions are compulsory.)',showPartMarks:true,
 source:'https://giwmscdnone.gov.np/media/pdf_upload/RS11170_Specification%20Grid%20(grade%209-10)%20Compulsory%20Mathematics_nbimkq0.pdf',gridYear:'२०७८',
 unitNames:{1:'समूह (Sets)',2:'अङ्कगणित (Arithmetic)',3:'क्षेत्रमिति (Mensuration)',4:'बीजगणित (Algebra)',5:'ज्यामिति (Geometry)',6:'तथ्याङ्क र सम्भाव्यता (Statistics and Probability)',7:'त्रिकोणमिति (Trigonometry)'},
 grid:{count:16,levels:{K:12,U:18,A:30,H:15},levelTolerance:2,units:{1:6,2:13,3:13,4:15,5:13,6:11,7:4},unitTolerance:2},
 sections:[{slots:[S(1,6,[sets(0),sets(1),sets(2)]),S(2,5,[salary,commission]),S(2,4,[dividend]),S(2,4,[bills,electricity]),S(3,5,[room]),S(3,4,[cylinder(0),cylinder(1)]),S(3,4,[tent,box]),
  S(4,4,[sequence,geometric]),S(4,6,[hcf(false),hcf(true)]),S(4,5,[simul,pens]),S(5,5,[triangle1,triangle2,triangle3]),S(5,4,[rhombus,parallelogram]),S(5,4,[chord,chord2]),S(6,5,[stats]),S(6,6,[cards,balls]),S(7,4,[trig,trig2])]}]};
