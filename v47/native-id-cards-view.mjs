import {mayHaveSubjectList} from './elective-roster-review.mjs';
import {askForExam,ASK_EXAM_FIRST} from './exam-choice.mjs';
// Student ID cards, teacher ID cards and terminal exam admit cards (School Admin only).
// Reads students, staff and subjects; writes only two kinds of small settings documents:
// school_settings/id_cards (chosen design) and school_settings/admit_{year}_{term} (exam routine).
// Photos and the signature stay on this device: they are printed, never uploaded.
import {readUpperSubjectRoster,takesSubject} from './upper-subject-roster.mjs';
import {neError} from './nepali-feedback.mjs';
import {enforceSchoolIdle} from './school-firebase-client.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {v46StaffExcelRow} from './v46-staff-excel-schema.mjs';
import {brandingMain} from './school-branding.mjs';
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {toNepaliDigits} from './salary-book-store.mjs';
import {openPrintable} from './print-preview.mjs';
import {bsToday} from './bs-today.mjs';
import {designsFor,idCardDesign,idCardHtml,idCardCss,idCardPages,PAGE_CSS,pageRule,fitCards,nepaliDate} from './id-card-designs.mjs';
import {MAIN_TERMS} from './subject-manager-core.mjs';
import {ADMIT_TERMS,admitDocId,cleanExamDate,englishTime,studentSubjects,examRows,admitCardHtml,simpleAdmitHtml,admitCss,admitPages,fitAdmits} from './admit-card.mjs';
const NE_CLASS={ECD:'ई.सी.डी.',LKG:'एल.के.जी.',UKG:'यू.के.जी.'};
export const className=(c,ne)=>ne?NE_CLASS[c]??toNepaliDigits(c):c;
const text=(...v)=>v.map(x=>typeof x==='string'||typeof x==='number'?String(x).trim():'').find(Boolean)??'';
export function studentPerson(s,ne){
 const nepali=text(s.studentNameNepali,s.nameNepali),english=text(s.nameEnglish,s.nameEn,s.name),name=ne?nepali||english:english||nepali;
 const p={id:s.id,name,guardian:text(s.guardianName,s.fatherName,s.motherName),home:text(s.permanentAddress,s.temporaryAddress),dob:nepaliDate(text(s.dob),ne?'ne':'en'),gender:text(s.gender,s.sex),contact:text(s.phone),serial:text(s.studentIemisId,s.admissionNo),admissionNo:text(s.admissionNo),iemisId:text(s.studentIemisId),symbol:text(s.symbolNo),registration:text(s.nebRegNo),roll:className(text(s.rollNo),ne)};
 p.klass=className(s.class,ne)+(text(s.section)?' ('+text(s.section)+')':'');
 p.grade=p.klass+(p.roll?(ne?', रोल नं. ':', Roll No. ')+p.roll:'');
 p.noEnglish=!ne&&!/[A-Za-z]/.test(name);
 p.missing=[ne&&!nepali&&'नेपाली नाम',p.noEnglish&&'English नाम',!p.guardian&&'अभिभावक',!p.home&&'ठेगाना',!p.dob&&'जन्म मिति',!p.contact&&'सम्पर्क नं.'].filter(Boolean);
 return p;
}
export function staffPerson(r,ne){
 const row=v46StaffExcelRow(r),name=ne?row[1]||row[2]:row[2]||row[1];
 const p={id:r.id,name:text(name),position:text(row[4]),home:text(row[3]),serial:text(row[0]),contact:text(row[9]),subject:text(row[8]),working:/कार्यरत|active/i.test(String(row[10]))};
 p.missing=[ne&&!text(row[1])&&'नेपाली नाम',!p.position&&'पद',!p.home&&'ठेगाना',!p.serial&&'कर्मचारी नं.',!p.contact&&'सम्पर्क नं.'].filter(Boolean);
 return p;
}
const byRoll=(a,b)=>(parseInt(a.rollNo,10)||1e9)-(parseInt(b.rollNo,10)||1e9)||String(a.name).localeCompare(String(b.name));
const TABS={student:'विद्यार्थीको परिचयपत्र',teacher:'शिक्षकको परिचयपत्र',admit:'प्रवेशपत्र (Admit Card)'};
const STYLE=`:host{display:block;font:15px system-ui,"Noto Sans Devanagari",sans-serif;color:#18344d}main{min-width:0}[hidden]{display:none!important}
section{background:#fff;border:1px solid #dbe5f0;border-radius:12px;padding:14px;margin:0 0 12px;box-sizing:border-box;min-width:0}h2{font-size:17px;margin:0 0 10px}p{margin:8px 0;line-height:1.5}
.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}.tabs button{flex:1 1 200px;margin:0}.tabs button[aria-pressed=true]{background:#175eb5;border-color:#175eb5;color:#fff}@media(max-width:700px){.tabs{flex-wrap:nowrap;gap:6px}.tabs button{flex:1 1 0;min-width:0;padding:8px 4px;font-size:13px;line-height:1.35}}
.pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;max-width:820px}main label{display:block;font-weight:600}select,input[type=text]{display:block;width:100%;box-sizing:border-box;min-height:44px;margin-top:4px;font:inherit;font-size:16px;padding:8px;border:1px solid #b9c9da;border-radius:8px;background:#fff;color:inherit}
main button,.file{display:inline-block;box-sizing:border-box;font:inherit;font-weight:600;min-height:44px;padding:9px 16px;border-radius:9px;border:1px solid #c7d8ea;background:#eef4fb;color:#1b4a77;cursor:pointer;margin:4px 6px 4px 0}main button:disabled{opacity:.5;cursor:default}
main button.main{background:#0f766e;border-color:#0f766e;color:#fff;font-size:16px;min-height:50px}.file{position:relative}.file input{position:absolute;inset:0;opacity:0;width:100%;cursor:pointer}.file:focus-within,main button:focus-visible{outline:3px solid #ffb44a;outline-offset:2px}.file.on{background:#e8f7ee;border-color:#a9dcbd;color:#15803d}
.designs{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;max-height:430px;overflow:auto;padding:3px}.designs button{margin:0;padding:8px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;gap:6px;background:#f7fafd;font-size:13px}.designs button[aria-pressed=true]{outline:3px solid #0f766e;background:#e8f7ee}
.mini{position:relative;overflow:hidden;width:128px;height:81px;border-radius:4px;box-shadow:0 1px 5px #1a365040}.mini.tall{width:81px;height:128px}.mini .wallet{position:absolute;left:0;top:0;transform-origin:0 0;transform:scale(.15);text-align:left}
.list{border:1px solid #dbe5f0;border-radius:10px;max-height:400px;overflow:auto;margin:10px 0}.row{display:flex;align-items:center;gap:10px;min-height:48px;padding:3px 10px;border-bottom:1px solid #eef3f8}.row:last-child{border:0}.row>label:first-child{flex:1;min-width:0;display:flex;align-items:center;gap:10px;font-weight:500;min-height:44px}.row small{display:block;color:#b45309;font-size:12.5px}.row .file{flex:none;margin:0;padding:9px 12px;font-size:13px}.row.all{background:#f3f8fd;position:sticky;top:0;z-index:1}.row.all>label{font-weight:700}
input[type=checkbox]{width:22px;height:22px;flex:none;margin:0}.tip{font-size:13px;color:#55697e}
.routine{display:grid;gap:6px;max-width:620px}.routine label{display:grid;grid-template-columns:24px 1fr 150px;gap:10px;align-items:center;font-weight:500}.routine input[type=text]{margin:0}
#status{white-space:pre-line;font-weight:600}#status.err{color:#b42318}#status.ok{color:#15803d}#status:empty{display:none}
#previewBox{overflow:auto;background:#dfe6ee;border-radius:10px;padding:10px;max-height:75vh}#pages{width:max-content;margin:auto}#pages .page{margin:0 0 12px;box-shadow:0 1px 6px #1a365040}
@media(max-width:560px){section{padding:12px}main button.main{width:100%}.designs{grid-template-columns:repeat(2,1fr)}.routine label{grid-template-columns:24px 1fr 130px}}`;
const MARKUP=`<div class="tabs" role="group" aria-label="कार्ड">${Object.entries(TABS).map(([k,t])=>'<button type="button" data-tab="'+k+'">'+t+'</button>').join('')}</div>
<section id="scope"><div class="pick"><label id="termBox">परीक्षा<select id="term"></select></label><label class="admitOnly">प्रवेशपत्रको ढाँचा<select id="form"><option value="simple">साधारण (Excel जस्तै)</option><option value="routine">परीक्षा तालिकासहित</option></select></label><label id="numberBox">कार्डमा छाप्ने नम्बर<select id="number"><option value="symbol">Symbol No.</option><option value="roll">Roll No.</option></select></label><label id="classBox">कक्षा<select id="classId"></select></label><label>कार्डको भाषा<select id="language"><option value="ne">नेपाली</option><option value="en">English</option></select></label></div></section>
<p id="status" role="status" aria-live="polite"></p>
<section id="designBox"><h2>मन परेको डिजाइन छान्नुहोस्</h2><div class="designs" id="designs"></div></section>
<section id="routineBox" hidden><h2>परीक्षा तालिका (Routine)</h2><p class="tip">मिति नेपालीमा लेख्नुहोस्, जस्तै २०८३-०९-१५। बार आफैं आउँछ। ✓ हटाएको विषय प्रवेशपत्रमा देखिँदैन।</p><div class="pick"><label>परीक्षाको समय<input type="text" id="time" maxlength="60" placeholder="बिहान ११:०० – २:००"></label><label>सूचना (तल छापिन्छ)<input type="text" id="note" maxlength="160"></label></div><div class="routine" id="routine" style="margin-top:12px"></div><button type="button" id="saveRoutine">तालिका Save गर्ने</button></section>
<section id="people" hidden><h2 id="peopleTitle"></h2><label class="file" id="manyBox">धेरै फोटो एकैपटक राख्ने<input type="file" id="many" accept="image/*" multiple></label><p class="tip" id="photoTip"></p><div class="list" id="list"></div></section>
<section id="details"><h2>कार्डमा छापिने थप विवरण</h2><div class="pick"><label class="id">मान्य मिति<input type="text" id="valid" maxlength="40"></label><label class="id">विद्यालयको फोन<input type="text" id="phone" maxlength="40"></label><label class="id">विद्यालयको इमेल<input type="text" id="email" maxlength="80"></label><label class="id">कागज<select id="paper"><option value="a4">A4 मा धेरै कार्ड</option><option value="pvc">PVC कार्ड प्रिन्टर (एक–एक)</option></select></label></div><p><label class="file" id="signBox"><span>प्रधानाध्यापकको दस्तखतको फोटो (ऐच्छिक)</span><input type="file" id="sign" accept="image/*"></label><button type="button" id="saveChoice">डिजाइन र विवरण सम्झिराख्ने (Save)</button></p><p class="tip">फोटो र दस्तखत यही उपकरणमा मात्र रहन्छन्, कतै Upload हुँदैनन्। पृष्ठ बन्द गरेपछि फेरि छान्नुपर्छ। दस्तखत नराखे छापेपछि हातले गर्ने ठाउँ खाली रहन्छ।</p></section>
<section id="previewSection" hidden><h2>छाप्नुअघि हेर्नुहोस्</h2><button type="button" class="main" id="print"></button><p class="tip">Print मा Paper: A4, Scale: 100% र Margins: None राख्नुहोस्।</p><div id="previewBox"><div id="pages"></div></div></section>`;
export function mountNativeIdCards({host,connection,member,isCurrent,destination=null}){
 const element=host.ownerDocument.createElement('div');element.id='nativeIdCards';
 const root=element.attachShadow({mode:'open'}),doc=element.ownerDocument;
 root.innerHTML='<style>'+STYLE+PAGE_CSS+'</style><style id="cardCss"></style><main>'+MARKUP+'</main>';host.replaceChildren(element);
 const $=id=>root.getElementById(id),{auth,authSdk,db,api}=connection,year=bsToday().slice(0,4)||'2083',base=['schools',member.schoolId];
 let disposed=false,request=0,tab=TABS[destination?.hash?.slice(1)]?destination.hash.slice(1):'student',ready=false,busy=false,dirty=false;
 let school={},logo='',sign='',subjects=[],assignments=null,lists=null,routine=null,records=[];
 const chosen={student:'id-1',teacher:'staff-1'},photos=new Map(),classes=new Map();let staff=null;
 // The school's admit card is in English; ID cards keep the language the school saved.
 const languages={card:'ne',admit:'en'};
 const live=()=>!disposed&&isCurrent()&&auth?.currentUser?.uid===member.uid;
 const say=(t,k='')=>{$('status').textContent=t;$('status').className=k};
 if(member.role!=='school_admin'){root.querySelector('main').textContent='परिचयपत्र र प्रवेशपत्र School Admin ले मात्र बनाउन मिल्छ।';return ()=>{disposed=true;element.remove()}}
 const actor={uid:member.uid,schoolId:member.schoolId,role:member.role,active:true},session=()=>{if(!live())throw Error('School session changed')};
 const ref=(...p)=>api.doc(db,...base,...p),get=async(...p)=>{const s=await api.getDocFromServer(ref(...p));session();return s.exists()?s.data():null};
 const lang=()=>$('language').value,ne=()=>lang()==='ne',key=id=>(tab==='teacher'?'t:':'s:')+id;
 for(const [v,n] of MAIN_TERMS)$('term').add(new Option(n,v));askForExam($('term'));const yearBox=root.querySelector('.exam-year');
 $('classId').add(new Option('— छान्नुहोस् —',''));for(const c of SCHOOL_CLASSES)$('classId').add(new Option('कक्षा '+className(c,true),c));
 $('valid').value=year+'-12-30';
 // Exam time and notice are kept once per card language. null in English = not written yet, so a ready wording is offered.
 let wordsLang='ne';const words={ne:{time:'',note:'परीक्षामा यो प्रवेशपत्र अनिवार्य ल्याउनुहोस्।'},en:{time:null,note:null}};
 const offered=()=>({time:englishTime(words.ne.time),note:words.ne.note?'Please bring this admit card to every examination.':''});
 const keepWords=()=>{for(const k of ['time','note']){const v=$(k).value.trim();words[wordsLang][k]=wordsLang==='en'&&v===offered()[k]?null:v}};
 const showWords=()=>{wordsLang=lang();for(const k of ['time','note'])$(k).value=words[wordsLang][k]??offered()[k];$('time').placeholder=wordsLang==='en'?'11:00 AM – 2:00 PM':'बिहान ११:०० – २:००'};
 const design=()=>idCardDesign(chosen[tab]);
 const schoolText=()=>({name:ne()?school.nameNepali||school.nameEnglish:school.nameEnglish||school.nameNepali,address:ne()?school.addressNepali||school.addressEnglish:school.addressEnglish||school.addressNepali,established:ne()?school.establishedNepali&&'स्था. '+toNepaliDigits(school.establishedNepali):school.establishedEnglish&&'Estd. '+school.establishedEnglish,phone:$('phone').value.trim(),email:$('email').value.trim()});
 const people=()=>records.map(r=>tab==='teacher'?staffPerson(r,ne()):studentPerson(r,ne()));
 const picked=()=>new Set([...$('list').querySelectorAll('input[value]:checked')].map(b=>b.value));
 const simple=()=>tab==='admit'&&$('form').value==='simple';
 const css=()=>idCardCss({logo,sign})+admitCss({logo,sign});
 function drawDesigns(){
  const sample=people()[0]??(tab==='teacher'?{name:ne()?'शिक्षकको नाम':'Teacher Name',position:ne()?'माध्यमिक शिक्षक':'Secondary Teacher',home:'—',serial:'T-001',contact:'98XXXXXXXX'}:{name:ne()?'विद्यार्थीको नाम':'Student Name',guardian:'—',home:'—',grade:ne()?'१०':'10',dob:'—',contact:'98XXXXXXXX',serial:'001'});
  $('designs').replaceChildren(...designsFor(tab==='teacher').map(d=>{
   const b=doc.createElement('button');b.type='button';b.dataset.design=d.id;b.setAttribute('aria-pressed',String(d.id===chosen[tab]));
   b.innerHTML='<span class="mini'+(d.upright?' tall':'')+'">'+idCardHtml({design:d.id,person:sample,school:schoolText(),valid:nepaliDate($('valid').value,lang()),language:lang(),teacher:tab==='teacher',hasLogo:!!logo,schoolId:member.schoolId,academicYear:year})+'</span><span></span>';b.lastChild.textContent=d.name;b.firstChild.setAttribute('aria-hidden','true');b.setAttribute('aria-label',d.name);
   b.onclick=()=>{chosen[tab]=d.id;for(const x of $('designs').children)x.setAttribute('aria-pressed',String(x===b));preview()};return b;
  }));fitCards($('designs'));
 }
 function drawPeople(){
  const had=$('list').childElementCount?picked():null,all=people(),row=(label,why,value,on)=>{
   const r=doc.createElement('div'),l=doc.createElement('label'),b=doc.createElement('input'),t=doc.createElement('span');r.className='row';b.type='checkbox';b.checked=on;if(value)b.value=value;t.textContent=label;
   if(why){const s=doc.createElement('small');s.textContent=why;t.append(s)}l.append(b,t);r.append(l);return r};
  const top=row('सबै','',null,true);top.classList.add('all');top.querySelector('input').id='chooseAll';
  $('list').replaceChildren(top,...all.map(p=>{
   const unsure=tab==='admit'&&!simple()&&studentSubjects({student:records.find(r=>r.id===p.id),subjects,classId:$('classId').value,assignments,lists}).unsure;
   const why=[tab!=='admit'&&p.missing.length&&'विवरण बाँकी: '+p.missing.join(', '),tab==='admit'&&p.noEnglish&&'विवरण बाँकी: English नाम',unsure&&(assignments?'विषय तोकिएको छैन, सबै विषय छापिन्छ':'ऐच्छिक विषय मिलेन, कार्डमा आउँदैन')].filter(Boolean).join(' · ');
   const r=row((p.roll?p.roll+'. ':'')+p.name,why,p.id,had?had.has(p.id):true),f=doc.createElement('label'),i=doc.createElement('input'),s=doc.createElement('span');
   f.className='file';s.textContent='फोटो';i.type='file';i.accept='image/*';i.setAttribute('aria-label',p.name+' को फोटो');i.onchange=async()=>{const file=i.files[0];i.value='';if(file&&await addPhoto(p.id,file)){f.classList.add('on');s.textContent='फोटो ✓';preview()}};
   if(photos.has(key(p.id))){f.classList.add('on');s.textContent='फोटो ✓'}f.append(s,i);r.append(f);return r}));
  $('peopleTitle').textContent=(tab==='teacher'?'शिक्षक तथा कर्मचारी: ':'कक्षा '+className($('classId').value,true)+': ')+toNepaliDigits(all.length)+' जना';
  $('manyBox').hidden=tab==='teacher';$('photoTip').textContent=tab==='teacher'?'नामको छेउको "फोटो" थिचेर राख्नुहोस्। फोटो नराखे टाँस्ने ठाउँ खाली रहन्छ।':'नामको छेउको "फोटो" थिच्नुहोस्, वा फाइलको नाम रोल नम्बर राखेर (१.jpg, २.jpg) सबै एकैपटक छान्नुहोस्। फोटो नराखे टाँस्ने ठाउँ खाली रहन्छ।';
  $('people').hidden=false;
 }
 function readRoutine(strict){
  keepWords();const out={time:words.ne.time,note:words.ne.note,timeEn:words.en.time,noteEn:words.en.note,subjects:{}};
  for(const l of $('routine').children){const [box,date]=l.querySelectorAll('input');let value='';try{value=cleanExamDate(date.value);date.setCustomValidity('')}catch(e){date.setCustomValidity(e.message);if(strict)throw e}out.subjects[l.dataset.id]={date:value,off:!box.checked}}
  return out;
 }
 function drawRoutine(){
  $('routine').replaceChildren(...subjects.map(s=>{const l=doc.createElement('label'),b=doc.createElement('input'),t=doc.createElement('span'),d=doc.createElement('input'),old=routine?.subjects?.[s.id];l.dataset.id=s.id;b.type='checkbox';b.checked=old?.off!==true;t.textContent=s.name;d.type='text';d.inputMode='numeric';d.maxLength=10;d.placeholder='२०८३-०९-१५';d.setAttribute('aria-label',s.name+' को परीक्षा मिति');d.value=toNepaliDigits(old?.date??'');l.append(b,t,d);return l}));
  words.ne.time=routine?.time??'';words.en.time=routine?.timeEn??null;if(typeof routine?.note==='string'){words.ne.note=routine.note;words.en.note=routine.noteEn??null}showWords();
  $('routineBox').hidden=false;dirty=false;
 }
 function preview(){
  $('cardCss').textContent=css();
  const ids=picked(),list=people().filter(p=>ids.has(p.id)).map(p=>({...p,photo:photos.get(key(p.id))}));
  const all=$('chooseAll');if(all){all.checked=ids.size===records.length;all.indeterminate=ids.size>0&&ids.size<records.length}
  $('previewSection').hidden=!records.length;$('print').disabled=!list.length;$('print').textContent=list.length?toNepaliDigits(list.length)+' जनाको '+(tab==='admit'?'प्रवेशपत्र':'परिचयपत्र')+' छाप्ने / PDF':'पहिले नाम छान्नुहोस्';
  const pages=$('pages');pages.style.zoom='1';
  if(simple()){
   pages.innerHTML=admitPages(list.map(p=>simpleAdmitHtml({person:p,school:schoolText(),term:$('term').value,year,number:$('number').value,language:lang(),hasLogo:!!logo,hasSign:!!sign})),true);
   if(list.length)fitAdmits(pages);
  }else if(tab==='admit'){
   const plan=readRoutine(false),klass=$('classId').value;
   pages.innerHTML=admitPages(list.map(p=>admitCardHtml({person:p,school:schoolText(),term:$('term').value,year,time:$('time').value.trim(),note:$('note').value.trim(),language:lang(),hasLogo:!!logo,hasSign:!!sign,rows:examRows(studentSubjects({student:records.find(r=>r.id===p.id),subjects,classId:klass,assignments,lists}).subjects,plan)})));
   if(list.length)fitAdmits(pages);
  }else{
   const d=design();
   pages.innerHTML=idCardPages(list.map(p=>idCardHtml({design:d.id,person:p,school:schoolText(),valid:nepaliDate($('valid').value,lang()),language:lang(),teacher:tab==='teacher',hasLogo:!!logo,hasSign:!!sign,schoolId:member.schoolId,academicYear:year})),{upright:!!d.upright,paper:$('paper').value});
   if(list.length)fitCards(pages);
  }
  const wide=$('previewBox').clientWidth-20;if(wide>0&&(tab==='admit'||$('paper').value==='a4'))pages.style.zoom=String(Math.min(1,wide/(simple()?1123:794)));
 }
 // Resized here, on the device, so 40 phone photos still print; nothing is uploaded.
 async function picture(file,w,h,type='image/jpeg'){
  const url=URL.createObjectURL(file);
  try{const img=new doc.defaultView.Image();img.src=url;await img.decode();const k=Math.min(1,Math.max(w/img.naturalWidth,h/img.naturalHeight)),c=doc.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL(type,.88)}finally{URL.revokeObjectURL(url)}
 }
 async function addPhoto(id,file){const k=key(id);try{photos.set(k,await picture(file,420,500));return true}catch{say('यो फोटो खोल्न मिलेन: '+file.name+'। JPG वा PNG फोटो छान्नुहोस्।','err');return false}}
 async function open(){
  const mine=++request,klass=$('classId').value,mode=tab,term=$('term').value;
  const check=()=>{session();if(mine!==request)throw Error('Selection changed')};
  records=[];subjects=[];assignments=null;lists=null;routine=null;dirty=false;$('people').hidden=$('routineBox').hidden=$('previewSection').hidden=true;$('list').replaceChildren();$('pages').replaceChildren();
  for(const b of root.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
  $('language').value=languages[mode==='admit'?'admit':'card'];for(const x of root.querySelectorAll('.admitOnly'))x.hidden=mode!=='admit';
  $('termBox').hidden=yearBox.hidden=mode!=='admit';$('numberBox').hidden=!simple();$('routineBox').hidden=true;$('classBox').hidden=mode==='teacher';$('designBox').hidden=mode==='admit';
  for(const x of root.querySelectorAll('#details .id'))x.hidden=mode==='admit';$('saveChoice').hidden=mode==='admit';
  if(!ready)return;if(mode!=='admit')drawDesigns();
  if(mode==='admit'&&!term){say(ASK_EXAM_FIRST);return}
  if(mode!=='teacher'&&!klass){say('कक्षा छान्नुहोस्।');return}
  say('विवरण ल्याइँदैछ…');
  try{
   if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');check();
   if(mode==='teacher'){
    if(!staff){const s=await api.getDocsFromServer(api.query(api.collection(db,...base,'staff'),api.limit(301)));check();if(s.docs.length>300)throw Error('Staff list exceeds safe limit');staff=s.docs.map(d=>({...d.data(),id:d.id})).filter(r=>r.schoolId===member.schoolId)}
    records=staff.filter(r=>staffPerson(r,true).working);
   }else{
    if(!classes.has(klass)){const r=await loadCompleteClassRoster({db,api:{...api,getDocs:api.getDocsFromServer},actor,schoolId:member.schoolId,classId:klass,activeOnly:true,allowEmpty:true});check();classes.set(klass,r.students.sort(byRoll))}
    records=classes.get(klass);
    if(simple())$('number').value=records.some(r=>text(r.symbolNo))?'symbol':'roll';
    else if(mode==='admit'&&records.length){
     const list=(await readSchoolSubjectCatalog({db,api,actor,schoolId:member.schoolId,schoolClass:klass,assertCurrent:check})).filter(s=>s.active!==false);check();
     if(['11','12'].includes(klass)){
      assignments=new Map(records.map(r=>[r.id,new Set()]));
      for(const sub of list){const ids=await readUpperSubjectRoster({db,api,schoolId:member.schoolId,classId:klass,subjectId:sub.id});check();for(const r of records)if(takesSubject(ids,r.id))assignments.get(r.id).add(sub.id)}
     }
     lists=['9','10'].includes(klass)?new Map(await Promise.all(list.filter(s=>mayHaveSubjectList(klass,s.name)).map(async s=>[s.id,await readUpperSubjectRoster({db,api,schoolId:member.schoolId,classId:klass,subjectId:s.id})]))):null;check();
     const saved=await get('school_settings',admitDocId(year,term));check();
     subjects=orderV46SubjectRows(list,klass);routine=saved?.classes?.[klass]??null;
    }
   }
   if(!records.length){say(mode==='teacher'?'कार्यरत शिक्षक वा कर्मचारी भेटिएन।':'यो कक्षामा विद्यार्थी छैनन्।');return}
   const none=mode==='admit'&&!simple()&&!subjects.length;say(none?'यो कक्षामा विषय राखिएको छैन। Assessment Settings मा विषय थप्नुहोस्।':'',none?'err':'');
   if(mode!=='admit')drawDesigns();else if(!simple())drawRoutine();
   drawPeople();preview();
  }catch(e){if(mine===request&&live()){records=[];say('विवरण आएन: '+neError(e),'err')}}
 }
 async function save(button,write,done){
  if(busy||!live())return;busy=true;button.disabled=true;
  try{if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');session();await write();session();say(done,'ok');return true}
  catch(e){if(live())say(e?.code==='smss/admit-date'?e.message:'Save भएन: '+neError(e),'err')}
  finally{busy=false;button.disabled=false}
 }
 const stamp=()=>({schoolId:member.schoolId,updatedBy:member.uid,updatedAt:api.serverTimestamp()});
 $('saveChoice').onclick=()=>save($('saveChoice'),()=>api.setDoc(ref('school_settings','id_cards'),{...stamp(),student:chosen.student,teacher:chosen.teacher,language:lang(),valid:$('valid').value.trim(),phone:$('phone').value.trim(),email:$('email').value.trim()},{merge:true}),'✓ डिजाइन र विवरण Save भयो। अर्को पटक यही आउँछ।');
 $('saveRoutine').onclick=async()=>{
  const klass=$('classId').value,term=$('term').value;let plan;
  // merge touches only this class; every subject is written, so a cleared date is really cleared.
  if(await save($('saveRoutine'),()=>{plan=readRoutine(true);return api.setDoc(ref('school_settings',admitDocId(year,term)),{...stamp(),year,term,classes:{[klass]:plan}},{merge:true})},'✓ कक्षा '+className(klass,true)+' को परीक्षा तालिका Save भयो।'))dirty=false;
 };
 const leave=()=>!dirty||doc.defaultView.confirm('परीक्षा तालिका Save भएको छैन। नराखी जाने?');
 let shown={classId:'',term:'',form:'simple'};
 for(const b of root.querySelectorAll('[data-tab]'))b.onclick=()=>{if(b.dataset.tab!==tab&&leave()){tab=b.dataset.tab;void open()}};
 for(const id of ['classId','term','form'])$(id).onchange=()=>{if(!leave()){$(id).value=shown[id];return}shown={classId:$('classId').value,term:$('term').value,form:$('form').value};void open()};
 $('number').onchange=()=>preview();
 $('language').onchange=()=>{languages[tab==='admit'?'admit':'card']=lang();if(tab==='admit'&&!simple()&&records.length){keepWords();showWords()}if(tab!=='admit')drawDesigns();if(records.length){drawPeople();preview()}};
 for(const id of ['valid','phone','email'])$(id).onchange=()=>{drawDesigns();if(records.length)preview()};
 $('paper').onchange=()=>preview();
 $('list').onchange=e=>{if(e.target.type!=='checkbox')return;if(e.target.id==='chooseAll')for(const b of $('list').querySelectorAll('input[value]'))b.checked=e.target.checked;preview()};
 $('routineBox').onchange=()=>{dirty=true;preview()};$('routineBox').oninput=()=>{dirty=true};
 $('many').onchange=async()=>{
  const files=[...$('many').files],missed=[];let n=0;$('many').value='';const mine=request;
  for(const f of files){const roll=nepaliDate(f.name,'en').replace(/\.[^.]*$/,'').trim().replace(/^0+(?=\d)/,''),hit=records.filter(r=>nepaliDate(text(r.rollNo),'en').replace(/^0+(?=\d)/,'')===roll);if(hit.length!==1){missed.push(f.name);continue}say('फोटो राखिँदैछ… '+toNepaliDigits(++n));if(!await addPhoto(hit[0].id,f)){missed.push(f.name);n--}if(mine!==request)return}
  drawPeople();preview();say(toNepaliDigits(n)+' फोटो राखियो।'+(missed.length?'\nरोल नम्बर नमिलेका फाइल: '+missed.join(', '):''),missed.length?'err':'ok');
 };
 $('sign').onchange=async()=>{const f=$('sign').files[0];$('sign').value='';if(!f)return;try{sign=await picture(f,400,120,'image/png');$('signBox').classList.add('on');$('signBox').firstElementChild.textContent='दस्तखत राखियो ✓';if(records.length)preview()}catch{say('दस्तखतको फोटो खोल्न मिलेन।','err')}};
 $('print').onclick=()=>{
  if(!live())return;
  if(tab==='admit'&&!simple())try{readRoutine(true)}catch(e){say(e.message,'err');$('status').scrollIntoView({block:'center'});return}
  const pages=$('pages').cloneNode(true),d=design(),form=tab==='admit'?{landscape:simple()}:{upright:!!d.upright,paper:$('paper').value};
  openPrintable('<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>'+TABS[tab]+'</title><style>'+pageRule(form)+'html,body{margin:0;padding:0}'+PAGE_CSS+css()+'@media screen{body{background:#dfe6ee}.page{margin:0 auto 12px}}</style></head><body>'+pages.innerHTML+'</body></html>',TABS[tab]);
 };
 void open();
 void (async()=>{
  try{
   if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login expired');session();
   const [registry,profile,branding,saved]=await Promise.all([get(),get('school_settings','profile'),get('login_branding','main').catch(()=>null),get('school_settings','id_cards')]);
   if(profile&&profile.schoolId!==member.schoolId)throw Error('Cross-school profile rejected');
   school=profile??{};school.nameEnglish||=text(registry?.name);logo=brandingMain(member.schoolId,branding)?.logo??'';
   if(saved?.schoolId===member.schoolId){for(const k of ['student','teacher'])if(designsFor(k==='teacher').some(d=>d.id===saved[k]))chosen[k]=saved[k];if(['ne','en'].includes(saved.language))languages.card=saved.language;for(const k of ['valid','phone','email'])if(typeof saved[k]==='string')$(k).value=saved[k]}
   $('cardCss').textContent=css();ready=true;await open();
  }catch(e){if(live())say('विद्यालयको विवरण आएन: '+neError(e)+'\nमेनुबाट फेरि खोल्नुहोस्।','err')}
 })();
 const close=()=>{disposed=true;request++;photos.clear();element.remove()};close.mayLeave=leave;return close;
}
