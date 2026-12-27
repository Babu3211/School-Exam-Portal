/** Class 10 Mathematics — question order, marks and levels follow the CDC 2078 specification
 * grid and Class 10 model question (16 questions, 75 marks). Original numbers and contexts. */
import {rs,num} from './cdc-model-engine.mjs';
const P=(m,l,ne,en,a)=>({m,l,ne,en,a});
const people=[['रमेश','Ramesh'],['सीता','Sita'],['विमला','Bimala'],['हरि','Hari'],['सुनिता','Sunita'],['कमल','Kamal'],['प्रकाश','Prakash'],['गीता','Gita']];
const gcd=(a,b)=>b?gcd(b,a%b):a,fr=(a,b)=>{const g=gcd(a,b);return b/g===1?String(a/g):`[[${a/g}|${b/g}]]`;};
const money=n=>'रु. '+rs(Math.round(n*100)/100);
const areas={'P, L, I':[['पोखरा','लुम्बिनी','इलाम'],['Pokhara','Lumbini','Ilam'],'शैक्षिक भ्रमण जान उपयुक्त ठाउँ','suitable place for an educational trip'],
 'F, C, V':[['फुटबल','क्रिकेट','भलिबल'],['football','cricket','volleyball'],'मन पर्ने खेल','favourite game'],
 'N, E, M':[['नेपाली','अङ्ग्रेजी','गणित'],['Nepali','English','Mathematics'],'मन पर्ने विषय','favourite subject']};
const regions=t=>{const [a,b,c]=[t.int(8,20),t.int(5,16),t.int(8,22)],[d,e,f]=[t.int(3,9),t.int(3,9),t.int(3,9)],g=t.int(4,15),h=t.pick([4,5,6,8]);return {a,b,c,d,e,f,g,h,x:a+d+f+g,y:b+d+e+g,z:c+e+f+g,xy:d+g,yz:e+g,xz:f+g,n:a+b+c+d+e+f+g+h};};
const survey=known=>t=>{
 const key=t.pick(Object.keys(areas)),[S1,S2,S3]=key.split(', '),[ne,en,what,whatEn]=areas[key],r=regions(t),all=`n(${S1}∩${S2}∩${S3})`;
 const single=`n(${S1}) = ${r.x}, n(${S2}) = ${r.y}, n(${S3}) = ${r.z}, n(${S1}∩${S2}) = ${r.xy}, n(${S2}∩${S3}) = ${r.yz}, n(${S1}∩${S3}) = ${r.xz}`;
 return {ne:`एउटा माध्यमिक विद्यालयको कक्षा 10 का ${known?r.n+' जना ':''}विद्यार्थीमा ${what}सम्बन्धी सर्वेक्षण गरियो । ${r.x} जनाले ${ne[0]}, ${r.y} जनाले ${ne[1]} र ${r.z} जनाले ${ne[2]} रोजे । ${r.xy} जनाले ${ne[0]} र ${ne[1]}, ${r.yz} जनाले ${ne[1]} र ${ne[2]} तथा ${r.xz} जनाले ${ne[0]} र ${ne[2]} दुवै रोजे । ${known?'':r.g+' जनाले तीनै ओटा रोजे भने '}${r.h} जनाले कुनै पनि रोजेनन् ।`,
  en:`A survey about ${whatEn} was conducted among ${known?r.n+' ':'the '}students of grade 10 of a secondary school. ${r.x} students chose ${en[0]}, ${r.y} chose ${en[1]} and ${r.z} chose ${en[2]}. ${r.xy} chose both ${en[0]} and ${en[1]}, ${r.yz} chose both ${en[1]} and ${en[2]}, and ${r.xz} chose both ${en[0]} and ${en[2]}. ${known?'':r.g+' students chose all three and '}${r.h} students did not choose any of them.`,
  parts:[P(1,'K',`${S1}, ${S2} र ${S3} ले क्रमशः ${ne.join(', ')} रोज्ने विद्यार्थीको समूह जनाउँछन् भने तीनै ओटा रोज्ने विद्यार्थीको सङ्ख्यालाई गणनात्मकता सङ्केतमा लेख्नुहोस् ।`,`If ${S1}, ${S2} and ${S3} denote the sets of students who chose ${en.join(', ')} respectively, write the cardinality notation of the students who chose all three.`,all),
   P(1,'U','माथिको जानकारीलाई भेनचित्रमा प्रस्तुत गर्नुहोस् ।','Show the above information in a Venn diagram.',`तीनओटा समूह भएको सही भेनचित्र : ${single}${known?`, ${all} = x`:`, ${all} = ${r.g}`}, कुनै पनि नरोज्ने = ${r.h}`),
   known?P(3,'A','तीनै ओटा रोज्ने विद्यार्थी कति जना रहेछन् ? गणना गर्नुहोस् ।','How many students chose all three? Calculate it.',`${r.n} – ${r.h} = ${r.x} + ${r.y} + ${r.z} – ${r.xy} – ${r.yz} – ${r.xz} + x ⇒ x = ${r.g} जना`)
    :P(3,'A','सर्वेक्षणमा जम्मा कति जना विद्यार्थी सहभागी रहेछन् ? गणना गर्नुहोस् ।','How many students took part in the survey altogether? Calculate it.',`n(U) = ${r.x} + ${r.y} + ${r.z} – ${r.xy} – ${r.yz} – ${r.xz} + ${r.g} + ${r.h} = ${r.n} जना`),
   P(1,'H',`कुनै पनि नरोज्ने ${r.h} जनाले ${ne[1]} मात्र रोजेको भए ${ne[0]} मात्र र ${ne[1]} मात्र रोज्ने विद्यार्थीको अनुपात कति हुने थियो ?`,`If the ${r.h} students who chose none had chosen only ${en[1]}, what would be the ratio of students who chose only ${en[0]} to those who chose only ${en[1]}?`,`${ne[0]} मात्र = ${r.a}, ${ne[1]} मात्र = ${r.b} + ${r.h} = ${r.b+r.h}; अनुपात = ${r.a/gcd(r.a,r.b+r.h)} : ${(r.b+r.h)/gcd(r.a,r.b+r.h)}`)]};
};
const bank=t=>{
 const p=t.pick(people),A=t.pick([50000,80000,100000,150000,200000]),r=t.pick([8,10,12]),semi=A*(1+r/200)**4,one=A*(1+r/200)**2,end=one*(1+r/400)**4;
 return {ne:`${p[0]}ले 2 वर्षका लागि रु. ${rs(A)} एउटा बैङ्कमा जम्मा गर्न चाहेका छन् । बैङ्कले प्रतिवर्ष ${r}% चक्रीय ब्याजदरमा तीनओटा विकल्प (वार्षिक, अर्धवार्षिक र त्रैमासिक चक्रीय ब्याज) दिएको छ ।`,en:`${p[1]} wants to deposit Rs. ${rs(A)} in a bank for 2 years. The bank offers ${r}% per annum compound interest with three alternatives (annual, half-yearly and quarterly compound interest).`,
  parts:[P(1,'K','माथिका तीन विकल्पमध्ये कुन विकल्पबाट सबैभन्दा बढी ब्याज प्राप्त हुन्छ ? लेख्नुहोस् ।','Which of the three alternatives gives the most interest? Write it.','त्रैमासिक चक्रीय ब्याज'),
   P(2,'U','अर्धवार्षिक चक्रीय ब्याजअनुसार 2 वर्षको अन्त्यमा कति मिश्रधन प्राप्त हुन्छ ?','How much amount is received after 2 years if the interest is compounded half-yearly?',`${rs(A)}(1 + [[${r}|200]])^{4} = ${money(semi)}`),
   P(2,'A','1 वर्षको अन्त्यमा अर्धवार्षिक चक्रीय ब्याजअनुसार प्राप्त जम्मा रकम झिकेर बाँकी अवधिका लागि त्रैमासिक चक्रीय ब्याज पाउने गरी जम्मा गर्दा अन्त्यमा कति रकम पाइन्छ ?','At the end of 1 year, if the total amount received by half-yearly compound interest is withdrawn and deposited for the remaining period at quarterly compound interest, how much amount is received at the end?',`1 वर्षपछि = ${money(one)}; अन्त्यमा = ${rs(Math.round(one*100)/100)}(1 + [[${r}|400]])^{4} = ${money(end)}`)]};
};
const loan=t=>{
 const p=t.pick(people),A=t.pick([40000,60000,100000,200000,250000]),r=t.pick([10,12,15,20]),T=2,ci=A*((1+r/100)**2-1),si=A*r*T/100,pay=A*(1+r/100)-A/2,end=pay*(1+r/100);
 return {ne:`${p[0]}ले वार्षिक ${r}% चक्रीय ब्याजदरमा 2 वर्षका लागि रु. ${rs(A)} ऋण लिए ।`,en:`${p[1]} borrowed Rs. ${rs(A)} for 2 years at the rate of ${r}% per annum compound interest.`,
  parts:[P(1,'K','वार्षिक चक्रीय ब्याज निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the annual compound interest.','CI = P[(1 + [[R|100]])^{T} – 1]'),
   P(2,'U','2 वर्षको चक्रीय ब्याज कति हुन्छ, पत्ता लगाउनुहोस् ।','Find the compound interest of 2 years.',`${rs(A)}[(1 + [[${r}|100]])^{2} – 1] = ${money(ci)}`),
   P(2,'A',`1 वर्षको अन्त्यमा ऋणको आधा साँवा (रु. ${rs(A/2)}) तिरेको भए 2 वर्षको अन्त्यमा कति रकम तिर्नुपर्थ्यो ?`,`If half of the principal (Rs. ${rs(A/2)}) had been paid at the end of 1 year, how much would have to be paid at the end of 2 years?`,`1 वर्षपछि बाँकी = ${money(A*(1+r/100))} – ${rs(A/2)} = ${money(pay)}; अन्त्यमा = ${rs(pay)} × (1 + [[${r}|100]]) = ${money(end)}`)]};
};
const depreciation=t=>{
 const p=t.pick(people),C=t.pick([2000000,2500000,3000000,4000000]),L=t.pick([5000000,6000000,7000000,8000000]),d=t.pick([5,10]),g=t.pick([5,8,10,20]),c=C*(1-d/100)**2,l=L*(1+g/100)**2;
 return {ne:`${p[0]}ले रु. ${rs(C)} को कार र रु. ${rs(L)} को जग्गा किने । 2 वर्षसम्म कारको मूल्य वार्षिक ${d}% का दरले चक्रीय ह्रास हुँदै गयो भने जग्गाको मूल्य निश्चित प्रतिशतले चक्रीय वृद्धि हुँदै गयो ।`,en:`${p[1]} bought a car for Rs. ${rs(C)} and land for Rs. ${rs(L)}. For 2 years the price of the car decreased at a compound rate of ${d}% per annum while the price of the land increased at a certain compound rate.`,
  parts:[P(1,'K','चक्रीय ह्रास निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find compound depreciation.','V_{T} = V(1 – [[R|100]])^{T}'),
   P(1,'U','2 वर्षपछि उक्त कारको मूल्य कति पुग्छ, पत्ता लगाउनुहोस् ।','What will be the price of the car after 2 years? Find it.',`${rs(C)}(1 – [[${d}|100]])^{2} = ${money(c)}`),
   P(2,'H',`2 वर्षपछि कार र जग्गाको जम्मा मूल्य रु. ${rs(c+l)} भयो भने जग्गाको मूल्यमा कति प्रतिशतको चक्रीय वृद्धि भएको रहेछ, गणना गर्नुहोस् ।`,`If the total price of the car and the land after 2 years is Rs. ${rs(c+l)}, what is the rate of compound growth in the price of the land? Calculate it.`,`जग्गाको मूल्य = ${money(l)}; ${rs(L)}(1 + [[R|100]])^{2} = ${rs(l)} ⇒ R = ${g}%`)]};
};
const population=t=>{
 const N=t.pick([20000,40000,50000,80000]),r=t.pick([2,3,5]),y2=N*(1+r/100)**2,inn=t.pick([200,300,500]),out=t.pick([100,150,250]),prev=N,g=t.pick([5,10]);
 const old=t.pick([20000,40000,60000]),now=old*(1+g/100)**2;
 return {ne:`एउटा नगरपालिकाको हालको जनसङ्ख्या ${rs(N)} छ । जनसङ्ख्या वार्षिक ${r}% का दरले बढ्छ ।`,en:`The present population of a municipality is ${rs(N)}. The population increases at the rate of ${r}% per annum.`,
  parts:[P(1,'K','चक्रीय जनसङ्ख्या वृद्धि निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the compound population growth.','P_{T} = P(1 + [[R|100]])^{T}'),
   P(1,'U','2 वर्षपछि उक्त नगरपालिकाको जनसङ्ख्या कति पुग्छ, पत्ता लगाउनुहोस् ।','What will be the population of the municipality after 2 years? Find it.',`${rs(N)}(1 + [[${r}|100]])^{2} = ${rs(y2)}`),
   P(2,'H',`छिमेकी नगरपालिकाको जनसङ्ख्या 2 वर्षअघि ${rs(old)} थियो र हाल ${rs(now)} छ । कुन नगरपालिकाको जनसङ्ख्या वृद्धिदर कतिले बढी छ, गणना गरी लेख्नुहोस् ।`,`The population of a neighbouring municipality was ${rs(old)} two years ago and is ${rs(now)} now. Which municipality has a higher growth rate and by how much? Calculate and write.`,g>r?`${rs(old)}(1 + [[R|100]])^{2} = ${rs(now)} ⇒ R = ${g}%; छिमेकीको ${g-r}% ले बढी`:g===r?`R = ${g}%; दुवैको वृद्धिदर बराबर`:`R = ${g}%; पहिलोको ${r-g}% ले बढी`)]};
};
const exchange=t=>{
 const p=t.pick(people),buy=t.int(13100,13900,5)/100,sell=Math.round((buy+.6)*100)/100,n=t.pick([800,1000,1200,1500,2000,2500]),a=n*sell,b=n*buy,f=x=>num(x);
 return {ne:`${p[0]} विदेश जानका लागि अमेरिकी डलर साट्न बैङ्क गए । उक्त दिन अमेरिकी डलर 1 को खरिद दर ने.रु. ${f(buy)} र बिक्री दर ने.रु. ${f(sell)} छ ।`,en:`${p[1]} went to a bank to exchange US dollars to go abroad. On that day, the buying rate of 1 US dollar was Rs. ${f(buy)} and the selling rate was Rs. ${f(sell)}.`,
  parts:[P(2,'A',`नेपाली रुपियाँ ${rs(a)} को कति अमेरिकी डलर पाइन्छ ?`,`How many US dollars will be received in exchange of Rs. ${rs(a)}?`,`${rs(a)} ÷ ${f(sell)} = $ ${rs(n)}`),
   P(1,'A','घरायसी कारणले विदेश जान नसक्ने भएपछि सोही दिन ती डलर फिर्ता गर्दा कति नेपाली रुपियाँ प्राप्त हुन्छ ?','How many Nepali rupees will be received if the dollars are returned on the same day because of a family problem?',`${rs(n)} × ${f(buy)} = ${money(b)}`),
   P(1,'H','यो कारोबारबाट नाफा वा नोक्सान के र कति हुन्छ, कारणसहित पुष्टि गर्नुहोस् ।','Is there a profit or loss from this transaction and by how much? Justify with reason.',`बैङ्कको खरिद दर बिक्री दरभन्दा कम भएकाले ${rs(a)} – ${rs(b)} = ${money(a-b)} नोक्सान`)]};
};
const importer=t=>{
 const n=t.pick([10,20,30,50]),c=t.pick([100,120,150,200]),r=t.pick([130,132,135,140]),d=t.pick([5,10]),nr=r*(1+d/100),cost=n*c*r,after=n*c*nr;
 return {ne:`एक व्यापारीले अमेरिकाबाट प्रतिगोटा $ ${c} पर्ने ${n} ओटा मोबाइल मगाउने योजना बनाए । अमेरिकी डलर 1 को विनिमय दर ने.रु. ${r} छ ।`,en:`A trader plans to import ${n} mobile phones from America at $ ${c} each. The exchange rate of 1 US dollar is Rs. ${r}.`,
  parts:[P(2,'A','सबै मोबाइलको मूल्य नेपाली रुपियाँमा कति पर्छ, पत्ता लगाउनुहोस् ।','Find the price of all the phones in Nepali rupees.',`${n} × ${c} × ${r} = ${money(cost)}`),
   P(1,'A',`डलरको तुलनामा नेपाली रुपियाँ ${d}% ले अवमूल्यन भएमा नयाँ विनिमय दर कति हुन्छ ?`,`If the Nepali currency is devaluated by ${d}% in comparison to the dollar, what is the new exchange rate?`,`${r} + ${r} को ${d}% = रु. ${num(nr)}`),
   P(1,'H','अवमूल्यनपछि उही मोबाइल मगाउँदा व्यापारीलाई फाइदा वा बेफाइदा के हुन्छ ? कारणसहित लेख्नुहोस् ।','Will the trader gain or lose if the same phones are imported after the devaluation? Write with reason.',`${money(after)} तिर्नुपर्ने भएकाले ${money(after-cost)} बढी लाग्छ; बेफाइदा`)]};
};
const PYR=[[10,12,13],[12,8,10],[16,6,10],[16,15,17],[18,12,15],[14,24,25],[30,20,25],[24,16,20],[24,9,15],[30,8,17]];
const pyramid=slant=>t=>{
 const [a,h,l]=t.pick(PYR),c=t.pick([2,3,5]),L=2*a*l,V=a*a*h/3;
 return slant?{ne:`वर्ग आधार भएको पिरामिडको छड्के उचाइ ${l} cm र आधार भुजाको नाप ${a} cm छ ।`,en:`The slant height of a square based pyramid is ${l} cm and the length of its base is ${a} cm.`,fig:{type:'pyramid',a:a+' cm',l:l+' cm'},parts:[
   P(1,'K','वर्ग आधार भएको पिरामिडको त्रिभुजाकार सतहहरूको क्षेत्रफल निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the area of the triangular surfaces of a square based pyramid.','2al (a = आधार भुजा, l = छड्के उचाइ)'),
   P(1,'U','उक्त पिरामिडको उचाइ पत्ता लगाउनुहोस् ।','Find the height of the pyramid.',`√(${l}^{2} – ${a/2}^{2}) = ${h} cm`),
   P(2,'A',`पिरामिडका त्रिभुजाकार सतहहरूमा प्रतिवर्ग से.मि. रु. ${c} का दरले रङ लगाउँदा जम्मा कति खर्च लाग्छ ?`,`Find the cost of colouring the triangular surfaces of the pyramid at the rate of Rs. ${c} per square cm.`,`2 × ${a} × ${l} = ${rs(L)} cm^{2}; खर्च = ${rs(L)} × ${c} = ${money(L*c)}`)]}
 :{ne:`वर्ग आधार भएको पिरामिडको उचाइ ${h} cm र आधार भुजाको नाप ${a} cm छ ।`,en:`The height of a square based pyramid is ${h} cm and the length of its base is ${a} cm.`,fig:{type:'pyramid',a:a+' cm',h:h+' cm'},parts:[
   P(1,'K','वर्ग आधार भएको पिरामिडमा कतिओटा त्रिभुजाकार सतहहरू हुन्छन् ?','How many triangular faces are there in a square based pyramid?','4 ओटा'),
   P(1,'U','उक्त पिरामिडको आयतन पत्ता लगाउनुहोस् ।','Find the volume of the pyramid.',`[[1|3]] × ${a}^{2} × ${h} = ${rs(V)} cm^{3}`),
   P(2,'A',`पिरामिडका त्रिभुजाकार सतहहरूमा प्रतिवर्ग से.मि. रु. ${c} का दरले रङ लगाउँदा जम्मा कति खर्च लाग्छ ?`,`Find the cost of colouring the triangular surfaces of the pyramid at the rate of Rs. ${c} per square cm.`,`छड्के उचाइ = √(${h}^{2} + ${a/2}^{2}) = ${l} cm; क्षेत्रफल = 2 × ${a} × ${l} = ${rs(L)} cm^{2}; खर्च = ${money(L*c)}`)]};
};
const solid=kind=>t=>{
 const r=t.pick([3,6,7,14]),pi=r%7?3.14:22/7,ps=r%7?'3.14':'[[22|7]]',h=t.pick(kind==='conehemi'?[9,12,15,21]:[6,9,12,15]),H=t.pick([10,14,20]),v=x=>rs(Math.round(x*100)/100)+' cm^{3}';
 const note=`(π = ${ps})`;
 if(kind==='conehemi'){const V=pi*r*r*(h+2*r)/3,x=(h+2*r)/3;return {ne:`अर्धगोला र सोली मिलेर बनेको धातुको ठोस वस्तु चित्रमा दिइएको छ । सोलीको उचाइ ${h} cm र आधारको व्यास ${2*r} cm छ । ${note}`,en:`A metallic solid consists of a cone and a hemisphere. The height of the cone is ${h} cm and the diameter of the base is ${2*r} cm. ${note}`,fig:{type:'solid',kind,h:h+' cm',r:r+' cm'},parts:[
   P(1,'K','सोलीको उचाइ र आधारको अर्धव्यास दिएको अवस्थामा छड्के उचाइ कसरी पत्ता लगाइन्छ, लेख्नुहोस् ।','How do you find the slant height of the cone when the vertical height and the radius of the base are given? Write it.','l = √(h^{2} + r^{2})'),
   P(2,'U','उक्त ठोस वस्तुको आयतन पत्ता लगाउनुहोस् ।','Find the volume of the solid.',`[[1|3]]πr^{2}h + [[2|3]]πr^{3} = [[1|3]] × ${ps} × ${r}^{2} × (${h} + 2 × ${r}) = ${v(V)}`),
   P(1,'H',`उक्त वस्तुलाई पगालेर ${r} cm अर्धव्यास भएको बेलनामा परिणत गरियो भने बेलनाको उचाइ कति हुन्छ ?`,`If the solid is melted and turned into a cylinder of radius ${r} cm, what is the height of the cylinder?`,`πr^{2}H = [[1|3]]πr^{2}(h + 2r) ⇒ H = [[${h} + ${2*r}|3]] = ${num(x)} cm`)]};}
 if(kind==='cylcone'){const V=pi*r*r*(H+h/3);return {ne:`बेलना र सोली मिलेर बनेको ठोस वस्तु चित्रमा दिइएको छ । बेलनाको उचाइ ${H} cm, सोलीको उचाइ ${h} cm र आधारको अर्धव्यास ${r} cm छ । ${note}`,en:`A solid object made of a cylinder and a cone is given in the figure. The height of the cylinder is ${H} cm, the height of the cone is ${h} cm and the radius of the base is ${r} cm. ${note}`,fig:{type:'solid',kind,h:h+' cm',H:H+' cm',r:r+' cm'},parts:[
   P(1,'K','सोलीको आयतन निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the volume of a cone.','V = [[1|3]]πr^{2}h'),
   P(2,'U','उक्त ठोस वस्तुको आयतन पत्ता लगाउनुहोस् ।','Find the volume of the solid.',`πr^{2}(H + [[h|3]]) = ${ps} × ${r}^{2} × ${H+h/3} = ${v(V)}`),
   P(1,'H',`उही आधार र आयतन भएको एउटा मात्र सोली बनाउँदा त्यसको उचाइ कति हुन्छ ?`,`What would be the height of a single cone having the same base and the same volume?`,`[[1|3]]πr^{2}x = πr^{2}(H + [[h|3]]) ⇒ x = 3 × ${H} + ${h} = ${3*H+h} cm`)]};}
 const V=pi*r*r*(H+2*r/3);return {ne:`बेलना र अर्धगोला मिलेर बनेको ठोस वस्तु चित्रमा दिइएको छ । बेलनाको उचाइ ${H} cm र आधारको अर्धव्यास ${r} cm छ । ${note}`,en:`A solid object made of a cylinder and a hemisphere is given in the figure. The height of the cylinder is ${H} cm and the radius of the base is ${r} cm. ${note}`,fig:{type:'solid',kind,H:H+' cm',r:r+' cm'},parts:[
   P(1,'K','अर्धगोलाको वक्रसतहको क्षेत्रफल निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the curved surface area of a hemisphere.','2πr^{2}'),
   P(2,'U','उक्त ठोस वस्तुको आयतन पत्ता लगाउनुहोस् ।','Find the volume of the solid.',`πr^{2}H + [[2|3]]πr^{3} = ${v(V)}`),
   P(1,'H','उक्त वस्तुलाई पगालेर उही अर्धव्यासको सोली बनाउँदा सोलीको उचाइ कति हुन्छ ?','If the solid is melted and turned into a cone of the same radius, what is the height of the cone?',`[[1|3]]πr^{2}x = πr^{2}(H + [[2r|3]]) ⇒ x = 3 × ${H} + 2 × ${r} = ${3*H+2*r} cm`)]};
};
const tank=t=>{
 const l=t.pick([2,2.5,3,4]),b=t.pick([1.5,2]),h=t.pick([1.2,1.5,1.6,2]),c=t.pick([90,100,120,150]),k=t.pick([2,4]),p=t.pick([25,50,75]),A=2*h*(l+b),V=Math.round(l*b*h*1000),pay=V*p/100/k;
 return {ne:`${k===2?'दुई':'चार'} परिवारले पानी पिउनका लागि बनाइएको आयतकार ट्याङ्कीको भित्री लम्बाइ, चौडाइ र उचाइ क्रमशः ${l} m, ${b} m र ${h} m छ ।`,en:`The inner length, breadth and height of a rectangular tank made for drinking water by ${k===2?'two':'four'} families are ${l} m, ${b} m and ${h} m respectively.`,parts:[
   P(3,'A',`उक्त ट्याङ्कीको भित्री चारओटा भित्तामा प्रतिवर्गमिटर रु. ${c} का दरले रङ लगाउँदा जम्मा कति खर्च लाग्छ, गणना गर्नुहोस् ।`,`What is the total cost of colouring the inner four walls of the tank at the rate of Rs. ${c} per square metre? Calculate it.`,`2h(l + b) = 2 × ${h} × (${l} + ${b}) = ${num(A)} m^{2}; खर्च = ${num(A)} × ${c} = ${money(A*c)}`),
   P(2,'H',`भरिएको ट्याङ्कीको पानी उपभोग गरेबापत सबै परिवारले बराबर रकम तिर्छन् । प्रतिलिटर ${p} पैसाका दरले एक परिवारले कति रकम तिर्नुपर्ला ?`,`All families pay equal amounts for consuming the water of the full tank. How much will one family have to pay at the rate of ${p} paisa per litre?`,`आयतन = ${num(V/1000)} m^{3} = ${rs(V)} लिटर; जम्मा = ${money(V*p/100)}; एक परिवार = ${money(pay)}`)]};
};
const wall=t=>{
 const l=t.pick([10,12,15,20]),h=t.pick([2,2.5,3]),w=.2,open=t.pick([1,2]),V=(l*h-open)*w,n=Math.round(V/.001),price=t.pick([12,15,18]),extra=t.pick([1000,2000,3000]);
 return {ne:`${l} m लामो, ${h} m अग्लो र 20 cm बाक्लो पर्खाल बनाउनु छ । पर्खालमा ${open} वर्गमिटर क्षेत्रफलको एउटा ढोका छ । इँटाको नाप 20 cm × 10 cm × 5 cm छ ।`,en:`A wall ${l} m long, ${h} m high and 20 cm thick is to be built. There is a door of area ${open} square metre in the wall. The size of a brick is 20 cm × 10 cm × 5 cm.`,parts:[
   P(3,'A','ढोकाबाहेक पर्खाल बनाउन कतिओटा इँटा चाहिन्छ, गणना गर्नुहोस् ।','How many bricks are required to build the wall excluding the door? Calculate it.',`पर्खालको आयतन = (${l} × ${h} – ${open}) × 0.2 = ${num(V)} m^{3}; इँटाको आयतन = 0.001 m^{3}; सङ्ख्या = ${rs(n)}`),
   P(2,'H',`प्रतिइँटा रु. ${price} र ढुवानी खर्च रु. ${rs(extra)} पर्छ । इँटाको 10% जोर्नीको मसलाले ओगट्दा जम्मा कति रकमको बचत हुन्छ ?`,`A brick costs Rs. ${price} and the transportation cost is Rs. ${rs(extra)}. If the mortar occupies the space of 10% of the bricks, how much money is saved altogether?`,`कम लाग्ने इँटा = ${rs(n)} को 10% = ${rs(n/10)}; ढुवानी खर्च उही रहने हुँदा बचत = ${rs(n/10)} × ${price} = ${money(n/10*price)}`)]};
};
const days=['पहिलो दिन (First day)','दोस्रो दिन (Second day)','तेस्रो दिन (Third day)','चौथो दिन (Fourth day)','पाँचौँ दिन (Fifth day)'];
const gp=t=>{
 const p=t.pick(people),q=t.pick([2,2,3]),a=q===2?t.pick([2,3,5,10]):t.pick([1,2]),n=q===2?t.pick([8,9,10]):t.pick([6,7]),s=k=>a*(q**k-1)/(q-1),yes=t.pick([true,false]),step=q===2?1000:500,target=yes?Math.floor(s(n+2)/step)*step-step:Math.ceil(s(n+2)/step)*step+step;
 return {ne:`${p[0]}ले खुत्रुकेमा हरेक दिन अघिल्लो दिनको ${q===2?'दोब्बर':'तेब्बर'} रकम जम्मा गर्छिन् । पहिलो पाँच दिनमा जम्मा गरेको रकम तलको तालिकामा देखाइएको छ ।`.replace('गर्छिन्','गर्छन्'),en:`${p[1]} deposits money in a piggy bank (Khutruke) every day as ${q===2?'double':'triple'} of the previous day. The table shows the amount deposited in the first five days.`,
  table:{head:days,rows:[[0,1,2,3,4].map(i=>'रु. '+rs(a*q**i))]},parts:[
   P(1,'K','जम्मा गरेको रकमबाट बनेको अनुक्रम समानान्तरीय वा गुणोत्तर कुन हो ?','Is the sequence made by the deposited amounts arithmetic or geometric?',`गुणोत्तर (समान अनुपात ${q})`),
   P(2,'U',`यही क्रममा रकम जम्मा गर्दै जाने हो भने ${n} औँ दिनसम्ममा जम्मा कति रकम हुन्छ ?`,`If the money is deposited in the same way, how much money will be collected by the ${n}th day?`,`S_{${n}} = [[${a}(${q}^{${n}} – 1)|${q} – 1]] = ${money(s(n))}`),
   P(2,'H',`यही क्रममा खुत्रुकेमा रु. ${rs(target)} पुर्‍याउन ${n} औँ दिनपछि थप 2 दिन भए पुग्ला ? कारणसहित लेख्नुहोस् ।`,`In the same way, are 2 more days enough after ${n} days to collect a total of Rs. ${rs(target)}? Write with reason.`,`S_{${n+2}} = ${money(s(n+2))}; ${yes?`यो रु. ${rs(target)} भन्दा बढी भएकाले पुग्छ`:`यो रु. ${rs(target)} भन्दा कम भएकाले पुग्दैन`}`)]};
};
const ap=t=>{
 const p=t.pick(people),a=t.pick([100,200,300,500]),d=t.pick([50,100,150]),n=t.pick([10,12]),s=k=>k*(2*a+(k-1)*d)/2,yes=t.pick([true,false]),target=yes?Math.floor(s(n+3)/500)*500-500:Math.ceil(s(n+3)/500)*500+500;
 return {ne:`${p[0]}ले पहिलो महिना रु. ${rs(a)} बचत गरे र त्यसपछि हरेक महिना अघिल्लो महिनाभन्दा रु. ${d} बढी बचत गर्दै गए ।`,en:`${p[1]} saved Rs. ${rs(a)} in the first month and then saved Rs. ${d} more in every month than in the previous month.`,
  table:{head:['पहिलो महिना (First month)','दोस्रो (Second)','तेस्रो (Third)','चौथो (Fourth)','पाँचौँ (Fifth)'],rows:[[0,1,2,3,4].map(i=>'रु. '+rs(a+i*d))]},parts:[
   P(1,'K','बचत रकमबाट बनेको अनुक्रम समानान्तरीय वा गुणोत्तर कुन हो ?','Is the sequence made by the savings arithmetic or geometric?',`समानान्तरीय (समान अन्तर ${d})`),
   P(2,'U',`यही क्रममा ${n} महिनासम्ममा जम्मा कति रकम बचत हुन्छ ?`,`How much money will be saved in ${n} months in the same way?`,`S_{${n}} = [[${n}|2]][2 × ${a} + (${n} – 1) × ${d}] = ${money(s(n))}`),
   P(2,'H',`यही क्रममा रु. ${rs(target)} बचत पुर्‍याउन ${n} महिनापछि थप 3 महिना भए पुग्ला ? कारणसहित लेख्नुहोस् ।`,`In the same way, are 3 more months enough after ${n} months to save Rs. ${rs(target)}? Write with reason.`,`S_{${n+3}} = ${money(s(n+3))}; ${yes?`रु. ${rs(target)} भन्दा बढी भएकाले पुग्छ`:`रु. ${rs(target)} भन्दा कम भएकाले पुग्दैन`}`)]};
};
const field=t=>{
 const mode=t.pick(['k','d']),b=t.pick([6,8,10,12]),x=mode==='k'?t.pick([2,3]):t.pick([4,6,8]),l=mode==='k'?b*x:b+x,A=l*b,ps=t.pick([[2,3],[3,2],[4,2],[2,2]].filter(([m,n])=>A%(m*n)===0&&(l%m===0&&b%n===0||l%n===0&&b%m===0)));
 const cond=mode==='k'?[`चौडाइको ${x===2?'दोब्बर':'तेब्बर'} छ`,`is ${x===2?'twice':'three times'} the breadth`,`${x}x^{2} = ${A} ⇒ x^{2} = ${A/x} ⇒ x = ${b}`]:[`चौडाइभन्दा ${x} m ले बढी छ`,`is ${x} m more than the breadth`,`x(x + ${x}) = ${A} ⇒ x^{2} + ${x}x – ${A} = 0 ⇒ (x – ${b})(x + ${l}) = 0 ⇒ x = ${b}`];
 return {ne:`एउटा आयताकार खेतको लम्बाइ ${cond[0]} र त्यसको क्षेत्रफल ${A} वर्गमिटर छ ।`,en:`The length of a rectangular field ${cond[1]} and its area is ${A} square metres.`,parts:[
   P(1,'K','वर्ग समीकरणको स्तरीय स्वरूप लेख्नुहोस् ।','Write the standard form of the quadratic equation.','ax^{2} + bx + c = 0, a ≠ 0'),
   P(3,'A','उक्त खेतको लम्बाइ र चौडाइ पत्ता लगाउनुहोस् ।','Find the length and breadth of the field.',`चौडाइ x मान्दा ${cond[2]} (ऋणात्मक मान अमान्य); चौडाइ ${b} m, लम्बाइ ${l} m`),
   P(1,'A',`उक्त खेतमा (${ps[0]} × ${ps[1]}) वर्गमिटरका कतिओटा टुक्रा तयार गर्न सकिन्छ, गणना गर्नुहोस् ।`,`How many pieces of land of dimension (${ps[0]} × ${ps[1]}) square metres can be made in the field? Calculate it.`,`${A} ÷ ${ps[0]*ps[1]} = ${A/(ps[0]*ps[1])} ओटा`)]};
};
const ages=t=>{
 const a=t.pick([10,12,14,15]),d=t.pick([2,3,4,5]),b=a+d,k=t.pick([2,3,5]);
 return {ne:`दुई दाजुभाइको उमेरको अन्तर ${d} वर्ष छ र उनीहरूको उमेरको गुणनफल ${a*b} छ ।`,en:`The difference between the ages of two brothers is ${d} years and the product of their ages is ${a*b}.`,parts:[
   P(1,'K','वर्ग समीकरणका कतिओटा मूल हुन्छन् ?','How many roots does a quadratic equation have?','2 ओटा'),
   P(3,'A','उनीहरूको हालको उमेर पत्ता लगाउनुहोस् ।','Find their present ages.',`भाइ x वर्ष मान्दा x(x + ${d}) = ${a*b} ⇒ x^{2} + ${d}x – ${a*b} = 0 ⇒ (x – ${a})(x + ${b}) = 0; भाइ ${a} वर्ष, दाजु ${b} वर्ष`),
   P(1,'A',`${k} वर्षपछि उनीहरूको उमेरको गुणनफल कति हुन्छ ?`,`What will be the product of their ages after ${k} years?`,`${a+k} × ${b+k} = ${(a+k)*(b+k)}`)]};
};
const simplify=t=>{
 const k=t.pick([2,3,4,5]),q=t.pick([0,1,2,3]);
 return [[`[[x + ${k}|x – ${k}]] – [[x – ${k}|x + ${k}]]`,`[[(x + ${k})^{2} – (x – ${k})^{2}|x^{2} – ${k*k}]] = [[${4*k}x|x^{2} – ${k*k}]]`],[`[[1|x – ${k}]] – [[${2*k}|x^{2} – ${k*k}]]`,`[[x + ${k} – ${2*k}|(x – ${k})(x + ${k})]] = [[1|x + ${k}]]`],['[[a^{2}|a – b]] + [[b^{2}|b – a]]','[[a^{2} – b^{2}|a – b]] = a + b'],[`[[x|x – ${k}]] + [[x|x + ${k}]]`,`[[x(x + ${k}) + x(x – ${k})|x^{2} – ${k*k}]] = [[2x^{2}|x^{2} – ${k*k}]]`]][q];
};
const algebra=t=>{
 const p=t.pick([2,3,5]),m=t.pick([0,1]),n=t.pick(p===5?[1,2]:[2,3]);if(n===m)return algebra(t);
 const s=p**m+p**n,c=p**(m+n),[e,a]=simplify(t);
 return {parts:[P(3,'A',`हल गर्नुहोस् (Solve) : ${p*p}^{x} – ${s} × ${p}^{x} + ${c} = 0`,'',`${p}^{x} = a मान्दा a^{2} – ${s}a + ${c} = 0 ⇒ (a – ${p**m})(a – ${p**n}) = 0 ⇒ a = ${p**m}, ${p**n} ⇒ x = ${m}, ${n}`),P(2,'U',`सरल गर्नुहोस् (Simplify) : ${e}`,'',a)]};
};
const indices=t=>{
 const p=t.pick([2,3]),n=t.pick([1,2]),v=num(p**n+1/p**n,4),k=`${p}^{x} + [[1|${p}^{x}]] = ${p**n} + [[1|${p**n}]]`,[e,a]=simplify(t);
 return {parts:[P(3,'A',`हल गर्नुहोस् (Solve) : ${k}`,'',`${p}^{x} = a मान्दा (a – ${p**n})(a – [[1|${p**n}]]) = 0 ⇒ ${p}^{x} = ${p}^{${n}} वा ${p}^{–${n}} ⇒ x = ±${n}`),P(2,'U',`सरल गर्नुहोस् (Simplify) : ${e}`,'',a)]};
};
const parallels=t=>{
 const n=t.pick([['N','X','L','Y','M','Z'],['E','A','F','D','B','C'],['T','P','U','S','Q','R']]),[a,x,b,y,m,z]=n,first=`${a}${b}${z}${m}`,second=`${x}${y}${z}${m}`,tri=`${b}${m}${z}`;
 const h=t.pick([['midpar','सँगैको चित्रमा AB // CE र AC // DE छ । यदि AB को मध्यबिन्दु D छ भने ΔDBC को क्षेत्रफल ΔCDE को क्षेत्रफलसँग बराबर हुन्छ भनी प्रमाणित गर्नुहोस् ।','In the second figure, AB // CE and AC // DE. If D is the midpoint of AB, prove that the area of ΔDBC is equal to the area of ΔCDE.','ADEC समानान्तर चतुर्भुज ⇒ ΔCDE = ΔADC (विकर्णले आधा); CD मध्यिका ⇒ ΔADC = ΔDBC; त्यसैले ΔDBC = ΔCDE'],
  ['median2','सँगैको चित्रमा BC को मध्यबिन्दु D र AD को मध्यबिन्दु E भए ΔABE = [[1|4]] ΔABC हुन्छ भनी प्रमाणित गर्नुहोस् ।','In the second figure, D is the midpoint of BC and E is the midpoint of AD. Prove that ΔABE = [[1|4]] ΔABC.','मध्यिकाले त्रिभुजलाई आधा गर्छ : ΔABD = [[1|2]]ΔABC, ΔABE = [[1|2]]ΔABD = [[1|4]]ΔABC'],
  ['trapdiag','सँगैको चित्रमा AB // DC छ र विकर्णहरू O मा काटिएका छन् । ΔAOD र ΔBOC को क्षेत्रफल बराबर हुन्छ भनी प्रमाणित गर्नुहोस् ।','In the second figure, AB // DC and the diagonals intersect at O. Prove that the areas of ΔAOD and ΔBOC are equal.','एउटै आधार DC र उही समानान्तर रेखाबिच ΔADC = ΔBDC; दुवैबाट ΔDOC घटाउँदा ΔAOD = ΔBOC']]);
 return {ne:`पहिलो चित्रमा त्रिभुज ${tri}, समानान्तर चतुर्भुजहरू ${first} र ${second} एउटै आधार ${m}${z} र उही समानान्तर रेखाहरू ${m}${z} र ${a}${y} का बिचमा बनेका छन् ।`,en:`In the first figure, triangle ${tri} and parallelograms ${first} and ${second} are standing on the same base ${m}${z} and between the same parallel lines ${m}${z} and ${a}${y}.`,fig:[{type:'parallels',n},{type:h[0]}],parts:[
   P(1,'K',`समानान्तर चतुर्भुज ${first} र समानान्तर चतुर्भुज ${second} को क्षेत्रफलबिचको सम्बन्ध लेख्नुहोस् ।`,`Write the relationship between the areas of parallelogram ${first} and parallelogram ${second}.`,'क्षेत्रफल बराबर हुन्छ'),
   P(2,'U',`त्रिभुज ${tri} को क्षेत्रफल समानान्तर चतुर्भुज ${first} को क्षेत्रफलको आधा हुन्छ भनी प्रमाणित गर्नुहोस् ।`,`Prove that the area of Δ${tri} is half of the area of parallelogram ${first}.`,`${b}${m} विकर्णले ${first} लाई दुई अनुरूप त्रिभुजमा बाँड्छ ⇒ Δ${tri} = [[1|2]] ${first}`),
   P(2,'H',h[1],h[2],h[3])]};
};
const arc=t=>{
 const n=t.pick([['L','P','M','N','O'],['A','B','C','D','O'],['P','Q','R','S','O']]),x=t.pick([8,10,12,15]),r=t.pick([3,4]),s=t.pick([5,10,15]),e=t.pick([1,-1]),p=2*r+e,q=2*s-x*e,I=r*x+s,C=p*x+q,[a,b,c,d]=n;
 if(C>=170||q===0)return arc(t);
 const Q=q>0?`+ ${q}`:`– ${-q}`;
 return {ne:`केन्द्रबिन्दु O भएको वृत्तमा एउटै चाप ${a}${b} मा आधारित केन्द्रीय कोण ∠${a}O${b} तथा परिधिका कोणहरू ∠${a}${c}${b} र ∠${a}${d}${b} छन् ।`,en:`O is the centre of a circle. The central angle ∠${a}O${b} and the inscribed angles ∠${a}${c}${b} and ∠${a}${d}${b} are standing on the same arc ${a}${b}.`,fig:{type:'arcangles',n},parts:[
   P(1,'K',`परिधिका कोणहरू ∠${a}${c}${b} र ∠${a}${d}${b} बिचको सम्बन्ध लेख्नुहोस् ।`,`Write the relationship between the inscribed angles ∠${a}${c}${b} and ∠${a}${d}${b}.`,`∠${a}${c}${b} = ∠${a}${d}${b}`),
   P(1,'U',`केन्द्रीय कोणको नाप (${p}x ${Q})° र परिधि कोणको नाप (${r}x + ${s})° भए x को मान पत्ता लगाउनुहोस् ।`,`If the measure of the central angle is (${p}x ${Q})° and that of the inscribed angle is (${r}x + ${s})°, find the value of x.`,`${p}x ${Q} = 2(${r}x + ${s}) ⇒ x = ${x}`),
   P(2,'A',`परिधिका कोणहरू ∠${a}${c}${b} र ∠${a}${d}${b} बिचको सम्बन्ध प्रयोगात्मक रूपमा पुष्टि गर्नुहोस् । (कम्तीमा 3 cm अर्धव्यास भएका दुईओटा वृत्त आवश्यक छन् ।)`,`Experimentally verify the relationship between the inscribed angles ∠${a}${c}${b} and ∠${a}${d}${b}. (At least two circles with radii of 3 cm or more are necessary.)`,'दुई फरक वृत्तको सही चित्र, कोण नापेको तालिका (१); निष्कर्ष : दुवै कोण बराबर (१)')]};
};
const cyclic=t=>{
 const n=t.pick([['A','B','C','D'],['P','Q','R','S'],['W','X','Y','Z']]),x=t.pick([10,15,20,25]),p=t.pick([2,3]),q=t.pick([5,10,15]),r=t.pick([2,4]),s=180-p*x-q-r*x;
 if(s===0||p*x+q<50||p*x+q>130)return cyclic(t);
 const S=s>0?`+ ${s}`:`– ${-s}`,[a,b,c,d]=n;
 return {ne:`चित्रमा ${n.join('')} एउटा चक्रीय चतुर्भुज हो ।`,en:`In the figure, ${n.join('')} is a cyclic quadrilateral.`,fig:{type:'cyclic',n},parts:[
   P(1,'K',`कोणहरू ∠${d}${a}${b} र ∠${b}${c}${d} बिचको सम्बन्ध लेख्नुहोस् ।`,`Write the relationship between the angles ∠${d}${a}${b} and ∠${b}${c}${d}.`,`∠${d}${a}${b} + ∠${b}${c}${d} = 180°`),
   P(1,'U',`∠${d}${a}${b} = (${p}x + ${q})° र ∠${b}${c}${d} = (${r}x ${S})° भए x को मान पत्ता लगाउनुहोस् ।`,`If ∠${d}${a}${b} = (${p}x + ${q})° and ∠${b}${c}${d} = (${r}x ${S})°, find the value of x.`,`${p}x + ${q} + ${r}x ${S} = 180 ⇒ x = ${x}`),
   P(2,'A',`कोणहरू ∠${a}${b}${c} र ∠${c}${d}${a} परिपूरक हुन्छन् भनी प्रयोगात्मक रूपमा पुष्टि गर्नुहोस् । (कम्तीमा 3 cm अर्धव्यास भएका दुईओटा वृत्त आवश्यक छन् ।)`,`Experimentally verify that the angles ∠${a}${b}${c} and ∠${c}${d}${a} are supplementary. (At least two circles with radii of 3 cm or more are necessary.)`,'दुई फरक वृत्तको सही चित्र, कोण नापेको तालिका (१); निष्कर्ष : योग 180° (१)')]};
};
const construct=t=>{
 const a=t.pick([6,6.5,7]),b=t.pick([5,5.5,6]),ang=t.pick([60,75,120]),k=t.pick([0,1]),k2=t.pick([0,1,2]);
 const last=[['BC = CD','ΔABC र ΔBDE','ΔABC and ΔBDE','AC मध्यिका : ΔABC = [[1|2]]ΔABD, ΔABD = ΔBDE ⇒ ΔABC = [[1|2]]ΔBDE'],['BC = CD','ΔACD र ΔBDE','ΔACD and ΔBDE','AC मध्यिका : ΔACD = [[1|2]]ΔABD, ΔABD = ΔBDE ⇒ ΔACD = [[1|2]]ΔBDE'],['BC = CD','ΔABD र ΔBDE','ΔABD and ΔBDE','एउटै आधार BD र उही समानान्तर रेखाबिच भएकाले ΔABD = ΔBDE']][k2];
 return {fig:{type:'bde'},parts:[k?P(3,'A',`AB = ${a} cm, BC = ${b} cm र ∠ABC = ${ang}° हुने त्रिभुज ABC को रचना गरी उक्त त्रिभुजको क्षेत्रफलसँग बराबर क्षेत्रफल हुने समानान्तर चतुर्भुजको रचना गर्नुहोस् ।`,`Construct a ΔABC having AB = ${a} cm, BC = ${b} cm and ∠ABC = ${ang}°. Construct a parallelogram whose area is equal to the area of the triangle.`,'नापअनुसार त्रिभुज (१); शीर्षबिन्दुबाट आधारको समानान्तर रेखा (१); आधारको आधामा समानान्तर चतुर्भुज (१)')
   :P(3,'A',`PQ = ${a} cm, QR = ${b} cm र ∠PQR = ${ang}° हुने त्रिभुज PQR को रचना गरी उक्त त्रिभुजको क्षेत्रफलसँग बराबर क्षेत्रफल हुने अर्को त्रिभुज SQR को रचना गर्नुहोस् ।`,`Construct a ΔPQR having PQ = ${a} cm, QR = ${b} cm and ∠PQR = ${ang}°. Construct another ΔSQR whose area is equal to the area of ΔPQR.`,'नापअनुसार त्रिभुज (१); P बाट QR को समानान्तर रेखा (१); रेखामा S लिई ΔSQR (१)'),
   P(1,'H',`दिइएको चित्रमा ${last[0]} र AE // BD छ भने ${last[1]} बिचको क्षेत्रफल सम्बन्ध कारणसहित लेख्नुहोस् ।`,`In the given figure, ${last[0]} and AE // BD. What is the relationship between the areas of ${last[2]}? Write with reason.`,last[3])]};
};
const monkey=t=>{
 const c=t.pick([1.2,1.4,1.5]),D=t.pick([9,12,15,18]),H=Math.round((D+c)*10)/10,x=D/Math.sqrt(3);
 return {ne:`चित्रमा देखाएअनुसार AB = ${H} m उचाइमा रहेको बाँदरले CD = ${c} m उचाइ भएको केटालाई हेर्दा अवनति कोण 45° बनेको छ ।`,en:`As shown in the figure, a monkey at a height AB = ${H} m looks at a boy of height CD = ${c} m and the angle of depression is 45°.`,fig:{type:'tower',top:H+' m',eye:c+' m',ang:'45°'},parts:[
   P(1,'K','केटाले बाँदरको दृष्टिबिन्दुमा हेर्दा उन्नतांश कोण कति हुन्छ ?','What is the angle of elevation from the boy to the monkey\'s point of view?','45°'),
   P(1,'U','बाँदरको दृष्टिबिन्दु केटाको उचाइभन्दा कति मिटर माथि छ, पत्ता लगाउनुहोस् ।','How much higher is the monkey\'s point of view than the height of the boy?',`${H} – ${c} = ${D} m`),
   P(1,'A','रुखदेखि केटासम्मको दुरी पत्ता लगाउनुहोस् ।','Find the distance between the tree and the boy.',`tan 45° = [[${D}|d]] ⇒ d = ${D} m`),
   P(1,'H','अवनति कोण 30° बनाउन बाँदर अहिलेको स्थानबाट कति मिटर तल वा माथि जानुपर्छ ? (√3 = 1.732)','How many metres down or up should the monkey move from its present position to make the angle of depression 30°? (√3 = 1.732)',`tan 30° = [[h|${D}]] ⇒ h = ${num(D/1.732)} m; ${D} – ${num(D/1.732)} = ${num(D-Number(num(D/1.732)))} m तल`)]};
};
const shadow=t=>{
 const h=t.pick([6,9,12,15,18]);
 return {ne:`चित्रमा ${h} m अग्लो बिजुलीको खम्बा AB को छाया BC देखाइएको छ । सूर्यको उन्नतांश कोण 45° छ ।`,en:`The figure shows the shadow BC of an electric pole AB of height ${h} m. The angle of elevation of the sun is 45°.`,fig:{type:'shadow',h:h+' m',ang:'45°'},parts:[
   P(1,'K','उन्नतांश कोण भन्नाले के बुझिन्छ ?','What is meant by the angle of elevation?','आँखाको सतहभन्दा माथिको वस्तु हेर्दा दृष्टिरेखाले क्षितिजसँग बनाउने कोण'),
   P(1,'U','उक्त खम्बाको छायाको लम्बाइ पत्ता लगाउनुहोस् ।','Find the length of the shadow of the pole.',`tan 45° = [[${h}|BC]] ⇒ BC = ${h} m`),
   P(1,'A','सूर्यको उन्नतांश कोण 30° हुँदा छायाको लम्बाइ कति हुन्छ ? (√3 = 1.732)','What is the length of the shadow when the angle of elevation of the sun is 30°? (√3 = 1.732)',`BC = ${h}√3 = ${num(h*1.732)} m`),
   P(1,'H','सूर्यको उन्नतांश कोण 45° बाट 60° हुँदा छाया घट्छ वा बढ्छ र कति मिटरले ? (√3 = 1.732)','Does the shadow become shorter or longer and by how many metres when the angle changes from 45° to 60°? (√3 = 1.732)',`BC = [[${h}|√3]] = ${num(h/1.732)} m; ${num(h-Number(num(h/1.732)))} m ले घट्छ`)]};
};
const stats=t=>{
 for(let i=0;i<5000;i++){
  const f=Array.from({length:6},()=>t.int(3,12)),N=f.reduce((a,b)=>a+b);if(N!==40&&N!==50)continue;
  const mid=[5,15,25,35,45,55],T=f.reduce((s,x,j)=>s+x*mid[j],0),mean=T/N,S5=N-f[5],T5=T-55*f[5],M=t.pick([30,32,35]),y=(M*S5-T5)/(55-M);
  if(!Number.isInteger(y)||y<1||y>25||y===f[5])continue;
  const [k,nm,en,sym]=t.pick([[2,'मध्यिका','median','M_{d}'],[2,'मध्यिका','median','M_{d}'],[1,'पहिलो चतुर्थांश','first quartile','Q_{1}'],[3,'तेस्रो चतुर्थांश','third quartile','Q_{3}']]);
  const pos=k*N/4;let cf=0,j=0;while(cf+f[j]<pos){cf+=f[j];j++;}
  const v=j*10+(pos-cf)/f[j]*10,top=k===2?'[[N|2]]':k===1?'[[N|4]]':'[[3N|4]]',[s,sa]=t.pick([['i','वर्गान्तरको लम्बाइ (size of the class interval)'],['L','उक्त मान पर्ने श्रेणीको तल्लो सीमा (lower limit)'],['f','उक्त मान पर्ने श्रेणीको बारम्बारता (frequency)'],['cf','उक्त मान पर्ने श्रेणीभन्दा अघिल्लो श्रेणीको सञ्चित बारम्बारता (preceding cumulative frequency)']]);
  const formula=`${sym} = L + [[${k===2?'N/2':k===1?'N/4':'3N/4'} – cf|f]] × i`;
  return {ne:`एउटा माध्यमिक विद्यालयका ${N} जना विद्यार्थीले गणित विषयमा प्राप्त गरेको प्राप्ताङ्क तलको तालिकामा दिइएको छ ।`,en:`The marks obtained by ${N} students of a secondary school in Mathematics are given in the table below.`,table:{rows:[['प्राप्ताङ्क (Marks)','0–10','10–20','20–30','30–40','40–50','50–60'],['विद्यार्थी सङ्ख्या (No. of students)',...f.map(String)]]},parts:[
    P(1,'K',`${nm} पत्ता लगाउने सूत्र ${formula} मा ${s} ले के जनाउँछ ?`,`What does ${s} represent in the formula of the ${en}, ${formula}?`,sa),
    P(2,'U',`दिइएको तथ्याङ्कबाट ${nm} पत्ता लगाउनुहोस् ।`,`Find the ${en} from the given data.`,`${k===2?'N/2':k===1?'N/4':'3N/4'} = ${pos}; श्रेणी ${j*10}–${j*10+10}; ${j*10} + [[${pos} – ${cf}|${f[j]}]] × 10 = ${num(v)}`),
    P(2,'A','दिइएको तथ्याङ्कबाट औसत प्राप्ताङ्क गणना गर्नुहोस् ।','Find the average marks from the given data.',`Σfm = ${rs(T)}; [[${T}|${N}]] = ${num(mean)}`),
    P(1,'H',`विद्यार्थीहरूको औसत प्राप्ताङ्क ${M} बनाउन 50–60 वर्गान्तरका विद्यार्थी सङ्ख्या कति हुनुपर्छ ? गणना गरी लेख्नुहोस् ।`,`What should be the number of students in the class 50–60 to make the average marks ${M}? Calculate and write it.`,`[[${T5} + 55y|${S5} + y]] = ${M} ⇒ y = ${y} जना`)]};
 }
 throw Error('stats');
};
const tree=(a,b,n,A,B)=>`पहिलो : ${A} ${fr(a,n)}, ${B} ${fr(b,n)}; दोस्रो : ${A}${A} ${fr(a*(a-1),n*(n-1))}, ${A}${B} ${fr(a*b,n*(n-1))}, ${B}${A} ${fr(a*b,n*(n-1))}, ${B}${B} ${fr(b*(b-1),n*(n-1))} (सही वृक्षचित्र)`;
const cards=t=>{
 const [ne,en,c]=t.pick([['अनुहार भएको (faced)','faced',12],['बादशाह (king)','king',4],['पानको (heart)','heart',13],['रातो (red)','red',26]]),x=c===4?null:(c/4)**2;
 return {ne:'राम्रोसँग फिटिएको 52 पत्ती तासको गड्डीबाट नहेरीकन दुईओटा तास एकपछि अर्को गरी पुनः नराखीकन झिकिएको छ ।',en:'Two cards are drawn randomly one after another without replacement from a well shuffled deck of 52 cards.',parts:[
   P(1,'K','यदि A र B दुईओटा अनाश्रित घटना हुन् भने P(A ∩ B) पत्ता लगाउने सूत्र लेख्नुहोस् ।','If A and B are two independent events, write the formula for finding P(A ∩ B).','P(A ∩ B) = P(A) × P(B)'),
   P(1,'U',`दुवै तास ${ne} पर्ने सम्भाव्यता पत्ता लगाउनुहोस् ।`,`Find the probability that both cards are ${en} cards.`,`${`[[${c}|52]] × [[${c-1}|51]]`} = ${fr(c*(c-1),52*51)}`),
   P(2,'A',`${ne} तास पर्ने र नपर्ने सबै सम्भावित परिणामको सम्भाव्यतालाई वृक्षचित्रमा देखाउनुहोस् ।`,`Show the probabilities of all possible outcomes of getting and not getting a ${en} card in a tree diagram.`,tree(c,52-c,52,'F','N')),
   c===4?P(1,'H','तास पुनः राखेर झिक्दा दुवै बादशाह पर्ने सम्भाव्यता पुनः नराखी झिक्दाको भन्दा कतिले बढी हुन्छ ?','How much more is the probability of getting both kings with replacement than without replacement?',`[[1|169]] – [[1|221]] = ${fr(4,2873)}`)
    :P(1,'H',`दुईओटा तास पुनः राखेर झिक्दा दुवै ${ne} पर्ने सम्भाव्यता दुवै एक्का पर्ने सम्भाव्यताभन्दा कति गुणा हुन्छ ?`,`If the two cards are drawn with replacement, how many times is the probability that both are ${en} cards of the probability that both are aces?`,`([[${c}|52]])^{2} ÷ ([[4|52]])^{2} = ${num(x)} गुणा`)]};
};
const balls=t=>{
 const k=t.pick([2,3]),b=t.pick([2,3,4]),r=b*k,n=r+b;
 return {ne:`एउटा झोलामा उस्तै आकारका ${r} ओटा राता र ${b} ओटा निला बल छन् । नहेरीकन दुईओटा बल एकपछि अर्को गरी पुनः नराखीकन झिकियो ।`,en:`A bag contains ${r} red and ${b} blue balls of the same size. Two balls are drawn randomly one after another without replacement.`,parts:[
   P(1,'K','यदि A र B दुईओटा परस्पर निषेधक घटना हुन् भने P(A ∪ B) पत्ता लगाउने सूत्र लेख्नुहोस् ।','If A and B are two mutually exclusive events, write the formula for finding P(A ∪ B).','P(A ∪ B) = P(A) + P(B)'),
   P(1,'U','दुवै बल रातो पर्ने सम्भाव्यता पत्ता लगाउनुहोस् ।','Find the probability that both balls are red.',`[[${r}|${n}]] × [[${r-1}|${n-1}]] = ${fr(r*(r-1),n*(n-1))}`),
   P(2,'A','सबै सम्भावित परिणामको सम्भाव्यतालाई वृक्षचित्रमा देखाउनुहोस् ।','Show the probabilities of all possible outcomes in a tree diagram.',tree(r,b,n,'R','B')),
   P(1,'H','बल पुनः राखेर झिकेको भए दुवै रातो पर्ने सम्भाव्यता दुवै निलो पर्ने सम्भाव्यताभन्दा कति गुणा हुन्थ्यो ?','If the balls were drawn with replacement, how many times would the probability of both red be of the probability of both blue?',`([[${r}|${n}]])^{2} ÷ ([[${b}|${n}]])^{2} = ${k*k} गुणा`)]};
};
const S=(u,m,v)=>({u,m,v});
export default {key:'g10-math',grade:10,subject:'math',lang:'both',digits:'en',titleNe:'गणित',titleEn:'Mathematics',fullMarks:75,timeNe:'3 घण्टा',timeEn:'3 hours',allNe:'सबै प्रश्नहरू अनिवार्य छन् । (All the questions are compulsory.)',allEn:'All the questions are compulsory.',showPartMarks:true,
 source:'https://giwmscdnone.gov.np/media/pdf_upload/RS11170_Specification%20Grid%20(grade%209-10)%20Compulsory%20Mathematics_nbimkq0.pdf',gridYear:'२०७८',
 unitNames:{1:'समूह (Sets)',2:'अङ्कगणित (Arithmetic)',3:'क्षेत्रमिति (Mensuration)',4:'बीजगणित (Algebra)',5:'ज्यामिति (Geometry)',6:'तथ्याङ्क र सम्भाव्यता (Statistics and Probability)',7:'त्रिकोणमिति (Trigonometry)'},
 grid:{count:16,levels:{K:12,U:18,A:30,H:15},levelTolerance:0,units:{1:6,2:13,3:13,4:15,5:13,6:11,7:4},unitTolerance:0},
 sections:[{slots:[S(1,6,[survey(false),survey(true)]),S(2,5,[bank,loan]),S(2,4,[depreciation,population]),S(2,4,[exchange,importer]),S(3,4,[pyramid(false),pyramid(true)]),S(3,4,[solid('conehemi'),solid('cylcone'),solid('cylhemi')]),S(3,5,[tank,wall]),
  S(4,5,[gp,ap]),S(4,5,[field,ages]),S(4,5,[algebra,indices]),S(5,5,[parallels]),S(5,4,[arc,cyclic]),S(5,4,[construct]),S(7,4,[monkey,shadow]),S(6,6,[stats]),S(6,5,[cards,balls])]}]};
