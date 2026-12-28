// The two schedules of विद्यालय सामाजिक परीक्षण मापदण्ड, २०७८ (Ministry of Education, Science and Technology):
// 1, what the management committee gives the social audit committee, and 2, the report with its hundred marks.
// A place {k, auto} shows what a person typed under k, or what the portal knows. Marks are always the committee's own;
// the portal only suggests one where the standard turns on a figure it holds.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {ascii,headMatrix,journalLines,nepaliDigits as ne,partyKey,rupees,sortVouchers,sourceColumn} from './accounts-core.mjs';
import {assetKind} from './accounts-autofill.mjs';
import {itemLedger,qtyText} from './accounts-stock.mjs';
import {berujuTotals} from './accounts-year-end.mjs';

const R=n=>({money:n}),total=cells=>Object.assign(cells,{total:true}),long=(k,auto='')=>({k,auto,long:true}),cell=(k,auto='')=>({k,auto});
export const SOCIAL_SOURCES=Object.freeze([['current','सशर्त चालु अनुदान'],['capital','सशर्त पुँजीगत अनुदान'],['equal','समानीकरण अनुदान'],['province','प्रदेश सरकारको अनुदान'],['local','स्थानीय तहको अनुदान'],['internal','विद्यालयको आन्तरिक आम्दानी'],['org','अन्य संघ संस्थाबाट प्राप्त'],['donation','चन्दा / दान'],['other','अन्य']]);

// ---------- what the portal knows ----------
const girl=s=>/^(?:f|female|girl|छात्रा|महिला)/i.test(String(s.gender??'').trim());
const birth=s=>/^(\d{4})[-/.](\d{1,2})/.exec(ascii(s.dob??'').trim());
// Completed years on the first day of the school year. Class 1 is for a child of five, class 2 for six, and so on.
export function classTable(students,schoolYear){
 const row=(name,list,age)=>{const known=list.filter(s=>birth(s)).map(s=>{const m=birth(s);return schoolYear-+m[1]-(+m[2]>1?1:0)});return {name,girls:list.filter(girl).length,all:list.length,under:age==null?null:known.filter(a=>a<age).length,over:age==null?null:known.filter(a=>a>age).length,unknown:list.length-known.length}};
 const early=SCHOOL_CLASSES.filter(c=>!/^\d+$/.test(c)),of=c=>students.filter(s=>String(s.class)===c);
 return [row('प्रारम्भिक बालकक्षा',early.flatMap(of),null),...Array.from({length:12},(_,i)=>row(ne(i+1),of(String(i+1)),i+5))];
}
// Money by source: the same entries as form 27, so both totals agree with it.
export function sourceTable(book,vouchers){
 const t=Object.fromEntries(SOCIAL_SOURCES.map(([k])=>[k,{got:0,spent:0}])),put=(kind,key)=>{for(const r of headMatrix(book,vouchers,kind))for(const [s,n] of Object.entries(r.sources)){const c=sourceColumn(s,r.head),to=t[c]??t.other;to[key]+=n}};
 put('income','got');put('expense','spent');return t;
}
// Midday meal: its own activity code of the grant, or a head named after it.
export function mealMoney(book,vouchers){
 const heads=new Map([...book.heads.income,...book.heads.expense].map(h=>[h.id,h.name])),r={local:0,other:0,spent:0};
 for(const v of vouchers)if(v.status!=='cancelled')for(const l of journalLines(v)){if(!l.headId||!(ascii(v.activityCode??'').trim()==='2.7.11.1'||/खाजा/.test(heads.get(l.headId)??'')))continue;if(l.acct.startsWith('inc:'))r[['org','donation','other','internal'].includes(l.source)?'other':'local']+=l.cr-l.dr;else r.spent+=l.dr-l.cr}
 return r;
}
const money=n=>n?'रु. '+rupees(n):'';
function furniture(stock){return (stock?.items??[]).filter(i=>i.kind==='nonconsumable'&&assetKind(i)==='furniture').map(i=>i.name+' '+ne(qtyText(itemLedger(stock,i.id).qty))+' '+i.unit).slice(0,10).join(', ')}
function known({book,vouchers,stock,land=[],facts,schoolYear}){
 const s=facts?.students??[],marks=facts?.marks??{},plots=land.filter(x=>x.kitta||x.area||x.landCost),houses=land.filter(x=>x.building||x.buildingCost),avg=Object.values(marks).filter(m=>m.full),of=l=>{const full=l.reduce((a,m)=>a+m.full,0);return full?Math.round(l.reduce((a,m)=>a+m.got,0)*1000/full)/10:null};
 return {classes:classTable(s,schoolYear),students:s.length,days:facts?.days??null,marks,average:of(avg),land:plots.map(x=>[x.kitta&&'कित्ता नं. '+ne(x.kitta),x.area&&'क्षेत्रफल '+ne(x.area),[x.local,x.ward&&'वडा '+ne(x.ward)].filter(Boolean).join(' ')].filter(Boolean).join(', ')).join('; '),houses:houses.length?'भवन '+ne(houses.length):'',furniture:furniture(stock),meal:mealMoney(book,vouchers),mealPupils:s.filter(x=>!/^([6-9]|1[0-2])$/.test(String(x.class))).length};
}
const pct=n=>n==null?'':ne(n)+'%';

// ---------- schedule 1 ----------
export function socialOne(x){
 const a=known(x),src=sourceTable(x.book,x.vouchers),lines=(id,names,cols)=>names.map((name,i)=>[ne(i+1),name,...cols.map(c=>{const [key,auto]=Array.isArray(c)?[c[0],c[1][i]??'']:[c,''];return long((id==='b'?'p_':'')+id+(i+1)+'_'+key,auto)})]);
 const known5=a.classes,got=known5.some(r=>r.all),show=n=>n==null?'':got?ne(n):'',unknown=known5.slice(1).reduce((s,r)=>s+r.unknown,0),sum=k=>known5.reduce((s,r)=>s+(r[k]??0),0);
 const helped=sortVouchers(x.vouchers).filter(v=>v.status!=='cancelled'&&v.type==='income'&&['org','donation'].includes(v.source)&&v.party),givers=new Map();for(const v of helped){const g=givers.get(partyKey(v.party))??{name:v.party,n:0,from:v.date,to:v.date};g.n+=v.amount;g.to=v.date;givers.set(partyKey(v.party),g)}
 const gave=[...givers.values()].slice(0,20),span=g=>g.from===g.to?ne(g.from):ne(g.from)+' देखि '+ne(g.to),t=Object.values(src),classesWith=known5.slice(1).filter(r=>r.all).map(r=>r.name);
 return {id:'social1',form:'अनुसूची १',title:'विद्यालय व्यवस्थापन समितिले सामाजिक परीक्षण समितिलाई उपलब्ध गराउने विवरण',sign:['तयार गर्ने','प्रधानाध्यापक','वि.व्य.स. अध्यक्ष'],blocks:[
  {h:'क. संस्थागत बैठक एवं निर्णय र निर्णय कार्यान्वयनको अवस्था',table:{headers:['क्र.सं.','विषय','कार्यान्वयनको अवस्था','हुन नसकेको भए कारण','कैफियत'],rows:lines('a',['विद्यालय व्यवस्थापन समिति बैठक सङ्ख्या र महत्वपूर्ण निर्णयहरू','शिक्षक अभिभावक संघ बैठक सङ्ख्या र महत्वपूर्ण निर्णय','शिक्षक स्टाफ बैठक सङ्ख्या र महत्वपूर्ण निर्णय','सामाजिक परीक्षण समिति बैठक सङ्ख्या र दिइएका प्रमुख सुझावहरू','अभिभावक भेला सङ्ख्या र निर्णयहरू','विद्यालयसँग सम्बन्धित योजना'],['state','why','note'])}},
  {h:'ख. विद्यालयको सम्पत्ति र उपयोग',table:{headers:['क्र.सं.','सम्पत्ति','विवरण','उपयोगको अवस्था','कैफियत'],rows:lines('b',['विद्यालयको नाममा रहेको जग्गा विवरण','भवन सङ्ख्या, कोठा सङ्ख्या','खेल मैदान','शौचालय','पुस्तकालय','प्रयोगशाला','इन्टरनेट सुविधा','शैक्षिक सामग्री','उपलब्ध फर्निचर','दिवा खाजा पूर्वाधार'],[['detail',[a.land,a.houses,'','','','','','',a.furniture]],'use','note'])}},
  {h:'ग. पारदर्शिताका लागि सम्पादित कार्यहरू',table:{headers:['क्र.सं.','क्रियाकलाप','सङ्ख्या','समावेश भएका प्रमुख विषय','कैफियत'],rows:lines('c',['विद्यालयबाट प्रकाशित स्मारिका, ब्रोसियर','सूचनापाटी','गुनासो पेटिका','विद्यालय क्षेत्रभित्र डिस्प्ले गरिएका सामग्री'],['count','topics','note'])}},
  {h:'घ. विद्यालय सेवा क्षेत्रसँग सम्बन्धित',table:{headers:['क्र.सं.','विद्यालयको सेवा क्षेत्र','विद्यालय उमेर समूह','कैफियत'],rows:[
   ['१','कूल जनसङ्ख्या',{list:[['पुरुष',cell('p_d_male')],['महिला',cell('p_d_female')],['अन्य',cell('p_d_other')]]},''],['','',{list:[['विद्यालय आएका बालबालिका सङ्ख्या',cell('d_in',got?ne(a.students):'')],['भर्ना नभएका बालिका',cell('d_outg')],['भर्ना नभएका बालक',cell('d_outb')]]},cell('d_note1')],
   ['२','सेवा क्षेत्रमा रहेका सामुदायिक अध्ययन केन्द्र एवं अन्य शैक्षिक संस्थाहरूको नाम र विद्यालयसँगको दुरी',long('p_d_centres'),cell('d_note2')]]}},
  {h:'ङ. विद्यालयमा भएको विद्यार्थी विवरण / तथ्याङ्क अद्यावधिक गरेको अवस्था',table:{headers:['कक्षा','कक्षागत विद्यार्थी विवरण — छात्रा','कक्षागत विद्यार्थी विवरण — जम्मा','तोकिएको उमेरभन्दा कम उमेरका विद्यार्थी सङ्ख्या','तोकिएको उमेरभन्दा बढी उमेरका विद्यार्थी सङ्ख्या'],rows:known5.map(r=>[r.name,show(r.girls),show(r.all),show(r.under),show(r.over)]),foot:['जम्मा',show(sum('girls')),show(sum('all')),show(sum('under')),show(sum('over'))]},note:got?'उमेर शैक्षिक सत्रको सुरुमा पूरा भएको वर्ष हो (कक्षा १ का लागि ५ वर्ष)।'+(unknown?' जन्म मिति नभएका '+ne(unknown)+' जना उमेरमा गनिएका छैनन्।':''):''},
  {h:'च. शिक्षण सिकाइ र उपलब्धि',table:{headers:['क्र.सं.','विषय','कक्षा विवरण','विद्यार्थीको औसत सिकाइ उपलब्धि'],rows:[['१','कक्षा शिक्षण',cell('f1_class'),cell('f1_avg')],['२','बहुकक्षा बहुवर्ग शिक्षण',cell('f2_class'),cell('f2_avg')],['३','विषयगत शिक्षण',cell('f3_class'),cell('f3_avg')],['४','विशेष शिक्षा / समावेशी स्रोत कक्षा (स्रोत कक्षा सङ्ख्या, अपाङ्गता क्षेत्र)',cell('f4_class'),cell('f4_avg')],
   ['५','समग्र विद्यालयको सिकाइ उपलब्धि (सबै कक्षाका सबै विद्यार्थीको)',cell('f5_class',classesWith.length?'कक्षा '+classesWith[0]+' देखि '+classesWith.at(-1)+' सम्म':''),cell('f5_avg',pct(a.average))]]}},
  {h:'छ. विद्यालय सञ्चालन',table:{headers:['क्र.सं.','विषय','दिन / कार्यक्रम','विशेष उपलब्धि'],rows:lines('g',['विद्यालय खुलेको दिन','पढाइ भएको जम्मा दिन','परीक्षा सञ्चालन भएको दिन','वर्ष दिनमा भएका प्रमुख अतिरिक्त क्रियाकलाप कार्यक्रम','विद्यालय प्रोफाइल (प्रोफाइलमा संलग्न विवरण)','विद्यालयबाट सञ्चालन भएका अन्य कार्यक्रम'],[['days',['',a.days?ne(a.days)+' दिन':'']],'note'])},cell:long('g_epidemic'),label:'महामारी वा अन्य कारणले विद्यालय सञ्चालन हुन नसकेको तर सिकाइ निरन्तर रूपमा सञ्चालन गरेको भए सोको क्रियाकलाप'},
  {h:'ज. विद्यालयको वार्षिक आय व्यय विवरण',table:{headers:['क्र.सं.','आम्दानी / अनुदान शीर्षक','प्राप्त रकम','खर्च रकम','बेरुजु भए नभएको','कैफियत'],rows:SOCIAL_SOURCES.map(([k,name])=>({k,name})).filter(({k})=>src[k].got||src[k].spent||['current','capital','equal','local','internal'].includes(k)).map(({k,name},i)=>[ne(i+1),name,R(src[k].got),R(src[k].spent),cell('h_'+k+'_b'),cell('h_'+k+'_n')]),foot:['','जम्मा',R(t.reduce((s,r)=>s+r.got,0)),R(t.reduce((s,r)=>s+r.spent,0)),'','']},note:'जम्मा रकम वार्षिक आय व्यय विवरण (फा. २७) सँग मिल्छ।'},
  {h:'झ. गत आर्थिक वर्षमा संघ संस्थाबाट भएको सहयोग',table:{headers:['क्र.सं.','सहयोग उपलब्ध गराउने संघ संस्थाको नाम','सहयोगको प्रकार','समयावधि'],rows:Array.from({length:Math.max(3,gave.length+1)},(_,i)=>[ne(i+1),long('i'+(i+1)+'_who',gave[i]?.name),long('i'+(i+1)+'_what',gave[i]?'नगद '+money(gave[i].n):''),cell('i'+(i+1)+'_when',gave[i]?span(gave[i]):'')])}},
  {h:'ञ. विद्यार्थी दिवा खाजा कार्यक्रम',table:{headers:['क्र.सं.','गत वर्षमा दिवा खाजा खाने विद्यार्थी सङ्ख्या','प्राप्त भएको बजेट — स्थानीय तहबाट','प्राप्त भएको बजेट — अन्य स्रोतबाट','वर्षदिनमा खरिद गरिएको खाद्य सामग्री (किलोग्राम / लिटरमा)','लागत'],rows:[['१',cell('j_pupils',a.mealPupils?ne(a.mealPupils):''),cell('j_local',money(a.meal.local)),cell('j_other',money(a.meal.other)),long('j_food'),cell('j_cost',money(a.meal.spent))]]}}
 ]};
}

// ---------- schedule 2 ----------
// [key, subject, full marks, how the standard says to mark]
export const SOCIAL_MARKS=Object.freeze([
 ['१','बैठक र निर्णय कार्यान्वयन',[['1a','विद्यालय व्यवस्थापन समिति, शिक्षक अभिभावक संघ, शिक्षक स्टाफ, खाजा व्यवस्थापन समितिका बैठक बसेको सङ्ख्या',4,'लक्ष्य अनुसार बैठक बसेमा पूर्णाङ्क मानी बढीमा ४ अङ्क'],['1b','विद्यालयमा गठित विभिन्न समितिका बैठकको निर्णयको कार्यान्वयन',4,'सबै निर्णय कार्यान्वयन भएमा पूर्णाङ्क, सोही अनुपातमा अङ्क'],['1c','विद्यालय सुधार योजना / गुरुयोजना निर्माण',2,'अद्यावधिक भएमा २, योजना मात्र भएमा १']]],
 ['२','विद्यालयको नाममा रहेको जग्गा एवं स्रोतको उपयोगको अवस्था',[['2a','भवन, कोठा र फर्निचरको पर्याप्तता र अनुकूलता',3,'पर्याप्त र विद्यार्थी अनुकूल (उचाइ र अपाङ्गताका आधारमा) ३, पर्याप्त २, अपर्याप्त १'],['2b','खेल मैदान र खानेपानीको पर्याप्तता',2,'पर्याप्त २, सामान्य १'],['2c','शौचालय',2,'छात्र छात्राका लागि छुट्टाछुट्टै भएमा २'],['2d','पुस्तकालयको व्यवस्था',1,'उपलब्ध भएमा १'],['2e','प्रयोगशाला (विज्ञान र कम्प्युटर)',2,'दुवै भएमा २, एउटा भएमा १']]],
 ['३','पारदर्शिता सम्बन्धी क्रियाकलाप',[['3a','ब्रोसियर, वेभसाइट, भित्तेसूचना मार्फत सार्वजनिकीकरण',4,'यी माध्यमबाट सार्वजनिक भएमा ४, आंशिक भएमा २'],['3b','सूचनापाटी र सूचना टाँसको व्यवस्था',2,'अद्यावधिक भएमा २, व्यवस्था मात्र भएमा १'],['3c','गुनासो पेटिका, कार्यान्वयन र अभिलेखीकरण',2,'सुनुवाइ संयन्त्र सहित भएमा २, पेटिका मात्र भएमा १'],['3d','आय व्ययको विवरण सार्वजनिक',2,'सार्वजनिक भएमा २, अभिलेख मात्र भएमा १']]],
 ['४','तथ्याङ्क विवरण एवं विद्यालय प्रोफाइलको प्रयोग',[['4a','सम्भाव्य विद्यालय उमेर समूहका जम्मा बालबालिकाको तथ्याङ्क सङ्कलन र अभिलेखीकरण',2,'घरदैलोमै पुगी खण्डीकृत अभिलेख राखेमा २, निकायबाट वा सोधपुछबाट भएमा १'],['4b','भर्ना भएका विद्यार्थीको समष्टिगत अभिलेख तयार गरी IEMIS अद्यावधिक',2,'अद्यावधिक गरी प्रकाशित भएमा २, अद्यावधिक मात्र वा अभिलेख टिपोट भएमा १'],['4c','विद्यालय प्रोफाइल अद्यावधिक',2,'अद्यावधिक गरी IEMIS मा समावेश भएमा २'],['4d','प्रोफाइल सूचनाका आधारमा सुधार योजना अद्यावधिक',2,'योजनामा समावेश भएको आधारमा अङ्कन']]],
 ['५','विद्यालय सञ्चालन / उपलब्धि',[['5a','वार्षिक क्यालेण्डर निर्माण र कार्यान्वयन',2,'निर्माण मात्र भएमा १, कार्यान्वयन समेत भएमा २'],['5b','२२० दिनभन्दा बढी विद्यालय खुलेको',2,'खुलेको दिनलाई पूर्णाङ्क मानी'],['5c','पढाइ भएको दिन (१९२)',2,'पढाइ भएको दिनलाई पूर्णाङ्क मानी'],['5d','माथिल्लो कक्षा (५, ८ र १० मध्ये एक) का विद्यार्थीले नेपाली, अङ्ग्रेजी, विज्ञान विषयमा प्राप्त गरेको औसत सिकाइ उपलब्धि',16,'७०% भन्दा माथि १६, ६० देखि ६९ सम्म १२, ५० देखि ५९ सम्म ८, ४० देखि ४९ सम्म ६, सोभन्दा कम ५ (अक्षराङ्क पद्धति भए सोही आधारमा)']]],
 ['६','आर्थिक प्रणालीको व्यवस्थापन',[['6a','आय व्ययको अभिलेख अद्यावधिक',3,'५ वर्षदेखिको ३, २ वर्षको २, चालु वर्षको मात्र १'],['6b','अघिल्लो वर्षको लेखापरीक्षण सम्पन्न',2,'आन्तरिक र बाह्य दुवै भएमा २'],['6c','लेखापरीक्षण प्रतिवेदनले दिएका सुझाव कार्यान्वयन',2,'पूरै भएमा २, आंशिक भएमा १'],['6d','बेरुजुको अवस्था',3,'शून्य भएमा ३, खर्चको ५% भन्दा कम भएमा १']]],
 ['७','विद्यार्थी सुविधा तथा सहयोग',[['7a','तोकिएको तहका लागि मापदण्ड बमोजिमको दिवा खाजा',3,'मेनु, मापदण्ड र मात्रा तीनै मिलेमा ३, दुई मिलेमा २, एक मिलेमा १'],['7b','स्काउट, रेडक्रस, बालक्लब गठन भई क्रियाशील',2,'क्रियाशील भएमा २, गठन मात्र भएमा १'],['7c','लक्षित समूहका विद्यार्थीहरूलाई छात्रवृत्ति वितरण',5,'सार्वजनिक समारोह गरी सबैलाई ५, समारोह विना ३, केहीलाई मात्र १'],['7d','स्वास्थ्य उपचारको व्यवस्था',2,'सेवा प्रदायकसँग सहकार्य भएमा २, अन्य १'],['7e','अतिरिक्त क्रियाकलाप, खेलकुद प्रतियोगितामा सहभागिता र पुरस्कृत',3,'शिल्ड, पदक, प्रमाणपत्रका आधारमा ३, आन्तरिक प्रतियोगिता १']]],
 ['८','कार्यसम्पादन संस्कृति',[['8a','नियमानुसार प्रधानाध्यापकको नियुक्ति',2,'नियमानुसार भएमा २, अन्य १'],['8b','शिक्षकले कक्षामा बिताएको समयको अभिलेख',3,'साप्ताहिक, पाक्षिक, मासिक वा वार्षिक अभिलेखका आधारमा'],['8c','शिक्षकहरूलाई कार्यजिम्मेवारी तोकिएको',2,'तोकेर कक्षमा टाँस गरेमा २'],['8d','स्थानीय पाठ्यक्रमको निर्माण र कार्यान्वयन',2,'निर्माण मात्र भएमा १, पठनपाठन समेत भएमा २'],['8e','तहगत शिक्षक इन्चार्जको व्यवस्था',1,'आधारभूत र माध्यमिक तहमा'],['8f','विद्यालयको आफ्नै पहलमा सञ्चालन गरेको रचनात्मक कार्य',5,'उत्कृष्ट ५, राम्रो ३, सन्तोषजनक २']]]
]);
export const markOf=(typed,key)=>{const t=ascii(typed?.['m_'+key]??'').trim();return /^\d+(\.\d{1,2})?$/.test(t)?Number(t):null};
export function socialScore(typed){let got=0,full=0,left=0;for(const [,,list] of SOCIAL_MARKS)for(const [k,,max] of list){const n=markOf(typed,k);full+=max;if(n==null)left++;else got+=Math.min(n,max)}return {got:Math.round(got*100)/100,full,left}}
// The average of Nepali, English and Science in the highest of classes 10, 8 and 5 that has saved marks.
export function coreAverage(marks={}){for(const c of ['10','8','5']){const l=(marks[c]?.subjects??[]).filter(s=>/nepali|नेपाली|english|अङ्ग्रेजी|अंग्रेजी|science|विज्ञान/i.test(s.name)&&!/social|सामाजिक|computer|optional|ऐच्छिक/i.test(s.name)),full=l.reduce((a,s)=>a+s.full,0);if(full)return {classId:c,percent:Math.round(l.reduce((a,s)=>a+s.got,0)*1000/full)/10}}return null}
const daysIn=v=>{const m=/\d+/.exec(ascii(v??''));return m?+m[0]:null};
export function suggestedMarks(x){
 const typed=x.book.school.audit?.social??{},out={},open=daysIn(typed.g1_days),taught=daysIn(typed.g2_days)??x.facts?.days??null,avg=coreAverage(x.facts?.marks),q=berujuTotals(x.book.school.audit?.beruju),spent=headMatrix(x.book,x.vouchers,'expense').reduce((a,r)=>a+r.total,0),share=(n,of)=>Math.round(Math.min(1,n/of)*200)/100;
 if(open)out['5b']=[share(open,220),'विद्यालय खुलेको '+ne(open)+' दिन'];if(taught)out['5c']=[share(taught,192),'पढाइ भएको '+ne(taught)+' दिन'];
 if(avg)out['5d']=[avg.percent>=70?16:avg.percent>=60?12:avg.percent>=50?8:avg.percent>=40?6:5,'कक्षा '+ne(avg.classId)+' को औसत '+ne(avg.percent)+'%'];
 if(x.accountYears)out['6a']=[x.accountYears>=5?3:x.accountYears>=2?2:1,'पोर्टलमा '+ne(x.accountYears)+' वर्षको अभिलेख'];
 // No finding written down can also mean nobody has written it, so nothing is suggested then.
 if(q.count&&spent)out['6d']=[!q.left?3:q.left*20<spent?1:0,'बाँकी बेरुजु रु. '+rupees(q.left)];
 return out;
}
export function socialTwo(x){
 const s=x.book.school,typed=s.audit?.social??{},tips=suggestedMarks(x),rows=[],score=socialScore(typed);
 for(const [no,name,list] of SOCIAL_MARKS){rows.push(total([ne(no),name,'',ne(list.reduce((a,l)=>a+l[2],0)),(n=>n.length?ne(Math.round(n.reduce((a,b)=>a+b,0)*100)/100):'')(list.map(l=>markOf(typed,l[0])).filter(n=>n!=null)),'']));
  list.forEach(([k,label,max,how],i)=>rows.push([no+'.'+ne(i+1),label,long('s_'+k,tips[k]?.[1]??''),ne(max),{k:'m_'+k,auto:'',max,tip:tips[k]?.[0]},how]))}
 const names=(id,head,n)=>({table:{headers:['क्र.सं.','नाम','पद',...head],rows:Array.from({length:n},(_,i)=>[ne(i+1),cell('p_'+id+(i+1)+'_name'),cell('p_'+id+(i+1)+'_post',id==='q'?['संयोजक (शिक्षक अभिभावक संघ अध्यक्ष)','सदस्य (अभिभावक)','सदस्य (अभिभावक)','सदस्य (महिला अभिभावक)','सदस्य (वडा अध्यक्ष)','सदस्य (बुद्धिजीवी)','सदस्य (माथिल्लो कक्षाको उत्कृष्ट विद्यार्थी)','सदस्य सचिव (शिक्षक)'][i]:''),...head.map(()=>'')])}});
 return {id:'social2',form:'अनुसूची २',title:'सामाजिक परीक्षण प्रतिवेदन',plain:true,sign:null,score,blocks:[
  {pairs:[['मिति',cell('r_date')],['गाउँपालिका / नगरपालिका',cell('p_r_local')],['वडा नं.',cell('p_r_ward')]]},{p:'श्री विद्यालय व्यवस्थापन समिति,\n'+s.name+(s.address?'\n'+s.address:'')},{center:'विषय: सामाजिक परीक्षण प्रतिवेदन।'},
  {p:'शिक्षा नियमावली, २०५९ को नियम १७१ (क) बमोजिम सामाजिक परीक्षण कार्य सम्पन्न गरी देहायको ढाँचामा यो प्रतिवेदन पेश गरेका छौं।'},
  {h:'१. सामाजिक परीक्षणको मूल्याङ्कन',table:{headers:['क्र.सं.','विषय','कार्यान्वयनको अवस्था (लक्ष्य, प्रगति)','मूल्याङ्कन — पूर्णाङ्क','मूल्याङ्कन — प्राप्ताङ्क','मूल्याङ्कनका आधार'],rows,foot:['','कूल जम्मा','',ne(score.full),score.left===SOCIAL_MARKS.flatMap(g=>g[2]).length?'':ne(score.got),score.left?'':'']}},
  {h:'२. सामाजिक परीक्षणमा अवलम्बन गरिएका प्रक्रियाहरू (मिति सहित)',cell:long('r_process')},{h:'३. सामाजिक परीक्षणका लागि आधार लिइएका दस्तावेजहरू',cell:long('r_papers','बैठकका माइन्युट, वार्षिक आय व्यय विवरण (फा. २७), वासलात (फा. २८), जिन्सी विवरण (फा. ३६), लेखापरीक्षण प्रतिवेदन, विद्यार्थी र शिक्षकको हाजिरी, परीक्षाको नतिजा, IEMIS विद्यालय प्रतिवेदन कार्ड')},
  {h:'४. अघिल्लो वर्षको सामाजिक परीक्षणले दिएका सुझावको कार्यान्वयन अवस्था',cell:long('r_last')},
  {h:'५. समष्टिगत सुझाव',pairs:[['क. विद्यालय व्यवस्थापन',long('r_adviceA')],['ख. शैक्षिक उपलब्धि',long('r_adviceB')],['ग. आर्थिक अवस्था',long('r_adviceC')]]},
  {h:'६. सामाजिक परीक्षणमा संलग्न',label:'क. सामाजिक परीक्षण समितिका पदाधिकारीहरू',...names('q',['दस्तखत'],8)},{label:'ख. सम्बद्ध अन्य व्यक्तिहरू',...names('o',['दस्तखत'],4)},
  {label:'प्रतिवेदन दिनेको नाम, दस्तखत र मिति',table:{headers:['क्र.सं.','नाम','दस्तखत','मिति'],rows:Array.from({length:5},(_,i)=>[ne(i+1),cell('p_z'+(i+1)+'_name'),'',cell('r_date'+(i+1))])}}
 ]};
}
