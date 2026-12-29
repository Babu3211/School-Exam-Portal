// Darta (incoming) and Chalani (outgoing) registers for the School Admin.
import {neError} from './nepali-feedback.mjs';
import {openPrintable} from './print-preview.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {schoolProfileView} from './school-settings-profile.mjs';
import {formOfficeFile,formPagesFromHtml,downloadBlob} from './office-form-export.mjs';
import {ascii,nepaliDigits,MONTH_NAMES,FISCAL_MONTHS} from './accounts-core.mjs';
import {KINDS,LETTER_FIELDS,BOOK_NAMES,today,fiscalYearOf,fiscalLabel,timeNow,listLetterYears,loadLetterYear,addLetter,editLetter,cancelLetter,filterLetters,registerHtml,nepaliNumber,typedNumber} from './letters-book.mjs';

// The owner's rule for this page: everything in Nepali, buttons and digits too.
const WORDS={in:{add:'नयाँ दर्ता',edit:'दर्ता सच्याउने',off:'रद्द भएको दर्ता',party:'पठाउनेको नाम',date:'दर्ता मिति',save:'दर्ता गर्नुहोस्'},
 out:{add:'नयाँ चलानी',edit:'चलानी सच्याउने',off:'रद्द भएको चलानी',party:'पाउनेको नाम',date:'चलानी मिति',save:'चलानी गर्नुहोस्'}};
const NAMES={date:'मिति',time:'समय',party:'नाम',subject:'विषय',letterNo:'पत्र संख्या',person:'बुझ्नेको नाम',peon:'परिचर किताब नं.',file:'फाइल',remark:'कैफियत',letterDate:'पत्रको मिति',personDate:'बुझेको मिति'};
const NUMBERS=['date','time','letterNo','letterDate','personDate','peon'],shown=(k,v)=>NUMBERS.includes(k)?nepaliNumber(v??''):v??'';

export function mountLetters({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),isCurrent=()=>true,route={get:()=>location.hash,set:v=>history.replaceState(null,'',v)}}={}){
const $=id=>root.getElementById(id);
let auth,authSdk,api,db,actor=null,busy=false,epoch=0,school=null,unsubscribe=null,disposed=false,kind='in',fy='',year={lastIn:0,lastOut:0,letters:[]},editing=null,token='',start='';
const drafts={};// what was typed in the other book stays there
const active=()=>!disposed&&isCurrent();
const message=(t,k='')=>{const m=$('message');m.textContent=t;m.className=k;if(k==='err')m.scrollIntoView({block:'center'})};// the button may stand far below it on a phone
const errText=e=>/[\u0900-\u097F]/.test(String(e?.message??''))?e.message:neError(e);
const readDocument=async p=>{const s=await api.getDocFromServer(api.doc(db,...p.split('/')));return s.exists()?s.data():null};
const at=()=>({db,api,auth,schoolId:actor.schoolId,fy});
const field=k=>$('f-'+k),values=()=>Object.fromEntries(LETTER_FIELDS.map(k=>[k,field(k).value]));
// What was not touched goes back exactly as it was stored, not as it is shown.
const corrected=()=>{const typed=values();for(const k of LETTER_FIELDS)if(typed[k]===shown(k,editing[k]))typed[k]=editing[k]??'';return typed};
const dirty=()=>!!actor&&JSON.stringify(values())!==start;
const thisYear=()=>fiscalYearOf(today());

// ---------- form ----------
function blank(){return {...Object.fromEntries(LETTER_FIELDS.map(k=>[k,''])),date:today(),time:timeNow(),...(kind==='out'?{letterNo:nepaliDigits(fiscalLabel(fy)),letterDate:today()}:{})}}
function openForm(letter=null,typed=null){
 editing=letter;token=typed?.token??crypto.randomUUID();
 const w=WORDS[kind],next=year[KINDS[kind].last],data=letter??typed?.blank??blank(),off=letter?.status==='cancelled',old=!letter&&fy!==thisYear();
 for(const k of LETTER_FIELDS)field(k).value=shown(k,data[k]);
 start=JSON.stringify(values());
 if(typed)for(const k of LETTER_FIELDS)field(k).value=typed.values[k];
 $('formTitle').textContent=off?w.off:letter?w.edit:w.add;$('formNo').textContent=letter||next?'नं. '+nepaliDigits(letter?letter.no:next+1):'';
 $('save').textContent=letter?'परिवर्तन राख्नुहोस्':w.save;
 $('partyLabel').textContent=w.party;$('dateLabel').textContent=w.date;$('personLabel').textContent=NAMES.person;$('partyHead').textContent=w.party;
 $('peonField').hidden=kind==='in';$('firstField').hidden=$('firstHint').hidden=!!letter||!!next||old;field('first').value=typed?.first??'';
 $('closeEdit').hidden=!letter;$('askCancel').hidden=!letter||off;$('cancelBox').hidden=true;$('cancelReason').value='';
 $('save').hidden=off;for(const k of LETTER_FIELDS)field(k).disabled=off;
 $('more').open=!!letter||!!typed&&['person','personDate','peon','file','remark'].some(k=>typed.values[k]!==data[k]);
 const lines=(letter?.history??[]).map(h=>({when:new Date(h.at),text:h.action==='cancel'?'रद्द: '+letter.cancelReason:'पहिले: '+Object.entries(h.before).map(([k,v])=>NAMES[k]+': '+(shown(k,v)||'—')).join(', ')})).reverse();
 $('changesBox').hidden=!lines.length;
 $('changes').replaceChildren(...lines.map(l=>{const li=document.createElement('li');li.textContent=nepaliDigits(today(l.when)+' '+timeNow(l.when))+' · '+l.text;return li}));
 $('form').closest('section').hidden=old;
}
function known(id,key){$(id).replaceChildren(...[...new Set(year.letters.map(l=>l[key]).filter(Boolean))].sort().map(v=>{const o=document.createElement('option');o.value=v;return o}))}
function show(){
 for(const k of Object.keys(KINDS))$('tab-'+k).setAttribute('aria-pressed',String(k===kind));
 const rows=filtered().reverse();
 $('rows').replaceChildren(...rows.map(l=>{
  const tr=document.createElement('tr'),off=l.status==='cancelled';if(off)tr.className='off';
  const cell=(text,cls='')=>{const td=document.createElement('td');td.textContent=text;td.className=cls;td.title=text;tr.append(td);return td};
  cell(nepaliDigits(l.no));const d=cell('','cut');d.append(...phone(nepaliDigits(l.date)));
  cell(l.party,'cut');cell(off?'रद्द: '+l.cancelReason:l.subject);cell(shown('letterNo',l.letterNo),'more');cell(nepaliDigits(l.letterDate),'more');cell(l.person,'more');cell(l.file,'more');
  const b=document.createElement('button');b.type='button';b.className='light';b.textContent=off?'हेर्ने':'सच्याउने';b.setAttribute('aria-label',b.textContent+' '+nepaliDigits(l.no));
  b.onclick=()=>{if(busy||dirty()&&!confirm('सुरक्षित नगरिएको विवरण हराउँछ। यो पत्र खोल्ने?'))return;message('');openForm(l);$('form').closest('section').scrollIntoView({block:'start'})};
  const td=cell('');td.append(b);return tr;
 }));
 $('empty').hidden=!!rows.length;$('empty').textContent=year.letters.some(l=>l.kind===kind)?'खोजेको पत्र भेटिएन।':'यो वर्षको '+BOOK_NAMES[kind]+'मा पत्र राखिएको छैन।';
 $('print').disabled=$('excel').disabled=!rows.length;
 known('knownParties','party');known('knownPeople','person');known('knownFiles','file');
}
// A phone shows month and day; the year stands above the list.
function phone(date){const y=document.createElement('span');y.className='more';y.textContent=date.slice(0,5);return [y,date.slice(5)]}
const filtered=()=>filterLetters(year.letters,{kind,text:$('search').value,month:$('month').value});
function choose(next){
 if(next===kind||!actor||busy)return;
 drafts[kind]=dirty()?{values:values(),blank:JSON.parse(start),editing,token,first:field('first').value}:null;
 kind=next;const d=drafts[kind];openForm(d?.editing??null,d);message('');show();
}
function applyHash(){choose(route.get()==='#out'?'out':'in')}
for(const k of Object.keys(KINDS))$('tab-'+k).onclick=()=>{
 // Inside the portal the menu entry is used, so that its name and the page title agree.
 const link=connection&&document.querySelector('#schoolModuleNavigation a[href="./letters.html#'+k+'"]');
 if(link)link.click();else{route.set('#'+k);choose(k)}
};
$('month').append(new Option('सबै',''),...FISCAL_MONTHS.map(m=>new Option(MONTH_NAMES[m-1],String(m).padStart(2,'0'))));
$('search').oninput=show;$('month').onchange=show;
// A phone's number keys have no "-" or ":", so they are put in while the date or time is typed.
for(const [k,type] of [['date','date'],['letterDate','date'],['personDate','date'],['time','time'],['first','']])field(k).oninput=e=>{
 const box=field(k),caret=box.selectionStart,atEnd=caret===box.value.length&&!String(e.inputType).startsWith('delete');
 const next=nepaliDigits(atEnd?typedNumber(box.value,type):box.value);
 if(next!==box.value){box.value=next;if(!atEnd)box.setSelectionRange(caret,caret)}
};
$('closeEdit').onclick=()=>{if(dirty()&&!confirm('सुरक्षित नगरिएको विवरण हराउँछ। बन्द गर्ने?'))return;message('');openForm()};
$('askCancel').onclick=()=>{$('cancelBox').hidden=false;$('cancelReason').focus()};

// ---------- saving ----------
async function work(run){
 if(busy||!actor||!active())return;const turn=epoch;lock(true);message('सुरक्षित हुँदैछ…');
 try{
  if(!await enforceSchoolIdle(auth,authSdk))throw Error('लगइनको समय सकियो। फेरि लगइन गर्नुहोस्।');
  if(turn!==epoch)return;await run(turn);
 }catch(e){if(turn===epoch)message(errText(e),'err')}finally{lock(false)}
}
const keep=l=>{year.letters=[...year.letters.filter(x=>x.id!==l.id),l].sort((a,b)=>a.no-b.no);const k=KINDS[l.kind].last;year[k]=Math.max(year[k],l.no)};
const saved=(l,text)=>{keep(l);openForm();show();message(text,'ok');$('message').scrollIntoView({block:'center'})};
$('form').onsubmit=event=>{event.preventDefault();void work(async turn=>{
 if(editing){const l=await editLetter({...at(),letter:editing,input:corrected()});if(turn===epoch)saved(l,KINDS[kind].number+' '+nepaliDigits(l.no)+' को विवरण सुरक्षित भयो।');return}
 const mine=token;let l;
 try{l=await addLetter({...at(),kind,input:values(),token,first:Number(ascii(field('first').value).trim()||NaN)})}
 catch(e){
  if(/[\u0900-\u097F]/.test(String(e?.message??'')))throw e;
  // The connection may have dropped after the letter was written: look before it is given a second number.
  const fresh=await loadLetterYear(at()).catch(()=>null);if(turn!==epoch)return;if(!fresh)throw e;
  year=fresh;l=year.letters.find(x=>x.token===mine);if(!l){show();throw e}
 }
 if(turn===epoch)saved(l,(kind==='in'?'दर्ता भयो। दर्ता नं. ':'चलानी भयो। च.नं. ')+nepaliDigits(l.no)+' र मिति '+nepaliDigits(l.date)+' पत्रमा लेख्नुहोस्।');
})};
$('doCancel').onclick=()=>void work(async turn=>{const l=await cancelLetter({...at(),letter:editing,reason:$('cancelReason').value});if(turn===epoch)saved(l,KINDS[kind].number+' '+nepaliDigits(l.no)+' रद्द भयो। नम्बर किताबमै रहन्छ।')});
$('year').onchange=async()=>{
 if(busy)return;if(dirty()&&!confirm('सुरक्षित नगरिएको विवरण हराउँछ। अर्को वर्ष खोल्ने?')){$('year').value=fy;return}
 const turn=epoch,before=fy;lock(true);message('खुल्दैछ…');fy=$('year').value;
 try{const next=await loadLetterYear(at());if(turn!==epoch)return;year=next;drafts.in=drafts.out=null;openForm();show();message('')}
 catch(e){if(turn===epoch){fy=before;$('year').value=fy;message(errText(e),'err')}}finally{lock(false)}
};
const page=()=>registerHtml({kind,letters:filtered(),fy,school,note:[$('month').value&&MONTH_NAMES[+$('month').value-1],$('search').value.trim()&&'खोजी: '+$('search').value.trim()].filter(Boolean).map(t=>' ('+t+')').join('')});
$('print').onclick=()=>{openPrintable(page(),BOOK_NAMES[kind])};
$('excel').onclick=()=>{try{downloadBlob(formOfficeFile(formPagesFromHtml(page()),'xlsx'),(kind==='in'?'darta':'chalani')+'-'+fy+'.xlsx')}catch(e){message(errText(e),'err')}};

// ---------- login ----------
function lock(v){busy=v;for(const id of ['login','logout','schoolId','email','password','save','doCancel','year'])$(id).disabled=v;
 if(!v){$('login').disabled=!auth||!!actor;$('logout').disabled=!auth?.currentUser;for(const id of ['schoolId','email','password'])$(id).disabled=!!actor}}
function resetWork(){epoch++;actor=null;school=null;editing=null;drafts.in=drafts.out=null;year={lastIn:0,lastOut:0,letters:[]};$('rows').replaceChildren();$('changes').replaceChildren();for(const id of ['knownParties','knownPeople','knownFiles'])$(id).replaceChildren();
 for(const k of LETTER_FIELDS)field(k).value='';$('search').value='';$('lettersWork').hidden=true;$('loginArea').hidden=false}
// Messages before the login has finished belong beside the login form.
const place=()=>{const m=$('message');if(actor)$('lettersWork').querySelector('.tabs').after(m);else $('lettersWork').before(m)};
place();
$('connect').onclick=async()=>{if(auth)return;try{const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);
 unsubscribe=authSdk.onAuthStateChanged(auth,u=>{if(actor&&u?.uid!==actor.uid){resetWork();place();message('प्रयोगकर्ता परिवर्तन भयो।','err')}if(!busy)lock(false)});
 $('connect').disabled=true;lock(false);message(auth.currentUser?'खुल्दैछ…':'लगइन गर्नुहोस्।');
 if(requestedSchool){$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}}catch(e){message('जडान असफल: '+errText(e),'err')}};
$('login').onclick=async()=>{
 if(busy||!auth)return;resetWork();const turn=epoch;lock(true);
 try{
  const id=validateSchoolId($('schoolId').value.trim()),fresh=!auth.currentUser;if(connection&&fresh)throw Error('मुख्य पोर्टलमा फेरि लगइन गर्नुहोस्।');
  const cred=fresh?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};$('password').value='';
  if(!fresh&&!await enforceSchoolIdle(auth,authSdk))throw Error('लगइनको समय सकियो। फेरि लगइन गर्नुहोस्।');
  if(turn!==epoch)return;
  const session=await verifySchoolSession({schoolId:id,uid:cred.user.uid,readDocument});
  if(session.role!=='school_admin')throw Error('दर्ता र चलानी किताब विद्यालय एडमिनले मात्र खोल्न पाउनुहुन्छ।');
  const current=thisYear();if(!current)throw Error('आजको मिति मिलेन। फोन वा कम्प्युटरको मिति जाँच्नुहोस्।');
  const [registry,profile,years,loaded]=await Promise.all([readDocument('schools/'+id),readDocument('schools/'+id+'/school_settings/profile'),listLetterYears({db,api,schoolId:id}),loadLetterYear({db,api,schoolId:id,fy:current})]);
  if(turn!==epoch||!active()||auth.currentUser?.uid!==cred.user.uid)return;
  const p=schoolProfileView(profile??{},registry?.name);
  actor={uid:cred.user.uid,schoolId:id};school={name:p.nameNepali||p.nameEnglish,address:p.addressNepali||p.addressEnglish};
  if(fresh)startVerifiedSchoolActivity();
  fy=current;year=loaded;$('year').replaceChildren(...[...new Set([current,...years])].map(y=>new Option(nepaliDigits(fiscalLabel(y)),y)));
  kind=route.get()==='#out'?'out':'in';place();openForm();show();message('');$('lettersWork').hidden=false;$('loginArea').hidden=true;
 }catch(e){if(turn===epoch){resetWork();place();message('लगइन भएन: '+errText(e),'err')}}finally{lock(false)}
};
$('logout').onclick=async()=>{resetWork();place();await authSdk.signOut(auth);message('लगआउट भयो।')};
$('connect').click();
const unsaved=()=>dirty()||Object.values(drafts).some(Boolean);
return {openHash(){if(!actor)return false;applyHash();return true},mayLeave:()=>!busy&&(!actor||!unsaved()||confirm('सुरक्षित नगरिएको विवरण हराउँछ। यो पेज छोड्ने?')),dispose(){disposed=true;resetWork();unsubscribe?.()}};
}
if(typeof location!=='undefined'&&location.pathname.endsWith('/letters.html'))mountLetters();
