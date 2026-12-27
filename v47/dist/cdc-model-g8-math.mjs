/** Class 8 Mathematics — question order, marks and levels follow the CDC 2078 grid (Class 6–8)
 * and the Class 8 model question (12 questions, 50 marks). Original numbers and contexts. */
import {rs,num} from './cdc-model-engine.mjs';
import {P,K,people,gcd,fr,set,poly,basicMath} from './cdc-model-basic-math.mjs';
const sg=n=>String(n).replace('-','–'),pt=(x,y)=>`(${sg(x)}, ${sg(y)})`;

const venn=t=>{
 const [pool,ne]=t.pick([[['a','b','c','d','e','f','g','h','i','o','u']],[['1','2','3','4','5','6','7','8','9','10','11']],[['p','q','r','s','t','v','w','x','y','z','k']]]),[A,B]=t.pick([['L','M'],['A','B'],['P','Q'],['X','Y']]),v=t.shuffle(pool),a=v.slice(0,t.int(2,3)),ab=v.slice(3,3+t.int(1,2)),b=v.slice(5,5+t.int(1,3)),o=v.slice(8,9),L=[...a,...ab];
 const kind=t.pick(['disjoint','equal','over']),m=kind==='disjoint'?[...b,...o]:kind==='equal'?t.shuffle(L):[...a.slice(0,1),...b,...o];
 return {ne:'एउटा भेन चित्र दिइएको छ ।',en:'A Venn diagram is given.',fig:{type:'venn2',n:[A,B],a,ab,b,o},parts:[
  K(t,[['उपयुक्त उपसमूहलाई परिभाषित गर्नुहोस् ।','Define proper subset.','दिइएको समूहका सबै सदस्य नसमेटी केही सदस्य मात्र लिएर बनेको (मूल समूहसँग बराबर नहुने) उपसमूह'],['अनुपयुक्त उपसमूहलाई परिभाषित गर्नुहोस् ।','Define improper subset.','मूल समूहका सबै सदस्य भएको अर्थात् मूल समूहसँग बराबर उपसमूह'],['सर्वव्यापक समूहलाई परिभाषित गर्नुहोस् ।','Define universal set.','छलफलमा रहेका सबै समूहका सदस्य समेटिने मूल समूह']]),
  P(1,'U',`समूह ${A} को अनुपयुक्त उपसमूह लेख्नुहोस् ।`,`Write the improper subset of ${A}.`,set(L)),
  P(1,'H',`यदि समूह ${B} का सदस्यहरू ${m.join(', ')} मात्र भएको भए ${A} र ${B} कस्ता समूह हुन्थे ? कारणसहित लेख्नुहोस् ।`,`If ${m.join(', ')} were the only members of set ${B}, what type of sets would ${A} and ${B} be? Write with reason.`,{disjoint:'अलग्गिएका समूह; एउटा पनि साझा सदस्य छैन',equal:'बराबर समूह; दुवैका सदस्य उही छन्',over:`खप्टिएका समूह; ${a[0]} साझा सदस्य हो`}[kind])]};
};
const offers=[];
for(let mp=1000;mp<=9000;mp+=100)for(const d of [5,7,8,10,12,15,20])for(const g of [8,10,12,15,17,20,25]){const cp=mp*(100-d)/(100+g);if(Number.isInteger(cp)&&cp%10===0)offers.push([mp,d,g,cp]);}
const cooker=t=>{
 const [mp,d,g,cp]=t.pick(offers),who=t.pick(people),[ne,en]=t.pick([['प्रेसर कुकर','pressure cooker'],['पङ्खा','fan'],['राइस कुकर','rice cooker'],['साइकल','bicycle'],['क्याल्कुलेटर सेट','calculator set'],['जुत्ता','pair of shoes']]);
 return {ne:`${who[0]} ${ne} किन्न पसलमा जानुभयो । त्यहाँ ${ne}को अङ्कित मूल्य रु. ${rs(mp)} तोकिएको छ ।`,en:`${who[1]} went to a shop to buy a ${en}. Its marked price is Rs. ${rs(mp)}.`,parts:[
  K(t,[['अङ्कित मूल्यलाई MP र छुट रकमलाई D ले जनाउने हो भने छुट प्रतिशत पत्ता लगाउने सूत्र लेख्नुहोस् ।','If the marked price and the discount are represented by MP and D, write the formula to find the discount percent.','छुट % = [[D|MP]] × 100%'],['अङ्कित मूल्यलाई MP र छुट रकमलाई D ले जनाउने हो भने विक्रय मूल्य पत्ता लगाउने सूत्र लेख्नुहोस् ।','If the marked price and the discount are represented by MP and D, write the formula to find the selling price.','विक्रय मूल्य = MP – D']]),
  P(1,'U',`${who[0]}ले ${d}% छुट पाउनुभयो भने कति रकम छुट पाउनुभएछ ?`,`How much discount did ${who[1]} get at the rate of ${d}%?`,`${rs(mp)} को ${d}% = रु. ${rs(mp*d/100)}`),
  P(2,'A',`${d}% छुटमा बेच्दा पनि पसलेलाई ${g}% नाफा भएछ । उक्त सामानको क्रय मूल्य कति रहेछ ?`,`The shopkeeper made ${g}% profit even after selling it at ${d}% discount. What was its cost price?`,`विक्रय मूल्य = रु. ${rs(mp*(100-d)/100)}; क्रय मूल्य = ${rs(mp*(100-d)/100)} × [[100|${100+g}]] = रु. ${rs(cp)}`)]};
};
const interest=t=>{
 const who=t.pick(people),r=t.pick([5,6,7,8,9,10]),T=t.pick([2,3,4]),[a,b]=t.pick([[12,8],[15,10],[14,6],[9,6],[16,8],[10,6],[12,4]]),S=(a+b)/gcd(a,b)*t.pick([4000,6000,10000,12000,20000]),x=S*a/(a+b),y=S-x;
 return {ne:`${who[0]}ले 100 रुपियाँको एक वर्षको ${r} रुपियाँ ब्याजका दरले आफूसँग भएको रु. ${rs(S)} वाणिज्य बैङ्कमा ${T} वर्षका लागि जम्मा गर्नुभयो ।`,en:`${who[1]} deposited Rs. ${rs(S)} in a commercial bank for ${T} years at the rate of Rs. ${r} interest per annum for Rs. 100.`,parts:[
  P(1,'K','वार्षिक कति प्रतिशत ब्याजदरमा रकम जम्मा गरिएको रहेछ ?','At what percent of interest per annum was the money deposited?',`${r}%`),
  P(2,'A',`सोही ब्याजदरमा ${T} वर्षमा कति ब्याज प्राप्त हुन्छ ?`,`How much interest is received in ${T} years at the same rate?`,`[[PTR|100]] = [[${rs(S)} × ${T} × ${r}|100]] = रु. ${rs(S*T*r/100)}`),
  P(2,'H',`${who[0]}का जेठी छोरी ${a} वर्ष र कान्छी छोरी ${b} वर्षका छन् । रु. ${rs(S)} छोरीहरूको उमेरको अनुपातमा बाँड्दा जेठी छोरीले कान्छीले भन्दा कति रकम बढी पाउँछिन् ?`,`The ages of the elder and the younger daughter are ${a} years and ${b} years. If Rs. ${rs(S)} is divided in the ratio of their ages, how much more does the elder daughter get than the younger one?`,`अनुपात ${a/gcd(a,b)} : ${b/gcd(a,b)}; रु. ${rs(x)} र रु. ${rs(y)}; रु. ${rs(x-y)} बढी`)]};
};
const sci=n=>{const e=String(n).length-1;return `${num(n/10**e)} × 10^{${e}}`;};
const tank=t=>{
 const c=t.int(112,985)*100,u=t.int(41,98)*100+t.pick([0,20,50]),p=t.pick([20,30,40,50,60]),[x,y]=t.pick([[3,4],[2,7],[4,5],[1,8],[5,7],[1,6],[2,3],[6,2]]),q=x*10+y,b=t.int(33,63),bin=b.toString(2);
 return {ne:`गाउँमा पानी वितरणका लागि बनाइएको एउटा पानी ट्याङ्कीको क्षमता ${rs(c)} लिटर छ ।`,en:`The capacity of a water tank to supply water to a village is ${rs(c)} litres.`,parts:[
  P(1,'U','उक्त ट्याङ्कीको क्षमतालाई वैज्ञानिक सङ्केतमा लेख्नुहोस् ।','Write the capacity of the water tank in scientific notation.',sci(c)+' लिटर'),
  P(1,'A',`उक्त गाउँको एक परिवारले एक महिनामा ${rs(u)} लिटर पानी उपभोग गरेछ । यदि एक लिटर पानीको मूल्य ${p} पैसा पर्छ भने कति रुपियाँ तिर्नुपर्छ ?`,`A family of the village consumed ${rs(u)} litres of water in a month. If 1 litre of water costs ${p} paisa, how many rupees have to be paid?`,`${rs(u)} × ${p} ÷ 100 = रु. ${rs(u*p/100)}`),
  P(2,'U',`0.${q}${q}${q}... लाई भिन्नमा रूपान्तरण गर्नुहोस् ।`,`Convert 0.${q}${q}${q}... into a fraction.`,`100x – x = ${q} ⇒ x = ${fr(q,99)}`),
  {...P(1,'H',`यदि रङ्गाएको कोठाले 1 र नरङ्गाएको कोठाले 0 जनाउँछ भने ${b} लाई द्विआधार सङ्ख्या पद्धतिमा जनाउन दिइएका कुन कुन कोठा रङ्गाउनुपर्छ ? रङ्गाएर देखाउनुहोस् ।`,`If a shaded box denotes 1 and an unshaded box denotes 0, which of the given boxes have to be shaded to denote ${b} in the binary number system? Shade and show.`,`${b} = ${bin}_{2}; बायाँबाट ${[...bin].map((d,i)=>d==='1'?i+1:0).filter(Boolean).join(', ')} औँ कोठा`),table:{rows:[Array(6).fill('\u2003\u2003')]}}]};
};
const wells=[[1.4,1.54],[2.8,6.16],[4.2,13.86],[7,38.5]];
const land=t=>{
 const who=t.pick(people),[h,k,s]=t.pick([[40,30,50],[30,40,50],[24,18,30],[24,32,40],[20,15,25],[36,27,45],[20,21,29]]),a=t.pick([20,25,30,35,40]),b=a+k,[d,w]=t.pick(wells),per=a+b+h+s,wire=per+t.pick([-15,-10,-5,5,10,15]),A=(a+b)*h/2;
 return {ne:`चित्रमा देखाइएको समलम्ब चतुर्भुज आकारको जग्गा ${who[0]}को हो । उहाँले जग्गामा सिँचाइ गर्न ${d} m व्यास भएको एउटा वृत्ताकार इनार खनाउनुभयो ।`,en:`The trapezium-shaped land shown in the figure belongs to ${who[1]}, who has a circular well of diameter ${d} m dug to irrigate it.`,fig:{type:'landtrap',top:a+' m',left:h+' m',base:b+' m',well:d+' m'},parts:[
  P(1,'K','इनारको ढकनीको क्षेत्रफल निकाल्ने सूत्र लेख्नुहोस् ।','Write the formula to find the area of the cover of the well.','A = πr^{2}'),
  P(1,'U','इनारको ढकनीको क्षेत्रफल कति हुन्छ, पत्ता लगाउनुहोस् ।','What is the area of the cover of the well? Find it.',`[[22|7]] × ${num(d/2)}^{2} = ${w} m^{2}`),
  P(2,'A','इनार बाहेकको जग्गाको क्षेत्रफल कति हुन्छ ?','What is the area of the land excluding the well?',`½ × ${h}(${a} + ${b}) = ${num(A)} m^{2}; ${num(A)} – ${w} = ${num(A-w)} m^{2}`),
  P(1,'H',`${who[0]} उक्त जग्गामा एक फन्को तारबार लगाउन चाहनुहुन्छ । ${wire} m तारले पुग्छ कि पुग्दैन ? कारणसहित लेख्नुहोस् ।`,`${who[1]} wants to fence the land once. Is ${wire} m of wire enough or not? Write with reason.`,`तेर्सो भुजा = √(${h}^{2} + ${k}^{2}) = ${s} m; परिमिति = ${per} m; ${wire>=per?'पुग्छ':'पुग्दैन'}`)]};
};
const rational=t=>{
 const x=t.pick(['x','a','y','p']),i=t.int(5,12),j=t.int(2,i-1),n=t.int(2,7),[l,m]=t.pick([['x','y'],['a','b'],['p','q']]);
 return {ne:'तलका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Answer the following questions.',parts:[
  t.pick([P(1,'K',`[[${x}^{${i}}|${x}^{${j}}]] लाई ${x} को घाताङ्कका रूपमा व्यक्त गर्नुहोस् ।`,`Express the given expression as a power of ${x}.`,`${x}^{${i} – ${j}} = ${i-j===1?x:`${x}^{${i-j}}`}`),P(1,'K',`${x}^{${i}} × ${x}^{${j}} लाई ${x} को घाताङ्कका रूपमा व्यक्त गर्नुहोस् ।`,`Express the given expression as a power of ${x}.`,`${x}^{${i+j}}`)]),
  t.pick([P(2,'U',`सरल गर्नुहोस् (Simplify) : [[${l}^{2}|${l} – ${m}]] – [[${m}^{2}|${l} – ${m}]]`,'',`[[(${l} + ${m})(${l} – ${m})|${l} – ${m}]] = ${l} + ${m}`),P(2,'U',`सरल गर्नुहोस् (Simplify) : [[${l}^{2}|${l} – ${n}]] – [[${n*n}|${l} – ${n}]]`,'',`[[(${l} + ${n})(${l} – ${n})|${l} – ${n}]] = ${l} + ${n}`),P(2,'U',`सरल गर्नुहोस् (Simplify) : [[${l}|${l} + ${n}]] + [[${n}|${l} + ${n}]]`,'',`[[${l} + ${n}|${l} + ${n}]] = 1`),P(2,'U',`सरल गर्नुहोस् (Simplify) : [[1|${l} – ${m}]] – [[1|${l} + ${m}]]`,'',`[[${l} + ${m} – ${l} + ${m}|(${l} – ${m})(${l} + ${m})]] = [[2${m}|${l}^{2} – ${m}^{2}]]`)])]};
};
const simul=t=>{
 const x=t.int(1,5),y=t.int(1,5),[a,b,c,d]=t.pick([[2,1,1,1],[1,1,1,-1],[1,2,1,1],[2,1,1,-1],[3,1,1,1],[2,-1,1,1],[1,1,1,-2]]);
 return {ne:`दुईओटा समीकरण दिइएका छन् : ${poly([[a,'x'],[b,'y']])} = ${sg(a*x+b*y)} र ${poly([[c,'x'],[d,'y']])} = ${sg(c*x+d*y)}`,en:'Two equations are given.',parts:[
  K(t,[['दिइएका समीकरणहरूको पद्धतिलाई के भनिन्छ ?','What is the system of the given equations called?','युगपत् रेखीय समीकरण (simultaneous linear equations)'],['एक रेखीय समीकरणको लेखाचित्र कस्तो हुन्छ ?','What is the graph of a linear equation?','सिधा रेखा (straight line)']]),
  P(2,'A','लेखाचित्रको प्रयोग गरी माथि दिइएका समीकरण हल गर्नुहोस् ।','Solve the above equations by using a graph.',`दुई सही रेखा (1); काटिएको बिन्दु (${x}, ${y}) ⇒ x = ${x}, y = ${y} (1)`)]};
};
const hcf=t=>{
 const a=t.int(2,6),b=t.pick([1,2,3,4,5,7].filter(v=>v!==a)),neg=t.pick([true,false]),s=neg?-1:1,q=poly([[1,'x^{2}'],[s*(a+b),'x'],[a*b,'']]),f=neg?'–':'+';
 return {ne:'तलका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Answer the following questions.',parts:[
  P(2,'A',`दिइएका अभिव्यञ्जकको महत्तम समापवर्तक (म.स.) पत्ता लगाउनुहोस् : ${q} र x^{2} – ${a*a}`,`Find the highest common factor (HCF) of the given algebraic expressions: ${q} and x^{2} – ${a*a}`,`(x ${f} ${a})(x ${f} ${b}); (x + ${a})(x – ${a}); म.स. = x ${f} ${a}`),
  P(2,'H',`x को मान कति कति हुँदा ${q} को मान शून्य हुन्छ ?`,`At what values of x does the value of ${q} become zero?`,`(x ${f} ${a})(x ${f} ${b}) = 0 ⇒ x = ${neg?'':'–'}${a} वा x = ${neg?'':'–'}${b}`)]};
};
const parallel=t=>{
 const c=t.pick([50,55,60,64,65,70,72,75,80]),k=t.pick([2,4,5].filter(v=>(180-c)%v===0).concat([1]).slice(0,2)),n=t.pick([['A','B','L','M','P','Q','E','F'],['X','Y','A','B','C','D','G','H'],['R','S','K','L','M','N','P','Q']]),[A,B,L,M,PP,Q,E,F]=n,x=(180-c)/k;
 return {ne:`चित्रमा सिधा रेखाखण्डहरू ${L}${M} र ${PP}${Q} लाई ${A}${B} ले क्रमशः ${E} र ${F} मा प्रतिच्छेदन गरेको छ । ∠${PP}${F}${E} = ${k===1?'':k}x र ∠${E}${F}${Q} = ${c}° छ ।`,en:`In the figure, ${A}${B} intersects the straight line segments ${L}${M} and ${PP}${Q} at ${E} and ${F} respectively. ∠${PP}${F}${E} = ${k===1?'':k}x and ∠${E}${F}${Q} = ${c}°.`,fig:{type:'transversal',n,bottom:c+'°',g:`${k===1?'':k}x`},parts:[
  t.pick([P(1,'K','चित्रमा एक जोडा क्रमागत भित्री कोणको नाम लेख्नुहोस् ।','Write a pair of co-interior angles in the figure.',`∠${M}${E}${F} र ∠${E}${F}${Q} (वा ∠${L}${E}${F} र ∠${PP}${F}${E})`),P(1,'K','चित्रमा एक जोडा एकान्तर कोणको नाम लेख्नुहोस् ।','Write a pair of alternate angles in the figure.',`∠${L}${E}${F} र ∠${E}${F}${Q} (वा ∠${M}${E}${F} र ∠${PP}${F}${E})`),P(1,'K','चित्रमा एक जोडा सङ्गत कोणको नाम लेख्नुहोस् ।','Write a pair of corresponding angles in the figure.',`∠${A}${E}${M} र ∠${E}${F}${Q} (वा अन्य सही जोडा)`)]),
  P(2,'U','x को मान पत्ता लगाउनुहोस् ।','Find the value of x.',`${k===1?'':k}x + ${c}° = 180° ⇒ x = ${num(x)}°`),
  P(1,'H',`∠${M}${E}${F} को मान कति हुँदा रेखाखण्डहरू ${L}${M} र ${PP}${Q} समानान्तर हुन्छन् ? कारणसहित लेख्नुहोस् ।`,`At what value of ∠${M}${E}${F} do the line segments ${L}${M} and ${PP}${Q} become parallel? Write with reason.`,`180° – ${c}° = ${180-c}°; क्रमागत भित्री कोणको योग 180° हुनुपर्छ`)]};
};
const pgram=t=>{
 const [a,b]=t.pick([[8,6],[7,5],[6,4.5],[7.5,5],[6.5,5],[8,5.5]]),g=t.pick([60,75,45,120,105]),n=t.pick(['LMNO','ABCD','PQRS','WXYZ']),[A,B,C,D]=n;
 return {ne:'तलका प्रश्नहरूको उत्तर दिनुहोस् ।',en:'Answer the following questions.',parts:[
  P(3,'A',`${A}${B} = ${a} cm, ${B}${C} = ${b} cm र ∠${A}${B}${C} = ${g}° भएको समानान्तर चतुर्भुज ${n} को रचना गर्नुहोस् ।`,`Construct a parallelogram ${n} with ${A}${B} = ${a} cm, ${B}${C} = ${b} cm and ∠${A}${B}${C} = ${g}°.`,`${A}${B} = ${a} cm (1); ${g}° कोण र ${B}${C} = ${b} cm (1); सही समानान्तर चतुर्भुज (1)`),
  P(2,'H',`समानान्तर चतुर्भुज ${n} मा विकर्ण ${A}${C} खिची दुईओटा त्रिभुज बनाउनुहोस् । अब △${A}${B}${C} र △${C}${D}${A} अनुरूप हुन्छन् भनी प्रमाणित गर्नुहोस् ।`,`Draw the diagonal ${A}${C} of the parallelogram ${n} to make two triangles. Prove that △${A}${B}${C} and △${C}${D}${A} are congruent.`,`${A}${B} = ${C}${D}, ${B}${C} = ${D}${A} (सम्मुख भुजा) (1); ${A}${C} साझा भुजा; भु.भु.भु. तथ्यले △${A}${B}${C} ≅ △${C}${D}${A} (1)`)]};
};
const rotate=t=>{
 const [n,B,C,A]=(()=>{const k=t.int(2,4),x=t.int(1,3),y=t.int(1,2);return t.pick([['ABC',[x,y],[x+k-1,y],[x,y+k]],['ABC',[x,y],[x+k-1,y+k-1],[x,y+k]],['PQR',[x,y],[x,y+k-1],[x+k-1,y]],['PQR',[-x-k+1,y],[-x,y],[-x,y+k]]]);})();
 const b=C[1]===B[1]?90:C[0]===B[0]?0:45,z=v=>String(v).padStart(3,'0'),pos=t.pick([true,false]),f=([x,y])=>pos?pt(-y,x):pt(y,-x);
 return {ne:'दिइएको चित्रका आधारमा तलका प्रश्नको उत्तर लेख्नुहोस् ।',en:'Answer the following questions on the basis of the given figure.',fig:{type:'coord',pts:[[...A,n[0]],[...B,n[1]],[...C,n[2]]],join:true},parts:[
  K(t,[['नियमित टेसेलेसन कुन प्रकारको त्रिभुजबाट बनाउन सकिन्छ ?','Which type of triangle is used to make a regular tessellation?','समबाहु त्रिभुज (equilateral triangle)'],['एकै प्रकारका नियमित बहुभुजबाट बनेको टेसेलेसनलाई के भनिन्छ ?','What is a tessellation made of one kind of regular polygon called?','नियमित टेसेलेसन (regular tessellation)'],['नियमित टेसेलेसन बनाउन सकिने एउटा चतुर्भुजको नाम लेख्नुहोस् ।','Write the name of a quadrilateral that makes a regular tessellation.','वर्ग (square)']]),
  P(2,'U',`दिइएको △${n} मा बिन्दु ${n[1]} बाट बिन्दु ${n[2]} को दिशास्थिति ${z(b)}° छ भने बिन्दु ${n[2]} बाट ${n[1]} को दिशास्थिति पत्ता लगाउनुहोस् ।`,`In the given △${n}, the bearing of ${n[2]} from ${n[1]} is ${z(b)}°. Find the bearing of ${n[1]} from ${n[2]}.`,`${z(b)}° + 180° = ${b+180}°`),
  P(3,'A',`△${n} लाई उद्गम बिन्दु (0, 0) बाट 90° ${pos?'धनात्मक (घडीको विपरीत)':'ऋणात्मक (घडीको सुई घुम्ने)'} दिशामा परिक्रमण गरी ${[...n].map(c=>c+'′').join(', ')} को निर्देशाङ्क लेख्नुहोस् ।`,`Rotate △${n} through ${pos?'positive (anticlockwise)':'negative (clockwise)'} 90° about the origin (0, 0) and write the coordinates of ${[...n].map(c=>c+'′').join(', ')}.`,`${[A,B,C].map((p,i)=>`${n[i]}${pt(...p)} → ${n[i]}′${f(p)}`).join('; ')} (प्रत्येक 1)`)]};
};
const pie=t=>{
 const who=t.pick(people),u=t.pick([50,100,150,200,250]),d=t.pick([[100,76,112,72],[90,60,120,90],[80,70,120,90],[60,75,105,120],[110,90,100,60],[45,90,135,90],[72,108,90,90],[50,100,130,80]]),v=t.shuffle(d),[h,ne,en]=t.pick([[['बैशाख (Baishakh)','जेठ (Jestha)','असार (Asar)','साउन (Shrawan)'],'परिवारको चार महिनाको खर्च','The expenditure of four months of the family of'],[['फागुन (Falgun)','चैत (Chaitra)','बैशाख (Baishakh)','जेठ (Jestha)'],'पसलको चार महिनाको आम्दानी','The income of four months of the shop of'],[['कात्तिक (Kartik)','मङ्सिर (Mangsir)','पुस (Poush)','माघ (Magh)'],'परिवारको चार महिनाको बचत','The saving of four months of the family of']]);
 return {ne:`${who[0]}को ${ne} तलको तालिकामा दिइएको छ ।`,en:`${en} ${who[1]} is given in the table below.`,table:{rows:[h,v.map(x=>'Rs. '+rs(x*u))]},parts:[
  P(1,'A','चार महिनाको मासिक औसत रकम कति रहेछ ?','What is the monthly average amount of the four months?',`${rs(360*u)} ÷ 4 = रु. ${rs(90*u)}`),
  P(2,'A','दिइएको तथ्याङ्कलाई वृत्तचित्रमा प्रस्तुत गर्नुहोस् ।','Present the given data in a pie chart.',`कोणहरू : ${v.map(x=>x+'°').join(', ')} (1); सही वृत्तचित्र (1)`)]};
};
export default basicMath(8,[[1,3,venn],[3,4,cooker],[3,5,interest],[3,5,tank],[4,5,land],[5,3,rational],[5,3,simul],[5,4,hcf],[6,4,parallel],[6,5,pgram],[6,6,rotate],[1,3,pie]]);
