/** Shared frame of the Class 6, 7 and 8 Social Studies and Human Value Education papers: one CDC 2083
 * grid (20 questions, 50 marks) with the question order of its Class 8 model question.
 * CDC counts Knowledge and Understanding together; that share is stored under K. */
export const Q=(ne,a,x={})=>({ne,a,...x});
const units=[[1,4],[2,5],[3,6],[4,5],[5,8],[6,7],[7,8],[8,3],[9,4]];
const plan={vs:[[1,'K'],[2,'K'],[2,'A'],[3,'K'],[4,'A'],[4,'H'],[6,'K'],[6,'A'],[9,'H']],short:[[1,'K'],[2,'A'],[4,'K'],[5,'H'],[7,'K'],[8,'H'],[9,'A']],long:[[3,'H'],[5,'K'],[6,'K'],[7,'A']]};
const mark={vs:1,short:3,long:5};
const need=(t,list)=>{if(list.length!==plan[t].length||list.some(x=>x.length<3))throw Error('social slots '+t);return list.map((v,i)=>({u:plan[t][i][0],l:plan[t][i][1],t,m:mark[t],v}));};
const religious=['पशुपतिनाथ','लुम्बिनी','मुक्तिनाथ','जनकपुरधाम','हलेसी महादेव'],rivers=['कोसी नदी','गण्डकी नदी','कर्णाली नदी','महाकाली नदी'],lakes=['रारा ताल','फेवा ताल','शे–फोक्सुन्डो ताल','तिलिचो ताल'],peaks=['सगरमाथा','अन्नपूर्ण हिमाल','धौलागिरि हिमाल','कञ्चनजङ्घा हिमाल'],parks=['चितवन राष्ट्रिय निकुञ्ज','बर्दिया राष्ट्रिय निकुञ्ज','लाङटाङ राष्ट्रिय निकुञ्ज','रारा राष्ट्रिय निकुञ्ज'],highways=['पूर्व–पश्चिम महेन्द्र राजमार्ग','पृथ्वी राजमार्ग'],cities=['काठमाडौँ','पोखरा','विराटनगर','नेपालगन्ज','धनगढी'];
export const mapNepal=t=>{const x=t.shuffle([religious,rivers,lakes,peaks,parks,highways,cities]).slice(0,3).map(t.pick);
 return Q(`पृष्ठ भरिने गरी नेपालको नक्सा बनाई ${x[0]}, ${x[1]} र ${x[2]}लाई उपयुक्त सङ्केतमा देखाउनुहोस् ।`,'नेपालको मिल्दो नक्सा (२); तीन तथ्य सही स्थानमा सङ्केतसहित (प्रत्येक १)');};
export const mapOwn=t=>{const [n,l]=t.pick([['धार्मिक स्थल','नदी'],['ताल','राष्ट्रिय निकुञ्ज'],['हिमाल','सहर'],['पर्यटकीय स्थल','राजमार्ग']]);
 return Q(`पृष्ठ भरिने गरी नेपालको नक्सा बनाई आफू बसेको प्रदेशमा पर्ने कुनै एक ${n} र एक ${l} सङ्केतमा देखाउनुहोस् ।`,'नेपालको मिल्दो नक्सा (२); प्रदेशको सही स्थान (१); दुई तथ्य सङ्केतसहित (२)');};
export const basicSocial=(grade,vs,short,long)=>({key:`g${grade}-social`,grade,subject:'social',lang:'ne',digits:'ne',titleNe:'सामाजिक अध्ययन तथा मानव मूल्य शिक्षा',titleEn:'Social Studies and Human Value Education',fullMarks:50,timeNe:'२ घण्टा',timeEn:'2 hours',
 allNe:'सबै प्रश्नहरू अनिवार्य छन् ।',source:'CDC: कक्षा ६–८ सामाजिक अध्ययन तथा मानव मूल्य शिक्षा विशिष्टीकरण तालिका र कक्षा ८ को नमुना प्रश्न'+(grade===8?'':` (उही ढाँचामा कक्षा ${grade===6?'६':'७'} को पाठ्यवस्तु)`),gridYear:'२०८३',levelNames:{K:'ज्ञान र बोध',A:'प्रयोग र सिर्जनात्मक सिप',H:'उच्च दक्षता'},
 unitNames:{1:'हामी र हाम्रो समाज',2:'हाम्रा मानव मूल्यमान्यता',3:'नागरिक चेतना',4:'सामाजिक समस्या, विकृति र समाधान',5:'हाम्रो विगत',6:'हाम्रा आर्थिक क्रियाकलाप',7:'हाम्रो पृथ्वी',8:'जनसङ्ख्या र यसको व्यवस्थापन',9:'हाम्रो अन्तर्राष्ट्रिय सम्बन्ध र सहयोग'},
 grid:{count:20,levels:{K:23,U:0,A:14,H:13},levelTolerance:0,units:Object.fromEntries(units),unitTolerance:0,types:{vs:[4,0,3,2],short:[3,0,2,2],long:[2,0,1,1]}},
 sections:[{ne:'समूह (क)',instrNe:'अति छोटो उत्तर आउने प्रश्नहरू',calc:'9 × 1 = 9',marks:9,numbering:'continue',slots:need('vs',vs)},
  {ne:'समूह (ख)',instrNe:'छोटो उत्तर आउने प्रश्नहरू',calc:'7 × 3 = 21',marks:21,numbering:'continue',slots:need('short',short)},
  {ne:'समूह (ग)',instrNe:'लामो उत्तर आउने प्रश्नहरू',calc:'4 × 5 = 20',marks:20,numbering:'continue',slots:need('long',long)}]});
