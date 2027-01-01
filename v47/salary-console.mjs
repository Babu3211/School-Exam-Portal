// V47 Salary Book page: simple, like the school's earlier salary system.
// School Admin only. Open = 1 read, Save = 1 transaction (1 read + 1 write).
import {neError} from './nepali-feedback.mjs';
import {brandingMain} from './school-branding.mjs';
import {bsToday} from './bs-today.mjs';
import {establishedBs} from './school-settings-profile.mjs?v=estd-1';
import {openPrintable} from './print-preview.mjs';
import {SHEET_COLUMNS,cleanSheet,sheetKeys,sheetSigns,columnName,emptyColumns,hiddenAmounts,sheetTable,signsHtml,sheetExcel} from './salary-sheet.mjs?v=payroll-8';
import {epfFile,citFile,tdsFile,TDS_TYPE,bsDate,periodLastDate} from './fund-files.mjs?v=payroll-8';
import {letterHtml,letterDocx,letterPages,pagesPdf,pngLogo,schoolLines} from './bank-letter.mjs?v=payroll-8';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
import {mountSalaryBankCheck} from './salary-bank-check.mjs';
import {NEPALI_MONTHS,APPOINTMENT_TYPES,GENDERS,POSTS,calculateBook,calculateSalary,periodText,periodEndDate,MAX_SCALES,SCALE_SOURCES,epfSplit,amountInNepaliWords,money,rateTimeline,withRateTimeline,fiscalIndex} from './salary-calc.mjs?v=payroll-8';
import {emptyBook,cleanBook,cleanStaff,newStaffId,fiscalYearKey,fiscalYearLabel,toNepaliDigits,toAsciiDigits,cleanScale,bookFromBackup,backupJson,
 SALARY_EXCEL_HEADERS,staffFromExcelRows,staffExcelRow,listSalaryYears,loadSalaryBook,saveSalaryBook} from './salary-book-store.mjs?v=payroll-8';
import {followEnglishName} from './nepali-name.mjs?v=payroll-8';
import {narrowNamesOnScroll} from './narrow-names.mjs';
import {syncStaff,salaryGaps,paidConflicts,paidRecord,nextPeriod,splitText,changeInPaidPeriod,withStandardScales,scaleGroups,scaleSource,staffFromType,incentivePct} from './salary-extras.mjs?v=payroll-8';

const TAB_ALIASES={'reference-import':'import','reference-backup':'import','monthly-advance':'monthly','paid-period':'paid','reference-cit':'cit','reference-tds':'tds','reference-epf':'epf','reference-insurance':'insurance','restricted-epfFatwari':'epf','restricted-insuranceFatwari':'insurance'};
const errText=e=>/[\u0900-\u097F]/.test(String(e?.message??''))?e.message:neError(e);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const AUTOSAVE_MS=20000;

const ownPage={get:()=>location.hash,set:hash=>history.replaceState(null,'',hash)};
export function mountSalaryBook({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),isCurrent=()=>true,route=ownPage}={}){
const ending=new AbortController(),{signal}=ending;let unsubscribe=null;
const active=()=>!signal.aborted&&isCurrent();
narrowNamesOnScroll(root,'.lines .who');
const $=id=>root.getElementById(id);
let auth,authSdk,api,db,actor=null,busy=false,epoch=0;
let book=null,version=0,newestYear=true,fyKey='',dirty=false,typed=false,autosaveTimer=null,schoolInfo={},profileInfo={},schoolLogo='',pendingImport=null,editingId=null;
const bankCheck=mountSalaryBankCheck({host:root.querySelector('[data-panel="staff"]'),context:()=>active()&&actor?.role==='school_admin'&&book?{book,busy,dirty}:null});
const message=(text,kind='')=>{const m=$('message');m.textContent=text;m.className=kind};
const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null};

// ---------------- login ----------------
function lock(v){
 busy=v;
 for(const id of ['login','logout','schoolId','email','password'])$(id).disabled=v;
 if(!v){$('login').disabled=!auth||!!actor;$('logout').disabled=!auth?.currentUser;for(const id of ['schoolId','email','password'])$(id).disabled=!!actor}
 for(const id of ['saveBook','reloadBook','yearSelect'])$(id).disabled=v||!actor;
}
function resetWork(){bankCheck.clear();epoch++;actor=null;book=null;version=0;dirty=false;clearTimeout(autosaveTimer);$('salaryWork').hidden=true;$('salaryWork').inert=false;$('loginArea').hidden=false}
// Inside the portal the page itself shows at once; it cannot be used until this year's book has arrived.
function showFrame(){$('yearSelect').replaceChildren(new Option(fiscalYearLabel(defaultYearKey()),defaultYearKey()));$('salaryWork').hidden=false;$('salaryWork').inert=true;$('loginArea').hidden=true;showTab(currentHashTab())}
$('connect').onclick=async()=>{
 if(auth)return;
 try{
  const connected=connection??await connectSchoolFirebase();if(!active())return;
  ({auth,authSdk,db,api}=connected);
  unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(actor&&user?.uid!==actor.uid){resetWork();message('प्रयोगकर्ता परिवर्तन भयो। पुनः Login गर्नुहोस्।','err')}if(!busy)lock(false)});
  $('connect').disabled=true;lock(false);message(auth.currentUser?'Loading…':'Login गर्नुहोस्।');
  if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}catch(e){message(errText(e),'err')}}
 }catch(e){message('जडान असफल: '+errText(e),'err')}
};
$('login').onclick=async()=>{
 if(busy||!auth)return;
 resetWork();const request=epoch;if(connection&&auth.currentUser)showFrame();lock(true);
 try{
  const id=validateSchoolId($('schoolId').value.trim());
  const fresh=!auth.currentUser;if(connection&&fresh)throw new Error('मुख्य पोर्टलमा फेरि Login गर्नुहोस्।');
  const cred=fresh?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};
  $('password').value='';
  if((!fresh&&!await enforceSchoolIdle(auth,authSdk))||request!==epoch)return;
  const uid=cred.user.uid;
  const session=await verifySchoolSession({schoolId:id,uid,readDocument});
  if(session.role!=='school_admin')throw new Error('तलब विवरण School Admin ले मात्र खोल्न पाउनुहुन्छ।');
  // The usual year and the staff list are read together with the list of years, not after it.
  const ahead={key:defaultYearKey(),book:loadSalaryBook({db,api,schoolId:id,fyKey:defaultYearKey()}),staff:readStaff(id)};for(const p of [ahead.book,ahead.staff])p.catch(()=>{});
  const [school,profile,branding,years]=await Promise.all([readDocument('schools/'+id),readDocument('schools/'+id+'/school_settings/profile').catch(()=>null),readDocument('schools/'+id+'/login_branding/main').catch(()=>null),listSalaryYears({db,api,schoolId:id})]);
  if(request!==epoch||auth.currentUser?.uid!==uid)return;
  actor={uid,schoolId:id,role:session.role};
  schoolInfo={name:profile?.nameNepali||school?.name||'',nameEn:profile?.nameEnglish||'',address:profile?.addressNepali||'',addressEn:profile?.addressEnglish||'',estd:establishedBs(profile?.establishedNepali)};
  schoolLogo=brandingMain(id,branding)?.logo??'';$('schoolLogo').hidden=!schoolLogo;if(schoolLogo)$('schoolLogo').src=schoolLogo;else $('schoolLogo').removeAttribute('src');
  profileInfo={name:profile?.nameNepali||'',nameEn:schoolInfo.nameEn,address:schoolInfo.address,addressEn:schoolInfo.addressEn,estd:schoolInfo.estd};
  $('schoolTitle').textContent=schoolInfo.name||school?.name||'';$('schoolMeta').textContent='EMIS: '+id;
  fillYearSelect(years);
  if(fresh)startVerifiedSchoolActivity();
  await openYear($('yearSelect').value,years,ahead);if(request!==epoch)return;
  $('salaryWork').inert=false;$('salaryWork').hidden=false;$('loginArea').hidden=true;
  showTab(currentHashTab());
 }catch(e){if(request===epoch){resetWork();message('Login असफल: '+errText(e),'err')}}
 finally{lock(false)}
};
$('signOutTop').onclick=()=>$('logout').click();
$('logout').onclick=async()=>{if(dirty&&!confirm('Save नगरिएका परिवर्तन हराउँछन्। Sign out गर्ने?'))return;resetWork();await authSdk.signOut(auth);message('Sign out भयो।')};

// ---------------- fiscal year ----------------
function defaultYearKey(){return '2083-84'}
function fillYearSelect(years){
 const keys=new Set(years);keys.add(defaultYearKey());
 const latest=[...keys].sort().at(-1),[a]=latest.split('-').map(Number);keys.add((a+1)+'-'+String((a+2)%100).padStart(2,'0'));
 const sel=$('yearSelect');sel.innerHTML='';
 for(const k of [...keys].sort().reverse()){const o=new Option(fiscalYearLabel(k)+(years.includes(k)?'':' (नयाँ)'),k);sel.add(o)}
 sel.value=years[0]||defaultYearKey();
}
async function openYear(key,years,ahead=null){
 bankCheck.clear();
 newestYear=!(years??[]).some(y=>y>key);
 // The staff list is read together with the book, not after it.
 const staff=newestYear?ahead?.staff??readStaff():null;staff?.catch(()=>{});
 const r=await (ahead?.key===key?ahead.book:loadSalaryBook({db,api,schoolId:actor.schoolId,fyKey:key}));
 fyKey=key;version=r.version;
 if(r.exists)book=r.book;
 else{
  // New fiscal year: start from the latest saved year (staff, scales, bank) so nothing is typed twice.
  const prev=(years??[]).filter(y=>y<key).sort().at(-1);
  const base=prev?(await loadSalaryBook({db,api,schoolId:actor.schoolId,fyKey:prev})).book:null;
  book=emptyBook(fiscalYearLabel(key));
  if(base){book.scales=base.scales;book.bank=base.bank;book.school=base.school;book.staff=base.staff.map(({rateHistory,...t})=>({...t,advanceDed:0,partialDays:30,included:true}))}
  book.settings.fiscalYear=fiscalYearLabel(key);
  for(const k of ['removedStaff','staffSynced','sheet','epfOffice'])if(base?.settings[k])book.settings[k]=base.settings[k];
 }
 for(const k of ['name','nameEn','address','addressEn','estd'])if(!book.school[k])book.school[k]=schoolInfo[k]||'';
 // School Profile is the source of these; an earlier year keeps what it was saved with.
 if(newestYear)for(const [k,v] of Object.entries(profileInfo))if(v)book.school[k]=v;
 setDirty(!r.exists&&book.staff.length>0);
 renderAll();
 const carried=!r.exists&&book.staff.length>0;let brought='',failed=false;
 // An earlier year keeps the people it had.
 if(newestYear)try{brought=await bringStaff(staff)}catch(e){failed=true;brought=' Teacher/Staff सूची ल्याउन सकिएन: '+errText(e)}
 message((r.exists?'आ.व. '+fiscalYearLabel(key)+' को तलब विवरण खुल्यो।':'आ.व. '+fiscalYearLabel(key)+' नयाँ हो।'+(carried?' अघिल्लो वर्षको कर्मचारी विवरण सारियो; जाँचेर Save गर्नुहोस्।':' कर्मचारी थप्नुहोस् वा Excel/Backup बाट ल्याउनुहोस्।'))+brought,failed?'err':'');
 typed=false; // what opening itself filled in is worked out again next time
}
$('yearSelect').onchange=async e=>{
 const key=e.target.value;
 if(dirty&&!confirm('Save नगरिएका परिवर्तन हराउँछन्। अर्को आ.व. खोल्ने?')){e.target.value=fyKey;return}
 lock(true);try{const years=[...$('yearSelect').options].filter(o=>!o.text.includes('नयाँ')).map(o=>o.value);await openYear(key,years)}catch(err){message(errText(err),'err')}finally{lock(false)}
};
$('reloadBook').onclick=async()=>{
 if(dirty&&!confirm('Save नगरिएका परिवर्तन हराउँछन्। Refresh गर्ने?'))return;
 lock(true);try{const years=await listSalaryYears({db,api,schoolId:actor.schoolId});await openYear(fyKey,years)}catch(e){message(errText(e),'err')}finally{lock(false)}
};

// ---------------- save ----------------
function setDirty(v){
 dirty=typed=v;const s=$('saveState');
 s.textContent=v?'● Save बाँकी':(version?'✓ सुरक्षित (संस्करण '+version+')':'');s.className='status '+(v?'dirty':'saved');
 clearTimeout(autosaveTimer);if(v&&version>0)autosaveTimer=setTimeout(()=>save(true),AUTOSAVE_MS);
}
function changed(){setDirty(true);renderAll()}
async function save(auto=false){
 if(!actor||busy||!dirty)return;
 lock(true);
 try{
  const r=await saveSalaryBook({db,api,auth,schoolId:actor.schoolId,fyKey,book,expectedVersion:version});
  version=r.version;book=r.book;setDirty(false);renderAll();
  const opt=$('yearSelect').selectedOptions[0];if(opt?.text.includes('नयाँ'))opt.text=fiscalYearLabel(fyKey);
  message((auto?'स्वतः ':'')+'Save भयो।','saved');
 }catch(e){clearTimeout(autosaveTimer);message('Save भएन: '+(e.code==='smss/salary-book-conflict'?e.message:errText(e)),'err')}
 finally{lock(false)}
}
$('saveBook').onclick=()=>save(false);
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}},{signal});

// ---------------- tabs ----------------
function currentHashTab(){const h=route.get().slice(1);return TAB_ALIASES[h]??(root.querySelector('[data-panel="'+CSS.escape(h)+'"]')?h:'dashboard')}
function showTab(tab){
 if(tab!=='staff')bankCheck.clear();
 for(const p of root.querySelectorAll('[data-panel]'))p.hidden=p.dataset.panel!==tab;
 // Five groups on top; the pages of the open group stand below them.
 const group=root.querySelector('#tabs [data-sub]:has([data-tab="'+tab+'"])')?.dataset.sub;
 for(const row of root.querySelectorAll('#tabs [data-sub]'))row.hidden=row.dataset.sub!==group;
 for(const b of root.querySelectorAll('#tabs button'))b.setAttribute('aria-selected',String(b.dataset.group?b.dataset.group===group:b.dataset.tab===tab));
}
$('tabs').onclick=e=>{const d=e.target.closest('button')?.dataset,t=d?.group?root.querySelector('#tabs [data-sub='+d.group+'] [data-tab]').dataset.tab:d?.tab;if(t){route.set('#'+t);showTab(t)}};
if(!connection)addEventListener('hashchange',()=>showTab(currentHashTab()),{signal});

// ---------------- rendering ----------------
const NEEDED_DETAILS=['school.name','school.principal','school.accountOfficer','bank.bankName'];// what the reports and the bank letter cannot do without
let scaleFilter='';
const calc=()=>calculateBook(book);
const n=v=>'<td class="n">'+money(v)+'</td>';
function renderAll(){
 if(!book)return;
 bankCheck.clear();
 const c=calc(),s=book.settings;
 // dashboard
 $('dashCards').innerHTML=[['कुल शिक्षक/कर्मचारी',c.totals.count+' जना'],['अवधि',periodText(s.fromMonth,s.toMonth)+' ('+c.months+' महिना)'],['खुद निकासा','रू. '+money(c.totals.netPayable)],['कुल कट्टी','रू. '+money(c.totals.periodTotalDed)],['सा.सु. कर','रू. '+money(c.totals.taxAmount)],['पेश्की कट्टी','रू. '+money(c.totals.advanceDed)]]
  .map(([k,v])=>'<div class="card">'+esc(k)+'<b>'+esc(v)+'</b></div>').join('');
 $('dashRows').innerHTML=c.included.map((t,i)=>'<tr><td>'+(i+1)+'</td><td class="who"><b>'+esc(t.name)+'</b></td><td>'+esc(t.rank||'-')+'</td>'+n(t.monthlyGross)+n(t.periodTotalDed)+n(t.taxAmount)+n(t.netPayable)+'<td class="act"><button class="light" data-edit="'+esc(t.id)+'">Edit</button></td></tr>').join('')||'<tr><td colspan="8" class="hint">अहिलेसम्म कर्मचारी छैनन्। "कर्मचारी विवरण" वा "Excel / Backup" मा जानुहोस्।</td></tr>';
 // staff
 const gaps=salaryGaps(book),missing=new Map(gaps.rows.map(g=>[g.id,g.missing])),staffTotal=book.staff.length;
 $('staffCount').innerHTML='जम्मा '+staffTotal+' जना'+(staffTotal?' · <span class="saved">✓ '+(staffTotal-missing.size)+' जनाको मिलेको</span>'+(missing.size?' · <span class="dirty">⚠ '+missing.size+' जनाको भर्न बाँकी</span>':''):'');
 const gone=book.settings.removedStaff?.length??0;$('staffBringBack').hidden=!gone;$('staffBringBack').textContent='हटाइएका '+toNepaliDigits(gone)+' जना फेरि ल्याउने';
 const typeOptions=typeOptionsHtml();
 $('staffRows').innerHTML=book.staff.map((t,i)=>staffRowHtml(t,i,missing.get(t.id)??[],typeOptions)).join('')||'<tr><td colspan="17" class="hint">कर्मचारी छैनन्।</td></tr>';
 for(const el of root.querySelectorAll('[data-staff-type]')){const rank=staffById(el.dataset.staffType)?.rank??'';if(rank&&!book.scales[rank])el.add(new Option(rank,rank));el.value=rank}
 // scales
 $('scaleFilter').innerHTML=['',...SCALE_SOURCES].map(k=>'<button class="light" data-scale-source="'+esc(k)+'" aria-pressed="'+(k===scaleFilter)+'">'+esc(k||'सबै')+'</button>').join('');
 const types=Object.values(book.scales),unfilled=types.filter(v=>!v.basic).length;
 $('scaleCount').innerHTML='जम्मा '+toNepaliDigits(types.length)+' प्रकार · <span class="saved">✓ '+toNepaliDigits(types.length-unfilled)+' को रकम भरिएको</span>'+(unfilled?' · <span class="dirty">⚠ '+toNepaliDigits(unfilled)+' को भर्न बाँकी</span>':'');
 $('scaleRows').innerHTML=scaleGroups(book.scales,scaleFilter).map(g=>'<tr class="group"><th colspan="11"><span>'+esc(g.type)+'</span></th></tr>'+g.rows.map(([k,v])=>scaleRowHtml(k,v)).join('')).join('')||'<tr><td colspan="11" class="hint">कुनै प्रकार छैन।</td></tr>';
 // monthly
 for(const [id,val] of [['fromMonth',s.fromMonth],['toMonth',s.toMonth]]){const sel=$(id);if(!sel.options.length)NEPALI_MONTHS.forEach((m,i)=>sel.add(new Option(m,i+1)));sel.value=String(val)}
 $('periodShow').value=periodText(s.fromMonth,s.toMonth)+' — '+c.months+' महिना';$('festivalOption').value=s.festivalOption;$('dressAmount').value=s.dressAmount;$('dressAmount').disabled=s.festivalOption!=='dress';
 $('monthlyRows').innerHTML=c.rows.map((t,i)=>'<tr class="'+(t.included===false?'off':'')+'"><td><input type="checkbox" data-include="'+esc(t.id)+'"'+(t.included===false?'':' checked')+' aria-label="समावेश"></td><td>'+(i+1)+'</td><td class="who"><b>'+esc(t.name)+'</b></td><td class="n"><b>'+money(t.netPayable)+'</b></td><td><input class="days" type="number" min="1" max="30" data-days="'+esc(t.id)+'" value="'+t.daysWorked+'"></td><td><input type="number" min="0" step="0.01" data-advance="'+esc(t.id)+'" value="'+(t.advanceDed||0)+'"></td>'+n(t.gradeInclusiveBasic)+n(t.monthlyGross)+n(t.periodTotalDed)+n(t.festivalAllowance)+n(t.taxAmount)+'<td class="act"><button class="light" data-edit="'+esc(t.id)+'">Edit</button></td><td>'+(t.rateSplit?esc(splitText(t)):'')+'</td></tr>').join('');
 $('monthlyFoot').innerHTML='<tr><th colspan="3">जम्मा ('+c.totals.count+' जना)</th><td class="n"><b>'+money(c.totals.netPayable)+'</b></td><td colspan="3"></td>'+n(c.totals.monthlyGross)+n(c.totals.periodTotalDed)+n(c.totals.festivalAllowance)+n(c.totals.taxAmount)+'<td colspan="2"></td></tr>';
 // reports
 $('sheetNote').textContent='भरपाइमा '+c.totals.count+' जना।';renderSheetSetup(c);
 $('sheetHost').innerHTML=salarySheetHtml(c);
 for(const k of ['epf','insurance','cit','tds'])$(k+'Host').innerHTML=reportTable(k,c)+splitNoteHtml(c,k);
 $('ssfPanel').hidden=!(c.totals.ssfPeriod>0);$('ssfHost').innerHTML=reportTable('ssf',c);
 const higher=c.included.filter(t=>t.year.taxable>1_000_000);
 $('taxHigher').textContent=higher.length?'वार्षिक करयोग्य आय १० लाख नाघेका: '+higher.map(t=>t.name+' (करयोग्य रु. '+money(t.year.taxable)+', वर्षको कर रु. '+money(t.year.tax)+')').join(', ')+'।':'';
 renderUploads(c);
 $('bankLetterDate').value=s.bankLetterDate||letterToday();$('letterToday').hidden=!s.bankLetterDate;$('letterCheque').value=s.letterCheque??'';
 $('letterHost').innerHTML=bankLetterHtml(c);
 // still to fill in
 const paid=[...(s.paid??[])].reverse();
 $('salaryTodo').innerHTML=!book.staff.length?'<p class="hint">"कर्मचारी विवरण" मा अहिलेसम्म कोही छैनन्। Teacher / Staff मा थपेपछि यहाँ आफैं आउँछन्।</p>':gaps.rows.length||gaps.school.length?'<h3>भर्न बाँकी</h3>'+(gaps.school.length?'<p class="dirty">विद्यालय/बैंक विवरण: '+esc(gaps.school.join(', '))+'</p>':'')+(gaps.rows.length?'<div class="scroll"><table class="lines"><thead><tr><th class="who">नाम</th><th>कार्य</th><th>बाँकी विवरण</th></tr></thead><tbody>'+gaps.rows.map(g=>'<tr><td class="who"><b>'+esc(g.name)+'</b></td><td class="act"><button class="light" data-edit="'+esc(g.id)+'">भर्ने</button></td><td>'+esc(g.missing.join(', '))+'</td></tr>').join('')+'</tbody></table></div>':''):'<p class="saved">✓ सबै आवश्यक विवरण भरिएको छ।</p>';
 $('paidWarn').textContent=paidConflicts(book).join(' · ');
 $('paidRows').innerHTML=paid.map(p=>'<tr class="'+(p.status==='cancelled'?'off':'')+'"><td>'+esc(p.date)+'</td><td class="who"><b>'+esc(periodText(p.fromMonth,p.toMonth))+'</b></td><td>'+(p.status==='cancelled'?'<span class="err">रद्द: '+esc(p.cancelReason)+'</span>':'<b class="saved">✓ भुक्तानी</b>')+'</td><td>'+p.totals.count+'</td>'+[p.totals.netPayable,p.totals.taxAmount,p.totals.epfPeriod,p.totals.citPeriod,p.totals.insPeriod].map(n).join('')+'<td class="act"><button class="light" data-paidprint="'+esc(p.id)+'">प्रिन्ट</button>'+(p.status==='paid'?'<button class="danger" data-paidcancel="'+esc(p.id)+'">रद्द</button>':'')+'</td></tr>').join('')||'<tr><td colspan="10" class="hint">अहिलेसम्म भुक्तानी पक्का गरिएको छैन।</td></tr>';
 // school/bank
 for(const i of root.querySelectorAll('[data-school]')){i.readOnly=fromProfile(i.dataset.school);if(root.activeElement!==i)i.value=book.school[i.dataset.school]??''}
 $('logoShow').hidden=!schoolLogo;if(schoolLogo)$('logoShow').src=schoolLogo;$('logoMark').innerHTML=schoolLogo?'<b class="saved">✓ School Profile बाट</b>':'<span class="hint">School Profile मा राख्नुहोस्</span>';
 for(const i of root.querySelectorAll('[data-bank]'))if(root.activeElement!==i)i.value=book.bank[i.dataset.bank]??'';
 for(const el of root.querySelectorAll('[data-mark]')){const [k,f]=el.dataset.mark.split('.');el.innerHTML=book[k][f]?'<b class="saved">✓ '+(k==='school'&&fromProfile(f)?'School Profile बाट':'मिलेको')+'</b>':NEEDED_DETAILS.includes(el.dataset.mark)?'<b class="dirty">⚠ भर्न बाँकी</b>':'<span class="hint">चाहिए मात्र</span>'}
}
const fromProfile=k=>newestYear&&!!profileInfo[k];
// Name and address in both languages, for the top of the salary sheet and the reports.
const schoolHead=()=>{const l=Object.fromEntries(schoolLines(book.school));return '<h3 style="margin:2px;text-align:center">'+esc(l.name)+'</h3>'+[l.nameEn,[l.address,l.addressEn].filter(Boolean).join(' · ')].filter(Boolean).map(v=>'<div style="text-align:center">'+esc(v)+'</div>').join('')};
// The school's logo at the left of a printed heading.
const withLogo=html=>schoolLogo?'<div style="position:relative;min-height:64px"><img src="'+esc(schoolLogo)+'" alt="" style="position:absolute;left:0;top:0;height:60px;width:auto;max-width:90px;object-fit:contain">'+html+'</div>':html;
const fiscalYearKeyLabel=()=>fyKey.split('-')[0];
const fyText=()=>book.settings.fiscalYear||fiscalYearLabel(fyKey);

// Promoted staff: month-by-month figures under the table.
function splitNoteHtml(c,kind){
 const field={epf:'epfDedMonthly',cit:'citDedMonthly',insurance:'insDedMonthly',sheet:'monthlyGross'}[kind];if(!field)return '';
 const list=c.included.filter(t=>t.rateSplit&&(kind==='sheet'||t[field]>0));if(!list.length)return '';
 const label={sheet:'मासिक कुल',epf:'सञ्चय कोष',cit:'ना.ल.को.',insurance:'बिमा'}[kind];
 return '<div class="split-note" style="margin-top:8px"><b>दर्जा परिवर्तन (प्रत्येक महिना ३० दिन मानी):</b>'+list.map(t=>'<div>'+esc(t.name)+': '+esc(splitText(t))+'। '+label+': '+t.rateSplit.perMonth.map(m=>esc(NEPALI_MONTHS[m.month-1])+' '+money(m[field])).join(', ')+'</div>').join('')+(c.months>1&&(kind==='sheet'||kind==='epf')?'<div>तालिकाको मासिक अङ्क यी महिनाको औसत हो; अवधिको जम्मा ठीक महिनैपिच्छेको जोड हो।</div>':'')+'</div>';
}
function salarySheetHtml(c){
 const s=book.settings,head='<div style="text-align:center"><div>तलवी भरपाइ, आ.व. '+esc(fyText())+'</div>'+schoolHead()+'<div>'+esc(periodText(s.fromMonth,s.toMonth))+' ('+c.months+' महिना)</div></div>';
 return withLogo(head)+sheetTable(c.included,s.sheet,s.festivalOption)+splitNoteHtml(c,'sheet')+signsHtml(s.sheet);
}
// Who is on the sheet, which columns it shows and who signs it.
function renderSheetSetup(c){
 const sheet=book.settings.sheet,keys=new Set(sheetKeys(sheet)),hidden=hiddenAmounts(c.included,sheet);
 $('sheetPeople').innerHTML=c.rows.map(t=>'<label><input type="checkbox" data-include="'+esc(t.id)+'"'+(t.included===false?'':' checked')+'> '+esc(t.name)+'</label>').join('')||'<span class="hint">कर्मचारी छैनन्।</span>';
 $('sheetColumns').innerHTML=SHEET_COLUMNS.filter(x=>!x.must).map(x=>'<label><input type="checkbox" data-sheet-column="'+x.k+'"'+(keys.has(x.k)?' checked':'')+'> '+esc(columnName(x,book.settings.festivalOption))+'</label>').join('');
 const signs=sheetSigns(sheet);for(const i of root.querySelectorAll('[data-sheet-sign]'))if(root.activeElement!==i)i.value=signs[Number(i.dataset.sheetSign)]??'';
 $('sheetWarn').textContent=hidden.length?'लुकाइएको महलमा रकम छ, त्यसैले देखिएका अङ्क मात्र जोड्दा खुद रकम मिल्दैन: '+hidden.map(x=>columnName(x,book.settings.festivalOption)).join(', '):'';
}
function setSheet(change){const next=cleanSheet({columns:sheetKeys(book.settings.sheet),signs:sheetSigns(book.settings.sheet),...change});if(next)book.settings.sheet=next;else delete book.settings.sheet;changed()}
function reportData(kind,c){
 const L=c.included,s=book.settings;
 if(kind==='epf'){let i=0;return {title:'कर्मचारी सञ्चय कोष',headers:['S.NO','Designation','NAME','PF Number','Total Fund Deducted','PF Deducted from Employee','PF Contribution by Employer'],rows:L.filter(t=>t.epfDedMonthly>0).map(t=>{const x=epfSplit(t.epfDedMonthly,t.epfAdd>0);return [++i,t.post||'शिक्षक',t.nameEn||t.name,t.epfNo,x.total,x.employee,x.employer]}),money:[4,5,6]}}
 if(kind==='insurance')return {title:'शिक्षक बिमा',headers:['AC NO','OLD AC NO','EMP SERIAL NO','AMOUNT','CUSTOMER NAME'],rows:L.filter(t=>t.hasBima).map(t=>[t.bimaCard,'','',t.insPeriod,t.nameEn||t.name]),money:[3]};
 if(kind==='cit')return {title:'नागरिक लगानी कोष',headers:['AC NO','OLD AC NO','EMP SERIAL NO','AMOUNT','CUSTOMER NAME'],rows:L.filter(t=>t.citDedMonthly>0).map(t=>[t.citNo,'','',t.citPeriod,t.nameEn||t.name]),money:[3]};
 if(kind==='ssf')return {title:'सामाजिक सुरक्षा कोष',headers:['S.NO','Name','SSF Number','Employee 11%','Employer 20%','Total 31%'],rows:L.filter(t=>t.ssfPeriod>0).map((t,i)=>{const own=Math.round(t.ssfPeriod*1100/31)/100;return [i+1,t.nameEn||t.name,t.ssfNo,own,Math.round((t.ssfPeriod-own)*100)/100,t.ssfPeriod]}),money:[3,4,5]};
 const tDate=tdsDay().replaceAll('-','.');
 return {title:'तलबमा कर (TDS)',headers:['Pan','Name','T Date','Date Type','Payment Amount','TDS Amount','TDS Type'],rows:L.filter(t=>t.taxAmount>0).map(t=>[t.pan,t.nameEn||t.name,tDate,'BS',t.taxableGross,t.taxAmount,TDS_TYPE]),money:[4,5]};
}
// ---------------- files for the online portals ----------------
let portalDates={};// typed on this page only, for the chosen period
const periodKey=()=>[fyKey,book.settings.fromMonth,book.settings.toMonth].join('_');
const typedDate=k=>portalDates.period===periodKey()?portalDates[k]:undefined;
const tdsDay=()=>typedDate('tds')??periodLastDate(fyKey,book.settings.toMonth);
const epfDay=()=>typedDate('epf')??bsToday().replaceAll('/','-');
function uploadFile(kind,c){
 const s=book.settings;
 if(kind==='epf')return epfFile(c.included,{fyKey,fromMonth:s.fromMonth,toMonth:s.toMonth,schoolName:book.school.nameEn||book.school.name,officeCode:s.epfOffice,depositDate:epfDay()});
 return kind==='tds'?tdsFile(c.included,{date:tdsDay()}):citFile(c.included,kind);
}
const PORTALS={epf:['सञ्चय कोषको Office Login','https://officelogin.epf.org.np/'],insurance:['नागरिक लगानी कोषको eService (योजनामा शिक्षक बिमा छान्ने)','https://eservice.nlk.org.np/'],cit:['नागरिक लगानी कोषको eService','https://eservice.nlk.org.np/'],tds:['IRD को e-TDS (Load Excel File)','https://taxpayerportalb.ird.gov.np/e-tds']};
function renderUploads(c){
 if(root.activeElement!==$('epfOffice'))$('epfOffice').value=book.settings.epfOffice??'';
 $('epfDate').value=epfDay();$('tdsDate').value=tdsDay();
 for(const [k,[name,url]] of Object.entries(PORTALS)){
  const f=uploadFile(k,c);
  $(k+'File').innerHTML='Upload गर्ने फाइलमा: '+toNepaliDigits(f.count)+' जना, '+esc(periodText(book.settings.fromMonth,book.settings.toMonth))+' को जम्मा रु. '+money(f.total)+'। राख्ने ठाउँ: <a href="'+url+'" target="_blank" rel="noopener">'+esc(name)+'</a>।';
  $(k+'Problems').textContent=f.problems.length?'Upload गर्नुअघि मिलाउनुहोस्: '+f.problems.join(' '):'';
 }
}
$('epfOffice').onchange=e=>{const v=toAsciiDigits(e.target.value).trim();if(v)book.settings.epfOffice=v;else delete book.settings.epfOffice;changed()};
for(const [id,k] of [['epfDate','epf'],['tdsDate','tds']])$(id).onchange=e=>{
 if(portalDates.period!==periodKey())portalDates={period:periodKey()};
 const v=e.target.value.trim();if(v)portalDates[k]=bsDate(v)||v;else delete portalDates[k];renderAll();
};
function reportTable(kind,c){
 const d=reportData(kind,c);
 const total=d.money.map(i=>d.rows.reduce((a,r)=>a+Number(r[i]),0));
 return '<table><thead><tr>'+d.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(d.rows.map(r=>'<tr>'+r.map((v,i)=>d.money.includes(i)?n(v):'<td>'+esc(v||(v===0?'0':'-'))+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="'+d.headers.length+'" class="hint">कुनै विवरण छैन।</td></tr>')+'</tbody>'+(d.rows.length?'<tfoot><tr>'+d.headers.map((h,i)=>d.money.includes(i)?n(total[d.money.indexOf(i)]):(i===0?'<th>जम्मा</th>':'<td></td>')).join('')+'</tr></tfoot>':'')+'</table>';
}
// Today's date in Bikram Sambat, unless the Admin has written another one for this letter.
const letterToday=()=>toNepaliDigits(bsToday()||periodEndDate(fiscalYearKeyLabel(),book.settings.toMonth).replace(/\./g,'/'));
// Everything the bank letter says; the screen, print, Word and PDF all use it.
function bankLetter(c){
 const b=book.bank,s=book.settings,total=c.totals.netPayable;
 return {school:book.school,schoolCode:actor.schoolId,refNo:b.patraSankhya||fyText(),dispatchNo:b.chalanNumber,date:s.bankLetterDate||letterToday(),
  bankName:b.bankName,bankPlace:[b.bankBranch&&!/शाखा|branch/i.test(b.bankBranch)?'शाखा कार्यालय '+b.bankBranch:b.bankBranch,b.bankAddress].filter(Boolean).join(', '),
  period:NEPALI_MONTHS[s.fromMonth-1]+(s.fromMonth===s.toMonth?'':' देखि '+NEPALI_MONTHS[s.toMonth-1]),cheque:s.letterCheque??'',total:money(total),words:amountInNepaliWords(total).replace(/^रुपैयाँ /,'').replace(/( र पैसा| मात्र)/,' रुपैयाँ$1'),
  rows:c.included.map((t,i)=>[i+1,t.name,t.account||'-',money(t.netPayable),''])};
}
const bankLetterHtml=c=>c.included.length?letterHtml(bankLetter(c),schoolLogo):'<p class="hint">कुनै कर्मचारी समावेश छैन।</p>';

// ---------------- print / files ----------------
function printHtml(title,body,landscape=false){
 openPrintable('<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:A4 '+(landscape?'landscape':'portrait')+';margin:10mm}body{font:'+(landscape?'9px':'12px')+' system-ui,"Noto Sans Devanagari",sans-serif;color:#000}table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:2px 3px}th{background:#eee}td.n{text-align:right;white-space:nowrap}h2,h3{margin:2px}.sheet{font-size:var(--print,8px)}.sheet th,.sheet td{padding:3px 2px}.sheet td.who,.sheet td.who+td{white-space:nowrap}.sheet tr{break-inside:avoid}</style></head><body>'+body+'</body></html>',title);
}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}
const fileBase=()=>(book.school.nameEn||'School').replace(/[^A-Za-z0-9]+/g,'_').slice(0,40)+'_'+fyKey;
$('sheetPrint').onclick=()=>printHtml('तलवी भरपाइ',salarySheetHtml(calc()),true);
$('sheetExcel').onclick=()=>{
 const c=calc(),{headers:h,rows}=sheetExcel(c.included,book.settings.sheet);
 if(c.included.some(t=>t.rateSplit)){h.push('कैफियत');rows.forEach((r,i)=>r.push(splitText(c.included[i])))}
 download(excelWorkbook(h,rows,{sheetName:'Salary_Report'}),fileBase()+'_Salary.xlsx');
};
root.addEventListener('click',e=>{
 const ex=e.target.closest('[data-export]')?.dataset.export,pr=e.target.closest('[data-print]')?.dataset.print;
 if(ex){
  const f=uploadFile(ex,calc());if(!f.count){message(f.problems[0],'err');return}
  download(f.blob(),fileBase()+'_'+ex.toUpperCase()+'.'+f.extension);
  message(f.problems.length?'फाइल Download भयो, तर Upload गर्नुअघि मिलाउनुहोस्: '+f.problems.join(' '):'फाइल Download भयो।',f.problems.length?'err':'');
 }
 if(pr){const d=reportData(pr,calc());printHtml(d.title,withLogo(schoolHead()+'<p style="text-align:center">'+esc(d.title)+' — आ.व. '+esc(fyText())+', '+esc(periodText(book.settings.fromMonth,book.settings.toMonth))+'</p>')+reportTable(pr,calc())+splitNoteHtml(calc(),pr))}
});
$('letterPrint').onclick=()=>printHtml('बैंक पत्र',bankLetterHtml(calc()));
// One file at a time; the button says so while the file is being made.
async function letterFile(button,make){
 const c=calc();if(!c.included.length){message('कुनै कर्मचारी समावेश छैन।','err');return}
 button.disabled=true;
 try{const logo=await pngLogo(schoolLogo);await make(bankLetter(c),logo);if(schoolLogo&&!logo)message('Logo पढ्न सकिएन, त्यसैले पत्र logo बिना बन्यो।','err')}
 catch{message('बैंक पत्रको फाइल बनाउन सकिएन। प्रिन्ट प्रयोग गर्नुहोस्।','err')}finally{button.disabled=false}
}
$('letterWord').onclick=e=>letterFile(e.currentTarget,(letter,logo)=>download(letterDocx(letter,logo),fileBase()+'_Bank_Letter.docx'));
$('letterPdf').onclick=e=>letterFile(e.currentTarget,async(letter,logo)=>{const pages=await letterPages(letter,logo);showPdf(await pagesPdf(pages),pages,fileBase()+'_Bank_Letter.pdf')});
// The finished PDF on the screen, to look at, print or save.
function showPdf(pdf,pages,name){
 const box=$('pdfDialog'),urls=pages.map(p=>URL.createObjectURL(p.blob));
 $('pdfPages').innerHTML=urls.map((u,i)=>'<img src="'+u+'" alt="पाना '+toNepaliDigits(i+1)+'">').join('');
 $('pdfPrint').onclick=()=>openPrintable('<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>बैंक पत्र</title><style>@page{size:A4 portrait;margin:0}body{margin:0}img{display:block;width:99.5%;margin:0 auto;break-inside:avoid}img+img{break-before:page}</style></head><body>'+urls.map(u=>'<img src="'+u+'" alt="">').join('')+'</body></html>','बैंक पत्र');
 $('pdfSave').onclick=async()=>{
  const nav=navigator,file=new File([pdf],name,{type:pdf.type});
  if((/iP(?:hone|ad|od)/.test(nav.userAgent)||nav.platform==='MacIntel'&&nav.maxTouchPoints>1)&&nav.canShare?.({files:[file]})){try{await nav.share({files:[file]});return}catch(e){if(e?.name==='AbortError')return}}
  download(pdf,name);
 };
 $('pdfClose').onclick=()=>box.close();
 // The pictures stay a while longer: a print window may still be loading them.
 box.onclose=()=>{$('pdfPages').replaceChildren();setTimeout(()=>urls.forEach(u=>URL.revokeObjectURL(u)),60000)};
 box.showModal();$('pdfPages').scrollTop=0;
}
$('bankLetterDate').onchange=e=>{const v=toNepaliDigits(e.target.value.trim().replace(/[-.]/g,'/'));book.settings.bankLetterDate=v===letterToday()?'':v;changed()};
$('letterToday').onclick=()=>{book.settings.bankLetterDate='';changed()};
$('letterCheque').onchange=e=>{book.settings.letterCheque=e.target.value.trim();changed()};

$('sheetAll').onclick=()=>{
 // Someone whose pay is not set yet stays out, so that nobody is paid from an unfinished row.
 const added=book.staff.filter(t=>t.included===false&&t.scale>0),left=book.staff.filter(t=>t.included===false&&!(t.scale>0));
 for(const t of added)t.included=true;if(added.length)changed();
 message((added.length?added.length+' जना थपिए: '+added.slice(0,10).map(t=>t.name).join(', ')+(added.length>10?' …':'')+'।':'सबै पहिल्यै छानिएका छन्।')+(left.length?' तलब स्केल नभरिएका '+left.length+' जना छानिएनन्।':''));
};
$('sheetNone').onclick=()=>{for(const t of book.staff)t.included=false;changed()};
$('sheetHideEmpty').onclick=()=>{const c=calc(),empty=new Set(emptyColumns(c.included,book.settings.sheet));if(!c.included.length||!empty.size){message('लुकाउनुपर्ने खाली महल छैन।');return}setSheet({columns:sheetKeys(book.settings.sheet).filter(k=>!empty.has(k))});message(empty.size+' वटा खाली महल लुकाइयो।')};
$('sheetReset').onclick=()=>{delete book.settings.sheet;changed();message('भरपाइ सुरुकै ढाँचामा फर्कियो।')};

// ---------------- edits ----------------
const staffById=id=>book.staff.find(t=>t.id===id);
root.addEventListener('change',e=>{
 const el=e.target;if(!book)return;
 if(el.dataset.include){staffById(el.dataset.include).included=el.checked;changed()}
 else if(el.dataset.sheetColumn){const keys=new Set(sheetKeys(book.settings.sheet));if(el.checked)keys.add(el.dataset.sheetColumn);else keys.delete(el.dataset.sheetColumn);setSheet({columns:[...keys]})}
 else if(el.dataset.sheetSign)setSheet({signs:[...root.querySelectorAll('[data-sheet-sign]')].map(i=>i.value)})
 else if(el.dataset.staffType){
  // One choice in the list fills the type's details; a person who already has a type is asked about first.
  const i=book.staff.findIndex(t=>t.id===el.dataset.staffType),t=book.staff[i],scale=book.scales[el.value];
  if(!t||!scale||(t.rank&&!confirm(t.name+': '+t.rank+' हटाएर '+el.value+' राख्ने?\n\nस्केल, नियुक्ति र भत्ता नयाँ प्रकार अनुसार बदलिन्छन्। महिनाको बीचमा बढुवा भएको हो भने "बढुवा" थिच्नुहोस्।'))){if(t)el.value=t.rank;return}
  book.staff[i]=cleanStaff(staffFromType(t,el.value,scale));changed();message(t.name+' मा '+el.value+' राखियो।'+(scale.basic?'':' यो प्रकारको रकम खाली छ; "तलब स्केल" मा एकपटक भर्नुहोस्।')+(t.included?'':' "तलब हिसाब" मा समावेश गर्न नबिर्सनुहोस्।')+' Save गर्नुहोस्।');
 }
 else if(el.dataset.days){const v=Math.min(30,Math.max(1,Math.round(Number(el.value)||30)));staffById(el.dataset.days).partialDays=v;changed()}
 else if(el.dataset.advance){staffById(el.dataset.advance).advanceDed=Math.max(0,Number(el.value)||0);changed()}
 else if(el.dataset.school){book.school[el.dataset.school]=el.value.trim();changed()}
 else if(el.dataset.bank){book.bank[el.dataset.bank]=el.value.trim();changed()}
 else if(['fromMonth','toMonth'].includes(el.id)){book.settings[el.id]=Number(el.value);book.settings.bankLetterDate='';book.settings.letterCheque='';changed()}
 else if(el.id==='festivalOption'){book.settings.festivalOption=el.value;changed()}
 else if(el.id==='dressAmount'){book.settings.dressAmount=Math.max(0,Number(el.value)||0);changed()}
});
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||!book)return;
 if(b.dataset.edit)openStaff(b.dataset.edit);
 if(b.dataset.promote)openPromote(b.dataset.promote);
 if(b.dataset.remove){const t=staffById(b.dataset.remove);if(t&&confirm(t.name+' लाई तलब सूचीबाट हटाउने? Teacher/Staff को विवरण भने रहन्छ।')){if(t.regId)book.settings.removedStaff=[...(book.settings.removedStaff??[]),t.regId];book.staff=book.staff.filter(x=>x!==t);changed()}}
 if(b.dataset.scaleSource!==undefined){scaleFilter=b.dataset.scaleSource;renderAll();return}
 if(b.dataset.scaleEdit||b.dataset.scaleFill)openScale(b.dataset.scaleEdit||b.dataset.scaleFill);
 if(b.dataset.scaleStaff)openStaff(null,b.dataset.scaleStaff);
 if(b.dataset.scaleRemove){const used=book.staff.filter(t=>t.rank===b.dataset.scaleRemove).length;if(confirm(b.dataset.scaleRemove+' तालिकाबाट हटाउने?'+(used?'\n'+toNepaliDigits(used)+' जना कर्मचारीमा यही प्रकार छ; उनीहरूको अहिलेको रकम भने बदलिँदैन।':''))){delete book.scales[b.dataset.scaleRemove];changed()}}
});
// Teacher/Staff → salary list, each time the newest fiscal year is opened (one read per person).
const readStaff=(schoolId=actor.schoolId)=>api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'staff'),api.limit(201)));
async function bringStaff(reading=readStaff()){
 const snap=await reading;
 if(snap.docs.length>200)throw new Error('Staff सूचीमा २०० भन्दा बढी छन्। Excel बाट ल्याउनुहोस्।');
 const r=syncStaff(book,snap.docs.map(d=>({...d.data(),id:d.id})),{schoolId:actor.schoolId});
 if(r.staff.length>200)throw new Error('तलब सूची जम्मा २०० जनाभन्दा बढी हुन्छ।');
 if(!r.changed)return '';
 book.staff=r.staff;book.settings.staffSynced=true;
 changed();
 const open=r.added.filter(t=>!t.included&&!r.check.includes(t.name)).length,few=list=>list.slice(0,10).join(', ')+(list.length>10?' …':'');
 return (r.added.length?' Teacher/Staff बाट '+r.added.length+' जना आफैं थपिए: '+few(r.added.map(t=>t.name))+'। लिङ्ग र ग्रेड संख्या मिलाउनुहोस्।':'')+
  (open?' '+open+' जनाको दर्जा, स्केल वा नियुक्ति प्रकार मिलेन; भरेपछि "तलब हिसाब" मा समावेश गर्नुहोस्।':'')+
  (r.check.length?' पहिल्यै सूचीमा भएकै मान्छे हुन् कि जाँच्नुहोस् (हो भने Delete, होइन भने "तलब हिसाब" मा समावेश): '+few(r.check)+'।':'')+
  (r.renamed?' '+r.renamed+' जनाको नाम नेपालीमा राखियो।':'')+(r.made.length?' English बाट बनेका नेपाली नामको हिज्जे जाँच्नुहोस्: '+few(r.made)+'।':'')+(version?'':' Save गर्नुहोस्।');
}
$('staffBringBack').onclick=async()=>{
 if(busy||!actor||!book)return;const before=book.settings.removedStaff;lock(true);
 try{delete book.settings.removedStaff;setDirty(true);message((await bringStaff()).trim()||'थप्नुपर्ने कोही छैनन्।')}
 catch(e){book.settings.removedStaff=before;message('कर्मचारी ल्याउन सकिएन: '+errText(e),'err')}finally{lock(false);renderAll()}
};
$('govScales').onclick=()=>{if(!confirm('आ.व. २०८३/०८४ का सबै प्रकार र दर तालिकामा भर्ने? यी प्रकारको दर सरकारी दरमा फर्किन्छ। तपाईंले आफैं थपेका प्रकार बदलिँदैनन्।'))return;try{book.scales=withStandardScales(book.scales)}catch(e){message(errText(e),'err');return}changed();message('सबै प्रकार भरियो। भइरहेका कर्मचारीमा लागू गर्न "सबै कर्मचारीमा नयाँ स्केल लागू गर्ने" थिच्नुहोस्।')};
$('fillIncentive').onclick=()=>{
 const pct=(t,r)=>incentivePct(book.scales,r.rank,t.appType),hit=book.staff.filter(t=>pct(t,t)>0&&t.scale>0);
 if(!hit.length){message('प्रोत्साहन पाउने प्रकारका कर्मचारी छैनन्।');return}
 if(!confirm(hit.length+' जनाको प्रोत्साहन भत्ता तालिकाको प्रतिशत अनुसार (शुरु तलब स्केलको) राख्ने?\n\nस्थायीलाई मात्र आफैं भरिन्छ। अरूलाई दिनुपरे तलब स्केलमा त्यो प्रकारको प्रोत्साहन % वा कर्मचारीको "सच्याउने" मा रकम भर्नुहोस्।'))return;
 for(const t of hit)for(const r of [t,...(t.rateHistory??[])])if(pct(t,r)>0)r.incentive=Math.round(r.scale*pct(t,r))/100;changed();message('प्रोत्साहन भत्ता भरियो। जाँचेर Save गर्नुहोस्।');
};
$('markPaid').onclick=async()=>{
 if(busy||!book)return;
 try{
  const m=/^(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec($('paidDate').value.trim().replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d)));
  if(!m||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>32)throw new Error('भुक्तानी मिति २०८३-०६-३० जस्तो लेख्नुहोस्।');
  const date=toNepaliDigits(m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')),rec=paidRecord(book,{date,id:'p'+Date.now().toString(36)}),clash=paidConflicts(book);
  if(clash.length&&!confirm('⚠️ '+clash.join('\n⚠️ ')+'\n\nदोहोरो भुक्तानी हुन सक्छ। तैपनि राख्ने?'))return;
  if(!confirm(periodText(rec.fromMonth,rec.toMonth)+' — '+rec.totals.count+' जना, खुद रू. '+money(rec.totals.netPayable)+'\nभुक्तानी भएको भनी इतिहासमा राख्ने?'))return;
  book.settings.paid=[...(book.settings.paid??[]),rec];changed();await save(false);
  if(!dirty&&!book.settings.paid?.some(p=>p.id===rec.id))throw new Error('यो पृष्ठ पुरानो छ। Refresh गरेर फेरि गर्नुहोस्।');
  if(dirty){book.settings.paid=book.settings.paid.filter(p=>p.id!==rec.id);renderAll();return}
  showTab('paid');message('भुक्तानी इतिहासमा राखियो। लेखामा पठाउन Accounting → तलब भुक्तानी खोल्नुहोस्।','saved');
 }catch(e){message(errText(e),'err')}
};
$('nextPeriod').onclick=()=>{try{const next=nextPeriod(book);if(!confirm('अर्को अवधि '+periodText(next.settings.fromMonth,next.settings.toMonth)+' सुरु गर्ने? पेश्की कट्टी र दिन नयाँ हुन्छन्, चाडपर्व/पोशाक "समावेश नगर्ने" मा बस्छ।'))return;book=next;changed()}catch(e){message(errText(e),'err')}};
root.addEventListener('click',async e=>{
 const d=e.target.closest('button')?.dataset;if(!d||!book)return;
 const p=(book.settings.paid??[]).find(x=>x.id===(d.paidprint??d.paidcancel));if(!p)return;
 if(d.paidprint)printHtml('तलब भुक्तानी',withLogo(schoolHead()+'<p style="text-align:center">तलब भुक्तानी — आ.व. '+esc(fyText())+', '+esc(periodText(p.fromMonth,p.toMonth))+' · मिति '+esc(p.date)+(p.status==='cancelled'?' · रद्द':'')+'</p>')+'<table><thead><tr><th>क्र.सं.</th><th>नाम</th><th>दर्जा</th><th>खाता नं.</th><th>कुल</th><th>कट्टी</th><th>कर</th><th>पेश्की</th><th>खुद</th></tr></thead><tbody>'+p.rows.map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(r.name)+'</td><td>'+esc(r.rank)+'</td><td>'+esc(r.account)+'</td>'+[r.gross,r.ded,r.tax,r.adv,r.net].map(n).join('')+'</tr>').join('')+'<tr><th colspan="8">जम्मा खुद</th><td class="n"><b>'+money(p.totals.netPayable)+'</b></td></tr></tbody></table>');
 if(d.paidcancel){const reason=prompt('रद्द गर्नुको कारण लेख्नुहोस् (लेखामा भौचर बनेको भए त्यो पनि छुट्टै रद्द गर्नुहोस्):');if(!reason?.trim())return;p.status='cancelled';p.cancelReason=reason.trim();changed();await save(false)}
});
$('addScale').onclick=()=>openScale(null);
$('applyScales').onclick=()=>{
 const stale=r=>book.scales[r.rank]&&(r.scale!==book.scales[r.rank].basic||r.gradeRate!==book.scales[r.rank].gradeRate);
 const hit=book.staff.filter(t=>[t,...(t.rateHistory??[])].some(stale));
 if(!hit.length){message('सबै कर्मचारीको स्केल पहिल्यै मिलेको छ।');return}
 if(!confirm(hit.length+' जनाको तलब स्केल र ग्रेड दर तलब स्केल तालिका अनुसार बदल्ने?'))return;
 for(const t of hit)for(const r of [t,...(t.rateHistory??[])])if(stale(r)){r.scale=book.scales[r.rank].basic;r.gradeRate=book.scales[r.rank].gradeRate}changed();
};

// One row per person with every detail; what salaryGaps finds missing is a button in its own place.
const STAFF_GAP_CELLS=['दर्जा','तलब स्केल','खाता नं.','PAN','क.सं.को. नं.','बिमा परिचयपत्र नं.','ना.ल.को. नं.'];
function staffRowHtml(t,i,missing,typeOptions){
 const id=esc(t.id),fill=what=>missing.includes(what)?'<button class="gap" data-edit="'+id+'" aria-label="'+esc(t.name+' को '+what)+' भर्ने">भर्नुहोस्</button>':'';
 const cell=(label,text,what)=>'<td data-label="'+label+'">'+[text&&esc(text),what&&fill(what)].filter(Boolean).join(' ')+'</td>';
 const notes=[...rateTimeline(t).changes.map(c=>NEPALI_MONTHS[c.month-1]+' '+toNepaliDigits(c.day)+' गतेदेखि '+(c.rank||'-')),...missing.filter(m=>!STAFF_GAP_CELLS.includes(m)).map(m=>'⚠ '+m)].join(' · ');
 const allowance=t.mahangi+t.ht+t.local+t.incentive;
 return '<tr><td>'+(i+1)+'</td><td class="who"><b>'+esc(t.name)+'</b></td>'+
  '<td class="state">'+(missing.length?'<b class="dirty">⚠ '+missing.length+' बाँकी</b>':'<b class="saved">✓ मिलेको</b>')+'</td>'+cell('Name (English)',t.nameEn)+
  '<td><select class="type'+(t.rank?'':' missing')+'" data-staff-type="'+id+'" aria-label="'+esc(t.name)+' को प्रकार / दर्जा">'+typeOptions+'</select></td>'+cell('पद',[t.post,t.qual,t.code].filter(Boolean).join(' · '))+
  cell('नियुक्ति',t.appType)+cell('स्केल',t.scale?money(t.scale):'','तलब स्केल')+cell('ग्रेड',t.gradeCount+(t.gradeCount&&t.gradeRate?' × '+money(t.gradeRate):''))+cell('भत्ता',allowance?money(allowance):'-')+
  cell('बिमा',t.bima==='Yes'?['छ',t.bimaCard].filter(Boolean).join(' · '):'छैन','बिमा परिचयपत्र नं.')+cell('क.सं.',[t.epfPercent+'%',t.epfNo].filter(Boolean).join(' · '),'क.सं.को. नं.')+
  cell('ना.ल.को.',t.citVal?[t.citType==='percent'?t.citVal+'%':'रू. '+t.citVal,t.citNo].filter(Boolean).join(' · '):'-','ना.ल.को. नं.')+cell('खाता नं.',t.account,'खाता नं.')+cell('PAN',t.pan,'PAN')+cell('टिप्पणी',notes)+
  '<td class="act"><button class="light" data-edit="'+id+'">Edit</button><button class="light" data-promote="'+id+'">बढुवा</button><button class="danger" data-remove="'+id+'">Delete</button></td></tr>';
}
// One line per salary type, with everything the type fills in for a person.
function scaleRowHtml(k,v){
 const id=esc(k),used=book.staff.filter(t=>t.rank===k).length,percent=x=>x?toNepaliDigits(x)+'%':'-',cell=(label,text)=>'<td data-label="'+label+'">'+esc(text||'-')+'</td>';
 return '<tr><td class="who"><b>'+id+'</b></td><td class="state">'+(v.basic?'<b class="saved">✓ भरिएको</b>':'<b class="dirty">⚠ रकम बाँकी</b>')+'</td>'+
  '<td class="n" data-label="स्केल">'+(v.basic?money(v.basic):'<button class="gap" data-scale-fill="'+id+'" aria-label="'+id+' को तलब स्केल भर्ने">भर्नुहोस्</button>')+'</td><td class="n" data-label="ग्रेड दर">'+(v.gradeRate?money(v.gradeRate):'-')+'</td>'+
  cell('नियुक्ति',v.appType)+cell('पद',v.post)+'<td class="n" data-label="महँगी">'+(v.mahangi?money(v.mahangi):'-')+'</td>'+cell('प्रोत्साहन',percent(v.incentivePct))+cell('क.सं.को.',percent(v.epfPercent))+cell('कर्मचारी',used?toNepaliDigits(used)+' जना':'')+
  '<td class="act"><button data-scale-staff="'+id+'">कर्मचारी थप्ने</button><button class="light" data-scale-edit="'+id+'">Edit</button><button class="danger" data-scale-remove="'+id+'">Delete</button></td></tr>';
}
// staff dialog
const form=$('staffForm'),F=name=>form.elements[name];
const typeOptionsHtml=()=>'<option value="">— प्रकार छान्नुहोस् —</option>'+scaleGroups(book.scales).map(g=>'<optgroup label="'+esc(g.type)+'">'+g.rows.map(([k,v])=>'<option value="'+esc(k)+'">'+esc(k+(v.basic?' — '+money(v.basic):''))+'</option>').join('')+'</optgroup>').join('');
const fillTypes=select=>{select.innerHTML=typeOptionsHtml()};
const fillPosts=(select,current)=>{select.innerHTML='';for(const k of new Set([...POSTS,...Object.values(book.scales).map(v=>v.post),current].filter(Boolean)))select.add(new Option(k,k))};
function fillOptions(){
 fillTypes(F('rank'));
 if(!F('gender').options.length)GENDERS.forEach(g=>F('gender').add(new Option(g,g)));
 if(!F('appType').options.length)APPOINTMENT_TYPES.forEach(g=>F('appType').add(new Option(g,g)));
}
function openStaff(id,type=''){
 fillOptions();editingId=id??null;
 const t=id?staffById(id):cleanStaff({name:'',mahangi:0,appType:'स्थायी'});
 fillPosts(F('post'),t.post);
 $('staffDialogTitle').textContent=id?t.name+' को विवरण':'नयाँ कर्मचारी';
 for(const el of form.elements)if(el.name){if(el.name==='rank'&&t.rank&&!book.scales[t.rank])el.add(new Option(t.rank,t.rank));if(el.name==='appType'&&t.appType&&![...el.options].some(o=>o.value===t.appType))el.add(new Option(t.appType,t.appType));el.value=t[el.name]??''}
 if(type)chooseType(type);
 previewStaff();$('staffDialog').showModal();
}
followEnglishName(F('nameEn'),F('name'));
function formStaff(){const o={};for(const el of form.elements)if(el.name)o[el.name]=el.value;return o}
function previewStaff(){const t=calculateSalary(cleanStaff(formStaff()),{months:1,festivalOption:'no'});$('staffPreview').textContent='मासिक कुल: रू. '+money(t.monthlyGross)+' · मासिक कट्टी: रू. '+money(t.epfDedMonthly+t.citDedMonthly+t.insDedMonthly+t.ssfDedMonthly)+(t.hasBima?' · बिमा लागू':'')+' · वर्षको करयोग्य आय: रू. '+money(t.year.taxable)+' · वर्षको कर: रू. '+money(t.year.tax)}
form.addEventListener('input',previewStaff);
// Choosing a type fills everything the table knows about it; each value can still be changed.
function chooseType(name){
 const s=book.scales[name];if(!s)return;
 const t=staffFromType(formStaff(),name,s);
 if(![...F('appType').options].some(o=>o.value===t.appType))F('appType').add(new Option(t.appType,t.appType));
 fillPosts(F('post'),t.post);
 for(const k of ['rank','scale','gradeCount','gradeRate','appType','post','mahangi','incentive','epfPercent'])F(k).value=t[k]??'';
}
F('rank').onchange=()=>{chooseType(F('rank').value);previewStaff()};
// Incentive follows the basic scale without grade; a permanent rank gives it to permanent staff only.
function followIncentive(clear){
 const pct=incentivePct(book.scales,F('rank').value,F('appType').value);
 if(pct>0)F('incentive').value=Math.round(Number(F('scale').value||0)*pct)/100;else if(clear)F('incentive').value=0;
 previewStaff();
}
F('scale').addEventListener('input',()=>followIncentive(false));F('appType').addEventListener('change',()=>followIncentive(true));
$('addStaff').onclick=()=>openStaff(null);
$('staffDialog').addEventListener('close',()=>{
 if($('staffDialog').returnValue!=='save')return;
 const data=formStaff();if(!data.name.trim()){message('नाम आवश्यक छ।','err');return}
 if(editingId){const i=book.staff.findIndex(t=>t.id===editingId);const old=book.staff[i];book.staff[i]=cleanStaff({...old,...data,id:old.id,advanceDed:old.advanceDed,partialDays:old.partialDays,included:old.included})}
 else{if(book.staff.length>=200){message('बढीमा २०० जना मात्र।','err');return}book.staff.push(cleanStaff({...data,id:newStaffId()}))}
 changed();message(data.name+(editingId?' सच्याइयो':' थपियो')+'। Save गर्न नबिर्सनुहोस्।');
});

// ---------------- salary type dialog ----------------
const sForm=$('scaleForm'),S=name=>sForm.elements[name];
let scaleName=null;
function openScale(name){
 if(!name&&Object.keys(book.scales).length>=MAX_SCALES){message('तालिकामा बढीमा '+toNepaliDigits(MAX_SCALES)+' प्रकार मात्र अट्छ। नचाहिने प्रकार हटाउनुहोस्।','err');return}
 scaleName=name;const v=name?book.scales[name]:{source:scaleFilter||'संघ',appType:'करार',post:'शिक्षक',mahangi:0,incentivePct:0,epfPercent:0,basic:'',gradeRate:0};
 $('scaleTitle').textContent=name?name+' सच्याउने':'नयाँ प्रकार थप्ने';$('scaleError').textContent='';fillPosts(S('post'),v.post);
 const type=S('appType');type.innerHTML='';type.add(new Option('— नछुने —',''));for(const k of new Set([...APPOINTMENT_TYPES,...(v.appType?[v.appType]:[])]))type.add(new Option(k,k));
 const source=S('source');source.innerHTML='';for(const k of SCALE_SOURCES)source.add(new Option(k,k));
 S('name').value=name??'';for(const k of ['source','appType','post','basic','gradeRate','mahangi','incentivePct','epfPercent'])S(k).value=v[k]??'';
 S('source').value=name?scaleSource(name,v):v.source;
 $('scaleDialog').showModal();
}
$('scaleSave').onclick=e=>{
 const name=S('name').value.trim(),fail=t=>{e.preventDefault();$('scaleError').textContent=t};
 if(!name||name==='अन्य')return fail('प्रकारको नाम लेख्नुहोस्।');
 if(name!==scaleName&&book.scales[name])return fail('यो नामको प्रकार पहिल्यै छ।');
};
$('scaleDialog').addEventListener('close',()=>{
 if($('scaleDialog').returnValue!=='save')return;
 const name=S('name').value.trim().slice(0,60),old=scaleName,v=cleanScale(Object.fromEntries(['source','appType','post','basic','gradeRate','mahangi','incentivePct','epfPercent'].map(k=>[k,S(k).value])));
 const rows=book.staff.flatMap(t=>[t,...(t.rateHistory??[])]).filter(r=>old&&r.rank===old),before=old?book.scales[old]:null;
 if(old&&old!==name){delete book.scales[old];for(const r of rows)r.rank=name}
 book.scales[name]=v;
 const people=book.staff.filter(t=>[t,...(t.rateHistory??[])].some(r=>r.rank===name&&(r.scale!==v.basic||r.gradeRate!==v.gradeRate)));
 const rate=before&&(before.basic!==v.basic||before.gradeRate!==v.gradeRate);
 if(rate&&people.length&&confirm(toNepaliDigits(people.length)+' जना कर्मचारीमा पनि नयाँ स्केल र ग्रेड दर लागू गर्ने?'))for(const r of rows){r.scale=v.basic;r.gradeRate=v.gradeRate}
 changed();message(name+(old?' सच्याइयो':' थपियो')+'। Save गर्न नबिर्सनुहोस्।');
});

// ---------------- promotion dialog ----------------
// Works on a copy of the person's timeline; nothing changes in the book until "ठीक छ".
const pForm=$('promoteForm'),P=name=>pForm.elements[name];
let promoteId=null,timeline=null,changeIndex=-1;
const dateText=c=>NEPALI_MONTHS[c.month-1]+' '+toNepaliDigits(c.day)+' गतेदेखि';
const rateText=r=>(r.rank||'दर्जा नभएको')+' · स्केल '+money(r.scale)+' · ग्रेड '+toNepaliDigits(r.gradeCount)+' × '+money(r.gradeRate)+(r.incentive?' · प्रोत्साहन '+money(r.incentive):'');
function openPromote(id){
 const t=staffById(id);if(!t)return;
 promoteId=id;timeline=rateTimeline(t);
 $('promoteTitle').textContent=t.name+' को बढुवा / दर्जा परिवर्तन';
 const month=P('month');if(!month.options.length)[4,5,6,7,8,9,10,11,12,1,2,3].forEach(m=>month.add(new Option(NEPALI_MONTHS[m-1],m)));
 editChange(-1);$('promoteDialog').showModal();
}
function editChange(i){
 changeIndex=i;const c=i<0?{month:book.settings.fromMonth,day:'',rank:'',scale:'',gradeCount:0,gradeRate:'',incentive:0}:timeline.changes[i];
 const rank=P('rank');fillTypes(rank);if(c.rank&&!book.scales[c.rank])rank.add(new Option(c.rank,c.rank));
 for(const k of ['month','day','rank','scale','gradeCount','gradeRate','incentive'])P(k).value=c[k];
 $('changeAdd').textContent=i<0?'Add':'Update';$('changeNew').hidden=i<0;$('promoteError').textContent='';
 renderChanges();
}
function renderChanges(){
 $('changeRows').innerHTML='<li>सुरुमा: '+esc(rateText(timeline.start))+'</li>'+timeline.changes.map((c,i)=>'<li'+(i===changeIndex?' class="dirty"':'')+'><b>'+esc(dateText(c))+'</b>: '+esc(rateText(c))+' <button type="button" class="light" data-change-edit="'+i+'">Edit</button><button type="button" class="danger" data-change-remove="'+i+'">Delete</button></li>').join('');
 const row=calculateBook({...book,staff:[{...withRateTimeline(staffById(promoteId),timeline),included:true}]}).rows[0];
 $('promotePreview').innerHTML=row.rateSplit?'<b>'+esc(periodText(book.settings.fromMonth,book.settings.toMonth))+':</b> '+esc(splitText(row))+'<br>'+row.rateSplit.perMonth.map(m=>esc(NEPALI_MONTHS[m.month-1])+' ग्रेडसहित तलब: '+(m.parts.length>1?m.parts.map(p=>money(p.calc.gradeInclusiveBasic)+' × '+toNepaliDigits(p.days)+'/३०').join(' + ')+' = ':'')+'<b>'+money(m.gradeInclusiveBasic)+'</b>').join('<br>'):'<span class="hint">छानिएको अवधिमा ('+esc(periodText(book.settings.fromMonth,book.settings.toMonth))+') एउटै दर को तलब लाग्छ।</span>';
 $('promotePaid').textContent=timeline.changes.some(c=>changeInPaidPeriod(book,c.month))?'यो मितिपछिको कुनै महिनाको तलब भुक्तानी भइसकेको छ। त्यो महिनाको फरक रकम (बक्यौता) आफैं थपिँदैन; छुट्टै मिलाउनुहोस्।':'';
}
P('rank').onchange=()=>{const s=book.scales[P('rank').value];if(s){P('scale').value=s.basic;P('gradeRate').value=s.gradeRate;
 // Permanent: the table's percentage of the new scale. Others keep what they had (10% stays 10%).
 const before=changeIndex<0?(timeline.changes.at(-1)??timeline.start):changeIndex?timeline.changes[changeIndex-1]:timeline.start;
 const pct=incentivePct(book.scales,P('rank').value,staffById(promoteId).appType);
 P('incentive').value=pct>0?Math.round(s.basic*pct)/100:before.incentive===Math.round(before.scale*10)/100?Math.round(s.basic*10)/100:before.incentive}};
$('changeNew').onclick=()=>editChange(-1);
function takeChange(){
 const day=Number(toAsciiDigits(P('day').value)),scale=Number(P('scale').value);
 if(!Number.isInteger(day)||day<1||day>32)throw new Error('गते १ देखि ३२ सम्म लेख्नुहोस्।');
 if(!P('rank').value||!(scale>0))throw new Error('नयाँ दर्जा र तलब स्केल भर्नुहोस्।');
 const c={month:Number(P('month').value),day,...Object.fromEntries(['rank','scale','gradeCount','gradeRate','incentive'].map(k=>[k,k==='rank'?P(k).value:Math.max(0,Number(P(k).value)||0)]))};
 const next={start:timeline.start,changes:timeline.changes.filter((_,i)=>i!==changeIndex).concat(c).sort((a,b)=>fiscalIndex(a.month)-fiscalIndex(b.month)||a.day-b.day)};
 if(next.changes.length>10)throw new Error('एक वर्षमा बढीमा १० परिवर्तन मात्र।');
 withRateTimeline(staffById(promoteId),next);timeline=next;editChange(-1);
}
$('changeAdd').onclick=()=>{try{takeChange()}catch(e){$('promoteError').textContent=errText(e)}};
$('changeRows').onclick=e=>{
 const d=e.target.closest('button')?.dataset;if(!d)return;
 if(d.changeEdit)editChange(Number(d.changeEdit));
 else if(d.changeRemove){const c=timeline.changes[d.changeRemove];if(!confirm(dateText(c)+' को परिवर्तन हटाउने?'))return;timeline={start:timeline.start,changes:timeline.changes.filter((_,i)=>i!==Number(d.changeRemove))};editChange(-1)}
};
// A filled form that was not added yet still counts, so nothing typed is lost silently.
$('promoteSave').onclick=e=>{try{if(changeIndex>=0||P('day').value||P('rank').value)takeChange()}catch(err){e.preventDefault();$('promoteError').textContent=errText(err)}};
$('promoteDialog').addEventListener('close',()=>{
 if($('promoteDialog').returnValue!=='save')return;
 const i=book.staff.findIndex(t=>t.id===promoteId);if(i<0)return;
 book.staff[i]=cleanStaff(withRateTimeline(book.staff[i],timeline));changed();message(book.staff[i].name+' को दर्जा परिवर्तन मिल्यो। Save गर्न नबिर्सनुहोस्।');
});

// ---------------- import / backup ----------------
function showImport(list,label){
 pendingImport=list;$('importPreview').hidden=false;
 $('importSummary').textContent=label+': '+list.staff.length+' जना भेटियो।';
 $('importRows').innerHTML=list.staff.map((t,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(t.name)+'</td><td>'+esc(t.nameEn)+'</td><td>'+esc(t.rank)+'</td>'+n(t.scale)+'<td>'+t.epfPercent+'</td><td>'+esc(t.citVal)+'</td></tr>').join('');
}
$('backupFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{if(f.size>5_000_000)throw new Error('फाइल धेरै ठूलो छ');const b=bookFromBackup(await f.text());showImport({staff:b.staff,book:b},'Backup')}catch(err){message('Backup पढ्न सकिएन: '+errText(err),'err')}
};
$('excelFile').onchange=async e=>{
 const f=e.target.files[0];e.target.value='';if(!f)return;
 try{const rows=await readV47StudentXlsx(f,{columns:26,maxDataRows:300,formulaValues:true});showImport({staff:staffFromExcelRows(rows)},'Excel')}catch(err){message('Excel पढ्न सकिएन: '+errText(err),'err')}
};
$('importCancel').onclick=()=>{pendingImport=null;$('importPreview').hidden=true};
$('importReplace').onclick=()=>{
 if(!pendingImport)return;
 if(book.staff.length&&!confirm('अहिलेको '+book.staff.length+' जनाको सूची हटाएर नयाँ '+pendingImport.staff.length+' जना राख्ने?'))return;
 if(pendingImport.book){const b=pendingImport.book;book.staff=b.staff;book.scales=b.scales;book.bank=b.bank;for(const k of Object.keys(b.school))if(b.school[k])book.school[k]=b.school[k];const paid=book.settings.paid?.length||b.settings.fiscalYear!==book.settings.fiscalYear?book.settings.paid:b.settings.paid;book.settings={...b.settings,fiscalYear:book.settings.fiscalYear,paid}}
 else{book.staff=pendingImport.staff;delete book.settings.staffSynced;delete book.settings.removedStaff}
 $('importCancel').click();changed();showTab('staff');message('विवरण आयो। जाँचेर Save गर्नुहोस्।');
};
$('importAppend').onclick=()=>{
 if(!pendingImport)return;
 if(book.staff.length+pendingImport.staff.length>200){message('जम्मा २०० भन्दा बढी हुन्छ।','err');return}
 book.staff.push(...pendingImport.staff.map(({regId,regName,...t})=>({...t,id:newStaffId()})));delete book.settings.staffSynced;$('importCancel').click();changed();showTab('staff');message('थपियो। जाँचेर Save गर्नुहोस्।');
};
$('downloadTemplate').onclick=()=>download(excelWorkbook([...SALARY_EXCEL_HEADERS],[["बिना लामा तामाङ","BINA LAMA TAMANG","M.BS","मा. शि. द्वि.","शिक्षक","महिला","अस्थायी (करार)","2080","","","","53610","0","1787","No","","5000","0","0","0","","10","","0","","" ]],{sheetName:'Teacher_Master'}),'Teacher_Master_Template.xlsx');
$('exportStaffExcel').onclick=()=>download(excelWorkbook([...SALARY_EXCEL_HEADERS],book.staff.map(staffExcelRow),{sheetName:'Teacher_Master'}),fileBase()+'_Staff.xlsx');
$('exportBackup').onclick=()=>download(new Blob([backupJson(book,actor.schoolId)],{type:'application/json'}),fileBase()+'_Salary_Backup.json');

if(requestedSchool||location.pathname.endsWith('/salary.html'))queueMicrotask(()=>{if(active())$('connect').click()});
return {openHash(){if(!actor)return false;showTab(currentHashTab());return true},
 mayLeave:()=>!typed||!actor||confirm('Save नगरिएका परिवर्तन हराउँछन्। यो पेज छोड्ने?'),
 dispose(){resetWork();ending.abort();unsubscribe?.()}};
}
if(location.pathname.endsWith('/salary.html'))mountSalaryBook();

