/** Class 7 Mathematics — question order, marks and levels follow the CDC 2078 grid (Class 6–8)
 * and the Class 7 model question (12 questions, 50 marks). Original numbers and contexts. */
import {rs,num} from './cdc-model-engine.mjs';
import {P,K,people,gcd,lcm,fr,set,poly,basicMath} from './cdc-model-basic-math.mjs';
const sg=n=>String(n).replace('-','–'),pt=(x,y)=>`(${sg(x)}, ${sg(y)})`;

const four=[[[2,3,5,7],'10 भन्दा साना रूढ सङ्ख्याहरू','Prime numbers less than 10'],[[1,2,4,8],'8 का गुणनखण्डहरू','Factors of 8'],[[2,4,6,8],'10 भन्दा साना जोर सङ्ख्याहरू','Even numbers less than 10'],[[1,3,5,7],'8 भन्दा साना बिजोर सङ्ख्याहरू','Odd numbers less than 8'],[[1,2,5,10],'10 का गुणनखण्डहरू','Factors of 10'],[[3,6,9,12],'15 भन्दा साना 3 का अपवर्त्यहरू','Multiples of 3 less than 15'],[[1,2,3,6],'6 का गुणनखण्डहरू','Factors of 6']];
const two=[[[2,3],'6 का रूढ गुणनखण्डहरू','Prime factors of 6'],[[2,5],'10 का रूढ गुणनखण्डहरू','Prime factors of 10'],[[2,7],'14 का रूढ गुणनखण्डहरू','Prime factors of 14'],[[3,5],'15 का रूढ गुणनखण्डहरू','Prime factors of 15'],[[4,9],'2 र 10 बिचका वर्ग सङ्ख्याहरू','Square numbers between 2 and 10']];
const few=[[[],'10 र 20 बिचका घन सङ्ख्याहरू','Cube numbers between 10 and 20'],[[],'24 र 28 बिचका रूढ सङ्ख्याहरू','Prime numbers between 24 and 28'],[[2],'जोर रूढ सङ्ख्याहरू','Even prime numbers'],[[16],'10 र 20 बिचका वर्ग सङ्ख्याहरू','Square numbers between 10 and 20'],[[8],'2 र 20 बिचका घन सङ्ख्याहरू','Cube numbers between 2 and 20'],[[5],'4 र 7 बिचका रूढ सङ्ख्याहरू','Prime numbers between 4 and 7']];
const sets=t=>{
 const [p,q]=t.shuffle(four).slice(0,2),r=t.pick(two),s=t.pick(few),L=t.shuffle(['P','Q','R','S']),X=[[L[0],p],[L[1],q],[L[2],r],[L[3],s]].sort((a,b)=>a[0]<b[0]?-1:1),ok=s[0].every(x=>p[0].includes(x));
 return {ne:X.map(([n,x])=>`${n} = {${x[1]}}`).join(', ')+' छन् :',en:X.map(([n,x])=>`${n} = {${x[2]}}`).join(', ')+' are given:',parts:[
  P(1,'U','चारओटा समूहमध्ये कुन कुन समूह समतुल्य समूह हुन् ?','Which of the four sets are equivalent sets?',`${L[0]} = ${set(p[0])} र ${L[1]} = ${set(q[0])}; दुवैमा 4 ओटा सदस्य छन्`),
  P(1,'A',`समूह ${L[2]} का उपसमूहहरू लेख्नुहोस् ।`,`Write the subsets of set ${L[2]}.`,`∅, {${r[0][0]}}, {${r[0][1]}}, ${set(r[0])}`),
  P(1,'H',`के समूह ${L[3]} समूह ${L[0]} को उपयुक्त उपसमूह हो ? कारणसहित लेख्नुहोस् ।`,`Is set ${L[3]} a proper subset of set ${L[0]}? Write with reason.`,(s[0].length?`${L[3]} = ${set(s[0])}`:`${L[3]} = ∅ (खाली समूह)`)+(ok?`; ${s[0].length?`यसको सदस्य ${L[0]} मा पर्छ र ${L[0]} मा अरू सदस्य पनि छन्`:'खाली समूह हरेक गैरखाली समूहको उपयुक्त उपसमूह हुन्छ'}, त्यसैले हो`:`; ${s[0][0]} समूह ${L[0]} मा पर्दैन, त्यसैले होइन`))]};
};
const quizzes=[];
for(const p of [4,5,6,8,10])for(const q of [1,2,3])for(let r=10;r<=30;r++)for(let w=2;w<=12;w++){const m=p*r-q*w,sq=Number.isInteger(Math.sqrt(m)),cu=[27,125,216].includes(m);if(m>20&&(sq||cu)&&40-r-w>=2)quizzes.push([p,q,r,w,m,sq]);}
const quiz=t=>{
 const [p,q,r,w,m,sq]=t.pick(quizzes),n=40-r-w,[h,he]=t.pick([['अन्नपूर्ण','Annapurna'],['सगरमाथा','Sagarmatha'],['माछापुच्छ्रे','Machhapuchhre'],['गौरीशङ्कर','Gaurishankar'],['धौलागिरि','Dhaulagiri']]),k=t.pick([4,6,8,12,15]),[a,b,c]=t.pick([[2,3,5],[3,4,5],[2,3,7],[3,5,7],[2,5,7]]);
 return {ne:'एउटा विद्यालयमा भएको हाजिरीजवाफ प्रतियोगिताका नियमहरू तल दिइएका छन् :',en:'The rules of a quiz competition held in a school are given below:',table:{rows:[['प्रत्येक सही उत्तर (Each correct answer)','प्रत्येक गलत उत्तर (Each incorrect answer)','उत्तर नदिएमा (No answer)'],[`+${p}`,`–${q}`,'0']]},parts:[
  P(1,'U',`${h} सदनले 40 ओटा प्रश्नमध्ये ${r} ओटाको सही र ${w} ओटाको गलत जवाफ दिएछ तर ${n} ओटाको उत्तर नै दिएनछ भने जम्मा कति अङ्क प्राप्त गरेछ ?`,`Out of 40 questions, ${he} house answered ${r} correctly and ${w} incorrectly and did not answer ${n}. How many marks did it secure?`,`${r} × ${p} + ${w} × (–${q}) = ${m}`),
  P(1,'K','उक्त सदनले प्राप्त गरेको अङ्क वर्ग सङ्ख्या वा घन सङ्ख्यामध्ये कुन हो, लेख्नुहोस् ।','Are the marks secured a square number or a cube number? Write.',sq?(m===64||m===729?`${m} वर्ग र घन दुवै सङ्ख्या हो`:`${m} = ${Math.sqrt(m)}^{2}, वर्ग सङ्ख्या`):`${m} = ${Math.round(Math.cbrt(m))}^{3}, घन सङ्ख्या`),
  t.pick([P(2,'A',`${k*a}, ${k*b} र ${k*c} लाई निःशेष भाग जाने सबैभन्दा ठुलो सङ्ख्या कुन हो, पत्ता लगाउनुहोस् ।`,`Which is the greatest number that divides ${k*a}, ${k*b} and ${k*c} exactly? Find it.`,`म.स. = ${k}`),P(2,'A',`${k*a}, ${k*b} र ${k*c} ले निःशेष भाग जाने सबैभन्दा सानो सङ्ख्या कुन हो, पत्ता लगाउनुहोस् ।`,`Which is the smallest number that is exactly divisible by ${k*a}, ${k*b} and ${k*c}? Find it.`,`ल.स. = ${lcm(lcm(k*a,k*b),k*c)}`)])]};
};
const income=t=>{
 const who=t.pick(people),[a,b,c,d]=t.pick([[1,4,1,5],[1,3,1,4],[1,5,1,6],[2,5,1,3],[1,3,2,7],[3,8,1,3],[1,4,2,7]]),l=lcm(b,d),S=l*t.pick([600,900,1200,1500])*(l<15?2:1),x=a*l/b,y=c*l/d,left=S*(l-x-y)/l,lo=Math.min(x,y),hi=Math.max(x,y),m=hi-lo>2?1:3;
 const [p,q]=t.pick([[1,4],[2,5],[1,3],[3,7],[2,7],[1,5]]),z=t.int(2,6),g=gcd(p+z,q+z),r=(p+z)/g,s=(q+z)/g;
 const [ne,en]=t.pick([['खानामा','food','शिक्षामा','education'],['घरभाडामा','house rent','खानामा','food'],['शिक्षामा','education','उपचारमा','health care']].map(v=>[[v[0],v[2]],[v[1],v[3]]]));
 return {ne:`${who[0]} एउटा सहकारी संस्थामा कार्यरत हुनुहुन्छ । उहाँ हरेक महिना आफ्नो आम्दानीको ${fr(a,b)} भाग ${ne[0]} र ${fr(c,d)} भाग ${ne[1]} खर्च गर्नुहुन्छ ।`,en:`${who[1]} works in a cooperative and spends ${fr(a,b)} of the monthly income on ${en[0]} and ${fr(c,d)} on ${en[1]}.`,parts:[
  P(1,'K','यी दुई शीर्षकमध्ये कुन शीर्षकमा बढी खर्च हुन्छ ?','On which of the two headings is more money spent?',`${x>y?ne[0]:ne[1]} (${fr(x>y?a:c,x>y?b:d)})`),
  P(2,'A',`मासिक आम्दानी रु. ${rs(S)} भए ती दुई खर्चपछि मासिक कति रकम बाँकी रहन्छ, पत्ता लगाउनुहोस् ।`,`If the monthly income is Rs. ${rs(S)}, find the amount left after the two expenses.`,`${rs(S)} – ${rs(S*a/b)} – ${rs(S*c/d)} = रु. ${rs(left)}`),
  P(2,'U',`${fr(a,b)} र ${fr(c,d)} बिचका कुनै दुईओटा आनुपातिक सङ्ख्या पत्ता लगाउनुहोस् ।`,`Find any two rational numbers between ${fr(a,b)} and ${fr(c,d)}.`,`जस्तै [[${lo*m+1}|${l*m}]], [[${lo*m+2}|${l*m}]] (अन्य मिल्ने उत्तर पनि मान्य)`),
  P(1,'H',`${fr(p,q)} को हर र अंश दुवैमा कुन सङ्ख्या जोड्दा ${fr(r,s)} सँग बराबर हुन्छ ? गणना गर्नुहोस् ।`,`Which number should be added to both the numerator and the denominator of ${fr(p,q)} to make it equal to ${fr(r,s)}? Calculate.`,`[[${p} + x|${q} + x]] = [[${r}|${s}]] ⇒ x = ${z}`)]};
};
const deals=[];
for(const N of [60,80,100,120])for(const k of [5,10,20])for(const L of [5,10,20])for(const G of [5,10])for(let c=40;c<=300;c+=10){const s=c*N*(100-L)/100/(N-k),g=c*N*(100+G)/100/(N-k);if(Number.isInteger(s)&&Number.isInteger(g))deals.push([N,k,L,G,c,s,g]);}
const shop=t=>{
 const [N,k,L,G,c,s,g]=t.pick(deals),who=t.pick(people),x=g+t.pick([-10,-5,5,10]),r=N-k,[ne,en,bad,badEn]=t.pick([['प्याकेट खाने तेल','packets of cooking oil','फुटेका','broken'],['ओटा काँचका गिलास','glass tumblers','फुटेका','broken'],['के.जी. गोलभेँडा','kg of tomatoes','बिग्रिएका','rotten']]);
 return {ne:`${who[0]}ले होलसेल पसलका लागि ${N} ${ne} किनेर ल्याउँदा ${k} ${ne} ${bad} पाइए ।`,en:`${who[1]} bought ${N} ${en} for a wholesale shop but found ${k} of them ${badEn}.`,parts:[
  K(t,[['नोक्सान प्रतिशत पत्ता लगाउने सूत्र लेख्नुहोस् ।','Write the formula to find the loss percent.','नोक्सान % = [[नोक्सान|क्रय मूल्य]] × 100%'],['नाफा प्रतिशत पत्ता लगाउने सूत्र लेख्नुहोस् ।','Write the formula to find the profit percent.','नाफा % = [[नाफा|क्रय मूल्य]] × 100%']]),
  P(1,'A',`बाँकी ${r} मा प्रत्येकलाई रु. ${s} का दरले बेच्दा जम्मा ${L}% नोक्सान हुन्छ भने सबै कति रुपियाँमा किनिएको रहेछ ?`,`If the remaining ${r} are sold at Rs. ${s} each with a loss of ${L}%, what was the total cost price?`,`विक्रय मूल्य = ${r} × ${s} = रु. ${rs(r*s)}; क्रय मूल्य = ${rs(r*s)} × [[100|${100-L}]] = रु. ${rs(N*c)}`),
  P(2,'H',`यदि ${G}% नाफा गर्ने हो भने बाँकी प्रत्येकलाई रु. ${x} भन्दा बढी वा कम कति दरमा बेच्नुपर्थ्यो ? गणना गरी कारणसहित लेख्नुहोस् ।`,`To make a profit of ${G}%, should each of the remaining be sold for more or less than Rs. ${x}? Calculate and write with reason.`,`विक्रय मूल्य = ${rs(N*c)} × [[${100+G}|100]] = रु. ${rs(r*g)}; प्रत्येक = रु. ${g}; रु. ${x} भन्दा ${g>x?'बढी':'कम'}`)]};
};
const cubes=t=>{
 const a=t.pick([2,3,4,5,6,8,10]),n=t.pick([2,3,4]);
 return {ne:`${a} cm भुजा भएको एउटा घनाकार बट्टा र त्यस्तै ${n} ओटा घनाकार बट्टा मिलाएर बनाइएको षड्मुखाको नमुना दिइएको छ ।`,en:`A cubical block of side ${a} cm and a cuboid made by joining ${n} such blocks in a row are given.`,fig:{type:'cubes',side:a+' cm',n},parts:[
  P(1,'U','दिइएको घनाकार बट्टाको पूरा सतहको क्षेत्रफल पत्ता लगाउनुहोस् ।','Find the total surface area of the cubical block.',`6l^{2} = 6 × ${a}^{2} = ${6*a*a} cm^{2}`),
  P(2,'A','दिइएको षड्मुखाको आयतन पत्ता लगाउनुहोस् ।','Find the volume of the cuboid.',`${n*a} × ${a} × ${a} = ${n*a**3} cm^{3}`),
  P(1,'H',`के षड्मुखाको पूरा सतहको क्षेत्रफल घनाकार बट्टाको पूरा सतहको क्षेत्रफलको ${n} गुणा हुन्छ ? कारणसहित लेख्नुहोस् ।`,`Is the total surface area of the cuboid ${n} times that of the cubical block? Write with reason.`,`हुँदैन; षड्मुखाको = ${(4*n+2)*a*a} cm^{2}, ${n} × ${6*a*a} = ${6*n*a*a} cm^{2}; जोडिएका सतहहरू भित्र पर्छन्`),
  K(t,[['वृत्तको अर्धव्यास र व्यासको सम्बन्ध लेख्नुहोस् ।','Write the relationship between the radius and the diameter of a circle.','व्यास = 2 × अर्धव्यास (d = 2r)'],['वृत्तको परिधि र व्यासको सम्बन्ध लेख्नुहोस् ।','Write the relationship between the circumference and the diameter of a circle.','C = πd'],['वृत्तको परिधि पत्ता लगाउने सूत्र लेख्नुहोस् ।','Write the formula to find the circumference of a circle.','C = 2πr']])]};
};
const multibar=t=>{
 const [ne,en,head,rows,heads]=t.pick([['एउटा विद्यालयको कक्षा 7 को गणित विषयको चार वर्षको नतिजा','The result of class 7 in Mathematics for four years','ग्रेड (Grade) / वर्ष (Year)',['A+','A','B+'],['2079','2080','2081','2082']],['एउटा पुस्तकालयबाट चार महिनामा लगिएका पुस्तकको सङ्ख्या','The number of books borrowed from a library in four months','पुस्तक (Book) / महिना (Month)',['Story','Science','History'],['Baishakh','Jestha','Asar','Shrawan']],['एउटा पसलबाट चार दिनमा बिक्री भएका खेल सामग्रीको सङ्ख्या','The number of sports goods sold by a shop in four days','सामग्री (Item) / दिन (Day)',['Football','Volleyball','Bat'],['Sun','Mon','Tue','Wed']]]);
 const v=rows.map(()=>t.shuffle([5,6,8,10,12,14,15,16,18]).slice(0,4)),i=t.int(0,2),min=t.pick([true,false]),x=v[i][min?'indexOf':'indexOf'](Math[min?'min':'max'](...v[i]));
 return {ne:`${ne} तलको तालिकामा दिइएको छ ।`,en:`${en} is given in the table below.`,table:{rows:[[head,...heads],...rows.map((r,k)=>[r,...v[k].map(String)])]},parts:[
  P(2,'A','दिइएको तथ्याङ्कलाई बहुस्तम्भ चित्रमा प्रस्तुत गर्नुहोस् ।','Draw a multiple bar graph to represent the data.','उपयुक्त स्केल र नाम लेखिएका अक्ष (1); सङ्केतसहित सही बहुस्तम्भ (1)'),
  P(1,'K',`'${rows[i]}' को सङ्ख्या सबैभन्दा ${min?'कम':'बढी'} कहिले रहेछ ?`,`When was the number of '${rows[i]}' the ${min?'least':'greatest'}?`,`${heads[x]} (${v[i][x]})`)]};
};
const ground=t=>{
 const a=t.int(2,4),b=t.int(2,5),x=t.int(3,8),y=t.int(1,4),l=a*x+y,w=x+b*y;
 if(l===w)return ground(t);
 const [ne,en]=t.pick([['खेलमैदान','playground'],['बगैँचा','garden'],['करेसाबारी','kitchen garden']]);
 return {ne:`चित्रमा एउटा आयताकार ${ne} देखाइएको छ, जसको लम्बाइ (${a}x + y) m र चौडाइ (x + ${b}y) m छ ।`,en:`A rectangular ${en} is shown in the figure with length (${a}x + y) m and breadth (x + ${b}y) m.`,fig:{type:'landrect',l:`(${a}x + y) m`,b:`(x+${b}y) m`},parts:[
  P(2,'A',`उक्त ${ne}को क्षेत्रफल कति हुन्छ ? x र y को रूपमा व्यक्त गर्नुहोस् ।`,`What is the area of the ${en}? Express it in terms of x and y.`,`(${a}x + y)(x + ${b}y) = (${poly([[a,'x^{2}'],[a*b+1,'xy'],[b,'y^{2}']])}) m^{2}`),
  P(2,'H',`यदि x = ${x} र y = ${y} भए लम्बाइ वा चौडाइमध्ये कुनलाई कतिले घटाउँदा वा बढाउँदा वर्गाकार ${ne} बनाउन सकिन्छ ? कारणसहित लेख्नुहोस् ।`,`If x = ${x} and y = ${y}, which one, the length or the breadth, should be decreased or increased and by how much to make it square? Write with reason.`,`लम्बाइ = ${l} m, चौडाइ = ${w} m; ${l>w?`लम्बाइ ${l-w} m घटाउने वा चौडाइ ${l-w} m बढाउने`:`चौडाइ ${w-l} m घटाउने वा लम्बाइ ${w-l} m बढाउने`}; वर्गका सबै भुजा बराबर हुन्छन्`)]};
};
const powers=t=>{
 const [a,b,c]=t.pick([['a','b','c'],['p','q','r'],['m','n','k']]),x=t.pick(['x','y','z']),i=t.int(3,8),j=t.int(2,6),k=t.int(1,i+j-1),d=t.int(2,5),n=t.int(2,3);
 return {ne:'तलका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Give the answers of the following questions.',parts:[
  K(t,[['(a + b)^{2} को विस्तारित रूप लेख्नुहोस् ।','Write the expanded form of (a + b)^{2}.','a^{2} + 2ab + b^{2}'],['(a – b)^{2} को विस्तारित रूप लेख्नुहोस् ।','Write the expanded form of (a – b)^{2}.','a^{2} – 2ab + b^{2}'],['a^{m} × a^{n} को मान कति हुन्छ ?','What is the value of a^{m} × a^{n}?','a^{m + n}'],['x ≠ 0 भए x^{0} को मान कति हुन्छ ?','What is the value of x^{0} if x ≠ 0?','1'],['a^{m} ÷ a^{n} को मान कति हुन्छ ?','What is the value of a^{m} ÷ a^{n}?','a^{m – n}']]),
  t.pick([P(2,'A',`सरल गर्नुहोस् : ${x}^{${a} – ${b}} × ${x}^{${b} – ${c}} × ${x}^{${c} – ${a}}`,'Simplify the given expression.',`${x}^{${a} – ${b} + ${b} – ${c} + ${c} – ${a}} = ${x}^{0} = 1`),P(2,'A',`सरल गर्नुहोस् : [[${x}^{${i}} × ${x}^{${j}}|${x}^{${k}}]]`,'Simplify the given expression.',`${x}^{${i} + ${j} – ${k}} = ${x}^{${i+j-k}}`),P(2,'A',`सरल गर्नुहोस् : ${d}${x}^{${i}} × (${x}^{${j}})^{${n}}`,'Simplify the given expression.',`${d}${x}^{${i} + ${j*n}} = ${d}${x}^{${i+j*n}}`)])]};
};
const inequality=t=>{
 const at=t.int(-2,4),closed=t.pick([true,false]),right=t.pick([true,false]),k=t.int(1,3),s=t.pick([1,2,3].filter(v=>v*1)),c=t.int(4,9),xs=t.pick([[1,2,3],[0,1,2],[2,3,4]]);
 return {ne:'एउटा असमानतालाई सङ्ख्या रेखामा देखाइएको छ ।',en:'An inequality is represented on a number line.',fig:{type:'numline',at,closed,right},parts:[
  t.pick([P(1,'K',`उक्त सङ्ख्या रेखामा लगाइएको ${closed?'कालो':'खाली'} गोलो घेराले के जनाउँछ, लेख्नुहोस् ।`,`What does the ${closed?'black':'hollow'} circle on the number line represent? Write.`,closed?`${sg(at)} पनि समाधानमा पर्छ`:`${sg(at)} समाधानमा पर्दैन`),P(1,'K','उक्त सङ्ख्या रेखाले जनाउने असमानता लेख्नुहोस् ।','Write the inequality represented by the number line.',`x ${right?(closed?'≥':'>'):(closed?'≤':'<')} ${sg(at)}`)]),
  P(2,'U',`दुई चलयुक्त रेखीय समीकरण ${poly([[s,'x']])} + y = ${c} बाट बनेको तालिका दिइएको छ : ${xs.map(x=>pt(x,c-s*x)).join(', ')} । यसका आधारमा लेखाचित्र खिच्नुहोस् ।`,`The ordered pairs (x, y) formed by the linear equation ${poly([[s,'x']])} + y = ${c} are given. Draw the graph on the basis of them.`,'बिन्दुहरूको सही अङ्कन (1); सबै बिन्दु भएर जाने सिधा रेखा (1)')]};
};
const plane=t=>{
 const h=t.pick([true,false]),x=t.pick([-5,-4,-3,-2,1,2]),y=t.pick([1,2,3,4]),d=t.int(3,h?4:2),A=[x,y],B=h?[x+d,y]:[x,Math.min(6,y+d)],len=h?d:B[1]-y,[M,N]=t.pick([['P','Q'],['A','B'],['M','N']]),axis=t.pick(['X','Y']),im=([a,b])=>axis==='X'?pt(a,-b):pt(-a,b);
 return {ne:'तल दिइएको लेखाचित्र अवलोकन गर्नुहोस् । (1 सानो कोठा = 1 एकाइ)',en:'Observe the graph given below. (1 small box = 1 unit)',fig:{type:'coord',pts:[[...A,M],[...B,N]],join:true},parts:[
  P(2,'U',`${M} र ${N} को निर्देशाङ्क लेख्नुहोस् र ${M}${N} को लम्बाइ कति हुन्छ, पत्ता लगाउनुहोस् ।`,`Write the coordinates of ${M} and ${N} and find the length of ${M}${N}.`,`${M}${pt(...A)}, ${N}${pt(...B)}; ${M}${N} = ${len} एकाइ`),
  P(2,'U',`बिन्दु ${M} र ${N} लाई ${axis}-अक्षमा परावर्तन गरी प्रतिबिम्बका निर्देशाङ्क लेख्नुहोस् ।`,`Reflect the points ${M} and ${N} in the ${axis}-axis and write the coordinates of their images.`,`${M}′${im(A)}, ${N}′${im(B)}`),
  P(1,'H',`रेखाखण्ड ${M}${N} लाई स्थानान्तरण गर्दा बिन्दु ${M} को प्रतिबिम्ब बिन्दु ${N} हुन्छ भने यो कुन स्थानान्तरण हो ? कारणसहित लेख्नुहोस् ।`,`When the line segment ${M}${N} is translated, the image of ${M} becomes ${N}. Which translation is this? Write with reason.`,h?`${len} एकाइ दायाँ; x-निर्देशाङ्क ${len} ले मात्र बढेको छ`:`${len} एकाइ माथि; y-निर्देशाङ्क ${len} ले मात्र बढेको छ`)]};
};
const crossing=t=>{
 const n=t.pick([['A','B','C','D','E'],['P','Q','R','S','O'],['K','L','M','N','O']]),[p,q]=t.shuffle([30,40,50,60,70]).slice(0,2),s=t.pick([5,5.5,6,6.5,7,7.5]),[a,b]=t.pick([[60,75],[75,60],[60,45],[45,60],[90,45],[60,30],[30,75],[45,75]]),v1=`∠${n[0]}${n[4]}${n[2]}`,v2=`∠${n[1]}${n[4]}${n[3]}`;
 return {ne:`तलका चित्रहरूमा सिधा रेखाहरू ${n[0]}${n[1]} र ${n[2]}${n[3]} बिन्दु ${n[4]} मा काटिएका छन् ।`,en:`In the given figures, straight lines ${n[0]}${n[1]} and ${n[2]}${n[3]} intersect at the point ${n[4]}.`,fig:[{type:'cross',n,tilt:p,cap:'1'},{type:'cross',n,tilt:q,cap:'2'}],parts:[
  P(1,'K',`शीर्षाभिमुख कोणहरू ${v1.slice(1)} र ${v2.slice(1)} को सम्बन्ध कस्तो हुन्छ, लेख्नुहोस् ।`,`Write the relationship between the vertically opposite angles ${v1.slice(1)} and ${v2.slice(1)}.`,'बराबर हुन्छन्'),
  P(2,'H','तलको जस्तै तालिका बनाई माथिका चित्रका कोण नापेर भर्नुहोस् र निष्कर्ष लेख्नुहोस् ।','Make a table as given below, measure the angles in the figures above, fill in the table and write the conclusion.',`चित्र 1: ${180-p}°, ${180-p}°; चित्र 2: ${180-q}°, ${180-q}° (1); निष्कर्ष: शीर्षाभिमुख कोणहरू बराबर हुन्छन् (1)`),
  P(3,'A',`AB = ${s} cm, ∠BAC = ${a}° र ∠ABC = ${b}° भएको त्रिभुज ABC को रचना गर्नुहोस् ।`,`Construct a triangle ABC with AB = ${s} cm, ∠BAC = ${a}° and ∠ABC = ${b}°.`,`AB = ${s} cm (1); A मा ${a}° र B मा ${b}° (1); C मा मिलेको सही त्रिभुज (1)`)].map((q,i)=>i===1?{...q,table:{rows:[['चित्र (Fig.)',v1,v2,'नतिजा (Result)'],['1','','',''],['2','','','']]}}:q)};
};
const scale=t=>{
 const [ne,en,l,b,s]=t.pick([['भलिबल कोर्ट','volleyball court',18,9,[2,3]],['ब्याडमिन्टन कोर्ट','badminton court',14,6,[2]],['आयताकार हल','rectangular hall',20,12,[2,4]],['आयताकार बगैँचा','rectangular garden',30,20,[4,5]],['कक्षाकोठा','classroom',8,6,[1,2]],['बास्केटबल कोर्ट','basketball court',28,15,[4,5]]]),k=t.pick(s),[kind,kn]=t.pick([['cube','घन (cube)'],['cylinder','बेलना (cylinder)'],['cone','सोली (cone)'],['tetra','चतुष्फलक / त्रिभुजाकार पिरामिड (tetrahedron)'],['pyramid','वर्गाकार आधार भएको पिरामिड (square pyramid)']]);
 return {ne:`लम्बाइ ${l} मिटर र चौडाइ ${b} मिटर भएको एउटा ${ne}को नमुना दिइएको छ ।`,en:`A sketch of a ${en} having length ${l} m and breadth ${b} m is given.`,fig:[{type:'court',l:l+' m',b:b+' m',cap:'i'},{type:'net',kind,cap:'ii'}],parts:[
  P(3,'A',`यसलाई 1 cm = ${k} m को स्केलमा रेखाङ्कन गर्नुहोस् । रेखाङ्कित आयतका सम्भाव्य सबै रेखीय सममितिका अक्षहरू पनि खिच्नुहोस् ।`,`Draw it on the scale of 1 cm = ${k} m. Also draw all the possible axes of line symmetry of the rectangle.`,`${num(l/k)} cm × ${num(b/k)} cm को आयत (2); सम्मुख भुजाका मध्यबिन्दु जोड्ने 2 ओटा सममिति अक्ष (1)`),
  P(1,'K','चित्र (ii) को जालीबाट बन्ने ठोस वस्तुको नाम लेख्नुहोस् ।','Write the name of the solid formed by the net in figure (ii).',kn)]};
};
export default basicMath(7,[[1,3,sets],[3,4,quiz],[3,6,income],[3,4,shop],[4,5,cubes],[1,3,multibar],[5,4,ground],[5,3,powers],[5,3,inequality],[6,5,plane],[6,6,crossing],[6,4,scale]]);
