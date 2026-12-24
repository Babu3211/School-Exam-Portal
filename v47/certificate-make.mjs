// Transfer and character certificates for the School Admin. Reads one class and the school's
// own name and logo; saves nothing, so a certificate exists only as the printed page or PDF.
import {neError} from './nepali-feedback.mjs';
import {openPrintable} from './print-preview.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {schoolProfileView} from './school-settings-profile.mjs';
import {brandingMain} from './school-branding.mjs';
import {bsToday} from './bs-today.mjs';
import {isNepali,nepaliName} from './nepali-name.mjs';
import {CERTIFICATE_KINDS,CONDUCTS,CERTIFICATE_DESIGNS,CERTIFICATE_CSS,certificateDesign,designSize,certificateMarkup,certificateDocument,fitCertificate} from './certificate-designs.mjs';

const CLASSES=['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))],MAX_STUDENTS=500,MM=96/25.4;
const FIELDS=[ // [key, label, choices]
 ['name','विद्यार्थीको नाम'],['gender','लिङ्ग',[['','नखुलेको'],['m','छात्र'],['f','छात्रा']]],['father','बाबुको नाम'],['mother','आमाको नाम'],
 ['address','ठेगाना'],['dob','जन्ममिति (वि.सं.)'],['dobAD','जन्ममिति (ई.सं.)'],['className','कक्षा'],
 ['status','कक्षाको अवस्था',[['studied','अध्ययन गरेको'],['passed','उत्तीर्ण गरेको']]],['year','शैक्षिक सत्र'],['from','पढ्न सुरु गरेको मिति (वि.सं.)'],['to','पढेको अन्तिम मिति (वि.सं.)'],
 ['conduct','चालचलन',[...Object.entries(CONDUCTS).map(([k,v])=>[k,v.ne]),['','खाली (हातले लेख्ने)']]],['reason','विद्यालय छोड्नुको कारण'],['gpa','GPA'],
 ['iemis','विद्यार्थी IEMIS नं.'],['roll','रोल नं.'],['symbol','सिम्बोल नं.'],['admission','भर्ना नं.'],
 ['number','प्रमाणपत्र नं.'],['issueDate','जारी मिति (वि.सं.)'],['principal','प्रधानाध्यापकको नाम']];
const first=(...values)=>{for(const v of values){const t=typeof v==='string'||typeof v==='number'?String(v).trim():'';if(t)return t}return ''};
const nepaliFirst=(...values)=>values.find(v=>typeof v==='string'&&isNepali(v))?.trim()??'';
const englishFirst=(...values)=>values.find(v=>typeof v==='string'&&v.trim()&&!isNepali(v))?.trim()??'';
// Names in the certificate's own language. A Nepali spelling made from English is marked so
// that the Admin checks it; an English name is never made up from a Nepali one.
export function studentCertificateData(student,lang){
 const names=[student.studentNameNepali,student.nameNepali,student.name,student.nameEnglish,student.studentNameEnglish,student.nameEn,student.studentName];
 let guessed=false;
 const person=values=>{
  if(lang==='en')return englishFirst(...values);
  const own=nepaliFirst(...values);if(own)return own;
  const made=nepaliName(englishFirst(...values));if(made)guessed=true;return made;
 };
 const place=lang==='en'?englishFirst(student.permanentAddress,student.temporaryAddress,student.address):nepaliFirst(student.permanentAddress,student.temporaryAddress,student.address);
 const g=first(student.gender).toLowerCase();
 const data={name:person(names),father:person([student.fatherName]),mother:person([student.motherName]),
  gender:['male','m','boy','पुरुष','छात्र','केटा'].includes(g)?'m':['female','f','girl','महिला','छात्रा','केटी','स्त्री'].includes(g)?'f':'',
  address:place||first(student.permanentAddress,student.temporaryAddress,student.address),dob:first(student.dob),dobAD:first(student.dobAD),className:first(student.class),
  iemis:first(student.studentIemisId,student.studentIemisNo,student.iemisStudentNo),roll:first(student.rollNo),symbol:first(student.symbolNo,student.symbolNumber),admission:first(student.admissionNo)};
 return {data,guessed};
}

export function mountCertificates({root=document,requestedSchool=schoolRouteHint(location.search)}={}){
const $=id=>root.getElementById(id);
let auth,authSdk,api,db,actor=null,busy=false,epoch=0,classRequest=0,school=null,students=[],design=CERTIFICATE_DESIGNS[0].id,timer=null;
const classes=new Map();
const message=(t,k='')=>{const m=$('message');m.textContent=t;m.className=k};
const errText=e=>/[\u0900-\u097F]/.test(String(e?.message??''))?e.message:neError(e);
const readDocument=async p=>{const s=await api.getDocFromServer(api.doc(db,...p.split('/')));return s.exists()?s.data():null};
const css=root.createElement('style');css.textContent=CERTIFICATE_CSS;root.head.append(css);

// ---------- form ----------
for(const [k,v] of Object.entries(CERTIFICATE_KINDS))$('kind').add(new Option(v.ne,k));$('kind').value='both';
for(const c of CLASSES)$('classId').add(new Option(/^\d/.test(c)?'कक्षा '+c:c,c));
for(const [key,label,choices] of FIELDS){
 const l=root.createElement('label'),input=root.createElement(choices?'select':'input');l.textContent=label;input.id='f-'+key;
 if(choices)for(const [v,t] of choices)input.add(new Option(t,v));else{input.maxLength=160;input.autocomplete='off'}
 l.append(input);$('fields').append(l);
}
const field=key=>$('f-'+key);
const read=()=>Object.fromEntries(FIELDS.map(([k])=>[k,field(k).value]));
const memoryKey=()=>'smss-v47-certificate-'+actor.schoolId;
const remembered=()=>{try{return JSON.parse(localStorage.getItem(memoryKey())||'{}')??{}}catch{return {}}};
const remember=()=>{try{localStorage.setItem(memoryKey(),JSON.stringify({design,principal:{...remembered().principal,[$('lang').value]:field('principal').value.trim()}}))}catch{/* convenience only */}};
const options=(id=design)=>{const lang=$('lang').value,p=school.profile;return {design:id,kind:$('kind').value,lang,data:read(),
 school:{logo:school.logo,iemis:actor.schoolId,...(lang==='ne'?{name:p.nameNepali||p.nameEnglish,address:p.addressNepali||p.addressEnglish,established:p.establishedNepali||p.establishedEnglish}
  :{name:p.nameEnglish||p.nameNepali,address:p.addressEnglish||p.addressNepali,established:p.establishedEnglish||p.establishedNepali})}}};
function draw(host,id,width,height=Infinity){
 const [w,h]=designSize(id).map(x=>x*MM),scale=Math.min(width/w,height/h);
 host.innerHTML=certificateMarkup(options(id));const cert=host.firstElementChild;fitCertificate(cert);
 cert.style.transform='scale('+scale+')';cert.style.transformOrigin='0 0';host.style.width=w*scale+'px';host.style.height=h*scale+'px';
}
function drawPreview(){if(!actor)return;const box=$('preview');draw(box,design,Math.min(box.parentElement.clientWidth-32,certificateDesign(design).page==='portrait'?760:1080))}
function drawDesigns(){
 if(!actor)return;
 for(const d of CERTIFICATE_DESIGNS){const b=$('design-'+d.id),area=b.querySelector('.thumb');b.setAttribute('aria-pressed',String(d.id===design));draw(area.firstElementChild,d.id,area.clientWidth,area.clientHeight)}
}
const drawAll=()=>{drawDesigns();drawPreview()};
for(const d of CERTIFICATE_DESIGNS){
 const b=root.createElement('button');b.type='button';b.id='design-'+d.id;b.innerHTML='<span class="thumb" style="width:100%"><span class="sheet" style="display:block"></span></span>';
 const t=root.createElement('span');t.textContent=d.name+(d.page==='portrait'?' (ठाडो)':' (तेर्सो)');b.append(t);
 b.onclick=()=>{design=d.id;remember();for(const x of CERTIFICATE_DESIGNS)$('design-'+x.id).setAttribute('aria-pressed',String(x.id===design));drawPreview()};
 $('designs').append(b);
}
$('fields').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(drawPreview,150)});
$('f-principal').addEventListener('change',remember);
let lastWidth=0;new ResizeObserver(()=>{const w=$('designs').clientWidth;if(actor&&w&&Math.abs(w-lastWidth)>1){lastWidth=w;drawAll()}}).observe($('designs'));

function fillStudent(){
 const s=students.find(x=>x.id===$('student').value),lang=$('lang').value,made=s?studentCertificateData(s,lang):null;
 for(const k of ['name','gender','father','mother','address','dob','dobAD','className','iemis','roll','symbol','admission'])field(k).value=made?.data[k]??'';
 // These belong to one student only.
 for(const k of ['from','to','reason','gpa','number'])field(k).value='';
 field('status').value='studied';field('conduct').value='good';
 const note=$('nameNote');note.hidden=true;
 if(made?.guessed)note.textContent='नेपाली नाम अभिलेखमा नभएकाले अङ्ग्रेजीबाट बनाइएको छ। छाप्नुअघि हिज्जे जाँच्नुहोस्।',note.hidden=false;
 else if(s&&!made.data.name)note.textContent='यो विद्यार्थीको अङ्ग्रेजी नाम अभिलेखमा छैन। तल आफैँ लेख्नुहोस्।',note.hidden=false;
 drawAll();
}
async function openClass(){
 const c=$('classId').value,request=++classRequest,turn=epoch,sel=$('student');
 students=[];sel.disabled=true;sel.replaceChildren(new Option(c?'विद्यार्थी खुल्दैछन्…':'पहिले कक्षा छान्नुहोस्',''));fillStudent();
 if(!c||!actor)return;
 try{
  if(!classes.has(c)){
   if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login सत्र समाप्त भयो। फेरि Login गर्नुहोस्।');
   const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',actor.schoolId,'students'),api.where('class','==',c),api.limit(MAX_STUDENTS)));
   if(turn!==epoch)return;
   const rows=snap.docs.map(d=>({...d.data(),id:d.id}));if(rows.some(r=>r.schoolId!==actor.schoolId))throw Error('अर्को विद्यालयको अभिलेख भेटियो।');
   const roll=r=>Number(first(r.rollNo))||Infinity;
   classes.set(c,rows.sort((a,b)=>roll(a)===roll(b)?listName(a).localeCompare(listName(b)):roll(a)-roll(b)));
  }
  if(turn!==epoch||request!==classRequest)return;
  students=classes.get(c);
  sel.replaceChildren(new Option(students.length?'विद्यार्थी छान्नुहोस् ('+students.length+')':'यो कक्षामा विद्यार्थी छैनन्',''),...students.map(s=>new Option([first(s.rollNo),listName(s)+(s.active===false?' (निष्क्रिय)':'')].filter(Boolean).join('. '),s.id)));
  sel.disabled=!students.length;message('');
 }catch(e){if(turn===epoch&&request===classRequest){sel.replaceChildren(new Option('विद्यार्थी खुलेनन्',''));message('विद्यार्थी खुलेनन्: '+errText(e),'err')}}
}
const listName=s=>first(s.name,s.nameEnglish,s.studentNameEnglish,s.nameEn,s.studentName,s.studentNameNepali,s.nameNepali)||'नाम छैन';
$('classId').onchange=()=>void openClass();
$('student').onchange=fillStudent;
$('kind').onchange=drawAll;
$('lang').onchange=()=>{ // keep what was typed; only the names and address follow the language
 const s=students.find(x=>x.id===$('student').value);field('principal').value=remembered().principal?.[$('lang').value]??'';
 if(s){const keep=Object.fromEntries(['from','to','reason','gpa','number','status','conduct'].map(k=>[k,field(k).value]));fillStudent();for(const [k,v] of Object.entries(keep))field(k).value=v}
 drawAll();
};
$('print').onclick=async()=>{
 if(!actor||busy)return;
 if(!field('name').value.trim()){message('पहिले विद्यार्थी छान्नुहोस् वा नाम लेख्नुहोस्।','err');$('student').focus();$('message').scrollIntoView({block:'center'});return}
 const o=options();openPrintable(certificateDocument(o),CERTIFICATE_KINDS[o.kind].ne);message('');
};

// ---------- login ----------
function lock(v){busy=v;for(const id of ['login','logout','schoolId','email','password'])$(id).disabled=v;
 if(!v){$('login').disabled=!auth||!!actor;$('logout').disabled=!auth?.currentUser;for(const id of ['schoolId','email','password'])$(id).disabled=!!actor}}
function resetWork(){epoch++;classRequest++;clearTimeout(timer);actor=null;school=null;students=[];classes.clear();lastWidth=0;$('classId').value='';$('student').replaceChildren(new Option('पहिले कक्षा छान्नुहोस्',''));$('student').disabled=true;
 for(const [k,,c] of FIELDS)if(!c)field(k).value='';$('preview').replaceChildren();for(const s of $('designs').querySelectorAll('.sheet'))s.replaceChildren();
 $('certificateWork').hidden=true;$('loginArea').hidden=false}
$('connect').onclick=async()=>{if(auth)return;try{({auth,authSdk,db,api}=await connectSchoolFirebase());
 authSdk.onAuthStateChanged(auth,u=>{if(actor&&u?.uid!==actor.uid){resetWork();message('प्रयोगकर्ता परिवर्तन भयो।','err')}if(!busy)lock(false)});
 $('connect').disabled=true;lock(false);message('जडान भयो।');
 if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}}catch(e){message('जडान असफल: '+errText(e),'err')}};
$('login').onclick=async()=>{
 if(busy||!auth)return;resetWork();const turn=epoch;lock(true);
 try{
  const id=validateSchoolId($('schoolId').value.trim()),fresh=!auth.currentUser;
  const cred=fresh?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';
  if(!fresh&&!await enforceSchoolIdle(auth,authSdk))throw Error('Login सत्र समाप्त भयो। फेरि Login गर्नुहोस्।');
  if(turn!==epoch)return;
  const session=await verifySchoolSession({schoolId:id,uid:cred.user.uid,readDocument});
  if(session.role!=='school_admin')throw Error('प्रमाणपत्र School Admin ले मात्र बनाउन पाउनुहुन्छ।');
  const [registry,profile,branding]=await Promise.all([readDocument('schools/'+id),readDocument('schools/'+id+'/school_settings/profile'),readDocument('schools/'+id+'/login_branding/main')]);
  if(turn!==epoch||auth.currentUser?.uid!==cred.user.uid)return;
  actor={uid:cred.user.uid,schoolId:id};school={profile:schoolProfileView(profile??{},registry?.name),logo:brandingMain(id,branding)?.logo??''};
  if(fresh)startVerifiedSchoolActivity();
  design=certificateDesign(remembered().design).id;field('issueDate').value=bsToday();field('conduct').value='good';field('principal').value=remembered().principal?.[$('lang').value]??'';
  const missing=[!school.logo&&'विद्यालयको लोगो',!school.profile.nameNepali&&'नेपाली नाम',!school.profile.addressNepali&&!school.profile.addressEnglish&&'ठेगाना'].filter(Boolean);
  $('logoNote').hidden=!missing.length;$('logoNote').textContent=missing.length?missing.join(', ')+' राखिएको छैन। Settings → School Settings मा राखेपछि प्रमाणपत्रमा आफैँ आउँछ।':'';
  $('certificateWork').hidden=false;$('loginArea').hidden=true;message('');drawAll();
 }catch(e){if(turn===epoch){resetWork();message('Login असफल: '+errText(e),'err')}}finally{lock(false)}
};
$('logout').onclick=async()=>{resetWork();await authSdk.signOut(auth);message('Sign out भयो।')};
$('connect').click();
}
if(typeof location!=='undefined'&&location.pathname.endsWith('/certificate-make.html'))mountCertificates();
