/** Class 6 Mathematics — question order, marks and levels follow the CDC 2078 grid (Class 6–8)
 * and the Class 6 model question (12 questions, 50 marks). Original numbers and contexts. */
import {rs,num} from './cdc-model-engine.mjs';
import {P,K,people,gcd,lcm,fr,set,isPrime,range,basicMath} from './cdc-model-basic-math.mjs';

const collection=t=>{
 const n=t.pick([12,15,18,20,24,30]),k=t.pick([3,4,5]),top=t.pick([20,25,30]);
 const [list,ne,en]=t.pick([
  [range(1,n).filter(x=>n%x===0),`x, ${n} को गुणनखण्ड हो`,`x is a factor of ${n}`],
  [range(1,top).filter(x=>x%k===0),`x, ${top} सम्मको ${k} को अपवर्त्य हो`,`x is a multiple of ${k} up to ${top}`],
  [range(1,2*k+9).filter(x=>x%2===1),`x, ${2*k+10} भन्दा सानो बिजोर सङ्ख्या हो`,`x is an odd number less than ${2*k+10}`],
  [range(2,top).filter(isPrime),`x, ${top} भन्दा सानो रूढ सङ्ख्या हो`,`x is a prime number less than ${top}`]].filter(x=>x[0].length>3));
 return {ne:'दिइएका सङ्ख्याहरूको सङ्कलन अवलोकन गरी निम्नलिखित प्रश्नहरूको उत्तर दिनुहोस् : '+list.join(', '),en:'Observe the given collection of numbers and answer the following questions: '+list.join(', '),parts:[
  P(1,'H','माथि दिइएको सङ्कलन राम्रोसँग परिभाषित सङ्कलन हो वा होइन ? कारणसहित लेख्नुहोस् ।','Is the given collection well-defined or not? Write with reason.','हो; कुन सङ्ख्या सङ्कलनमा पर्छ वा पर्दैन भनी स्पष्ट छुट्याउन सकिन्छ'),
  P(1,'K','उक्त सङ्कलनलाई समूह सङ्केतमा लेख्नुहोस् ।','Write the collection in set notation.','A = '+set(list)),
  P(1,'A','उक्त समूहलाई समूह निर्माण विधिबाट लेख्नुहोस् ।','Write the set in the set-builder method.','A = {x : '+ne+'}')]};
};
const days=t=>{
 const first=t.pick([['हप्ताका बारहरू','days of the week','आइतबार, सोमबार, मङ्गलबार, बुधबार, बिहीबार, शुक्रबार, शनिबार',7,'x हप्ताको बार हो'],['नेपालका प्रदेशहरू','provinces of Nepal','कोशी, मधेश, बागमती, गण्डकी, लुम्बिनी, कर्णाली, सुदूरपश्चिम',7,'x नेपालको प्रदेश हो'],['अङ्ग्रेजी वर्णमालाका स्वर वर्णहरू','vowels of the English alphabet','a, e, i, o, u',5,'x अङ्ग्रेजी वर्णमालाको स्वर वर्ण हो']]);
 const loose=t.pick([['तपाईँको कक्षाका अग्ला विद्यार्थीहरू','tall students of your class'],['मिठा फलफूलहरू','tasty fruits'],['राम्रा खेलाडीहरू','good players']]);
 return {ne:`दुईओटा सङ्कलन दिइएका छन् : (i) ${first[0]} (ii) ${loose[0]}`,en:`Two collections are given: (i) ${first[1]} (ii) ${loose[1]}`,parts:[
  P(1,'H','माथिका सङ्कलनमध्ये कुन राम्रोसँग परिभाषित सङ्कलन होइन ? कारणसहित लेख्नुहोस् ।','Which of the above is not a well-defined collection? Write with reason.','(ii); सदस्य छुट्याउने निश्चित आधार छैन, व्यक्तिअनुसार फरक पर्छ'),
  P(1,'K','पहिलो सङ्कलनलाई सूचीकरण विधिबाट समूहमा लेख्नुहोस् ।','Write the first collection as a set in the listing method.','{'+first[2]+'}'),
  P(1,'A','पहिलो समूहलाई समूह निर्माण विधिबाट लेख्नुहोस् ।','Write the first set in the set-builder method.','{x : '+first[4]+'}')]};
};
const lcmDrill=t=>{
 const n=t.int(7,15),e=t.int(2,6),a=t.pick([40,45,50,60]),p=t.int(3,6),b=t.pick([15,20,25,30]),q=t.int(2,4),sum=a*p+b*q,note=sum<500?500:1000,who=t.pick(people);
 return {ne:'दिइएका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Answer the given questions.',parts:[
  K(t,[['दिइएका सङ्ख्याहरूले निःशेष भाग जाने सबैभन्दा सानो सङ्ख्यालाई के भनिन्छ ?','What is the smallest number that is exactly divisible by the given numbers called?','लघुत्तम समापवर्त्य (ल.स.)'],['दिइएका सङ्ख्याहरूलाई निःशेष भाग जाने सबैभन्दा ठुलो सङ्ख्यालाई के भनिन्छ ?','What is the greatest number that divides the given numbers exactly called?','महत्तम समापवर्तक (म.स.)'],['1 र आफैँले मात्र निःशेष भाग जाने सङ्ख्यालाई के भनिन्छ ?','What is a number that is divisible only by 1 and itself called?','रूढ सङ्ख्या']]),
  P(2,'A',`कक्षा 6 का विद्यार्थीलाई लहर र पङ्क्तिमा ${n}/${n} जनाका दरले बराबर हुने गरी मिलाउँदा ${e} जना विद्यार्थी बढी भए । जम्मा कति जना विद्यार्थी रहेछन्, पत्ता लगाउनुहोस् ।`,`When the students of grade 6 were arranged in equal rows and columns of ${n} each, ${e} students were left over. Find the total number of students.`,`${n}^{2} + ${e} = ${n*n+e} जना`),
  P(2,'H',`${who[0]}ले रु. ${a} पर्ने ${p} ओटा कापी र रु. ${b} पर्ने ${q} ओटा कलम किनेर पसलेलाई रु. ${note} को नोट दिँदा कति रुपियाँ फिर्ता पाउनुहुन्छ ?`,`${who[1]} buys ${p} exercise books at Rs. ${a} each and ${q} pens at Rs. ${b} each and gives a note of Rs. ${note}. How much is returned?`,`${note} – (${p} × ${a} + ${q} × ${b}) = ${note} – ${sum} = रु. ${note-sum}`)]};
};
const bells=t=>{
 const [a,b,c]=t.pick([[10,15,20],[12,15,20],[6,8,12],[9,12,18],[10,12,15],[8,12,16]]),l=lcm(lcm(a,b),c),g=t.pick([6,8,12]),[x,y]=t.pick([[3,4],[4,5],[5,7],[2,5]]),each=t.pick([15,20,25]);
 return {ne:'दिइएका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Answer the given questions.',parts:[
  K(t,[['दुईओटा रूढ सङ्ख्याको म.स. कति हुन्छ ?','What is the HCF of two prime numbers?','1'],[`${a*3} लाई 3 ले निःशेष भाग जान्छ वा जाँदैन, लेख्नुहोस् ।`,`Is ${a*3} exactly divisible by 3? Write.`,'जान्छ'],['सबैभन्दा सानो रूढ सङ्ख्या कुन हो ?','Which is the smallest prime number?','2']]),
  P(2,'A',`तीनओटा घण्टी क्रमशः ${a}, ${b} र ${c} मिनेटको अन्तरमा बज्छन् । अहिले सँगै बजेका घण्टी कति मिनेटपछि फेरि सँगै बज्छन् ?`,`Three bells ring at intervals of ${a}, ${b} and ${c} minutes. If they ring together now, after how many minutes will they ring together again?`,`ल.स. = ${l} मिनेट`),
  P(2,'H',`${g*x} ओटा स्याउ र ${g*y} ओटा सुन्तला बढीमा कति जनालाई बराबर बाँड्न सकिन्छ ? प्रत्येकले पाएका फलको मूल्य प्रतिगोटा रु. ${each} का दरले कति हुन्छ ?`,`At most how many people can share ${g*x} apples and ${g*y} oranges equally? What is the value of the fruits received by each person at Rs. ${each} per piece?`,`म.स. = ${g} जना; प्रत्येकले ${x} + ${y} = ${x+y} ओटा; रु. ${(x+y)*each}`)]};
};
const salary=kind=>t=>{
 const who=t.pick(people),[a,b,c,d]=t.pick([[1,4,2,5],[1,3,2,5],[2,5,3,8],[1,5,1,4],[3,10,1,4],[2,7,1,3]]),den=lcm(b,d),S=den*t.pick([500,600,800,1000])*(den<15?2:1),e=S*c/d,f=S*a/b,big=c/d>a/b;
 return kind?{ne:`${who[0]} एउटा निजी कम्पनीमा कार्यरत हुनुहुन्छ ।`,en:`${who[1]} works in a private company.`,parts:[
  P(2,'U',`उहाँ आफ्नो तलबको ${fr(a,b)} भाग खानामा र ${fr(c,d)} भाग छोराछोरीको शिक्षामा खर्च गर्नुहुन्छ भने कुन शीर्षकमा बढी खर्च हुन्छ, पत्ता लगाउनुहोस् ।`,`If ${fr(a,b)} of the salary is spent on food and ${fr(c,d)} on children's education, find on which heading more money is spent.`,`${fr(a,b)} = [[${a*den/b}|${den}]], ${fr(c,d)} = [[${c*den/d}|${den}]]; ${big?'शिक्षामा':'खानामा'} बढी`),
  P(1,'A',`यदि मासिक तलब रु. ${rs(S)} छ भने शिक्षामा कति रुपियाँ खर्च हुन्छ ?`,`If the monthly salary is Rs. ${rs(S)}, how much is spent on education?`,`${rs(S)} × ${fr(c,d)} = रु. ${rs(e)}`),
  P(1,'U','शिक्षामा हुने मासिक खर्चलाई दशमलवको दुई स्थानसम्म लेख्नुहोस् ।','Write the monthly expenditure on education in two places of decimal.',`रु. ${rs(e)}.00`)]}
 :{ne:`${who[0]}ले आफ्नो बारीको ${fr(a,b)} भागमा आलु र ${fr(c,d)} भागमा गोलभेँडा लगाउनुभएको छ ।`,en:`${who[1]} has planted potatoes in ${fr(a,b)} and tomatoes in ${fr(c,d)} of a garden.`,parts:[
  P(2,'U','आलु र गोलभेँडा गरी बारीको जम्मा कति भागमा लगाइएको रहेछ, पत्ता लगाउनुहोस् ।','Find the total part of the garden planted with potatoes and tomatoes.',`${fr(a,b)} + ${fr(c,d)} = [[${a*den/b} + ${c*den/d}|${den}]] = ${fr(a*den/b+c*den/d,den)}`),
  P(1,'A',`बारीको क्षेत्रफल ${rs(S/10)} वर्ग मिटर भए आलु लगाएको भाग कति वर्ग मिटर हुन्छ ?`,`If the area of the garden is ${rs(S/10)} square metres, how many square metres are planted with potatoes?`,`${rs(S/10)} × ${fr(a,b)} = ${rs(f/10)} m^{2}`),
  P(1,'U',`${fr(c,d)} लाई दशमलवको दुई स्थानसम्म लेख्नुहोस् ।`,`Write ${fr(c,d)} in two places of decimal.`,(Math.round(c/d*100)/100).toFixed(2))]};
};
const pens=t=>{
 const who=t.pick(people),n=t.pick([10,20,25]),c=t.pick([60,80,100,120,150]),gain=t.pick([5,8,10,12]),g=t.pick(n===10?[6,7,8]:n===20?[11,12,14]:[15,16,18]),[ne,en]=t.pick([['कलम','pens'],['कापी','exercise books'],['कथाका पुस्तक','story books']]),half=n%2?[40,n*.4]:[50,n/2];
 return {ne:`${who[0]}ले आफ्ना छोरा र छोरीका लागि पसलबाट ${n} ओटा ${ne} जम्मा रु. ${rs(n*c)} मा किन्नुभयो ।`,en:`${who[1]} bought ${n} ${en} from a shop for a son and a daughter for Rs. ${rs(n*c)}.`,parts:[
  P(1,'K',`एउटा ${ne}को मूल्य कति परेको रहेछ ?`,`What is the cost of one of the ${en}?`,`${rs(n*c)} ÷ ${n} = रु. ${c}`),
  P(1,'U',`यो बिक्रीबाट पसलेलाई जम्मा रु. ${n*gain} नाफा भएछ भने पसलेले एउटा कतिमा किनेको रहेछ ?`,`If the shopkeeper made a profit of Rs. ${n*gain} from this sale, how much had the shopkeeper paid for each?`,`(${rs(n*c)} – ${n*gain}) ÷ ${n} = रु. ${c-gain}`),
  P(2,'A',`${n} ओटामध्ये छोरीलाई ${g} ओटा दिँदा छोरा र छोरीलाई कति कति प्रतिशत दिइएको रहेछ, पत्ता लगाउनुहोस् ।`,`If ${g} out of ${n} are given to the daughter, find the percentage given to the son and the daughter.`,`छोरी = [[${g}|${n}]] × 100% = ${g*100/n}%; छोरा = ${100-g*100/n}%`),
  P(1,'H',`यदि छोरीलाई ${half[0]}% दिएको भए छोरीले पहिलेभन्दा कति ओटा कम वा बढी पाउने थिइन् ?`,`If ${half[0]}% had been given to the daughter, how many more or fewer would she have received?`,`${n} को ${half[0]}% = ${half[1]}; ${g-half[1]} ओटा कम`)]};
};
const discount=t=>{
 const who=t.pick(people),cp=t.pick([400,500,600,800,1000,1200]),p=t.pick([10,15,20,25]),sp=cp*(1+p/100),q=t.pick([5,30]),n=t.pick([3,4,5]);
 return {ne:`${who[0]}ले एउटा झोला रु. ${rs(cp)} मा किनेर रु. ${rs(sp)} मा बेच्नुभयो ।`,en:`${who[1]} bought a bag for Rs. ${rs(cp)} and sold it for Rs. ${rs(sp)}.`,parts:[
  P(1,'K','नाफा निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the profit.','नाफा = विक्रय मूल्य – क्रय मूल्य'),
  P(1,'U','उक्त झोला बेच्दा कति रुपियाँ नाफा भयो ?','How much profit was made by selling the bag?',`${rs(sp)} – ${rs(cp)} = रु. ${rs(sp-cp)}`),
  P(2,'A','नाफा क्रय मूल्यको कति प्रतिशत रहेछ, पत्ता लगाउनुहोस् ।','Find what percent of the cost price the profit is.',`[[${sp-cp}|${cp}]] × 100% = ${p}%`),
  P(1,'H',`प्रत्येक झोलामा ${q}% मात्र नाफा लिएर ${n} ओटा झोला बेच्दा हुने नाफा एउटा झोलाको पहिलेको नाफाभन्दा कतिले फरक हुन्छ ?`,`If ${n} bags are sold taking a profit of only ${q}% on each, how much does the total profit differ from the earlier profit on one bag?`,`${n} × ${rs(cp)} को ${q}% = रु. ${rs(n*cp*q/100)}; फरक = रु. ${rs(Math.abs(n*cp*q/100-sp+cp))}`)]};
};
const lands=t=>{
 const k=t.pick([[4,2],[9,3]]),b=t.pick([10,15,20,25,30]),s=b*k[1],L=b*k[0],a=t.pick(people),c=t.pick(people.filter(x=>x!==a));
 return {ne:`${a[0]}को जग्गा वर्गाकार र ${c[0]}को जग्गा आयताकार छ तर दुवै जग्गाको क्षेत्रफल बराबर छ ।`,en:`${a[1]} has a square land and ${c[1]} has a rectangular land, but the area of both lands is equal.`,parts:[
  P(1,'K','वर्गको क्षेत्रफल पत्ता लगाउने सूत्र लेख्नुहोस् ।','Write the formula to find the area of a square.','A = l^{2}'),
  P(1,'U',`वर्गाकार जग्गाको लम्बाइ ${s} m भए क्षेत्रफल कति हुन्छ ?`,`If the length of the square land is ${s} m, what is its area?`,`${s}^{2} = ${rs(s*s)} m^{2}`),
  P(2,'A',`आयताकार जग्गाको लम्बाइ चौडाइको ${k[0]} गुणा छ भने लम्बाइ पत्ता लगाउनुहोस् ।`,`If the length of the rectangular land is ${k[0]} times its breadth, find the length.`,`${k[0]}b^{2} = ${rs(s*s)} ⇒ b = ${b} m; l = ${L} m`),
  P(1,'H','दुवैले जग्गाको वरिपरि एक पटक तारबार लगाउन चाहे कसलाई बढी खर्च लाग्छ ? कारण दिनुहोस् ।','If both want to fence their land once, who has to spend more? Give reason.',`वर्ग = 4 × ${s} = ${4*s} m; आयत = 2(${L} + ${b}) = ${2*(L+b)} m; आयताकार जग्गा भएका ${c[0]}लाई`)]};
};
const box=t=>{
 const h=t.pick([2,3,4]),l=h*t.pick([3,4,5]),b=h*t.pick([2,3]),V=l*b*h;
 return {ne:`एउटा षड्मुखा आकारको बाकसको लम्बाइ ${l} cm, चौडाइ ${b} cm र उचाइ ${h} cm छ ।`,en:`The length, breadth and height of a cuboidal box are ${l} cm, ${b} cm and ${h} cm.`,fig:{type:'box',l:l+' cm',b:b+' cm',h:h+' cm'},parts:[
  P(1,'K','षड्मुखाको आयतन निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the volume of a cuboid.','V = l × b × h'),
  P(1,'U','उक्त बाकसको आयतन पत्ता लगाउनुहोस् ।','Find the volume of the box.',`${l} × ${b} × ${h} = ${V} cm^{3}`),
  P(2,'A',`उक्त बाकसमा ${h} cm भुजा भएका घनाकार टुक्रा जम्मा कति ओटा अटाउँछन् ?`,`How many cubes of side ${h} cm can be packed in the box?`,`${V} ÷ ${h}^{3} = ${V/h**3} ओटा`),
  P(1,'H','बाकसको लम्बाइ दोब्बर र चौडाइ आधा बनाउँदा आयतनमा के फरक पर्छ ? कारणसहित लेख्नुहोस् ।','What happens to the volume if the length is doubled and the breadth is halved? Write with reason.',`${2*l} × ${num(b/2)} × ${h} = ${V} cm^{3}; आयतन उही रहन्छ`)]};
};
const bars=t=>{
 const [ne,en,heads,label]=t.pick([['कक्षा 6 देखि 10 सम्म भर्ना भएका विद्यार्थीको सङ्ख्या','number of students enrolled in classes 6 to 10',['6','7','8','9','10'],['कक्षा (Grade)','विद्यार्थी सङ्ख्या (No. of students)']],['पुस्तकालयबाट पाँच दिनमा लगिएका पुस्तकको सङ्ख्या','number of books borrowed from a library in five days',['Sun','Mon','Tue','Wed','Thu'],['दिन (Day)','पुस्तक सङ्ख्या (No. of books)']],['विद्यार्थीलाई मन पर्ने खेल','favourite games of students',['Football','Volleyball','Cricket','Chess','Kabaddi'],['खेल (Game)','विद्यार्थी सङ्ख्या (No. of students)']]]);
 const v=t.shuffle([40,50,60,70,80,90,100]).slice(0,5),i=v.indexOf(Math.max(...v)),j=v.indexOf(Math.min(...v));
 return {ne:`${ne} तलको तालिकामा दिइएको छ ।`,en:`The ${en} is given in the table below.`,table:{rows:[[label[0],...heads],[label[1],...v.map(String)]]},parts:[
  P(2,'A','तालिकाका आधारमा ग्राफपेपरमा स्तम्भ चित्र तयार गर्नुहोस् ।','Draw a bar diagram on graph paper based on the table.','उपयुक्त स्केल, नाम लेखिएका अक्ष र '+v.join(', ')+' उचाइका सही स्तम्भ'),
  t.pick([P(1,'U','तालिकामा दिइएको जम्मा सङ्ख्या कति हुन्छ ?','What is the total number given in the table?',String(v.reduce((a,b)=>a+b))),P(1,'U','सबैभन्दा बढी र सबैभन्दा कम सङ्ख्याको फरक कति छ ?','What is the difference between the largest and the smallest number?',`${heads[i]} (${v[i]}) – ${heads[j]} (${v[j]}) = ${v[i]-v[j]}`)])]};
};
const terms=t=>{
 const [a,b]=[t.int(2,9),t.int(2,9)],[x,y,ok]=t.pick([['x^{2}y','x^{2}y',true],['x^{2}y','x^{2}yz',false],['ab','ba',true],['p^{2}q','pq^{2}',false],['xy','x^{2}y',false]]),n=t.int(3,12),[s,ne,en]=t.pick([['<','भन्दा सानो छ','is less than'],['>','भन्दा ठुलो छ','is greater than'],['≤','भन्दा सानो वा बराबर छ','is less than or equal to']]),m=t.int(4,8),q=t.int(5,9);
 return {ne:'दिइएका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Answer the given questions.',parts:[
  P(1,'K',`गणितीय भनाइ सही भए ठिक र गलत भए बेठिक लेख्नुहोस् : ${a}${x} र ${b+(a===b?1:0)}${y} सजातीय पदहरू हुन् ।`,`State whether the statement is true or false: ${a}${x} and ${b+(a===b?1:0)}${y} are like terms.`,ok?'ठिक (True)':'बेठिक (False)'),
  P(1,'K',`खाली ठाउँ भर्नुहोस् : x को मान ${n} ${ne} भनी जनाउन ............... लेखिन्छ ।`,`Fill in the blank: 'The value of x ${en} ${n}' is represented as ...............`,`x ${s} ${n}`),
  P(2,'U',`पहिलो बाकसमा ${m} पोका र दोस्रो बाकसमा ${q} पोका चकलेट छन् । प्रत्येक पोकामा x ओटा चकलेट भए दुवै बाकसमा जम्मा कति ओटा चकलेट छन् ?`,`The first box contains ${m} packets and the second box contains ${q} packets of chocolates. If each packet has x chocolates, find the total number of chocolates in both boxes.`,`${m}x + ${q}x = ${m+q}x ओटा`)]};
};
const cloth=t=>{
 const b=t.int(2,5),k=t.int(2,5),[x,y]=t.pick([[2,3],[3,2],[2,4],[3,4],[4,2]]),[ne,en]=t.pick([['रुमाल','handkerchief'],['टेबलपोस','table cloth'],['कार्पेट','carpet']]);
 return {ne:`एउटा आयताकार ${ne}को क्षेत्रफल ${b*k}x^{2}y^{2} वर्ग से.मि. र चौडाइ ${b}xy से.मि. छ ।`,en:`The area of a rectangular ${en} is ${b*k}x^{2}y^{2} square cm and its breadth is ${b}xy cm.`,parts:[
  P(2,'A',`उक्त ${ne}को लम्बाइ पत्ता लगाउनुहोस् ।`,`Find the length of the ${en}.`,`${b*k}x^{2}y^{2} ÷ ${b}xy = ${k}xy cm`),
  P(2,'A',`यदि x = ${x} र y = ${y} भए लम्बाइ र क्षेत्रफल कति कति हुन्छ, पत्ता लगाउनुहोस् ।`,`If x = ${x} and y = ${y}, find the length and the area.`,`लम्बाइ = ${k*x*y} cm; क्षेत्रफल = ${b*k*x*x*y*y} cm^{2}`)]};
};
const garden=t=>{
 const a=t.int(3,8),b=t.int(2,9),c=t.int(2,6),x=t.int(3,8);
 return {ne:`एउटा त्रिभुजाकार फूलबारीका तीन भुजा क्रमशः ${a}x m, ${b+1}x m र ${c} m छन् ।`,en:`The three sides of a triangular garden are ${a}x m, ${b+1}x m and ${c} m.`,parts:[
  P(2,'A','फूलबारीको परिमिति x को रूपमा पत्ता लगाउनुहोस् ।','Find the perimeter of the garden in terms of x.',`${a}x + ${b+1}x + ${c} = (${a+b+1}x + ${c}) m`),
  P(2,'A',`यदि x = ${x} भए परिमिति कति हुन्छ ? प्रति मिटर रु. 50 का दरले तारबार लगाउन कति खर्च लाग्छ ?`,`If x = ${x}, what is the perimeter? How much does it cost to fence it at Rs. 50 per metre?`,`${(a+b+1)*x+c} m; रु. ${rs(((a+b+1)*x+c)*50)}`)]};
};
const money=t=>{
 const d=t.pick([4,6,8,10,12]),y=t.int(8,24),a=t.pick(people),b=t.pick(people.filter(x=>x!==a));
 return {ne:`${a[0]}सँग भन्दा ${b[0]}सँग ${d} रुपियाँ कम छ । यदि दुवैसँग गरी जम्मा ${2*y+d} रुपियाँ छ भने प्रत्येकसँग कति कति रुपियाँ रहेछ, पत्ता लगाउनुहोस् ।`,en:`${b[1]} has Rs. ${d} less than ${a[1]}. If both of them have Rs. ${2*y+d} altogether, how many rupees does each of them have? Find it.`,a:`x + (x – ${d}) = ${2*y+d} ⇒ x = ${y+d}; ${a[0]} रु. ${y+d}, ${b[0]} रु. ${y}`};
};
const ages=t=>{
 const k=t.pick([3,4,5]),y=t.int(8,13),a=t.pick(people);
 return {ne:`बुबाको उमेर ${a[0]}को उमेरको ${k} गुणा छ । यदि दुवैको उमेरको योगफल ${(k+1)*y} वर्ष छ भने प्रत्येकको उमेर पत्ता लगाउनुहोस् ।`,en:`The age of the father is ${k} times the age of ${a[1]}. If the sum of their ages is ${(k+1)*y} years, find the age of each.`,a:`x + ${k}x = ${(k+1)*y} ⇒ x = ${y}; ${a[0]} ${y} वर्ष, बुबा ${k*y} वर्ष`};
};
const hard=f=>t=>{const q=f(t);return {parts:[P(2,'H',q.ne,q.en,q.a)]};};
const build=t=>{
 const s=t.pick([5,6,6.5,7,7.5,8]),g=t.pick([90,60,120,45]),[X,Y,Z]=t.pick([['X','Y','P'],['A','B','C'],['M','N','Q']]);
 const kind=g===90?['समकोण त्रिभुज; एउटा कोण 90° भएकाले','Right-angled'] : g===120?['अधिककोण त्रिभुज; एउटा कोण 90° भन्दा ठुलो भएकाले','']:g===60?['समबाहु त्रिभुज; दुई भुजा बराबर र बिचको कोण 60° हुँदा तीनै कोण 60° हुने भएकाले','']:['न्यूनकोण समद्विबाहु त्रिभुज; दुई भुजा बराबर र कोणहरू 45°, 67.5°, 67.5° भएकाले',''];
 const eq=g===60||g===45;
 return {ne:'दिइएका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Answer the given questions.',parts:[
  K(t,[['कुनै पनि घन वा षड्मुखाको कुना V, किनारा E र सतह F मान्दा तिनीहरूबिचको सम्बन्ध लेख्नुहोस् ।','If the vertices, edges and faces of a cube or cuboid are V, E and F, write the relation between them.','V + F – E = 2 (F + V = E + 2)'],['घनका कति ओटा सतह, कुना र किनारा हुन्छन् ?','How many faces, vertices and edges does a cube have?','6 सतह, 8 कुना, 12 किनारा'],['त्रिभुजका तीनओटा भित्री कोणको योगफल कति हुन्छ ?','What is the sum of the three interior angles of a triangle?','180°']]),
  K(t,[['खाली ठाउँ भर्नुहोस् : वृत्तको परिधिका कुनै दुई बिन्दु जोड्ने रेखाखण्डलाई ............... भनिन्छ ।','Fill in the blank: The line segment joining any two points on the circumference of a circle is called ...............','जीवा (chord)'],['खाली ठाउँ भर्नुहोस् : वृत्तको केन्द्रबाट परिधिसम्मको दुरीलाई ............... भनिन्छ ।','Fill in the blank: The distance from the centre to the circumference of a circle is called ...............','अर्धव्यास (radius)'],['खाली ठाउँ भर्नुहोस् : वृत्तको केन्द्र भएर जाने जीवालाई ............... भनिन्छ ।','Fill in the blank: The chord passing through the centre of a circle is called ...............','व्यास (diameter)']]),
  P(3,'A',`रुलरको प्रयोग गरी ${s} cm को रेखाखण्ड ${X}${Y} खिच्नुहोस् । कम्पासको प्रयोग गरी बिन्दु ${X} मा ∠${Z}${X}${Y} = ${g}° को कोण रचना गर्नुहोस्${eq?` र ${X}${Z} = ${X}${Y} बनाउनुहोस्`:''} ।`,`Draw a line segment ${X}${Y} = ${s} cm using a ruler. Construct ∠${Z}${X}${Y} = ${g}° at ${X} using a compass${eq?` and make ${X}${Z} = ${X}${Y}`:''}.`,`${X}${Y} = ${s} cm (1); कम्पासका चापसहित ${g}° को सही कोण (2)`),
  P(1,'H',`बिन्दुहरू ${Z}, ${X} र ${Y} जोड्दा कस्तो त्रिभुज बन्छ ? कारण दिनुहोस् ।`,`What type of triangle is formed by joining the points ${Z}, ${X} and ${Y}? Give reason.`,kind[0])]};
};
const anglesQ=t=>{
 const n=t.pick([['A','B','C','D','E'],['P','Q','R','S','T'],['K','L','M','N','O']]),[a,b]=t.pick([[60,60],[90,45],[90,30],[40,30],[50,60],[70,50],[35,35],[70,70]]),c=180-a-b,m=Math.max(a,b,c),type=m===90?'समकोण त्रिभुज':m>90?'अधिककोण त्रिभुज':'न्यूनकोण त्रिभुज';
 return {fig:[{type:'perp',n,cap:'i'},{type:'triangle',angles:[a,b],cap:'ii'}],parts:[
  P(2,'U',`चित्र (i) मा ${n[0]}${n[1]} र ${n[2]}${n[3]} बिचको सम्बन्ध तथा ${n[0]}${n[1]} र ${n[0]}${n[4]} बिचको सम्बन्ध लेख्नुहोस् ।`,`In figure (i), write the relation between ${n[0]}${n[1]} and ${n[2]}${n[3]} and between ${n[0]}${n[1]} and ${n[0]}${n[4]}.`,`${n[0]}${n[1]} ∥ ${n[2]}${n[3]} (समानान्तर); ${n[0]}${n[1]} ⊥ ${n[0]}${n[4]} (लम्ब)`),
  P(2,'U','चित्र (ii) को त्रिभुजका कोणहरू चाँदले नापी लेख्नुहोस् । कोणका आधारमा उक्त त्रिभुज कस्तो प्रकारको हो ?','Measure the angles of the triangle in figure (ii) with a protractor and write them. What type of triangle is it on the basis of angles?',`∠B = ${a}°, ∠C = ${b}°, ∠A = ${c}°; ${type}`)]};
};
const plot=t=>{
 const k=t.int(2,5),l=t.int(2,5),w=l===k?l+1:l;
 const [pts,ne,area]=t.pick([
  [[[0,k],[k,0],[0,-k],[-k,0]],'वर्ग (square)',2*k*k],
  [[[1,1],[1+w,1],[1+w,1+k],[1,1+k]],'आयत (rectangle)',w*k],
  [[[-w,-k],[w,-k],[w,k],[-w,k]],'आयत (rectangle)',4*w*k]]);
 const N='ABCD',[s,sEn]=t.pick([['वर्गाकार','square'],['समबाहु त्रिभुजाकार','equilateral triangular'],['आयताकार','rectangular']]);
 return {parts:[
  P(3,'A',`बिन्दुहरू ${pts.map((p,i)=>`${N[i]}(${p.join(', ').replace(/-/g,'–')})`).join(', ')} लाई ग्राफपेपरमा अङ्कन गर्नुहोस् । यी बिन्दुहरू क्रमशः जोड्दा बन्ने चित्रको नाम लेख्नुहोस् र क्षेत्रफल पनि पत्ता लगाउनुहोस् ।`,`Plot the points ${pts.map((p,i)=>`${N[i]}(${p.join(', ').replace(/-/g,'–')})`).join(', ')} on graph paper. Join them in order, write the name of the figure formed and also find its area.`,`सही अङ्कन (1); ${ne} (1); क्षेत्रफल = ${area} वर्ग एकाइ (1)`),
  P(2,'H',`एउटै नापका ${s} आकृतिहरूको प्रयोग गरी टेसेलेसन तयार गर्नुहोस् र रङ भर्नुहोस् ।`,`Prepare a tessellation using ${sEn} shapes of the same size and colour it.`,'खाली ठाउँ नराखी र नखप्टाई दोहोर्‍याइएको आकृति (1); मिल्दो रङ (1)')]};
};
export default basicMath(6,[[1,3,collection,days],[3,5,lcmDrill,bells],[3,4,salary(1),salary(0)],[3,5,pens,discount],[4,5,lands,box],[1,3,bars],[5,4,terms],[5,4,cloth,garden],[5,2,hard(money),hard(ages)],[6,6,build],[6,4,anglesQ],[6,5,plot]]);
