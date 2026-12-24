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
import {isNepali} from './nepali-name.mjs';
import {withClassRolls,byClassList} from './class-roll.mjs';
import {CERTIFICATE_KINDS,CONDUCTS,CERTIFICATE_DESIGNS,CERTIFICATE_CSS,certificateDesign,genderKey,designSize,certificateMarkup,certificateDocument,fitCertificate} from './certificate-designs.mjs';

const CLASSES=['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))],MAX_STUDENTS=500,MM=96/25.4;
const CONDUCT_NAMES={excellent:'अति उत्तम (excellent)',good:'राम्रो (good)',satisfactory:'सन्तोषजनक (satisfactory)'};
const FIELDS=[ // [key, label, choices]
 ['name','विद्यार्थीको नाम'],['gender','लिङ्ग',[['','नखुलेको'],['m','छात्र'],['f','छात्रा']]],['father','बाबुको नाम'],['mother','आमाको नाम'],['address','ठेगाना'],
 ['status','कक्षाको अवस्था',[['passed','उत्तीर्ण गरेको'],['studied','अध्ययन गरिरहेको']]],['exam','परीक्षाको नाम'],['className','कक्षा'],['year','वर्ष (वि.सं.)'],['yearAD','वर्ष (ई.सं.)'],['gpa','GPA'],
 ['conduct','चालचलन',[...CONDUCTS.map(k=>[k,CONDUCT_NAMES[k]]),['','खाली (हातले लेख्ने)']]],['dob','जन्ममिति (वि.सं.)'],['dobAD','जन्ममिति (ई.सं.)'],
 ['registration','रजिस्ट्रेसन नं.'],['symbol','सिम्बोल नं.'],['number','प्रमाणपत्र नं. (चाहिए मात्र)'],['issueDate','जारी मिति'],['preparedBy','तयार गर्नेको नाम'],['principal','प्रधानाध्यापकको नाम']];
const EXAM='Annual Examination';
const first=(...values)=>{for(const v of values){const t=typeof v==='string'||typeof v==='number'?String(v).trim():'';if(t)return t}return ''};
const asciiDigits=t=>t.replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
const englishFirst=(...values)=>values.find(v=>typeof v==='string'&&v.trim()&&!isNepali(v))?.trim()??'';
// The certificate is in English. Text the record has only in Nepali is left out and named in
// `nepali`, so that the Admin types it; an English spelling is never made up.
export function studentCertificateData(student){
 const nepali=[],english=(label,...values)=>{const v=englishFirst(...values);if(!v&&first(...values))nepali.push(label);return v};
 const data={name:english('नाम',student.nameEnglish,student.studentNameEnglish,student.name,student.nameEn,student.studentName,student.studentNameNepali,student.nameNepali),
  father:english('बाबुको नाम',student.fatherName),mother:english('आमाको नाम',student.motherName),gender:genderKey(student.gender),
  address:english('ठेगाना',student.permanentAddress,student.temporaryAddress,student.address),dob:asciiDigits(first(student.dob)),dobAD:asciiDigits(first(student.dobAD)),className:first(student.class),
  symbol:asciiDigits(first(student.symbolNo,student.symbolNumber)),registration:asciiDigits(first(student.nebRegNo))};
 return {data,nepali};
}

export function mountCertificates({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),isCurrent=()=>true}={}){
const $=id=>root.getElementById(id);
let auth,authSdk,api,db,actor=null,busy=false,epoch=0,classRequest=0,school=null,students=[],design=CERTIFICATE_DESIGNS[0].id,timer=null,unsubscribe=null,disposed=false;
const active=()=>!disposed&&isCurrent();
const classes=new Map();
const message=(t,k='')=>{const m=$('message');m.textContent=t;m.className=k};
const errText=e=>/[\u0900-\u097F]/.test(String(e?.message??''))?e.message:neError(e);
const readDocument=async p=>{const s=await api.getDocFromServer(api.doc(db,...p.split('/')));return s.exists()?s.data():null};
const css=document.createElement('style');css.textContent=CERTIFICATE_CSS;(root===document?document.head:root).append(css);

// ---------- form ----------
for(const [k,v] of Object.entries(CERTIFICATE_KINDS))$('kind').add(new Option(v,k));$('kind').value='both';
for(const c of CLASSES)$('classId').add(new Option(/^\d/.test(c)?'कक्षा '+c:c,c));
for(const [key,label,choices] of FIELDS){
 const l=document.createElement('label'),input=document.createElement(choices?'select':'input');l.textContent=label;input.id='f-'+key;
 if(choices)for(const [v,t] of choices)input.add(new Option(t,v));else{input.maxLength=160;input.autocomplete='off'}
 l.append(input);$('fields').append(l);
}
const field=key=>$('f-'+key);
const read=()=>Object.fromEntries(FIELDS.map(([k])=>[k,field(k).value]));
const memoryKey=()=>'smss-v47-certificate-'+actor.schoolId;
const remembered=()=>{try{return JSON.parse(localStorage.getItem(memoryKey())||'{}')??{}}catch{return {}}};
const remember=()=>{try{localStorage.setItem(memoryKey(),JSON.stringify({design,principal:field('principal').value.trim(),preparedBy:field('preparedBy').value.trim()}))}catch{/* convenience only */}};
const options=(id=design)=>{const p=school.profile;return {design:id,kind:$('kind').value,data:read(),
 school:{logo:school.logo,iemis:actor.schoolId,name:p.nameEnglish||p.nameNepali,address:p.addressEnglish,established:p.establishedEnglish}}};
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
 const b=document.createElement('button');b.type='button';b.id='design-'+d.id;b.innerHTML='<span class="thumb" style="width:100%"><span class="sheet" style="display:block"></span></span>';
 const t=document.createElement('span');t.textContent=d.name+(d.page==='portrait'?' (ठाडो)':' (तेर्सो)');b.append(t);
 b.onclick=()=>{design=d.id;remember();for(const x of CERTIFICATE_DESIGNS)$('design-'+x.id).setAttribute('aria-pressed',String(x.id===design));drawPreview()};
 $('designs').append(b);
}
$('fields').addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(drawPreview,150)});
for(const k of ['principal','preparedBy'])field(k).addEventListener('change',remember);
let lastWidth=0;const resize=new ResizeObserver(()=>{const w=$('designs').clientWidth;if(actor&&w&&Math.abs(w-lastWidth)>1){lastWidth=w;drawAll()}});resize.observe($('designs'));

function fillStudent(){
 const s=students.find(x=>x.id===$('student').value),made=s?studentCertificateData(s):null;
 for(const k of ['name','gender','father','mother','address','dob','dobAD','className','symbol','registration'])field(k).value=made?.data[k]??'';
 // These belong to one student only.
 for(const k of ['year','yearAD','gpa','number'])field(k).value='';
 field('status').value='passed';field('exam').value=EXAM;field('conduct').value='satisfactory';
 const note=$('nameNote');note.hidden=!made?.nepali.length;
 note.textContent=made?.nepali.length?'यो विद्यार्थीको '+made.nepali.join(', ')+' अभिलेखमा नेपालीमा मात्र छ। तल English मा लेख्नुहोस्।':'';
 drawAll();
}
async function openClass(){
 const c=$('classId').value,request=++classRequest,turn=epoch,sel=$('student');
 students=[];sel.disabled=true;sel.replaceChildren(new Option(c?'Loading…':'पहिले कक्षा छान्नुहोस्',''));fillStudent();
 if(!c||!actor)return;
 try{
  if(!classes.has(c)){
   if(!await enforceSchoolIdle(auth,authSdk))throw Error('Login सत्र समाप्त भयो। फेरि Login गर्नुहोस्।');
   const snap=await api.getDocsFromServer(api.query(api.collection(db,'schools',actor.schoolId,'students'),api.where('class','==',c),api.limit(MAX_STUDENTS)));
   if(turn!==epoch)return;
   const rows=snap.docs.map(d=>({...d.data(),id:d.id}));if(rows.some(r=>r.schoolId!==actor.schoolId))throw Error('अर्को विद्यालयको अभिलेख भेटियो।');
   classes.set(c,withClassRolls(rows).sort(byClassList));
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
// Inside the portal, open the older issued certificates the way a menu click does, on the same login.
if(connection)$('issued').onclick=event=>{event.preventDefault();document.querySelector('#schoolModuleNavigation a[href="./school-archive.html"]')?.click()};
$('print').onclick=async()=>{
 if(!actor||busy||!active())return;
 if(!field('name').value.trim()){message('पहिले विद्यार्थी छान्नुहोस् वा नाम लेख्नुहोस्।','err');$('student').focus();$('message').scrollIntoView({block:'center'});return}
 const o=options();openPrintable(certificateDocument(o),CERTIFICATE_KINDS[o.kind]);message('');
};

// ---------- login ----------
function lock(v){busy=v;for(const id of ['login','logout','schoolId','email','password'])$(id).disabled=v;
 if(!v){$('login').disabled=!auth||!!actor;$('logout').disabled=!auth?.currentUser;for(const id of ['schoolId','email','password'])$(id).disabled=!!actor}}
function resetWork(){epoch++;classRequest++;clearTimeout(timer);actor=null;school=null;students=[];classes.clear();lastWidth=0;$('classId').value='';$('student').replaceChildren(new Option('पहिले कक्षा छान्नुहोस्',''));$('student').disabled=true;
 for(const [k,,c] of FIELDS)if(!c)field(k).value='';$('preview').replaceChildren();for(const s of $('designs').querySelectorAll('.sheet'))s.replaceChildren();
 $('certificateWork').hidden=true;$('certificateWork').inert=false;$('loginArea').hidden=false}
$('connect').onclick=async()=>{if(auth)return;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);
 unsubscribe=authSdk.onAuthStateChanged(auth,u=>{if(actor&&u?.uid!==actor.uid){resetWork();message('प्रयोगकर्ता परिवर्तन भयो।','err')}if(!busy)lock(false)});
 $('connect').disabled=true;lock(false);message(auth.currentUser?'Loading…':'Login गर्नुहोस्।');
 if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}}catch(e){message('जडान असफल: '+errText(e),'err')}};
$('login').onclick=async()=>{
 if(busy||!auth)return;resetWork();const turn=epoch;lock(true);
 // Inside the portal the page itself shows at once; it cannot be used until the school's details have arrived.
 if(connection&&auth.currentUser){$('certificateWork').hidden=false;$('certificateWork').inert=true;$('loginArea').hidden=true}
 try{
  const id=validateSchoolId($('schoolId').value.trim()),fresh=!auth.currentUser;if(connection&&fresh)throw Error('मुख्य पोर्टलमा फेरि Login गर्नुहोस्।');
  const cred=fresh?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';
  if(!fresh&&!await enforceSchoolIdle(auth,authSdk))throw Error('Login सत्र समाप्त भयो। फेरि Login गर्नुहोस्।');
  if(turn!==epoch)return;
  const session=await verifySchoolSession({schoolId:id,uid:cred.user.uid,readDocument});
  if(session.role!=='school_admin')throw Error('प्रमाणपत्र School Admin ले मात्र बनाउन पाउनुहुन्छ।');
  const [registry,profile,branding]=await Promise.all([readDocument('schools/'+id),readDocument('schools/'+id+'/school_settings/profile'),readDocument('schools/'+id+'/login_branding/main')]);
  if(turn!==epoch||!active()||auth.currentUser?.uid!==cred.user.uid)return;
  actor={uid:cred.user.uid,schoolId:id};school={profile:schoolProfileView(profile??{},registry?.name),logo:brandingMain(id,branding)?.logo??''};
  if(fresh)startVerifiedSchoolActivity();
  design=certificateDesign(remembered().design).id;field('issueDate').value=bsToday();for(const k of ['principal','preparedBy']){const v=remembered()[k];field(k).value=typeof v==='string'?v:''}
  const missing=[!school.logo&&'विद्यालयको लोगो',!englishFirst(school.profile.nameEnglish)&&'विद्यालयको English नाम',!school.profile.addressEnglish&&'English ठेगाना'].filter(Boolean);
  $('logoNote').hidden=!missing.length;$('logoNote').textContent=missing.length?missing.join(', ')+' राखिएको छैन। Settings → School Settings मा राखेपछि प्रमाणपत्रमा आफैँ आउँछ।':'';
  $('certificateWork').inert=false;$('certificateWork').hidden=false;$('loginArea').hidden=true;message('');drawAll();if($('classId').value)void openClass();
 }catch(e){if(turn===epoch){resetWork();message('Login असफल: '+errText(e),'err')}}finally{lock(false)}
};
$('logout').onclick=async()=>{resetWork();await authSdk.signOut(auth);message('Sign out भयो।')};
$('connect').click();
return {dispose(){disposed=true;resetWork();resize.disconnect();unsubscribe?.()}};
}
if(typeof location!=='undefined'&&location.pathname.endsWith('/certificate-make.html'))mountCertificates();
