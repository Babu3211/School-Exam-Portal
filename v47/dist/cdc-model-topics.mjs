/** What a teacher can tick when a paper is made only from the taught part.
 * Science, Social and Creative Arts: the CDC units. Mathematics: the topic of every question of the
 * model paper. Nepali and English: textbook lessons (seen texts) and language skills. */
const range=n=>Array.from({length:n},(_,i)=>i+1);
const ne=s=>String(s).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);

/** Topic of every slot, in the order of the slots. A list gives one topic to each variant. */
const MATH={
 6:['समूह','म.स., ल.स. र सरलीकरण','भिन्न र दशमलव',['ऐकिक नियम र प्रतिशत','नाफा र नोक्सान'],['परिमिति र क्षेत्रफल','षड्मुखाको आयतन'],'स्तम्भ चित्र','बीजीय पद र असमानता','बीजीय अभिव्यञ्जक','एक चलयुक्त समीकरण','रेखा, कोणको रचना र ठोस वस्तु','रेखा र त्रिभुजका कोणहरू','निर्देशाङ्क र टेसेलेसन'],
 7:['समूह','पूर्ण सङ्ख्या, वर्ग, घन र म.स.','भिन्न र आनुपातिक सङ्ख्या','नाफा र नोक्सान','सतहको क्षेत्रफल र आयतन','बहुस्तम्भ चित्र','बीजीय अभिव्यञ्जक','घाताङ्क','असमानता र रेखीय समीकरण','निर्देशाङ्क, परावर्तन र स्थानान्तरण','कोण र त्रिभुजको रचना','स्केल ड्रइङ, सममिति र ठोस वस्तु'],
 8:['समूह','नाफा, नोक्सान र छुट','साधारण ब्याज र अनुपात','वैज्ञानिक सङ्केत, आनुपातिक सङ्ख्या र द्विआधार पद्धति','क्षेत्रफल र परिमिति','घाताङ्क र बीजीय भिन्न','युगपत् रेखीय समीकरण','खण्डीकरण, म.स. र वर्ग समीकरण','समानान्तर रेखा र कोण','चतुर्भुजको रचना र त्रिभुजको अनुरूपता','दिशास्थिति, परिक्रमण र टेसेलेसन','औसत र वृत्तचित्र'],
 9:['समूह','आयकर र कमिसन','लाभांश र बोनस','घरायसी अङ्कगणित','चार भित्ताको क्षेत्रफल','बेलना','प्रिज्म','अनुक्रम','म.स., ल.स. र घाताङ्क','युगपत् रेखीय समीकरण','त्रिभुज','समानान्तर चतुर्भुज','वृत्त','केन्द्रीय प्रवृत्तिका मापन','सम्भाव्यता','त्रिकोणमिति'],
 10:['समूह','चक्रीय ब्याज','चक्रीय ह्रास र जनसङ्ख्या वृद्धि','मुद्रा विनिमय','पिरामिड','संयुक्त ठोस वस्तु','क्षेत्रमितिका व्यावहारिक समस्या','अनुक्रम र श्रेणी','वर्ग समीकरण','घाताङ्क र बीजीय भिन्न','त्रिभुज र चतुर्भुजको क्षेत्रफल','वृत्त','ज्यामितीय रचना','त्रिकोणमिति (उचाइ र दुरी)','केन्द्रीय प्रवृत्तिका मापन','सम्भाव्यता']};
const LESSON='lesson',GRAMMAR='grammar';
const NEPALI_BASIC=['शब्दको अर्थ','पर्यायवाची, विपरीतार्थी र अन्य शब्द','उखान, टुक्का र वाक्यमा प्रयोग','शुद्ध शब्द','वाक्य शुद्धीकरण','पदवर्ग','काल र भाव','वाक्य परिवर्तन',LESSON,'नपढेको गद्यांश (अदृष्टांश)',LESSON,'जीवनी, कथा वा संवाद लेखन','चिठी र बधाई पत्र',LESSON,LESSON,LESSON,'निबन्ध'];
const NEPALI_SECONDARY=['शब्दको अर्थ','पर्यायवाची, विपरीतार्थी र अन्य शब्द','उखान, टुक्का र पारिभाषिक शब्द','वर्णविन्यास','पदवर्ग','शब्दनिर्माण','काल','भाव (अर्थ)','वाक्य परिवर्तन',LESSON,'नपढेको गद्यांश (अदृष्टांश)','जीवनी, कथा वा वादविवाद लेखन','चिठी र व्यावहारिक लेखन',LESSON,LESSON,LESSON,LESSON,LESSON,LESSON,'निबन्ध'];
const ENGLISH={
 6:[LESSON,LESSON,'Unseen text: true or false','Unseen passage','Punctuation','Guided writing','Free writing',GRAMMAR],
 7:[LESSON,LESSON,'Unseen text: true or false','Unseen passage','Punctuation','Guided writing','Free writing',GRAMMAR,'Grammar: cloze test'],
 9:[LESSON,LESSON,'Unseen text: news story','Unseen passage','Guided writing I','Guided writing II','Free writing I','Free writing II',GRAMMAR,'Grammar: cloze test']};
ENGLISH[8]=ENGLISH[7];ENGLISH[10]=ENGLISH[9];

/** Lesson names of the CDC Nepali textbooks. */
const NEPALI_LESSONS={
 6:['मातृभूमिको आवाज','कुमार यवक्रीत','नेपाली संस्कृति','छोरालाई चिठी','सङ्गीतकार अम्बर गुरुङ','चम्किला अनुहारहरू','सम्पत्तिभन्दा स्वास्थ्य ठुलो','मेरा रहर','जाग जाग','आशाको दियो','सहभागिताका लागि निवेदन','थोमस एल्भा एडिसन','लाग्दछ मलाई रमाइलो','वनभोज','पानीको कथा','मायाको घर'],
 7:['मेरो देश','तितो बोली सच्चा गुण','स्वरोजगारको महत्त्व','साहित्यकार भूपी शेरचन','स्वस्थ जीवनका लागि योग','भाइलाई चिठी','परिकल्पना','सिर्जनाका कोपिला','आमा','अवसरको सदुपयोग','अबोध','मदर टेरेसा','जेष्ठ नागरिकहरूप्रति हाम्रो दायित्व','कालीगण्डकीको किनारै किनार','वसन्त','गुरुको सम्मान','स्थायी बास'],
 8:['सहिदहरूको सम्झनामा','साकार सपना','स्वामी प्रपन्नाचार्य','व्यावसायिक चिठी','मानव अधिकार','अमर पुत्र','पदमार्ग','फर्क आफ्नै देश','नेपालको वैदेशिक व्यापार','हजुरआमाको जन्मोत्सव','एकजोर जुत्ता','जुन्को ताबेई','प्यारो प्रकृति','शैक्षिक भ्रमण','से गुम्बाको सुन्दरता','सम्पादकलाई चिठी','डल्ले खोला'],
 9:['मेघ बिजुली विवाह','स्वाद','करेसाबारी','निवेदन','सत्यमोहन जोशी','पर्यावरण सन्तुलन','कालजित र अजङ्गको राक्षसको कथा','सारङ्गीमा देश','कञ्चनजङ्घालाई नियाल्दा','व्यक्तित्व विकासमा विद्यालयको भूमिका','समय पीडा','माइकल फेराडे','कार्यालयीय चिठी','नेपाली लोकबाजा','आमाको तस्बिर','भविष्य निर्माण'],
 10:['उज्यालो यात्रा','घरझगडा','चिकित्सा विज्ञान र आयुर्वेद चिकित्सा','यस्तो कहिल्यै नहोस्','लक्ष्मीप्रसाद देवकोटा','अधिकार ठुलो कि कर्तव्य ठुलो ?','शत्रु','नेपाली हाम्रो श्रम र सिप','मेरो देशको शिक्षा','व्यावसायिक चिठी','कर्तव्य','पाब्लो पिकासो','पख्नोस्','घरको माया','गाउँमाथि एउटा कविता','आयाम','सन्दुक रुइत']};
/** Seen English texts of the first two questions: [unit, name] in the order of the variants. */
const ENGLISH_LESSONS={
 6:[[[2,'Where Go the Boats'],[15,'The Arrow and the Song'],[10,'Rules at Central Zoo'],[9,'Rara Lake']],[[5,'The Monkeys Go Fasting'],[5,'History of Computers'],[15,'The Musicians of Ilam'],[6,'Volleyball: Our National Game'],[11,'Mobile Phones: Uses and Abuses']]],
 7:[[[12,'Wonderful World'],[13,'The Echoing Green'],[3,'Letter to the Editor'],[11,'Kathmandu']],[[11,'Dr. Sanduk Ruit'],[8,'Anuradha Koirala'],[5,'Food Habits'],[19,'Elephants'],[4,'Some Festivals of Nepal']]],
 8:[[[17,'From a Railway Carriage'],[5,'Free Birds'],[18,'Long Life'],[4,'A Diary Entry']],[[11,'Sir Isaac Newton'],[3,'Public Announcements'],[8,'Having Fun'],[7,'Migration'],[4,'A Visit to Mustang']]],
 9:[[[4,'Crossing the Bar'],[1,'Stopping by Woods on a Snowy Evening'],[10,'Up-Hill'],[9,'Leisure']],[[18,'Wright Brothers'],[15,'The Rautes'],[12,'Paulo Coelho'],[16,'Wimbledon']]],
 10:[[[8,'Climbing'],[4,'Leave this Chanting and Singing'],[12,'Composed upon Westminster Bridge'],[16,'If']],[[9,'Pratap Malla'],[16,'Walt Disney'],[15,'Sugarloaf Mountain'],[2,'Battle of the Oranges']]]};
const G=(...x)=>x.map(y=>'Grammar: '+y);
/** Names of the question pools of the grammar question, in the order of its pools. */
const POOLS={
 6:G('articles','prepositions','tenses','connectives','comparison of adjectives','negatives','questions','nouns','modal verbs','used to and imperatives'),
 7:G('tenses','negatives','questions','reported speech','subject-verb agreement'),
 8:G('question tags','tenses','negatives and questions','reported speech','voice'),
 9:G('question tags','negatives','wh-questions','tenses','voice','reported speech')};
POOLS[10]=POOLS[9];

const flat=spec=>spec.sections.flatMap(s=>s.slots);
const labels=spec=>spec.subject==='math'?MATH[spec.grade]:spec.subject==='english'?ENGLISH[spec.grade]:spec.grade<9?NEPALI_BASIC:NEPALI_SECONDARY;
const lessonId=n=>'lesson-'+n;
const englishLesson=x=>`Unit ${x[0]} – ${x[1]}`;
/** true when the topics are the CDC units themselves. */
export const byUnit=spec=>['science','social','creative'].includes(spec.subject);

/** Groups of ticks for the page: [{title, topics:[{id,name}]}]. */
export function topicGroups(spec){
 if(byUnit(spec))return [{title:'एकाइ',topics:Object.entries(spec.unitNames).map(([u,name],i)=>({id:'unit-'+u,name:ne(i+1)+'. '+name}))}];
 const names=labels(spec);
 if(spec.subject==='math'){
  const area=new Map();
  flat(spec).forEach((slot,i)=>{const set=area.get(slot.u)||new Set();[].concat(names[i]).forEach(x=>set.add(x));area.set(slot.u,set);});
  return [...area].sort((a,b)=>a[0]-b[0]).map(([u,set])=>({title:spec.unitNames[u].replace(/ \(.*/,''),topics:[...set].map(x=>({id:x,name:x}))}));
 }
 const skills=names.flatMap(x=>x===LESSON?[]:x===GRAMMAR?POOLS[spec.grade]:[x]).map(x=>({id:x,name:x}));
 if(spec.subject==='nepali')return [{title:'पाठ',topics:range(NEPALI_LESSONS[spec.grade].length).map(n=>({id:lessonId(n),name:ne(n)+'. '+NEPALI_LESSONS[spec.grade][n-1]}))},{title:'व्याकरण र लेखन',topics:skills}];
 return [{title:'Textbook lessons',topics:ENGLISH_LESSONS[spec.grade].flat().sort((a,b)=>a[0]-b[0]).map(x=>({id:englishLesson(x),name:englishLesson(x)}))},{title:'Language skills',topics:skills}];
}
export const allTopics=spec=>topicGroups(spec).flatMap(g=>g.topics.map(t=>t.id));

const single=x=>({...x,head:x.head?.replace(/कुनै एक(को)? ?/,'')});
/** Two lessons joined in one question ("answer any one", or two texts) are taken apart, so that
 * a question never needs a lesson that was not taught. */
function pairs(variants,has){
 const halves=variants.flatMap((v,i)=>(v.either||v.parts).flatMap((x,j)=>has(v.tag[j])?[{v,i,j,x,tag:v.tag[j]}]:[])),out=[];
 const join=(a,b)=>{const list=b?[a,b]:[a],key=a.v.either?'either':'parts',q={...a.v,tag:list.map(h=>h.tag),[key]:list.map(h=>h.x)};if(!b&&key==='parts')delete q.mark;return b?q:single(q);};
 for(const a of halves)for(const b of halves)if((a.i<b.i&&a.tag!==b.tag)||(a.i===b.i&&a.j<b.j))out.push({id:a.i+a.j*50+'-'+(b.i+b.j*50),q:join(a,b),uses:[a.i+'/'+a.j,b.i+'/'+b.j]});
 return out.length?out:halves.map(a=>({id:a.i+a.j*50+'-',q:join(a),uses:[a.i+'/'+a.j]}));
}
/** Every variant of a slot that belongs to the ticked topics: [{id, q, uses}]. */
export function openVariants(spec,index,slot,chosen){
 const plain=slot.v.map((q,i)=>({id:String(i),q,uses:[String(i)]}));
 if(byUnit(spec))return chosen.has('unit-'+slot.u)?plain:[];
 const name=labels(spec)[index];
 if(name===GRAMMAR){
  const pools=POOLS[spec.grade].map((x,i)=>chosen.has(x)?i:-1).filter(i=>i>=0);
  return pools.length?slot.v.map((v,i)=>{const q=v.only(pools);return {id:String(i),q,m:q.marks,uses:[]};}):[];
 }
 if(name!==LESSON)return plain.filter((_,i)=>chosen.has(Array.isArray(name)?name[i]:name));
 if(spec.subject==='english')return plain.filter((_,i)=>chosen.has(englishLesson(ENGLISH_LESSONS[spec.grade][index][i])));
 const has=n=>chosen.has(lessonId(n));
 return slot.v[0].tag.length===2?pairs(slot.v,has):plain.filter((_,i)=>has(slot.v[i].tag[0]));
}
