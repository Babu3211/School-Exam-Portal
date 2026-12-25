/** Class 9 Science and Technology — question order, groups, areas and levels follow the
 * CDC 2078 specification grid and Class 9 model question (40 questions, 75 marks).
 * All questions are original SMSS questions. In every MCQ the first option is the answer;
 * the engine shuffles the printed order. */
import {num} from './cdc-model-engine.mjs';
const M=(ne,en,...o)=>({ne,en,o});
const Q=(ne,en,a,x={})=>({ne,en,a,...x});
const P=(ne,en,a,m=1)=>({m,ne,en,a});
const S=(u,l,t,m,...v)=>({u,l,t,m,v});
const mcq=(u,l,...v)=>S(u,l,'mcq',1,...v),vs=(u,l,...v)=>S(u,l,'vs',1,...v),sh=(u,l,...v)=>S(u,l,'short',2,...v),lo=(u,l,...v)=>S(u,l,'long',4,...v);

const graphMcq=t=>{
 const kind=t.pick(['back','rest','up']),a=t.pick([50,100]),d=t.pick([20,40,60,80]);
 const pts=kind==='back'?[[0,0],[a,d],[2*a,d],[3*a,0]]:kind==='rest'?[[0,0],[a,d],[2*a,d/2],[3*a,d/2]]:[[0,0],[a,d/2],[2*a,d/2],[3*a,d]];
 const v=(pts[3][1]-pts[2][1])/a,f=x=>num(x)+' m/s';
 const others=v===0?[d/a,-d/a,a/d]:[-v,a/d*(v>0?1:-1)*(Math.abs(v)===1?2:1),-a/d*(v>0?1:-1)*(Math.abs(v)===1?2:1)];
 const set=[...new Set([v,...others,0,2*d/a,-2*d/a].map(f))].slice(0,4);
 return {ne:`चित्रमा देखाइएको स्थानान्तरण–समय ग्राफ अध्ययन गर्दा अन्तिम ${a} s मा वस्तुको गति कति हुन्छ ?`,en:`Study the given displacement-time graph. What is the velocity of the object in the last ${a} s?`,o:set,
  fig:{type:'dtgraph',pts,xs:[0,a,2*a,3*a],ys:[0,d/2,d]}};
};
const pullyMcq=M('चारओटा घिर्नी भएको पूर्ण (घर्षणरहित) घिर्नी प्रणालीले 800 N को लोड उठाउन कति इफोर्ट चाहिन्छ ?','How much effort is needed to lift a load of 800 N by an ideal (frictionless) pulley system having four pulleys?','200 N','400 N','800 N','3200 N');
const sci=t=>{
 const d=t.int(12,98)/10,z=t.pick([5,6,7]),small=(d/10**z).toFixed(z+1),cm=t.pick([5,20,25,40,50]),dd=String(d);
 return {parts:[P(`${small} लाई वैज्ञानिक सङ्केतनमा लेख्नुहोस् ।`,`Write ${small} in scientific notation.`,`${dd} × 10^{–${z}}`),
  P(`${cm} cm लाई किलोमिटरमा परिवर्तन गर्नुहोस् ।`,`Convert ${cm} cm into kilometre.`,`${cm} ÷ 1,00,000 = ${num(cm/1e5,7)} km`)]};
};
const sci2=t=>{
 const d=t.int(11,99),z=t.pick([6,7,8]),big=String(d)+'0'.repeat(z-1),g=t.pick([2,3,5,8]);
 return {parts:[P(`${big} m लाई वैज्ञानिक सङ्केतनमा लेख्नुहोस् ।`,`Write ${big} m in scientific notation.`,`${d/10} × 10^{${z}} m`),
  P(`${g} mg लाई किलोग्राममा परिवर्तन गर्नुहोस् ।`,`Convert ${g} mg into kilogram.`,`${g} × 10^{–6} kg`)]};
};
const comp=t=>{
 const list=[['Mg','OH^{–}','Mg(OH)_{2}','24 + 2 × (16 + 1)',58],['K','CO_{3}^{– –}','K_{2}CO_{3}','2 × 39 + 12 + 3 × 16',138],['Ca','CO_{3}^{– –}','CaCO_{3}','40 + 12 + 3 × 16',100],['Na','SO_{4}^{– –}','Na_{2}SO_{4}','2 × 23 + 32 + 4 × 16',142],['Al','OH^{–}','Al(OH)_{3}','27 + 3 × (16 + 1)',78],['Ca','NO_{3}^{–}','Ca(NO_{3})_{2}','40 + 2 × (14 + 3 × 16)',164],['Mg','SO_{4}^{– –}','MgSO_{4}','24 + 32 + 4 × 16',120],['Na','HCO_{3}^{–}','NaHCO_{3}','23 + 1 + 12 + 3 × 16',84]];
 const [x,y]=t.shuffle(list).slice(0,2);
 return {ne:'तालिकामा दिइएको तत्त्व र त्यसकै लहरको रेडिकलबाट बन्ने कुनै एक यौगिकको आणविक सूत्र लेख्नुहोस् । उक्त यौगिकको आणविक भार गणना गर्नुहोस् ।',en:'Write the molecular formula of any one compound formed by an element and the radical in the same row of the table. Calculate the molecular weight of that compound.',
  table:{head:['तत्त्व (Element)','रेडिकल (Radical)'],rows:[[x[0],x[1]],[y[0],y[1]]]},a:`${x[2]} : ${x[3]} = ${x[4]} amu; वा ${y[2]} : ${y[3]} = ${y[4]} amu (सूत्र १, गणना १)`};
};
const circuitLong=series=>t=>{
 const pair=series?[t.pick([2,3,5]),t.pick([4,6,8,10])]:t.pick([[3,6],[4,12],[6,12],[4,4],[2,2],[10,15]]),[r1,r2]=pair,I=t.pick([.5,1,2]),V=series?(r1+r2)*I:r1*r2/(r1+r2)*t.pick([1,2,3]);
 const which=r2,ans=series?`R = ${r1} + ${r2} = ${r1+r2} Ω; I = ${num(V)} ÷ ${r1+r2} = ${I} A; ${which} Ω मा V = IR = ${I} × ${which} = ${num(I*which)} V`:`[[1|R]] = [[1|${r1}]] + [[1|${r2}]] ⇒ R = ${num(r1*r2/(r1+r2))} Ω; I = V ÷ R = ${num(V)} ÷ ${num(r1*r2/(r1+r2))} = ${num(V/r1+V/r2)} A`;
 return {fig:{type:series?'series':'parallel',r1:r1+' Ω',r2:r2+' Ω',v:num(V)+' V'},parts:[
  series?P('समान अवरोध भएका दुईओटा बल्बलाई एउटै ब्याट्रीसँग कुन प्रकारले जडान गर्दा सबैभन्दा चम्किलो प्रकाश पाइन्छ ? उक्त जडानको परिपथ चित्र कोर्नुहोस् ।','How should two bulbs of equal resistance be connected with one battery to get the brightest light? Draw the circuit diagram of that connection.','समानान्तर जडान (१); दुवै बल्ब ब्याट्रीसँग छुट्टाछुट्टै शाखामा भएको सही परिपथ चित्र (१)',2)
   :P('घरको विद्युतीकरणमा बत्तीहरू किन समानान्तर रूपमा जडान गरिन्छ ? दुई कारण लेख्नुहोस् ।','Why are lights connected in parallel in house wiring? Write two reasons.','एउटा बिग्रँदा वा बन्द गर्दा अरू चलिरहन्छन् (१); सबैले बराबर भोल्टेज पाई पूरा चम्किन्छन् (१)',2),
  series?P(`चित्रमा देखाइएको विद्युत् परिपथमा ${which} Ω अवरोधकका दुई छेउबिचको पोटेन्सियल फरक हिसाब गर्नुहोस् ।`,`Find the potential difference across the ${which} Ω resistor in the given circuit.`,ans,2)
   :P('चित्रमा देखाइएको परिपथको समतुल्य अवरोध र जम्मा विद्युत् धारा हिसाब गर्नुहोस् ।','Calculate the equivalent resistance and the total current of the given circuit.',ans,2)]};
};
const energyBill=t=>{
 const n=t.pick([4,5,6]),w=t.pick([10,15,20]),h=t.pick([4,5,6]),p=t.pick([1000,1500]),k=t.pick([1,2]),r=t.pick([8,10,12]),u=(n*w*h+p*k)/1000*30;
 return {parts:[P('विद्युत् सामर्थ्य र विद्युत् धाराको सम्बन्ध देखाउने सूत्र लेख्नुहोस् ।','Write the formula relating electric power and electric current.','P = V × I'),
  P(`एउटा घरमा ${w} W का ${n} ओटा बत्ती दैनिक ${h} घण्टा र ${p} W को एउटा हिटर दैनिक ${k} घण्टा चलाइन्छ । 30 दिनमा कति युनिट (kWh) विद्युत् खपत हुन्छ ?`,`A house uses ${n} lamps of ${w} W for ${h} hours and a heater of ${p} W for ${k} hour(s) daily. How many units (kWh) of electricity are consumed in 30 days?`,`(${n} × ${w} × ${h} + ${p} × ${k}) ÷ 1000 × 30 = ${num(u)} युनिट`,2),
  P(`प्रतियुनिट रु. ${r} का दरले जम्मा कति रकम तिर्नुपर्छ ?`,`How much should be paid at the rate of Rs. ${r} per unit?`,`${num(u)} × ${r} = रु. ${num(u*r)}`)]};
};
const atoms={Na:['सोडियम','sodium',[2,8,1],'सोडियम क्लोराइड (NaCl)','1'],Mg:['म्याग्नेसियम','magnesium',[2,8,2],'म्याग्नेसियम क्लोराइड (MgCl_{2})','2'],K:['पोटासियम','potassium',[2,8,8,1],'पोटासियम क्लोराइड (KCl)','1'],Li:['लिथियम','lithium',[2,1],'लिथियम क्लोराइड (LiCl)','1']};
const metalAtom=t=>{const [,,s,c,v]=atoms[t.pick(Object.keys(atoms))];
 return {ne:'दिइएको चित्रको अध्ययन गरी सोधिएका प्रश्नको उत्तर दिनुहोस् ।',en:'Study the given figure and answer the questions.',fig:{type:'atom',sym:'+'+s.reduce((a,b)=>a+b),shells:s},parts:[
  P('चित्रमा धातुको परमाणु संरचना देखाइएको छ, कसरी ?','The figure shows the atomic structure of a metal. How?',`बाहिरी कक्षमा ${v} ओटा मात्र (१–३ ओटा) इलेक्ट्रोन छ र त्यो सजिलै दिन सक्छ`),
  P(`उक्त परमाणुको संयुज्यता ${v} हुन्छ, किन ?`,`The valency of that atom is ${v}. Why?`,`अक्टेट/डुप्लेट पूरा गर्न ${v} ओटा इलेक्ट्रोन दिन्छ`),
  P('उक्त परमाणुले रासायनिक प्रतिक्रिया गर्दा इलेक्ट्रोन लिन्छ वा दिन्छ ? बन्ने आयनको चार्ज लेख्नुहोस् ।','Does the atom gain or lose electrons in a chemical reaction? Write the charge of the ion formed.',`इलेक्ट्रोन दिन्छ; +${v} चार्ज`),
  P('उक्त परमाणुले क्लोरिनसँग प्रतिक्रिया गर्दा बन्ने यौगिकको नाम लेख्नुहोस् ।','Write the name of the compound formed when it reacts with chlorine.',c)]};};
const nonmetalAtom=t=>{const x=t.pick([['+17',[2,8,7],'सोडियम क्लोराइड (NaCl)','1','क्लोरिन (Chlorine)'],['+9',[2,7],'सोडियम फ्लोराइड (NaF)','1','फ्लोरिन (Fluorine)'],['+8',[2,6],'सोडियम अक्साइड (Na_{2}O)','2','अक्सिजन (Oxygen)']]);
 return {ne:'दिइएको चित्रको अध्ययन गरी सोधिएका प्रश्नको उत्तर दिनुहोस् ।',en:'Study the given figure and answer the questions.',fig:{type:'atom',sym:x[0],shells:x[1]},parts:[
  P('चित्रमा देखाइएको परमाणु कुन तत्त्वको हो ?','Which element does the given atom belong to?',x[4]),
  P('उक्त तत्त्व अधातु हो, कसरी थाहा हुन्छ ?','How do you know that the element is a non-metal?',`बाहिरी कक्षमा ${x[1].at(-1)} ओटा इलेक्ट्रोन भएकाले इलेक्ट्रोन लिने प्रवृत्ति हुन्छ`),
  P(`उक्त परमाणुको संयुज्यता ${x[3]} हुन्छ, किन ?`,`The valency of the atom is ${x[3]}. Why?`,`अक्टेट पूरा गर्न ${x[3]} ओटा इलेक्ट्रोन चाहिन्छ`),
  P('उक्त परमाणुले सोडियमसँग प्रतिक्रिया गर्दा बन्ने यौगिकको नाम लेख्नुहोस् ।','Write the name of the compound formed when it reacts with sodium.',x[2])]};};
const bondLong=Q('सोडियम क्लोराइड र पानीका अणु बन्ने तरिका तुलना गरी तलका प्रश्नको उत्तर दिनुहोस् ।','Compare the formation of sodium chloride and water, and answer the questions.',null,{parts:[
 P('सोडियम क्लोराइडमा कुन प्रकारको रासायनिक बन्ड हुन्छ ?','Which type of chemical bond is present in sodium chloride?','आयनिक (इलेक्ट्रोभ्यालेन्ट) बन्ड'),
 P('पानीको अणुमा कुन प्रकारको बन्ड हुन्छ ? कारण दिनुहोस् ।','Which type of bond is present in a water molecule? Give reason.','कोभ्यालेन्ट बन्ड; H र O ले इलेक्ट्रोन साझेदारी गर्छन्'),
 P('सोडियमले इलेक्ट्रोन दिएपछि किन स्थायी हुन्छ ?','Why does sodium become stable after losing an electron?','बाहिरी कक्षमा ८ इलेक्ट्रोन (अक्टेट) पूरा हुन्छ'),
 P('यी दुईमध्ये कुनको उम्लने तापक्रम बढी हुन्छ, किन ?','Which of these two has a higher boiling point? Why?','सोडियम क्लोराइडको; आयनबिचको आकर्षण बलियो हुन्छ')]});
const isoLong=Q('कार्बन–12 र कार्बन–14 कार्बनका दुई आइसोटोप हुन् । तलका प्रश्नको उत्तर दिनुहोस् ।','Carbon-12 and carbon-14 are two isotopes of carbon. Answer the following questions.',null,{parts:[
 P('आइसोटोप भन्नाले के बुझिन्छ ?','What is meant by isotopes?','प्रोटोन सङ्ख्या बराबर तर न्युट्रोन सङ्ख्या फरक भएका एउटै तत्त्वका परमाणु'),
 P('कार्बन–14 मा कतिओटा न्युट्रोन हुन्छन् ?','How many neutrons are there in carbon-14?','14 – 6 = 8'),
 P('दुवैको रासायनिक गुण समान हुन्छ, किन ?','The chemical properties of both are the same. Why?','इलेक्ट्रोन सङ्ख्या र विन्यास उस्तै (2, 4) भएकाले'),
 P('कार्बन–14 को एउटा उपयोग लेख्नुहोस् ।','Write one use of carbon-14.','जीवावशेषको उमेर पत्ता लगाउन (कार्बन डेटिङ)')]});
const web=(names,first,out,increase)=>Q('चित्र A र B मा पारिस्थितिक प्रणालीमा हुने शक्ति प्रसारण देखाइएको छ ।','Energy transfer in an ecosystem is shown in the figures A and B.',null,{fig:[{type:'chain',n:first,cap:'A'},{type:'web',n:names.map(x=>x.split('|')[0]),cap:'B'}],parts:[
 P('शक्ति प्रसारणका आधारमा चित्र A र B बिच एउटा भिन्नता लेख्नुहोस् ।','Write one difference between figure A and B in terms of energy transfer.','A (खाद्यशृङ्खला) मा शक्ति एउटै सिधा बाटोबाट सर्छ; B (खाद्यजाल) मा धेरै बाटाबाट सर्छ'),
 P(`चित्र B मा ${out[0]}को सङ्ख्या अत्यन्तै घट्यो भने उक्त पारिस्थितिक प्रणालीमा के असर देखिन्छ ?`,`What will happen in the ecosystem if the number of ${out[1]} decreases sharply in figure B?`,increase),
 P(`चित्र B मा रहेको ${names[4].split('|')[1]}को पोषण तह (trophic level) व्याख्या गर्नुहोस् ।`,`Explain the trophic level of the ${names[4].split('|')[0].toLowerCase()} in figure B.`,`शाकाहारी जीव (${names[1].split('|')[1]}, ${names[2].split('|')[1]}) खाने भएकाले द्वितीय उपभोक्ता (१) हो र तेस्रो पोषण तहमा पर्छ (१)`,2)]});

export default {
 key:'g9-science',grade:9,subject:'science',lang:'both',titleNe:'विज्ञान तथा प्रविधि',titleEn:'Science and Technology',fullMarks:75,timeNe:'३ घण्टा',timeEn:'3 hours',showPartMarks:false,
 source:'CDC: कक्षा ९ विज्ञान तथा प्रविधि विशिष्टीकरण तालिका र नमुना प्रश्नपत्र',gridYear:'२०७८',
 unitNames:{1:'वैज्ञानिक अध्ययन',2:'सजीवहरूको वर्गीकरण',3:'जीवन चक्र',4:'क्रम विकास',5:'शारीरिक संरचना र जीवन प्रक्रिया',6:'प्रकृति र वातावरण',7:'बल र चाल',8:'यन्त्र',9:'ऊर्जा',10:'तरङ्ग',11:'विद्युत्',12:'ब्रह्माण्ड',13:'सूचना तथा सञ्चार प्रविधि',14:'परमाणु संरचना र रासायनिक बन्ड',15:'रासायनिक प्रतिक्रिया',16:'ग्याँसहरू',17:'धातु र अधातु',18:'कार्बन र यसका यौगिकहरू',19:'दैनिक जीवनमा प्रयोग हुने रसायनहरू'},
 grid:{count:40,levels:{K:12,U:22,A:22,H:19},levelTolerance:0,
  units:{1:3,2:3,3:2,4:3,5:8,6:3,7:5,8:2,9:4,10:7,11:6,12:2,13:7,14:6,15:3,16:3,17:2,18:3,19:3},unitTolerance:2,
  unitGroups:[{units:[1,13],marks:10},{units:[2,3,4,5,6],marks:19},{units:[7,8,9,10,11,12],marks:26},{units:[14,15,16,17,18,19],marks:20}],
  types:{mcq:[2,4,2,2],vs:[2,4,2,1],short:[2,3,5,4],long:[1,2,2,2]}},
 sections:[
 {ne:'समूह (क)',en:'Group A',headNe:'बहुवैकल्पिक प्रश्नहरू',headEn:'Multiple Choice Questions - MCQs',timeNe:'समय : २५ मिनेट',timeEn:'Time: 25 Minutes',instrNe:'तलका प्रश्नको सही उत्तरमा गोलो चिह्न (O) लगाउनुहोस् :',instrEn:'Circle the correct answer to the following questions.',calc:'10 × 1 = 10',marks:10,numbering:'restart',slots:[
  mcq(2,'U',
   M('कोषभित्ता काइटिनले बनेको र मृत जैविक पदार्थबाट खाना लिने युक्यारियोटिक जीव कुन जगत्मा पर्छ ?','To which kingdom does a eukaryotic organism with a chitinous cell wall that feeds on dead organic matter belong?','फन्जाइ (Fungi)','प्लान्टी (Plantae)','मोनेरा (Monera)','प्रोटिस्टा (Protista)'),
   M('तालको पानीमा भेटिएको एककोषीय जीवको कोषमा स्पष्ट न्युक्लियस छ । यो जीव कुन जगत्मा पर्छ ?','A unicellular organism found in pond water has a definite nucleus. To which kingdom does it belong?','प्रोटिस्टा (Protista)','मोनेरा (Monera)','फन्जाइ (Fungi)','एनिमलिया (Animalia)'),
   M('ब्लुग्रिन अल्गीलाई मोनेरा जगत्मा राख्नुको मुख्य कारण कुन हो ?','What is the main reason for keeping blue-green algae in kingdom Monera?','स्पष्ट न्युक्लियस नहुनु (absence of a definite nucleus)','हरियो रङ हुनु (being green)','पानीमा बस्नु (living in water)','आफ्नो खाना आफैँ बनाउनु (making its own food)'),
   M('युग्लिनालाई वनस्पति र जन्तु दुवैसँग मिल्दो मानिनुको कारण कुन हो ?','Why is Euglena considered similar to both plants and animals?','क्लोरोप्लास्ट हुन्छ र चल्न पनि सक्छ (it has chloroplasts and can also move)','यसमा न्युक्लियस हुँदैन (it has no nucleus)','यो बहुकोषीय हुन्छ (it is multicellular)','यसको कोषभित्ता काइटिनको हुन्छ (its cell wall is made of chitin)')),
  mcq(4,'A',
   M('एउटा चट्टानका तल्लो तहमा सामान्य र माथिल्लो तहमा जटिल जीवका जीवावशेष भेटिए । यसले के देखाउँछ ?','Fossils of simple organisms were found in the lower layers and complex ones in the upper layers of a rock. What does this show?','जीवहरू सामान्यबाट जटिल हुँदै विकास भए (organisms evolved from simple to complex)','सबै जीव एकै समयमा उत्पत्ति भए (all organisms originated at the same time)','जटिल जीव पहिले उत्पत्ति भए (complex organisms originated first)','जीवहरूमा कहिल्यै परिवर्तन हुँदैन (organisms never change)',),
   M('चमेराको पखेटा र मानिसको हातको हाडको बनोट मिल्छ तर काम फरक हुन्छ । यसले क्रम विकासको कुन प्रमाण दिन्छ ?','The bone structure of a bat\'s wing and a human arm is similar but their functions differ. Which evidence of evolution is this?','सधर्मी अङ्ग (homologous organs)','कार्यसदृश अङ्ग (analogous organs)','जीवावशेष (fossils)','अवशेषी अङ्ग (vestigial organs)'),
   M('कीटनाशक बारम्बार छर्दा पनि केही किरा बाँचेर तिनकै सङ्ख्या बढ्यो । यो घटना कुन सिद्धान्तले बुझाउँछ ?','Some insects survive repeated spraying of pesticide and their number increases. Which theory explains this?','प्राकृतिक छनोट (natural selection)','अङ्गको प्रयोग र अप्रयोग (use and disuse of organs)','स्वतः उत्पत्ति (spontaneous generation)','प्राप्त गुणको वंशाणुक्रम (inheritance of acquired characters)'),
   M('आर्कियोप्टेरिक्सको जीवावशेषमा दाँत र प्वाँख दुवै देखिन्छन् । यसबाट कुन निष्कर्ष निस्कन्छ ?','The fossil of Archaeopteryx shows both teeth and feathers. What can be concluded?','चराको विकास सरीसृपबाट भएको हो (birds evolved from reptiles)','चराको विकास स्तनधारीबाट भएको हो (birds evolved from mammals)','सरीसृपको विकास चराबाट भएको हो (reptiles evolved from birds)','चरा र सरीसृपबिच सम्बन्ध छैन (birds and reptiles are not related)')),
  mcq(5,'U',
   M('यदि बिरुवाको डाँठबाट फ्लोयम तन्तु हटाइयो भने के हुन्छ ?','What will happen if the phloem tissue is removed from the stem of a plant?','पातमा बनेको खाना जरासम्म पुग्दैन (food made in leaves does not reach the roots)','जराको पानी पातसम्म पुग्दैन (water from roots does not reach the leaves)','पातले सूर्यको प्रकाश पाउँदैन (leaves do not get sunlight)','बिरुवा झन् छिटो बढ्छ (the plant grows faster)'),
   M('मुटुको मांसपेशी जीवनभर नथाकी चलिरहन्छ । यो कुन तन्तु हो ?','The muscle of the heart works throughout life without fatigue. Which tissue is it?','कार्डियाक मांसल तन्तु (cardiac muscular tissue)','कङ्काल मांसल तन्तु (skeletal muscular tissue)','चिल्लो मांसल तन्तु (smooth muscular tissue)','संयोजक तन्तु (connective tissue)'),
   M('इन्सुलिन हर्मोन पर्याप्त नबनेमा शरीरमा के हुन्छ ?','What happens in the body when enough insulin is not produced?','रगतमा चिनीको मात्रा बढ्छ (blood sugar level rises)','रगतमा चिनीको मात्रा घट्छ (blood sugar level falls)','मुटुको धड्कन रोकिन्छ (heartbeat stops)','हाड छिटो बढ्छ (bones grow fast)'),
   M('मानिसले सन्तुलन कायम राख्न नसकी लड्खडाएर हिँड्छ भने मस्तिष्कको कुन भागमा असर परेको हुन सक्छ ?','If a person cannot keep balance and staggers while walking, which part of the brain may be affected?','सेरेबेलम (cerebellum)','सेरेब्रम (cerebrum)','मेडुला अब्लङ्गाटा (medulla oblongata)','हाइपोथालामस (hypothalamus)')),
  mcq(11,'K',
   M('विद्युत् अवरोधको SI एकाइ कुन हो ?','What is the SI unit of electrical resistance?','ओम (ohm)','एम्पियर (ampere)','भोल्ट (volt)','वाट (watt)'),
   M('बिजुलीको हिटरको क्वाइल बनाउन प्रायः कुन पदार्थ प्रयोग गरिन्छ ?','Which substance is mostly used to make the coil of an electric heater?','नाइक्रोम (nichrome)','तामा (copper)','चाँदी (silver)','आल्मुनियम (aluminium)'),
   M('परिपथमा बग्ने विद्युत् धारा नाप्न कुन उपकरण प्रयोग गरिन्छ ?','Which device is used to measure the current flowing in a circuit?','एमिटर (ammeter)','भोल्टमिटर (voltmeter)','थर्मोमिटर (thermometer)','ब्यारोमिटर (barometer)'),
   M('नेपालमा गार्हस्थ्य विद्युत् लाइनको भोल्टेज कति हुन्छ ?','What is the voltage of the domestic electric supply in Nepal?','220 V','110 V','12 V','440 V')),
  mcq(8,'U',
   M('एकल चल घिर्नीका बारेमा कुन भनाइ सही छ ?','Which statement is correct about a single movable pulley?','गति अनुपात 2 हुन्छ । (Its velocity ratio is 2.)','गति अनुपात 1 हुन्छ । (Its velocity ratio is 1.)','यसले बलको दिशा मात्र बदल्छ । (It only changes the direction of force.)','इफोर्ट सधैँ लोडभन्दा बढी चाहिन्छ । (Effort is always greater than the load.)'),
   M('व्यावहारिक यन्त्रको कार्यक्षमता 100% भन्दा कम हुन्छ, किन ?','Why is the efficiency of a practical machine less than 100%?','घर्षणमा केही ऊर्जा खेर जान्छ (some energy is lost due to friction)','गति अनुपात शून्य हुन्छ (velocity ratio is zero)','लोड नै हुँदैन (there is no load)','इफोर्टले काम गर्दैन (effort does no work)'),
   M('एउटै उचाइमा सामान चढाउन लामो छड्के सतह प्रयोग गर्दा के हुन्छ ?','What happens when a longer inclined plane is used to raise a load to the same height?','कम इफोर्ट लाग्छ (less effort is required)','बढी इफोर्ट लाग्छ (more effort is required)','गति अनुपात घट्छ (velocity ratio decreases)','लोडको तौल घट्छ (weight of the load decreases)'),
   M('एकल अचल घिर्नीको प्रयोग कुवाबाट पानी तान्न गरिनुको मुख्य फाइदा कुन हो ?','What is the main advantage of using a single fixed pulley to draw water from a well?','बलको दिशा बदलिन्छ (direction of force is changed)','इफोर्ट आधा हुन्छ (effort becomes half)','लोड हलुका हुन्छ (load becomes lighter)','यान्त्रिक फाइदा 2 हुन्छ (mechanical advantage becomes 2)')),
  mcq(7,'A',graphMcq,graphMcq,
   M('स्थिर अवस्थाबाट गुडेको मोटरसाइकलको प्रवेग 2 m/s^{2} छ । 10 s पछि यसको गति कति हुन्छ ?','A motorcycle starts from rest with an acceleration of 2 m/s^{2}. What is its velocity after 10 s?','20 m/s','5 m/s','12 m/s','200 m/s'),
   M('5 kg पिण्ड भएको वस्तुमा 20 N बल लगाउँदा कति प्रवेग उत्पन्न हुन्छ ?','What acceleration is produced when a force of 20 N acts on a body of mass 5 kg?','4 m/s^{2}','100 m/s^{2}','0.25 m/s^{2}','15 m/s^{2}')),
  mcq(13,'K',
   M('सञ्चार भूउपग्रहलाई सामान्यतया कुन कक्षमा राखिन्छ ?','In which orbit are communication satellites generally placed?','भूस्थायी कक्ष (geostationary orbit)','निम्न पृथ्वी कक्ष (low earth orbit)','ध्रुवीय कक्ष (polar orbit)','सूर्यको कक्ष (solar orbit)'),
   M('नेपालको पहिलो भूउपग्रहको नाम के हो ?','What is the name of the first satellite of Nepal?','नेपालीस्याट–१ (NepaliSat-1)','स्पुतनिक–१ (Sputnik-1)','एप्पल (Apple)','एक्सप्लोरर–१ (Explorer-1)'),
   M('इन्टरनेटमा वेब पेज हेर्न प्रयोग हुने सफ्टवेयरलाई के भनिन्छ ?','What is the software used to view web pages on the internet called?','वेब ब्राउजर (web browser)','वर्ड प्रोसेसर (word processor)','स्प्रेडसिट (spreadsheet)','डाटाबेस (database)'),
   M('GPS को पूरा रूप कुन हो ?','What is the full form of GPS?','Global Positioning System','Global Printing System','General Position Service','Geographic Phone System')),
  mcq(14,'H',
   M('अणुमा हुने बन्डको प्रकृतिका आधारमा तलकामध्ये कुनको उम्लने तापक्रम सबैभन्दा बढी हुन्छ ?','On the basis of the nature of bond, which of the following has the highest boiling point?','NaCl','H_{2}O','CO_{2}','CH_{4}'),
   M('X को इलेक्ट्रोन विन्यास 2, 8, 2 र Y को 2, 7 छ । यिनीहरूबाट बन्ने यौगिकको सूत्र कुन हो ?','The electronic configuration of X is 2, 8, 2 and that of Y is 2, 7. What is the formula of the compound formed by them?','XY_{2}','X_{2}Y','XY','X_{2}Y_{7}'),
   M('पग्लिएको अवस्थामा विद्युत् सञ्चालन गर्न सक्ने यौगिक कुन हो ?','Which compound conducts electricity in its molten state?','MgCl_{2}','CCl_{4}','NH_{3}','CO_{2}'),
   M('तलका मध्ये कुन जोडीले इलेक्ट्रोन साझेदारी गरी बन्ड बनाउँछ ?','Which of the following pairs forms a bond by sharing electrons?','C र H (C and H)','Na र Cl (Na and Cl)','Mg र O (Mg and O)','K र F (K and F)')),
  mcq(17,'U',
   M('सानो काम गर्दा पनि थकाइ लाग्ने र अनुहार पहेँलो देखिने व्यक्तिमा कुन धातुको कमी भएको हुन सक्छ ?','A person who gets tired easily and looks pale may have a deficiency of which metal?','फलाम (Iron)','सिसा (Lead)','पारो (Mercury)','आल्मुनियम (Aluminium)'),
   M('पुराना थर्मोमिटर फुट्दा सावधानी अपनाउनुपर्छ, किन ?','Why should we be careful when an old thermometer breaks?','यसमा भएको पारो विषाक्त हुन्छ (mercury in it is toxic)','यसमा भएको अल्कोहल मिठो हुन्छ (alcohol in it is sweet)','यसबाट विद्युत् निस्कन्छ (it gives out electricity)','यसमा भएको फलाम तातो हुन्छ (iron in it is hot)'),
   M('हाड र दाँत बलियो बनाउन कुन धातु आवश्यक पर्छ ?','Which metal is needed to make bones and teeth strong?','क्याल्सियम (Calcium)','पारो (Mercury)','सिसा (Lead)','जिङ्क (Zinc)'),
   M('विद्युतीय तार बनाउन तामा प्रयोग गरिनुको कारण कुन हो ?','Why is copper used to make electric wires?','तन्य र विद्युत्‌को सुचालक भएकाले (it is ductile and a good conductor)','भङ्गुर भएकाले (it is brittle)','पानीमा घुल्ने भएकाले (it dissolves in water)','ग्याँस अवस्थामा पाइने भएकाले (it is found as a gas)')),
  mcq(18,'H',
   M('तलका मध्ये कुन रासायनिक प्रतिक्रियाले कार्बनको रिड्युसिङ गुण देखाउँछ ?','Which of the following reactions shows the reducing property of carbon?','CuO र कार्बन तताउँदा तामा बन्नु (formation of copper on heating CuO with carbon)','कार्बन बल्दा CO_{2} बन्नु (formation of CO_{2} on burning carbon)','कार्बन र हाइड्रोजनबाट मिथेन बन्नु (formation of methane from carbon and hydrogen)','CO_{2} पानीमा घुलेर कार्बोनिक अम्ल बन्नु (formation of carbonic acid from CO_{2} and water)'),
   M('हिरा र ग्राफाइट दुवै कार्बन हुन् तर ग्राफाइटले मात्र विद्युत् सञ्चालन गर्छ, किन ?','Both diamond and graphite are carbon, but only graphite conducts electricity. Why?','ग्राफाइटमा स्वतन्त्र इलेक्ट्रोन हुन्छन् (graphite has free electrons)','ग्राफाइट धातु हो (graphite is a metal)','हिरामा कार्बन हुँदैन (diamond has no carbon)','ग्राफाइट पानीमा घुल्छ (graphite dissolves in water)'),
   M('एउटा यौगिकमा कार्बन र हाइड्रोजन मात्र छन् र यो बल्दा CO_{2} र पानी बन्छ । यो यौगिक कुन हुन सक्छ ?','A compound contains only carbon and hydrogen and gives CO_{2} and water on burning. Which compound can it be?','मिथेन (methane)','चुनढुङ्गा (limestone)','खाने सोडा (baking soda)','कार्बन मोनोअक्साइड (carbon monoxide)'),
   M('बन्द कोठामा मकलमा कोइला बालेर सुत्दा ज्यान जान सक्छ, किन ?','Sleeping in a closed room with burning coal can be fatal. Why?','कार्बन मोनोअक्साइड बन्छ (carbon monoxide is formed)','अक्सिजन बढ्छ (oxygen increases)','नाइट्रोजन बल्छ (nitrogen burns)','हाइड्रोजन बन्छ (hydrogen is formed)'))]},
 {ne:'समूह (ख)',en:'Group B',instrNe:'तलका प्रश्नको अति छोटो उत्तर लेख्नुहोस् :',instrEn:'Write very short answers to the following questions.',calc:'9 × 1 = 9',marks:9,numbering:'restart',slots:[
  vs(1,'U',
   Q('वैज्ञानिक सिकाइमा प्रयोग गर्नु किन आवश्यक मानिन्छ ?','Why is experimentation necessary in scientific learning?','अनुमान सही वा गलत भएको प्रमाणका आधारमा जाँच्न'),
   Q('मापनमा SI एकाइ प्रयोग गर्नु किन आवश्यक छ ?','Why is it necessary to use SI units in measurement?','संसारभर एउटै मान बुझिने र तुलना गर्न सजिलो हुने भएकाले'),
   Q('धेरै ठुला र साना सङ्ख्यालाई वैज्ञानिक सङ्केतनमा किन लेखिन्छ ?','Why are very large and small numbers written in scientific notation?','छोटो, स्पष्ट र हिसाब गर्न सजिलो हुने भएकाले'),
   Q('वैज्ञानिक अध्ययनमा एउटै प्रयोग दोहोर्‍याएर किन गरिन्छ ?','Why is the same experiment repeated in scientific study?','नतिजा भरपर्दो भएको पक्का गर्न र त्रुटि घटाउन')),
  vs(7,'K',
   Q('प्रवेग भनेको के हो ?','What is acceleration?','प्रतिएकाइ समयमा हुने गति परिवर्तन'),Q('इलास्टिसिटी भनेको के हो ?','What is elasticity?','बल हटाएपछि वस्तु पुरानै आकारमा फर्किने गुण'),
   Q('न्युटनको चालसम्बन्धी तेस्रो नियम लेख्नुहोस् ।','State Newton\'s third law of motion.','हरेक क्रियाको बराबर र विपरीत दिशामा प्रतिक्रिया हुन्छ'),Q('स्थिर इनर्सिया भनेको के हो ?','What is inertia of rest?','स्थिर वस्तु बाहिरी बल नलागेसम्म स्थिर नै रहन खोज्ने गुण')),
  vs(13,'U',
   Q('इन्टरनेट प्रयोग गर्दा बलियो पासवर्ड किन राख्नुपर्छ ?','Why should a strong password be used on the internet?','अरूले खाता खोल्न वा व्यक्तिगत जानकारी चोर्न नसकून् भनेर'),
   Q('दूरसञ्चारले दैनिक जीवन सजिलो बनाएको एउटा उदाहरण दिनुहोस् ।','Give one example of how telecommunication has made daily life easier.','टाढाका मानिससँग तुरुन्तै कुरा गर्न/भिडियो कल गर्न सकिन्छ'),
   Q('इमेल हुलाकको चिठीभन्दा कसरी फाइदाजनक छ ?','How is e-mail more useful than a postal letter?','तुरुन्तै पुग्छ र खर्च कम लाग्छ'),
   Q('अनलाइन कक्षामा इन्टरनेटको एउटा महत्त्व लेख्नुहोस् ।','Write one importance of the internet in online classes.','घरैबाट शिक्षकसँग जोडिई पढ्न र सामग्री पाउन सकिन्छ')),
  vs(10,'A',
   Q('रेडियो तरङ्ग, गामा किरण, दृश्य प्रकाश र एक्स रेलाई बढ्दो आवृत्तिका क्रममा मिलाएर लेख्नुहोस् ।','Arrange radio waves, gamma rays, visible light and X-rays in the increasing order of frequency.','रेडियो तरङ्ग, दृश्य प्रकाश, एक्स रे, गामा किरण'),
   Q('इन्फ्रारेड, अल्ट्राभायोलेट, माइक्रोवेभ र दृश्य प्रकाशलाई घट्दो तरङ्ग लम्बाइका क्रममा मिलाएर लेख्नुहोस् ।','Arrange infrared, ultraviolet, microwave and visible light in the decreasing order of wavelength.','माइक्रोवेभ, इन्फ्रारेड, दृश्य प्रकाश, अल्ट्राभायोलेट'),
   Q('एउटा तरङ्गको आवृत्ति 50 Hz र तरङ्ग लम्बाइ 4 m छ । यसको वेग कति हुन्छ ?','A wave has a frequency of 50 Hz and a wavelength of 4 m. What is its speed?','v = f × λ = 50 × 4 = 200 m/s'),
   Q('टिभीको रिमोट कन्ट्रोलमा विद्युत् चुम्बकीय वर्णपटको कुन तरङ्ग प्रयोग हुन्छ ?','Which wave of the electromagnetic spectrum is used in a TV remote control?','इन्फ्रारेड तरङ्ग')),
  vs(11,'U',
   Q('घरको विद्युतीकरणमा फ्युज किन जडान गरिन्छ ?','Why is a fuse connected in house wiring?','बढी धारा बग्दा पग्लेर परिपथ काट्न र आगलागीबाट जोगाउन'),
   Q('धातुका बाहिरी आवरण भएका उपकरणमा अर्थिङ तार किन जोडिन्छ ?','Why is an earth wire connected to appliances with a metal body?','चुहिएको धारा जमिनमा पठाई करेन्ट लाग्नबाट जोगाउन'),
   Q('मोटो तारको अवरोध उही लम्बाइको मसिनो तारको भन्दा कम हुन्छ, किन ?','Why is the resistance of a thick wire less than that of a thin wire of the same length?','अनुप्रस्थ काटको क्षेत्रफल बढी भई इलेक्ट्रोन सजिलै बग्ने भएकाले'),
   Q('बल्बमा “10 W, 220 V” लेखिएको छ । यसको अर्थ के हो ?','“10 W, 220 V” is written on a bulb. What does it mean?','220 V मा जोड्दा प्रतिसेकेन्ड 10 J विद्युत् ऊर्जा खपत गर्छ')),
  vs(16,'K',
   Q('प्रयोगशालामा हाइड्रोजन ग्याँस बनाउन प्रयोग हुने रसायनहरूको नाम लेख्नुहोस् ।','Write the names of the chemicals used to prepare hydrogen gas in the laboratory.','जिङ्क (Zn) र फिक्का सल्फ्युरिक/हाइड्रोक्लोरिक अम्ल'),
   Q('तताएर अक्सिजन ग्याँस बनाउँदा पोटासियम क्लोरेटसँग कुन उत्प्रेरक प्रयोग गरिन्छ ?','Which catalyst is used with potassium chlorate to prepare oxygen gas by heating?','म्यान्गानिज डाइअक्साइड (MnO_{2})'),
   Q('वायुमण्डलमा सबैभन्दा बढी पाइने ग्याँस कुन हो ?','Which gas is most abundant in the atmosphere?','नाइट्रोजन (लगभग 78%)'),
   Q('नाइट्रोजन ग्याँसको एउटा उपयोग लेख्नुहोस् ।','Write one use of nitrogen gas.','मल (एमोनिया/युरिया) बनाउन वा खानेकुरा प्याक गर्न')),
  vs(17,'H',
   ...[[['चिसो पानीसँग कडा प्रतिक्रिया गर्छ (reacts vigorously with cold water)','फिक्का अम्लसँग प्रतिक्रिया गर्दैन (does not react with dilute acid)','तामा (Copper)','सोडियम (Sodium)'],'A–2, B–1'],[['ठोकेर पाता बनाउन सकिन्छ (can be beaten into sheets)','ठोक्दा धुलो हुन्छ (breaks into powder when beaten)','गन्धक (Sulphur)','आल्मुनियम (Aluminium)'],'A–2, B–1'],[['अक्साइडले रातो लिटमसलाई निलो बनाउँछ (its oxide turns red litmus blue)','अक्साइडले निलो लिटमसलाई रातो बनाउँछ (its oxide turns blue litmus red)','म्याग्नेसियम (Magnesium)','कार्बन (Carbon)'],'A–1, B–2'],[['कोठाको तापक्रममा तरल र विषाक्त (liquid at room temperature and toxic)','रगतको हेमोग्लोबिन बनाउन चाहिने (needed for haemoglobin of blood)','फलाम (Iron)','पारो (Mercury)'],'A–2, B–1']]
    .map(([c,a])=>Q('तलको तालिकामा पहिलो कोलमको गुण दोस्रो कोलमको कुन पदार्थसँग मिल्छ ? जोडा मिलाउनुहोस् ।','Which substance of the second column matches the property in the first column? Match them.',a,{table:{head:['गुण (Property)','पदार्थ (Substance)'],rows:[['A. '+c[0],'1. '+c[2]],['B. '+c[1],'2. '+c[3]]]}}))),
  vs(19,'U',
   Q('बिरुवाको पात हरियो र बाक्लो बनाउन युरिया मल प्रयोग गरिन्छ, किन ?','Why is urea used to make the leaves of plants green and dense?','युरियामा बढी नाइट्रोजन हुन्छ जसले पात र डाँठको वृद्धि गराउँछ'),
   Q('तरकारीमा कीटनाशक छरेको केही दिनसम्म टिप्नु हुँदैन, किन ?','Why should vegetables not be harvested for some days after spraying pesticide?','विषादीको असर घट्न समय लाग्छ, नत्र स्वास्थ्यमा हानि गर्छ'),
   Q('जैविक कीटनाशक रासायनिक कीटनाशकभन्दा सुरक्षित मानिन्छ, किन ?','Why is an organic pesticide safer than a chemical pesticide?','छिटो सड्छ र माटो, पानी तथा स्वास्थ्यमा कम हानि गर्छ'),
   Q('फूल र फल राम्रो लगाउन फस्फोरसयुक्त मल किन दिइन्छ ?','Why is phosphorus fertilizer given for good flowering and fruiting?','फस्फोरसले जरा, फूल र फलको विकास गराउने भएकाले')),
  vs(13,'A',
   Q('मोबाइलबाट साथीलाई फोन गर्दा दूरसञ्चारको कार्य सिद्धान्त (ट्रान्समिटर → च्यानल → रिसिभर) कसरी लागु हुन्छ ?','How is the principle of telecommunication (transmitter → channel → receiver) applied when you call a friend by mobile phone?','बोल्ने फोन ट्रान्समिटर, रेडियो तरङ्ग/टावर च्यानल र सुन्ने फोन रिसिभर हो'),
   Q('रेडियो स्टेसनको समाचार घरको रेडियोमा सुन्दा ट्रान्समिटर, च्यानल र रिसिभर के के हुन् ?','What are the transmitter, channel and receiver when you listen to news from a radio station at home?','स्टेसन – ट्रान्समिटर; रेडियो तरङ्ग – च्यानल; घरको रेडियो – रिसिभर'),
   Q('पहाडी गाउँमा तार नबिछ्याई टेलिभिजन हेर्न कुन प्रविधि प्रयोग गर्न सकिन्छ ?','Which technology can be used to watch television in a hill village without laying cables?','भूउपग्रह/डिस एन्टेना (DTH) प्रविधि'),
   Q('साथीलाई एउटा फोटो पठाउन इमेलको कुन सुविधा प्रयोग गर्नुहुन्छ ?','Which facility of e-mail do you use to send a photo to your friend?','एट्याचमेन्ट (Attachment)'))]},
 {ne:'समूह (ग)',en:'Group C',instrNe:'तलका प्रश्नको छोटो उत्तर लेख्नुहोस् :',instrEn:'Write short answers to the following questions.',calc:'14 × 2 = 28',marks:28,numbering:'start:10',slots:[
  sh(1,'A',sci,sci2,sci,sci2),
  sh(2,'K',
   Q('प्रोटिस्टाका कुनै दुई विशेषताहरू लेख्नुहोस् ।','Write any two characteristics of Protista.','प्रायः एककोषीय; स्पष्ट न्युक्लियस भएका (युक्यारियोटिक); पानी/ओसिलो ठाउँमा बस्ने (कुनै २)'),
   Q('फन्जाइका कुनै दुई विशेषताहरू लेख्नुहोस् ।','Write any two characteristics of Fungi.','क्लोरोफिल हुँदैन; कोषभित्ता काइटिनको; परपोषी/मृतोपजीवी; बीजाणुबाट प्रजनन (कुनै २)'),
   Q('पाँच जगत् वर्गीकरणका पाँचै जगत्‌को नाम लेख्नुहोस् ।','Write the names of the five kingdoms of the five-kingdom classification.','मोनेरा, प्रोटिस्टा, फन्जाइ, प्लान्टी, एनिमलिया'),
   Q('दुईपदीय नामकरण प्रणालीका दुई नियम लेख्नुहोस् ।','Write two rules of the binomial system of nomenclature.','पहिलो शब्द जिनस र दोस्रो स्पेसिज; जिनसको पहिलो अक्षर ठुलो, स्पेसिजको सानो; छड्के (italic) वा रेखाङ्कित (कुनै २)')),
  sh(3,'H',
   Q('जङ्गलमा रातो टोपी (पाइलस) भएको आकर्षक च्याउ र किराले खाएको सामान्य च्याउ भेटियो भने कुनलाई टिप्नु उपयुक्त हुन्छ ? कारणसहित लेख्नुहोस् ।','You find an attractive mushroom with a red pileus and an ordinary mushroom eaten by insects in a forest. Which one is more suitable to pick? Give reason.','चम्किलो/रातो पाइलस भएको प्रायः विषालु हुने भएकाले नटिप्ने (१); किराले खाएको च्याउ तुलनात्मक सुरक्षित देखिए पनि नचिनी नखाने (१)'),
   Q('च्याउको कलिलो अवस्थामै सबै टिपियो भने अर्को पटक च्याउ उम्रने सम्भावना किन घट्छ ? जीवन चक्रका आधारमा स्पष्ट पार्नुहोस् ।','Why does the chance of new mushrooms decrease if all young mushrooms are picked? Explain on the basis of the life cycle.','परिपक्व च्याउको गिलमा बेसिडियोस्पोर बन्छ (१); कलिलैमा टिप्दा स्पोर नझरी नयाँ माइसेलियम बन्दैन (१)'),
   Q('च्याउ खेती गर्दा अँध्यारो र ओसिलो ठाउँ रोजिन्छ । यसका दुई कारण विश्लेषण गर्नुहोस् ।','A dark and moist place is chosen for mushroom farming. Analyse two reasons.','क्लोरोफिल नभएकाले प्रकाश आवश्यक पर्दैन (१); माइसेलियम बढ्न र कुहिएको पदार्थबाट खाना लिन ओस चाहिन्छ (१)'),
   Q('बगैँचामा काठ कुहिएको ठाउँमा मात्र च्याउ उम्रियो, सुक्खा माटोमा उम्रिएन । यसको कारण तर्कसहित लेख्नुहोस् ।','Mushrooms grew only on rotten wood in a garden but not on dry soil. Give reasons with logic.','च्याउ मृतोपजीवी भएकाले कुहिएको काठबाट खाना पाउँछ (१); सुक्खा माटोमा खाना र ओस नहुँदा स्पोर उम्रँदैन (१)')),
  sh(4,'U',
   Q('सधर्मी (homologous) र कार्यसदृश (analogous) अङ्गबिच दुईओटा भिन्नता लेख्नुहोस् ।','Write any two differences between homologous and analogous organs.','सधर्मी : उत्पत्ति/बनोट उस्तै, काम फरक (हात–पखेटा); कार्यसदृश : बनोट फरक, काम उस्तै (चरा र किराका पखेटा)'),
   Q('लामार्कवाद र डार्विनवादबिच दुईओटा भिन्नता लेख्नुहोस् ।','Write any two differences between Lamarckism and Darwinism.','लामार्क : अङ्गको प्रयोग–अप्रयोग र प्राप्त गुणको वंशाणुक्रम; डार्विन : प्राकृतिक छनोट र भिन्नताको वंशाणुक्रम'),
   Q('जीवावशेषले क्रम विकासलाई कसरी पुष्टि गर्छ ? दुई बुँदामा लेख्नुहोस् ।','How do fossils support organic evolution? Write in two points.','पुराना तहमा सामान्य, नयाँ तहमा जटिल जीव भेटिनु; आर्कियोप्टेरिक्सजस्ता जोड्ने जीव भेटिनु'),
   Q('उत्परिवर्तन (mutation) ले क्रम विकासलाई कसरी मदत गर्छ ?','How does mutation help in evolution?','वंशाणुमा परिवर्तन भई नयाँ गुण देखिन्छ (१); उपयोगी गुण सन्ततिमा सर्दै नयाँ स्पेसिज बन्न सक्छ (१)')),
  sh(5,'A',
   Q('मालीले गुलाफलाई झ्याम्म पार्न टुप्पो काटिदिए । वनस्पति तन्तु र हर्मोनका आधारमा यो कसरी सम्भव हुन्छ ?','A gardener cuts the tip of a rose plant to make it bushy. How is this possible on the basis of plant tissue and hormone?','टुप्पोको एपिकल मेरिस्टेम हट्दा अक्सिनको प्रभाव घट्छ (१); छेउका कोपिला बढेर हाँगा निस्कन्छन् (१)'),
   Q('तातो भाँडो छुनेबित्तिकै हात झट्किन्छ । यो क्रिया कसरी हुन्छ, स्नायु प्रणालीका आधारमा लेख्नुहोस् ।','The hand is pulled back at once on touching a hot pot. How does this happen? Write on the basis of the nervous system.','संवेदी स्नायुले खबर सुषुम्नासम्म लान्छ (१); चाल स्नायुले मांसपेशी खुम्च्याई हात हटाउँछ (रिफ्लेक्स) (१)'),
   Q('काँचा केरा छिटो पकाउन पाकेका फलसँगै राखिन्छ । यसको कारण हर्मोनका आधारमा स्पष्ट पार्नुहोस् ।','Unripe bananas are kept with ripe fruits to ripen them quickly. Explain the reason on the basis of a hormone.','पाकेका फलबाट इथाइलिन निस्कन्छ (१); यसले काँचा फल पाक्ने क्रिया छिटो गराउँछ (१)'),
   Q('डराउँदा मुटुको धड्कन बढ्छ र शरीर भाग्न तयार हुन्छ । यसमा कुन ग्रन्थि र हर्मोनको भूमिका हुन्छ ?','When we are frightened the heartbeat rises and the body gets ready to run. Which gland and hormone play a role?','एड्रिनल ग्रन्थि (१); एड्रिनालिन हर्मोन (१)')),
  sh(7,'K',
   Q('प्लास्टिसिटी भनेको के हो ? यसको एउटा उपयोगिता लेख्नुहोस् ।','What is plasticity? Write one application of it.','बल हटाएपछि पनि बदलिएकै आकारमा रहने गुण (१); माटाका भाँडा वा खेलौना बनाउन (१)'),
   Q('हुकको नियम लेख्नुहोस् । इलास्टिसिटीको एउटा उपयोग लेख्नुहोस् ।','State Hooke\'s law. Write one use of elasticity.','इलास्टिक सीमाभित्र तन्काइ लगाइएको बलसँग सिधा समानुपातिक हुन्छ (१); स्प्रिङ तराजु/गद्दा (१)'),
   Q('न्युटनको चालसम्बन्धी पहिलो र दोस्रो नियम लेख्नुहोस् ।','State Newton\'s first and second laws of motion.','बाहिरी बल नलागेसम्म वस्तु स्थिर वा समान चालमै रहन्छ (१); प्रवेग बलसँग समानुपातिक र पिण्डसँग व्युत्क्रमानुपातिक हुन्छ, F = ma (१)'),
   Q('गति र प्रवेगको परिभाषा तथा SI एकाइ लेख्नुहोस् ।','Define velocity and acceleration with their SI units.','प्रतिएकाइ समयमा भएको स्थानान्तरण, m/s (१); प्रतिएकाइ समयमा गति परिवर्तन, m/s^{2} (१)')),
  sh(13,'A',
   Q('तपाईँको कम्प्युटरमा रहेको “report” नामको फाइल शिक्षकको इमेलमा कसरी पठाउनुहुन्छ ? आवश्यक चरणहरू लेख्नुहोस् ।','How do you send a file named "report" from your computer to your teacher by e-mail? Write the necessary steps.','ब्राउजरबाट इमेल खोली Compose मा जाने र ठेगाना, विषय लेख्ने (१); Attach बाट report छानी Send गर्ने (१)'),
   Q('इमेल खाता बनाउँदा र चलाउँदा अपनाउने चार सुरक्षा उपाय लेख्नुहोस् ।','Write four safety measures to follow while creating and using an e-mail account.','बलियो पासवर्ड; दुई चरणको प्रमाणीकरण; अपरिचित लिङ्क नखोल्ने; प्रयोगपछि Sign out (प्रत्येक ½)'),
   Q('इन्टरनेटबाट परियोजना कार्यका लागि भरपर्दो जानकारी खोज्ने तरिका क्रमैसँग लेख्नुहोस् ।','Write in order the way of finding reliable information for project work from the internet.','ब्राउजर र खोज इन्जिनमा मुख्य शब्द लेखी खोज्ने (१); आधिकारिक साइट छानी अरू स्रोतसँग मिलाएर स्रोत उल्लेख गर्ने (१)'),
   Q('अपरिचित व्यक्तिले सामाजिक सञ्जालमा तपाईँको फोटो र ठेगाना मागेमा के गर्नुहुन्छ ? दुई काम लेख्नुहोस् ।','What will you do if a stranger asks for your photo and address on social media? Write two actions.','व्यक्तिगत विवरण नदिई ब्लक/रिपोर्ट गर्ने (१); अभिभावक वा शिक्षकलाई भन्ने (१)')),
  sh(12,'U',
   Q('सूर्यजस्तो मध्यम पिण्ड भएको ताराको जीवन चक्रका चरणहरू फ्लो चार्टमा देखाउनुहोस् ।','Show the stages in the life cycle of a medium-mass star like the sun in a flow chart.','नेबुला → प्रोटोस्टार → मुख्य क्रमको तारा → रेड जाइन्ट → प्लानेटरी नेबुला → ह्वाइट ड्वार्फ'),
   Q('धेरै ठुलो पिण्ड भएको ताराको जीवन चक्रका चरणहरू फ्लो चार्टमा देखाउनुहोस् ।','Show the stages in the life cycle of a massive star in a flow chart.','नेबुला → प्रोटोस्टार → ठुलो तारा → रेड सुपरजाइन्ट → सुपरनोभा → न्युट्रोन स्टार/ब्ल्याक होल'),
   Q('ब्ल्याक होलबाट प्रकाश पनि बाहिर निस्कन सक्दैन, किन ? यो कसरी बन्छ ?','Why cannot even light escape from a black hole? How is it formed?','गुरुत्व बल अत्यन्तै बढी भएकाले (१); धेरै ठुलो तारा सुपरनोभापछि खुम्चेर बन्छ (१)'),
   Q('नेबुलालाई ताराको जन्मस्थल भनिन्छ, किन ?','Why is a nebula called the birthplace of stars?','नेबुला धुलो र हाइड्रोजन ग्याँसको बादल हो (१); गुरुत्वले खुम्चिई तातो भएर तारा बन्छ (१)')),
  sh(13,'U',
   Q('एम्प्लिच्युड मोडुलेसन (AM) र फ्रिक्वेन्सी मोडुलेसन (FM) बिच दुईओटा भिन्नता लेख्नुहोस् ।','Write two differences between amplitude modulation (AM) and frequency modulation (FM).','AM मा एम्प्लिच्युड, FM मा आवृत्ति बदलिन्छ (१); AM टाढा पुग्छ तर आवाज कम सफा, FM नजिकसम्म तर सफा (१)'),
   Q('एनालग र डिजिटल सङ्केतबिच दुईओटा भिन्नता लेख्नुहोस् ।','Write two differences between analog and digital signals.','एनालग निरन्तर बदलिने, डिजिटल 0 र 1 मा हुने (१); एनालगमा अवरोधको असर बढी, डिजिटलमा कम (१)'),
   Q('तारयुक्त र ताररहित सञ्चारबिच दुईओटा भिन्नता लेख्नुहोस् ।','Write two differences between wired and wireless communication.','तार/अप्टिकल फाइबर चाहिने – रेडियो तरङ्ग प्रयोग हुने (१); एकै ठाउँमा सीमित – जहाँ पनि लैजान सकिने (१)'),
   Q('सञ्चार भूउपग्रहले टाढाका ठाउँबिच सूचना कसरी पुर्‍याउँछ ?','How does a communication satellite carry information between distant places?','पृथ्वी स्टेसनबाट पठाइएको सङ्केत लिन्छ (१); त्यसलाई बढाएर अर्को स्टेसनमा पठाउँछ (१)')),
  sh(7,'H',
   Q('क्रिकेट बलको पिण्ड लगभग 160 g र टेबल टेनिस बलको 2.7 g हुन्छ । क्रिकेटको ब्याट टेबल टेनिसको ब्याटभन्दा गह्रौँ बनाइनुको कारण इनर्सियाका आधारमा व्याख्या गर्नुहोस् ।','The mass of a cricket ball is about 160 g and that of a table tennis ball is 2.7 g. Explain on the basis of inertia why a cricket bat is heavier than a table tennis bat.','पिण्ड बढी भएको बलको इनर्सिया बढी हुन्छ (१); त्यसको चाल बदल्न बढी बल/गह्रौँ ब्याट चाहिन्छ (१)'),
   Q('एउटै बल लगाएर खाली र सामान भरिएको ट्रली ठेल्दा कुनको प्रवेग बढी हुन्छ ? न्युटनको नियमका आधारमा विश्लेषण गर्नुहोस् ।','Which trolley, empty or loaded, accelerates more when pushed with the same force? Analyse on the basis of Newton\'s law.','खाली ट्रलीको (१); F = ma अनुसार बल उही हुँदा पिण्ड कम भए प्रवेग बढी हुन्छ (१)'),
   Q('भुइँमा खस्दा गिलास फुट्छ तर गद्दामा खस्दा फुट्दैन । कारण विश्लेषण गर्नुहोस् ।','A glass breaks when it falls on the floor but not on a mattress. Analyse the reason.','गद्दामा रोकिन बढी समय लाग्छ (१); मन्दन घटी कम बल लाग्छ (१)'),
   Q('चलिरहेको बसबाट ओर्लने यात्रु अगाडितिर लड्न सक्छ । यसको कारण दिई बच्ने उपाय सुझाउनुहोस् ।','A passenger getting off a moving bus may fall forward. Give the reason and suggest a way to be safe.','खुट्टा रोकिन्छ तर माथिल्लो शरीर चाल इनर्सियाले अगाडि बढिरहन्छ (१); बस रोकिएपछि मात्र ओर्लने (१)')),
  sh(10,'A',
   Q('स्लिङ्की प्रयोग गरी लङ्गिच्युडिनल र ट्रान्सभर्स तरङ्ग कसरी उत्पन्न गराउन सकिन्छ ?','How can longitudinal and transverse waves be produced using a slinky?','लम्बाइकै दिशामा अगाडि पछाडि ठेल्दा लङ्गिच्युडिनल (१); तल माथि वा दायाँ बायाँ हल्लाउँदा ट्रान्सभर्स (१)'),
   t=>{const f=t.pick([170,340,500,680]),v=340;return Q(`एउटा सङ्गीत बाजाले ${f} Hz आवृत्तिको ध्वनि निकाल्छ । हावामा ध्वनिको वेग ${v} m/s भए तरङ्ग लम्बाइ कति हुन्छ ?`,`A musical instrument produces sound of frequency ${f} Hz. If the speed of sound in air is ${v} m/s, find the wavelength.`,`λ = v ÷ f (१) = ${v} ÷ ${f} = ${num(v/f)} m (१)`);},
   t=>{const l=t.pick([2,3,5,6]),f=t.pick([15,20,25,40]);return Q(`पोखरीको छालको तरङ्ग लम्बाइ ${l} m र आवृत्ति ${f} Hz छ भने तरङ्गको वेग र आवर्त काल निकाल्नुहोस् ।`,`The wavelength of a wave is ${l} m and its frequency is ${f} Hz. Find its speed and time period.`,`v = fλ = ${f*l} m/s (१); T = 1 ÷ ${f} = ${num(1/f,3)} s (१)`);},
   Q('डोरीको प्रयोगबाट ट्रान्सभर्स तरङ्ग देखाउने तरिका लेखी एउटा तरङ्ग लम्बाइ चित्रमा देखाउनुहोस् ।','Write how a transverse wave can be shown with a rope and mark one wavelength in a figure.','डोरीको एक छेउ बाँधी अर्को छेउ तल माथि हल्लाउने (१); क्रेस्टदेखि अर्को क्रेस्टसम्मको दुरी देखाइएको चित्र (१)')),
  sh(14,'A',comp),
  sh(16,'H',
   Q('नाइट्रोजन र अक्सिजन मिली बनेको एउटा यौगिकले ओजोन तह विनाश गर्छ । उक्त यौगिक बन्ने र त्यसले ओजोन विनाश गर्ने सन्तुलित रासायनिक समीकरण लेख्नुहोस् ।','A compound formed from nitrogen and oxygen depletes the ozone layer. Write balanced chemical equations for its formation and for the depletion of ozone.','N_{2} + O_{2} → 2NO (१); NO + O_{3} → NO_{2} + O_{2} (१)'),
   Q('हाइड्रोजनलाई भविष्यको स्वच्छ इन्धन भनिन्छ । यसको कारण सन्तुलित रासायनिक समीकरणसहित विश्लेषण गर्नुहोस् ।','Hydrogen is called the clean fuel of the future. Analyse the reason with a balanced chemical equation.','2H_{2} + O_{2} → 2H_{2}O + ताप (१); पानी मात्र बन्ने हुँदा CO_{2}/धुवाँ निस्कँदैन (१)'),
   Q('म्याग्नेसियम बल्दा दुई फरक जारमध्ये एउटामा पहेँलो र अर्कोमा सेतो धुलो बन्यो । दुवै जारको ग्याँस पहिचान गरी समीकरण लेख्नुहोस् ।','Burning magnesium forms yellow powder in one jar and white powder in another. Identify the gas of each jar with equations.','पहेँलो : नाइट्रोजन, 3Mg + N_{2} → Mg_{3}N_{2} (१); सेतो : अक्सिजन, 2Mg + O_{2} → 2MgO (१)'),
   Q('अक्सिजन सङ्कलन गर्दा पानीमुनिबाट (downward displacement of water) सङ्कलन गरिन्छ, हावामुनिबाट किन गरिँदैन ? दुई तर्क दिनुहोस् ।','Oxygen is collected by downward displacement of water, not from air. Give two reasons.','अक्सिजन पानीमा थोरै मात्र घुल्छ (१); हावासँग मिसिँदा शुद्ध ग्याँस पाइँदैन, पानीमा भरिएको पनि देखिन्छ (१)')),
  sh(15,'H',
   Q('पोटासियम क्लोरेटलाई म्यान्गानिज डाइअक्साइडसँग तताउँदा एउटा ग्याँस बन्छ ।','A gas is produced when potassium chlorate is heated with manganese dioxide.',null,{parts:[P('उक्त ग्याँस बन्ने सन्तुलित रासायनिक समीकरण लेख्नुहोस् ।','Write the balanced chemical equation for the formation of the gas.','2KClO_{3} → 2KCl + 3O_{2} (MnO_{2}, ताप)'),P('यस प्रतिक्रियामा म्यान्गानिज डाइअक्साइड हटाइयो भने के फरक पर्छ ?','What difference will be seen if manganese dioxide is removed from this reaction?','प्रतिक्रिया ढिलो हुन्छ र बढी तापक्रम चाहिन्छ; MnO_{2} उत्प्रेरक मात्र हो')]}),
   Q('क्याल्सियम कार्बोनेटमा फिक्का हाइड्रोक्लोरिक अम्ल हाल्दा एउटा ग्याँस निस्कन्छ ।','A gas is released when dilute hydrochloric acid is added to calcium carbonate.',null,{parts:[P('उक्त प्रतिक्रियाको सन्तुलित रासायनिक समीकरण लेख्नुहोस् ।','Write the balanced chemical equation of the reaction.','CaCO_{3} + 2HCl → CaCl_{2} + H_{2}O + CO_{2}'),P('उक्त ग्याँस चुन पानीमा पठाउँदा के हुन्छ, किन ?','What happens when the gas is passed into lime water? Why?','चुनपानी दुधिलो हुन्छ; नघुल्ने CaCO_{3} बन्छ')]}),
   Q('Zn + HCl → ZnCl_{2} + H_{2}','Zn + HCl → ZnCl_{2} + H_{2}',null,{parts:[P('माथिको समीकरण सन्तुलित छ वा छैन, परमाणु गनेर देखाउनुहोस् र सन्तुलित गर्नुहोस् ।','Show by counting atoms whether the equation is balanced or not and balance it.','H र Cl बराबर छैनन्; Zn + 2HCl → ZnCl_{2} + H_{2}'),P('सन्तुलित समीकरणले पिण्डको संरक्षणको नियमलाई कसरी पुष्टि गर्छ ?','How does a balanced equation support the law of conservation of mass?','दुवैतिर परमाणु बराबर भएकाले जम्मा पिण्ड बराबर रहन्छ')]}),
   Q('फलामको किला निलो तुथो (CuSO_{4}) को घोलमा राख्दा किलामा रातो–खैरो तह बस्छ ।','A reddish-brown layer forms on an iron nail kept in copper sulphate solution.',null,{parts:[P('उक्त प्रतिक्रियाको सन्तुलित समीकरण लेख्नुहोस् ।','Write the balanced equation of the reaction.','Fe + CuSO_{4} → FeSO_{4} + Cu'),P('तामाको किला फलाम सल्फेटको घोलमा राख्दा पनि यस्तै हुन्छ कि हुँदैन ? कारण दिनुहोस् ।','Will the same happen if a copper nail is kept in iron sulphate solution? Give reason.','हुँदैन; तामा फलामभन्दा कम सक्रिय भएकाले फलामलाई हटाउन सक्दैन')]}))]},
 {ne:'समूह (घ)',en:'Group D',instrNe:'तलका प्रश्नहरूको लामो उत्तर लेख्नुहोस् ।',instrEn:'Write long answers to the following questions.',calc:'7 × 4 = 28',marks:28,numbering:'continue',slots:[
  lo(5,'K',
   Q('जन्तु तन्तुका प्रमुख चार प्रकारको नाम र एक एकओटा कार्य लेख्नुहोस् ।','Name the four major types of animal tissue and write one function of each.','इपिथेलियल – ढाक्ने/जोगाउने; संयोजक – जोड्ने; मांसल – चाल; स्नायु – खबर ओसार्ने (प्रत्येक १)'),
   Q('मेनिन्जेजका तीन तह र मस्तिष्कका तीन मुख्य भागको नाम लेख्नुहोस् । सेरेब्रमको एउटा कार्य पनि लेख्नुहोस् ।','Name the three layers of meninges and the three main parts of the brain. Also write one function of the cerebrum.','ड्युरा म्याटर, अर्कनोइड म्याटर, पिया म्याटर (१½); सेरेब्रम, सेरेबेलम, मेडुला अब्लङ्गाटा (१½); सोच्ने/सम्झने (१)'),
   Q('वनस्पतिमा पाइने चारओटा हर्मोनको नाम र एक एकओटा कार्य लेख्नुहोस् ।','Name four plant hormones and write one function of each.','अक्सिन – टुप्पो बढाउने; जिबरेलिन – डाँठ लम्ब्याउने; साइटोकाइनिन – कोष विभाजन; इथाइलिन – फल पकाउने (प्रत्येक १)'),
   Q('मानव शरीरका चारओटा नलीविहीन ग्रन्थि र तिनले उत्पादन गर्ने एक एकओटा हर्मोनको नाम लेख्नुहोस् ।','Name four ductless glands of the human body and one hormone produced by each.','पिट्युटरी – वृद्धि हर्मोन; थाइरोइड – थाइरोक्सिन; प्यान्क्रियाज – इन्सुलिन; एड्रिनल – एड्रिनालिन (प्रत्येक १)')),
  lo(6,'H',
   web(['Grass|घाँस','Rabbit|खरायो','Rat|मुसो','Grasshopper|फट्याङ्ग्रा','Snake|सर्प','Frog|भ्यागुतो','Eagle|चिल'],['Grass','Rabbit','Snake','Eagle'],['सर्प','snakes'],'खरायो र मुसो बढ्छन् र घाँस घट्छ; चिललाई खाना कम हुन्छ'),
   web(['Paddy|धान','Rat|मुसो','Sparrow|भँगेरो','Insect|किरा','Cat|बिरालो','Frog|भ्यागुतो','Jackal|स्याल'],['Paddy','Rat','Cat','Jackal'],['बिरालो','cats'],'मुसो र भँगेरो बढेर धान बढी नष्ट हुन्छ; स्याललाई खाना कम हुन्छ'),
   web(['Algae|लेउ','Tadpole|चेपागाँडा','Snail|शङ्खेकिरा','Insect|किरा','Fish|माछा','Frog|भ्यागुतो','Heron|बकुल्ला'],['Algae','Tadpole','Fish','Heron'],['माछा','fish'],'चेपागाँडा र शङ्खेकिरा बढी लेउ घट्छ; बकुल्लालाई खाना कम हुन्छ'),
   web(['Plants|बिरुवा','Deer|मृग','Boar|बँदेल','Goat|बाख्रा','Leopard|चितुवा','Wolf|ब्वाँसो','Tiger|बाघ'],['Plants','Goat','Wolf','Tiger'],['चितुवा','leopards'],'मृग र बँदेल बढेर बिरुवा धेरै चरिन्छ; माथिल्लो उपभोक्ताको खाना सम्बन्ध बिग्रन्छ')),
  lo(11,'A',circuitLong(true),circuitLong(false),energyBill),
  lo(10,'U',
   Q('एक्स रे र अल्ट्रासाउन्डको प्रयोगले रोग पहिचान कसरी सजिलो भएको छ ? एक एक उदाहरणसहित व्याख्या गर्नुहोस् ।','How have X-ray and ultrasound made the diagnosis of diseases easier? Explain with one example of each.','एक्स रे मासुबाट छिर्छ, हाडमा रोकिन्छ (१); भाँचिएको हाड हेर्न (१); अल्ट्रासाउन्ड अङ्गबाट परावर्तित भई चित्र बन्छ (१); गर्भको बच्चा/पत्थरी हेर्न (१)'),
   Q('ट्रान्सभर्स र लङ्गिच्युडिनल तरङ्गबिच चारओटा भिन्नता लेख्नुहोस् ।','Write four differences between transverse and longitudinal waves.','कणको कम्पन दिशा लम्ब/समानान्तर; क्रेस्ट–ट्रफ/कम्प्रेसन–रेयरफ्याक्सन; प्रकाश/ध्वनि; ठोस र सतहमा/सबै माध्यममा (प्रत्येक १)'),
   Q('विद्युत् चुम्बकीय तरङ्गका चारओटा विशेषता लेख्नुहोस् ।','Write four characteristics of electromagnetic waves.','माध्यम चाहिँदैन; शून्यमा 3 × 10^{8} m/s मा हिँड्छ; ट्रान्सभर्स हुन्छ; आवृत्ति बढ्दा तरङ्ग लम्बाइ घट्छ (प्रत्येक १)'),
   Q('रेडियो तरङ्ग, माइक्रोवेभ, इन्फ्रारेड र अल्ट्राभायोलेट किरणका एक एकओटा उपयोग लेख्नुहोस् ।','Write one use each of radio waves, microwaves, infrared and ultraviolet rays.','प्रसारण; खाना तताउन/राडार; रिमोट कन्ट्रोल; पानी/उपकरण निर्मलीकरण (प्रत्येक १)')),
  lo(9,'H',
   Q('नेपालमा वर्षको लगभग 300 दिन घाम लाग्छ, धेरै नदीनाला छन् र लगभग 66% मानिस कृषि पेसामा आश्रित छन् ।','Nepal gets sunshine for about 300 days a year, has many rivers, and about 66% of its people depend on agriculture.',null,{parts:[P('नेपालका लागि उपयुक्त हुने कुनै दुई वैकल्पिक ऊर्जाका स्रोत सुझाव दिनुहोस् ।','Suggest any two alternative sources of energy suitable for Nepal.','सौर्य ऊर्जा (१); बायो ग्याँस वा साना जलविद्युत् (१)',2),P('तपाईँका सुझाव कार्यान्वयन योग्य छन् भन्ने कुरा कसरी पुष्टि गर्नुहुन्छ ?','How can you justify that your suggestions are applicable?','300 दिन घाम उपलब्ध छ (१); कृषि र पशुपालनबाट गोबर/जैविक पदार्थ सजिलै पाइन्छ (१)',2)]}),
   Q('एउटा गाउँमा खाना पकाउन दाउरा मात्र प्रयोग हुन्छ । त्यहाँ हरेक घरमा गाईवस्तु छन् ।','A village uses only firewood for cooking. Every house there has cattle.',null,{parts:[P('दाउराको सट्टा कुन ऊर्जा उपयुक्त हुन्छ र किन ?','Which energy is suitable instead of firewood and why?','बायो ग्याँस (१); गोबर सजिलै पाइन्छ (१)',2),P('यसबाट वातावरण र स्वास्थ्यमा हुने दुई फाइदा विश्लेषण गर्नुहोस् ।','Analyse two benefits to the environment and health.','वन विनाश घट्छ (१); धुवाँ घटी श्वासप्रश्वासका रोग घट्छन् (१)',2)]}),
   Q('पेट्रोलियम पदार्थको मूल्य बर्सेनि बढिरहेको छ र यसको भण्डार सीमित छ ।','The price of petroleum products increases every year and their reserve is limited.',null,{parts:[P('ऊर्जा सङ्कट समाधान गर्न दुई उपाय सुझाउनुहोस् ।','Suggest two ways to solve the energy crisis.','विद्युतीय सवारी/वैकल्पिक ऊर्जा बढाउने (१); ऊर्जा बचत र सार्वजनिक यातायात प्रयोग गर्ने (१)',2),P('तपाईँका उपाय नेपालमा किन सम्भव छन्, तर्क दिनुहोस् ।','Why are your measures possible in Nepal? Give reasons.','जलविद्युत्‌को सम्भावना धेरै छ (१); इन्धन आयात खर्च घट्छ (१)',2)]}),
   Q('सूर्यलाई पृथ्वीमा उपलब्ध प्रायः सबै ऊर्जाको मूल स्रोत मानिन्छ ।','The sun is considered the main source of almost all energy available on the earth.',null,{parts:[P('सूर्यमा ऊर्जा कसरी उत्पन्न हुन्छ ?','How is energy produced in the sun?','हाइड्रोजनका न्युक्लियस मिली हिलियम बन्छ (१); घटेको पिण्ड ऊर्जामा बदलिन्छ (थर्मोन्युक्लियर फ्युजन) (१)',2),P('जलविद्युत् र जीवावशेष इन्धनको ऊर्जा पनि सूर्यबाटै आएको हो, प्रमाणित गर्नुहोस् ।','Justify that the energy of hydropower and fossil fuels also comes from the sun.','सूर्यको तापले जलचक्र चल्छ (१); बिरुवाले प्रकाश संश्लेषणबाट सञ्चित ऊर्जा नै जीवावशेष इन्धन बनेको हो (१)',2)]})),
  lo(14,'U',metalAtom,nonmetalAtom,bondLong,isoLong),
  lo(19,'A',
   Q('एक किसानले तरकारीबारीमा वर्षौँदेखि रासायनिक मल र विषादी मात्र प्रयोग गर्दा माटो कडा भयो र उत्पादन घट्यो । उनलाई उत्पादन बढाउन कुनै चार सुझाव दिनुहोस् ।','A farmer has used only chemical fertilizers and pesticides in a vegetable field for years. The soil has become hard and production has decreased. Give any four suggestions to improve production.','कम्पोस्ट/गोबर मल थप्ने; माटो जाँच गरी सन्तुलित NPK दिने; बाली चक्र र कोसेबाली लगाउने; जैविक विषादी प्रयोग गर्ने (प्रत्येक १)'),
   Q('एउटा गाउँमा विषादी छर्ने किसान बारम्बार बिरामी हुन्छन् । विषादी सुरक्षित रूपमा प्रयोग गर्न चार उपाय सुझाउनुहोस् ।','Farmers of a village often fall ill after spraying pesticide. Suggest four ways of using pesticides safely.','मास्क, पञ्जा लगाउने; हावाको दिशातिर छर्ने; तोकिएको मात्रा मात्र; साबुनले नुहाउने/खानेकुराबाट टाढा राख्ने (प्रत्येक १)'),
   Q('तपाईँको विद्यालयको बगैँचामा बोट सानो, पात पहेँलो र फूल कम छ । N, P र K को भूमिकाका आधारमा उपचार योजना बनाउनुहोस् ।','Plants of your school garden are small with yellow leaves and few flowers. Prepare a treatment plan based on the roles of N, P and K.','N ले पात–डाँठ (१); P ले जरा–फूल (१); K ले रोगसँग लड्ने क्षमता (१); माटो जाँची सन्तुलित मात्रामा दिने (१)'),
   Q('रासायनिक मलको अत्यधिक प्रयोगले पर्ने दुई असर र त्यसका दुई विकल्प लेख्नुहोस् ।','Write two effects of excessive use of chemical fertilizers and two alternatives to them.','माटो अम्लीय/कडा हुने (१); पानी प्रदूषण/युट्रोफिकेसन (१); कम्पोस्ट मल (१); हरियो मल/कोसेबाली (१)'))]}]};
