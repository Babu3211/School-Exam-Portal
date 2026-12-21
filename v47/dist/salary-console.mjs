// V47 Salary Book page: simple, like the school's earlier salary system.
// School Admin only. Open = 1 read, Save = 1 transaction (1 read + 1 write).
import {neError} from './nepali-feedback.mjs';
import {connectSchoolFirebase,startVerifiedSchoolActivity,enforceSchoolIdle} from './school-firebase-client.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
import {NEPALI_MONTHS,APPOINTMENT_TYPES,GENDERS,POSTS,calculateBook,calculateSalary,periodText,periodEndDate,epfSplit,amountInNepaliWords,money} from './salary-calc.mjs';
import {emptyBook,cleanBook,cleanStaff,newStaffId,fiscalYearKey,fiscalYearLabel,toNepaliDigits,bookFromBackup,backupJson,
 SALARY_EXCEL_HEADERS,staffFromExcelRows,staffExcelRow,listSalaryYears,loadSalaryBook,saveSalaryBook} from './salary-book-store.mjs';

const TAB_ALIASES={'reference-import':'import','reference-backup':'import','monthly-advance':'monthly','paid-period':'monthly','reference-cit':'cit','reference-tds':'tds','reference-epf':'epf','reference-insurance':'insurance','restricted-epfFatwari':'epf','restricted-insuranceFatwari':'insurance'};
const errText=e=>/[\u0900-\u097F]/.test(String(e?.message??''))?e.message:neError(e);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const AUTOSAVE_MS=20000;

export function mountSalaryBook({root=document,requestedSchool=schoolRouteHint(location.search)}={}){
const $=id=>root.getElementById(id);
let auth,authSdk,api,db,actor=null,busy=false,epoch=0;
let book=null,version=0,fyKey='',dirty=false,autosaveTimer=null,schoolInfo={},pendingImport=null,editingId=null;
const message=(text,kind='')=>{const m=$('message');m.textContent=text;m.className=kind};
const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null};

// ---------------- login ----------------
function lock(v){
 busy=v;
 for(const id of ['login','logout','schoolId','email','password'])$(id).disabled=v;
 if(!v){$('login').disabled=!auth||!!actor;$('logout').disabled=!auth?.currentUser;for(const id of ['schoolId','email','password'])$(id).disabled=!!actor}
 for(const id of ['saveBook','reloadBook','yearSelect'])$(id).disabled=v||!actor;
}
function resetWork(){epoch++;actor=null;book=null;version=0;dirty=false;clearTimeout(autosaveTimer);$('salaryWork').hidden=true;$('loginArea').hidden=false}
$('connect').onclick=async()=>{
 if(auth)return;
 try{
  ({auth,authSdk,db,api}=await connectSchoolFirebase());
  authSdk.onAuthStateChanged(auth,user=>{if(actor&&user?.uid!==actor.uid){resetWork();message('प्रयोगकर्ता परिवर्तन भयो। पुनः Login गर्नुहोस्।','err')}if(!busy)lock(false)});
  $('connect').disabled=true;lock(false);message('V47 जडान भयो।');
  if(requestedSchool){try{$('schoolId').value=validateSchoolId(requestedSchool);if(auth.currentUser)queueMicrotask(()=>$('login').click())}catch(e){message(errText(e),'err')}}
 }catch(e){message('जडान असफल: '+errText(e),'err')}
};
$('login').onclick=async()=>{
 if(busy||!auth)return;
 resetWork();const request=epoch;lock(true);
 try{
  const id=validateSchoolId($('schoolId').value.trim());
  const fresh=!auth.currentUser;
  const cred=fresh?await authSdk.signInWithEmailAndPassword(auth,$('email').value,$('password').value):{user:auth.currentUser};
  $('password').value='';
  if((!fresh&&!await enforceSchoolIdle(auth,authSdk))||request!==epoch)return;
  const uid=cred.user.uid;
  const session=await verifySchoolSession({schoolId:id,uid,readDocument});
  if(session.role!=='school_admin')throw new Error('तलब विवरण School Admin ले मात्र खोल्न पाउनुहुन्छ।');
  const [school,profile,years]=await Promise.all([readDocument('schools/'+id),readDocument('schools/'+id+'/school_settings/profile').catch(()=>null),listSalaryYears({db,api,schoolId:id})]);
  if(request!==epoch||auth.currentUser?.uid!==uid)return;
  actor={uid,schoolId:id,role:session.role};
  schoolInfo={name:profile?.nameNepali||school?.name||'',nameEn:profile?.nameEnglish||'',address:profile?.addressNepali||profile?.addressEnglish||''};
  $('schoolTitle').textContent=schoolInfo.name||school?.name||'';$('schoolMeta').textContent='EMIS: '+id;
  fillYearSelect(years);
  if(fresh)startVerifiedSchoolActivity();
  await openYear($('yearSelect').value,years);
  $('salaryWork').hidden=false;$('loginArea').hidden=true;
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
async function openYear(key,years){
 const r=await loadSalaryBook({db,api,schoolId:actor.schoolId,fyKey:key});
 fyKey=key;version=r.version;
 if(r.exists)book=r.book;
 else{
  // New fiscal year: start from the latest saved year (staff, scales, bank) so nothing is typed twice.
  const prev=(years??[]).filter(y=>y<key).sort().at(-1);
  const base=prev?(await loadSalaryBook({db,api,schoolId:actor.schoolId,fyKey:prev})).book:null;
  book=emptyBook(fiscalYearLabel(key));
  if(base){book.scales=base.scales;book.bank=base.bank;book.school=base.school;book.staff=base.staff.map(t=>({...t,advanceDed:0,partialDays:30,included:true}))}
  book.settings.fiscalYear=fiscalYearLabel(key);
 }
 for(const k of ['name','nameEn','address'])if(!book.school[k])book.school[k]=schoolInfo[k]||'';
 setDirty(!r.exists&&book.staff.length>0);
 renderAll();
 message(r.exists?'आ.व. '+fiscalYearLabel(key)+' को तलब विवरण खुल्यो।':'आ.व. '+fiscalYearLabel(key)+' नयाँ हो।'+(book.staff.length?' अघिल्लो वर्षको कर्मचारी विवरण सारियो; जाँचेर Save गर्नुहोस्।':' कर्मचारी थप्नुहोस् वा Excel/Backup बाट ल्याउनुहोस्।'));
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
 dirty=v;const s=$('saveState');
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
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});

// ---------------- tabs ----------------
function currentHashTab(){const h=location.hash.slice(1);return TAB_ALIASES[h]??(root.querySelector('[data-panel="'+CSS.escape(h)+'"]')?h:'dashboard')}
function showTab(tab){
 for(const p of root.querySelectorAll('[data-panel]'))p.hidden=p.dataset.panel!==tab;
 for(const b of root.querySelectorAll('#tabs button'))b.setAttribute('aria-selected',String(b.dataset.tab===tab));
}
$('tabs').onclick=e=>{const t=e.target.closest('button')?.dataset.tab;if(t){history.replaceState(null,'','#'+t);showTab(t)}};
addEventListener('hashchange',()=>showTab(currentHashTab()));

// ---------------- rendering ----------------
const calc=()=>calculateBook(book);
const n=v=>'<td class="n">'+money(v)+'</td>';
function renderAll(){
 if(!book)return;
 const c=calc(),s=book.settings;
 // dashboard
 $('dashCards').innerHTML=[['कुल शिक्षक/कर्मचारी',c.totals.count+' जना'],['अवधि',periodText(s.fromMonth,s.toMonth)+' ('+c.months+' महिना)'],['खुद निकासा','रू. '+money(c.totals.netPayable)],['कुल कट्टी','रू. '+money(c.totals.periodTotalDed)],['सा.सु. कर','रू. '+money(c.totals.taxAmount)],['पेश्की कट्टी','रू. '+money(c.totals.advanceDed)]]
  .map(([k,v])=>'<div class="card">'+esc(k)+'<b>'+esc(v)+'</b></div>').join('');
 $('dashRows').innerHTML=c.included.map((t,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(t.name)+'</td><td>'+esc(t.rank||'-')+'</td>'+n(t.monthlyGross)+n(t.periodTotalDed)+n(t.taxAmount)+n(t.netPayable)+'</tr>').join('')||'<tr><td colspan="7" class="hint">अहिलेसम्म कर्मचारी छैनन्। "कर्मचारी विवरण" वा "Excel / Backup" मा जानुहोस्।</td></tr>';
 // staff
 $('staffCount').textContent='जम्मा '+book.staff.length+' जना';
 $('staffRows').innerHTML=book.staff.map((t,i)=>'<tr><td>'+(i+1)+'</td><td><b>'+esc(t.name)+'</b><br><span class="hint">'+esc(t.nameEn)+'</span></td><td>'+esc(t.rank||'-')+'<br><span class="hint">'+esc(t.post)+'</span></td><td>'+esc(t.appType)+'</td>'+n(t.scale)+'<td>'+t.gradeCount+'</td><td>'+(t.bima==='Yes'?'छ':'-')+'</td><td>'+t.epfPercent+'</td><td>'+esc(t.citVal?(t.citType==='percent'?t.citVal+'%':'रू. '+t.citVal):'-')+'</td><td>'+esc(t.account||'-')+'</td><td><button class="light" data-edit="'+esc(t.id)+'">सच्याउने</button><button class="danger" data-remove="'+esc(t.id)+'">हटाउने</button></td></tr>').join('')||'<tr><td colspan="11" class="hint">कर्मचारी छैनन्।</td></tr>';
 // scales
 $('scaleRows').innerHTML=Object.entries(book.scales).map(([k,v])=>'<tr><td><input data-scale-name="'+esc(k)+'" value="'+esc(k)+'" style="width:160px"></td><td><input type="number" min="0" data-scale-basic="'+esc(k)+'" value="'+v.basic+'"></td><td><input type="number" min="0" data-scale-grade="'+esc(k)+'" value="'+v.gradeRate+'"></td><td><button class="danger" data-scale-remove="'+esc(k)+'">हटाउने</button></td></tr>').join('');
 // monthly
 for(const [id,val] of [['fromMonth',s.fromMonth],['toMonth',s.toMonth]]){const sel=$(id);if(!sel.options.length)NEPALI_MONTHS.forEach((m,i)=>sel.add(new Option(m,i+1)));sel.value=String(val)}
 $('periodShow').value=periodText(s.fromMonth,s.toMonth)+' — '+c.months+' महिना';$('festivalOption').value=s.festivalOption;$('dressAmount').value=s.dressAmount;$('dressAmount').disabled=s.festivalOption!=='dress';
 $('monthlyRows').innerHTML=c.rows.map((t,i)=>'<tr class="'+(t.included===false?'off':'')+'"><td><input type="checkbox" data-include="'+esc(t.id)+'"'+(t.included===false?'':' checked')+' aria-label="समावेश"></td><td>'+(i+1)+'</td><td>'+esc(t.name)+'</td><td class="n"><b>'+money(t.netPayable)+'</b></td><td><input class="days" type="number" min="1" max="30" data-days="'+esc(t.id)+'" value="'+t.daysWorked+'"></td><td><input type="number" min="0" step="0.01" data-advance="'+esc(t.id)+'" value="'+(t.advanceDed||0)+'"></td>'+n(t.gradeInclusiveBasic)+n(t.monthlyGross)+n(t.periodTotalDed)+n(t.festivalAllowance)+n(t.taxAmount)+'</tr>').join('');
 $('monthlyFoot').innerHTML='<tr><th colspan="3">जम्मा ('+c.totals.count+' जना)</th><td class="n"><b>'+money(c.totals.netPayable)+'</b></td><td colspan="3"></td>'+n(c.totals.monthlyGross)+n(c.totals.periodTotalDed)+n(c.totals.festivalAllowance)+n(c.totals.taxAmount)+'</tr>';
 // reports
 $('sheetNote').textContent='भरपाइमा '+c.totals.count+' जना (तलब हिसाबमा "समावेश" छानिएका)।';
 $('sheetHost').innerHTML=salarySheetHtml(c);
 for(const k of ['epf','insurance','cit','tds'])$(k+'Host').innerHTML=reportTable(k,c);
 $('bankLetterDate').value=s.bankLetterDate||toNepaliDigits(periodEndDate(fiscalYearKeyLabel(),s.toMonth).replace(/\./g,'/'));
 $('letterHost').innerHTML=bankLetterHtml(c);
 // school/bank
 for(const i of root.querySelectorAll('[data-school]'))if(document.activeElement!==i)i.value=book.school[i.dataset.school]??'';
 for(const i of root.querySelectorAll('[data-bank]'))if(document.activeElement!==i)i.value=book.bank[i.dataset.bank]??'';
}
const fiscalYearKeyLabel=()=>fyKey.split('-')[0];
const fyText=()=>book.settings.fiscalYear||fiscalYearLabel(fyKey);

function salarySheetHtml(c){
 const s=book.settings,head='<div style="text-align:center"><div>तलवी भरपाइ, आ.व. '+esc(fyText())+'</div><h3 style="margin:2px">'+esc(book.school.name)+'</h3><div>'+esc(periodText(s.fromMonth,s.toMonth))+' ('+c.months+' महिना)</div></div>';
 const th='<thead><tr><th rowspan="2">क्र.सं.</th><th rowspan="2">नाम थर</th><th rowspan="2">दर्जा</th><th rowspan="2">तलब स्केल</th><th rowspan="2">ग्रेड</th><th rowspan="2">ग्रेड रकम</th><th rowspan="2">जम्मा</th><th colspan="3">थप रकम</th><th rowspan="2">महँगी</th><th rowspan="2">प्र.अ.</th><th rowspan="2">स्थानीय</th><th rowspan="2">प्रोत्साहन</th><th rowspan="2">मासिक कुल</th><th colspan="3">१ महिना कट्टी</th><th colspan="4">अवधि कट्टी</th><th rowspan="2">'+(s.festivalOption==='dress'?'पोशाक':'चाडपर्व')+'</th><th rowspan="2">कर सहित</th><th rowspan="2">सा.सु. कर</th><th rowspan="2">पेश्की</th><th rowspan="2">खुद पाउने</th><th rowspan="2">हस्ताक्षर</th></tr><tr><th>क.सं.को.</th><th>बिमा</th><th>प्रोत्साहन</th><th>क.सं.को.</th><th>ना.ल.को</th><th>बिमा</th><th>क.सं.को.</th><th>ना.ल.को</th><th>बिमा</th><th>जम्मा</th></tr></thead>';
 const rows=c.included.map((t,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(t.name)+'</td><td>'+esc(t.rank||'-')+'</td>'+[t.scale].map(n).join('')+'<td>'+t.gradeCount+'</td>'+[t.gradeAmount,t.gradeInclusiveBasic,t.epfAdd,t.insAdd,t.incAdd,t.mahangi,t.ht,t.local,t.incentive,t.monthlyGross,t.epfDedMonthly,t.citDedMonthly,t.insDedMonthly,t.epfPeriod,t.citPeriod,t.insPeriod,t.periodTotalDed,t.festivalAllowance,t.taxableGross,t.taxAmount,t.advanceDed].map(n).join('')+'<td class="n"><b>'+money(t.netPayable)+'</b></td><td style="min-width:60px"></td></tr>').join('');
 const T=c.totals,sum=k=>money(c.included.reduce((a,t)=>a+t[k],0));
 const foot='<tr><th colspan="14">जम्मा</th><td class="n">'+sum('monthlyGross')+'</td><td class="n">'+sum('epfDedMonthly')+'</td><td class="n">'+sum('citDedMonthly')+'</td><td class="n">'+sum('insDedMonthly')+'</td><td class="n">'+money(T.epfPeriod)+'</td><td class="n">'+money(T.citPeriod)+'</td><td class="n">'+money(T.insPeriod)+'</td><td class="n">'+money(T.periodTotalDed)+'</td><td class="n">'+money(T.festivalAllowance)+'</td><td class="n">'+money(T.taxableGross)+'</td><td class="n">'+money(T.taxAmount)+'</td><td class="n">'+money(T.advanceDed)+'</td><td class="n"><b>'+money(T.netPayable)+'</b></td><td></td></tr>';
 const sign='<table style="border:0;margin-top:40px;width:100%"><tr>'+['तयार गर्ने','लेखापाल','प्रधानाध्यापक'].map(x=>'<td style="border:0;text-align:center">.....................<br>'+x+'</td>').join('')+'</tr></table>';
 return head+'<table class="sheet">'+th+'<tbody>'+(rows||'<tr><td colspan="29">कुनै कर्मचारी समावेश छैन।</td></tr>')+'</tbody><tfoot>'+foot+'</tfoot></table>'+sign;
}
function reportData(kind,c){
 const L=c.included,s=book.settings;
 if(kind==='epf'){let i=0;return {title:'कर्मचारी सञ्चय कोष',headers:['S.NO','Designation','NAME','PF Number','Total Fund Deducted','PF Deducted from Employee','PF Contribution by Employer'],rows:L.filter(t=>t.epfDedMonthly>0).map(t=>{const x=epfSplit(t.epfDedMonthly);return [++i,t.post||'शिक्षक',t.nameEn||t.name,t.epfNo,x.total,x.employee,x.employer]}),money:[4,5,6]}}
 if(kind==='insurance')return {title:'शिक्षक बिमा',headers:['AC NO','OLD AC NO','EMP SERIAL NO','AMOUNT','CUSTOMER NAME'],rows:L.filter(t=>t.hasBima).map(t=>[t.bimaCard,'','',t.insPeriod,t.nameEn||t.name]),money:[3]};
 if(kind==='cit')return {title:'नागरिक लगानी कोष',headers:['AC NO','OLD AC NO','EMP SERIAL NO','AMOUNT','CUSTOMER NAME'],rows:L.filter(t=>t.citDedMonthly>0).map(t=>[t.citNo,'','',t.citPeriod,t.nameEn||t.name]),money:[3]};
 const tDate=periodEndDate(fiscalYearKeyLabel(),s.toMonth);
 return {title:'सामाजिक सुरक्षा कर (TDS)',headers:['Pan','Name','TDate','Date Type','Payment Amount','TDS Amount','TDS Type'],rows:L.map(t=>[t.pan,t.nameEn||t.name,tDate,'BS',t.taxableGross,t.taxAmount,33]),money:[4,5]};
}
function reportTable(kind,c){
 const d=reportData(kind,c);
 const total=d.money.map(i=>d.rows.reduce((a,r)=>a+Number(r[i]),0));
 return '<table><thead><tr>'+d.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+(d.rows.map(r=>'<tr>'+r.map((v,i)=>d.money.includes(i)?n(v):'<td>'+esc(v||(v===0?'0':'-'))+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="'+d.headers.length+'" class="hint">कुनै विवरण छैन।</td></tr>')+'</tbody>'+(d.rows.length?'<tfoot><tr>'+d.headers.map((h,i)=>d.money.includes(i)?n(total[d.money.indexOf(i)]):(i===0?'<th>जम्मा</th>':'<td></td>')).join('')+'</tr></tfoot>':'')+'</table>';
}
function bankLetterHtml(c){
 const b=book.bank,sc=book.school,s=book.settings,L=c.included;
 if(!L.length)return '<p class="hint">कुनै कर्मचारी समावेश छैन।</p>';
 const total=c.totals.netPayable,date=s.bankLetterDate||$('bankLetterDate').value;
 const rows=L.map((t,i)=>'<tr><td style="text-align:center">'+(i+1)+'</td><td>'+esc(t.rank||t.post||'-')+'</td><td>'+esc(t.name)+'</td><td>'+esc(t.account||'-')+'</td><td class="n">'+money(t.netPayable)+'</td><td></td></tr>').join('');
 return '<div style="text-align:center"><h2 style="margin:0">'+esc(sc.name)+'</h2><div>'+esc(sc.nameEn)+'</div><div>'+esc(sc.address)+'</div></div>'+
  '<div style="display:flex;justify-content:space-between;margin:10px 0"><div>प.सं.: '+esc(b.patraSankhya||fyText())+'<br>च.नं.: '+esc(b.chalanNumber)+'</div><div>मिति: '+esc(date)+'</div></div>'+
  '<p>श्रीमान् प्रबन्धक ज्यू,<br><b>'+esc(b.bankName)+'</b><br>'+esc([b.bankBranch,b.bankAddress].filter(Boolean).join(', '))+'</p>'+
  '<p style="text-align:center"><b><u>विषय :- रकम जम्मा गरिदिने बारे ।</u></b></p>'+
  '<p style="text-align:justify">प्रस्तुत सम्बन्धमा यस विद्यालयमा कार्यरत शिक्षक कर्मचारीहरूको आ.व. <b>'+esc(fyText())+'</b> को <b>'+esc(periodText(s.fromMonth,s.toMonth))+'</b> महिनाको तलब भत्ता गरी जम्मा रू. <b>'+money(total)+'</b> (अक्षरमा <b>'+esc(amountInNepaliWords(total))+'</b>) तपसिल बमोजिमको खातामा जम्मा गरिदिनु हुन अनुरोध छ ।</p>'+
  '<p><b>तपसिल :</b></p><table><thead><tr><th>क्र.सं.</th><th>पद</th><th>शिक्षक तथा कर्मचारीको नाम थर</th><th>खाता नम्बर</th><th>खातामा जम्मा हुने रकम</th><th>कैफियत</th></tr></thead><tbody>'+rows+'<tr><th colspan="4">जम्मा</th><td class="n"><b>'+money(total)+'</b></td><td></td></tr></tbody></table>'+
  '<table style="border:0;margin-top:50px;width:100%"><tr><td style="border:0;text-align:center">.....................<br>लेखापाल<br>'+esc(sc.accountOfficer)+'</td><td style="border:0;text-align:center">.....................<br>प्रधानाध्यापक<br>'+esc(sc.principal)+'</td></tr></table>';
}

// ---------------- print / files ----------------
function printHtml(title,body,landscape=false){
 const w=open('','_blank');if(!w){message('Pop-up रोकियो। Browser मा यो साइटको Pop-up खोल्न दिनुहोस्।','err');return}
 w.document.write('<!doctype html><html lang="ne"><head><meta charset="utf-8"><title>'+esc(title)+'</title><style>@page{size:A4 '+(landscape?'landscape':'portrait')+';margin:10mm}body{font:'+(landscape?'9px':'12px')+' system-ui,"Noto Sans Devanagari",sans-serif;color:#000}table{border-collapse:collapse;width:100%}th,td{border:1px solid #333;padding:2px 3px}th{background:#eee}td.n{text-align:right;white-space:nowrap}h2,h3{margin:2px}</style></head><body>'+body+'<script>onload=()=>setTimeout(()=>print(),300)<\/script></body></html>');
 w.document.close();
}
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000)}
const fileBase=()=>(book.school.nameEn||'School').replace(/[^A-Za-z0-9]+/g,'_').slice(0,40)+'_'+fyKey;
$('sheetPrint').onclick=()=>printHtml('तलवी भरपाइ',salarySheetHtml(calc()),true);
$('sheetExcel').onclick=()=>{
 const c=calc(),h=['SN','नाम','दर्जा','तलब स्केल','ग्रेड','ग्रेड रकम','जम्मा','क.सं.को थप','बिमा थप','प्रोत्साहन थप','महँगी','प्र.अ.','स्थानीय','प्रोत्साहन भत्ता','मासिक कुल','क.सं.को (१ महिना)','ना.ल.को (१ महिना)','बिमा (१ महिना)','क.सं.को अवधि','ना.ल.को अवधि','बिमा अवधि','जम्मा कट्टी','चाडपर्व/पोशाक','कर सहित','सा.सु. कर','पेश्की','खुद'];
 const rows=c.included.map((t,i)=>[i+1,t.name,t.rank,t.scale,t.gradeCount,t.gradeAmount,t.gradeInclusiveBasic,t.epfAdd,t.insAdd,t.incAdd,t.mahangi,t.ht,t.local,t.incentive,t.monthlyGross,t.epfDedMonthly,t.citDedMonthly,t.insDedMonthly,t.epfPeriod,t.citPeriod,t.insPeriod,t.periodTotalDed,t.festivalAllowance,t.taxableGross,t.taxAmount,t.advanceDed,t.netPayable]);
 download(excelWorkbook(h,rows,{sheetName:'Salary_Report'}),fileBase()+'_Salary.xlsx');
};
root.addEventListener('click',e=>{
 const ex=e.target.closest('[data-export]')?.dataset.export,pr=e.target.closest('[data-print]')?.dataset.print;
 if(ex){const d=reportData(ex,calc());download(excelWorkbook(d.headers,d.rows.map(r=>r.map(v=>v??'')),{sheetName:ex.toUpperCase()}),fileBase()+'_'+ex.toUpperCase()+'.xlsx')}
 if(pr){const d=reportData(pr,calc());printHtml(d.title,'<h3 style="text-align:center">'+esc(book.school.name)+'</h3><p style="text-align:center">'+esc(d.title)+' — आ.व. '+esc(fyText())+', '+esc(periodText(book.settings.fromMonth,book.settings.toMonth))+'</p>'+reportTable(pr,calc()))}
});
$('letterPrint').onclick=()=>printHtml('बैंक पत्र',bankLetterHtml(calc()));
$('letterWord').onclick=()=>download(new Blob(['<html><head><meta charset="utf-8"><style>table{border-collapse:collapse;width:100%}td,th{border:1px solid #333;padding:2px 4px}</style></head><body>'+bankLetterHtml(calc())+'</body></html>'],{type:'application/msword'}),fileBase()+'_Bank_Letter.doc');
$('bankLetterDate').onchange=e=>{book.settings.bankLetterDate=e.target.value.trim();changed()};

// ---------------- edits ----------------
const staffById=id=>book.staff.find(t=>t.id===id);
root.addEventListener('change',e=>{
 const el=e.target;if(!book)return;
 if(el.dataset.include){staffById(el.dataset.include).included=el.checked;changed()}
 else if(el.dataset.days){const v=Math.min(30,Math.max(1,Math.round(Number(el.value)||30)));staffById(el.dataset.days).partialDays=v;changed()}
 else if(el.dataset.advance){staffById(el.dataset.advance).advanceDed=Math.max(0,Number(el.value)||0);changed()}
 else if(el.dataset.school){book.school[el.dataset.school]=el.value.trim();changed()}
 else if(el.dataset.bank){book.bank[el.dataset.bank]=el.value.trim();changed()}
 else if(el.dataset.scaleBasic){book.scales[el.dataset.scaleBasic].basic=Math.max(0,Number(el.value)||0);changed()}
 else if(el.dataset.scaleGrade){book.scales[el.dataset.scaleGrade].gradeRate=Math.max(0,Number(el.value)||0);changed()}
 else if(el.dataset.scaleName){const old=el.dataset.scaleName,nw=el.value.trim();if(nw&&nw!==old&&!book.scales[nw]){book.scales=Object.fromEntries(Object.entries(book.scales).map(([k,v])=>[k===old?nw:k,v]));for(const t of book.staff)if(t.rank===old)t.rank=nw;changed()}else renderAll()}
 else if(['fromMonth','toMonth'].includes(el.id)){book.settings[el.id]=Number(el.value);book.settings.bankLetterDate='';changed()}
 else if(el.id==='festivalOption'){book.settings.festivalOption=el.value;changed()}
 else if(el.id==='dressAmount'){book.settings.dressAmount=Math.max(0,Number(el.value)||0);changed()}
});
root.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||!book)return;
 if(b.dataset.edit)openStaff(b.dataset.edit);
 if(b.dataset.remove){const t=staffById(b.dataset.remove);if(t&&confirm(t.name+' लाई तलब सूचीबाट हटाउने?')){book.staff=book.staff.filter(x=>x!==t);changed()}}
 if(b.dataset.scaleRemove){if(confirm(b.dataset.scaleRemove+' दर्जा हटाउने?')){delete book.scales[b.dataset.scaleRemove];changed()}}
});
$('addScale').onclick=()=>{let k='नयाँ दर्जा',i=1;while(book.scales[k])k='नयाँ दर्जा '+(++i);book.scales[k]={basic:0,gradeRate:0};changed()};
$('applyScales').onclick=()=>{
 const hit=book.staff.filter(t=>book.scales[t.rank]&&(t.scale!==book.scales[t.rank].basic||t.gradeRate!==book.scales[t.rank].gradeRate));
 if(!hit.length){message('सबै कर्मचारीको स्केल पहिल्यै मिलेको छ।');return}
 if(!confirm(hit.length+' जनाको तलब स्केल र ग्रेड दर तलब स्केल तालिका अनुसार बदल्ने?'))return;
 for(const t of hit){t.scale=book.scales[t.rank].basic;t.gradeRate=book.scales[t.rank].gradeRate}changed();
};

// staff dialog
const form=$('staffForm'),F=name=>form.elements[name];
function fillOptions(){
 const rank=F('rank');rank.innerHTML='';rank.add(new Option('— छान्नुहोस् —',''));for(const k of Object.keys(book.scales))rank.add(new Option(k,k));
 if(!F('gender').options.length)GENDERS.forEach(g=>F('gender').add(new Option(g,g)));
 if(!F('appType').options.length)APPOINTMENT_TYPES.forEach(g=>F('appType').add(new Option(g,g)));
 $('postList').innerHTML=POSTS.map(p=>'<option value="'+esc(p)+'">').join('');
}
function openStaff(id){
 fillOptions();editingId=id??null;
 const t=id?staffById(id):cleanStaff({name:'',scale:48058,gradeRate:1602,epfPercent:10,appType:'स्थायी'});
 $('staffDialogTitle').textContent=id?t.name+' को विवरण':'नयाँ कर्मचारी';
 for(const el of form.elements)if(el.name){if(el.name==='rank'&&t.rank&&!book.scales[t.rank])el.add(new Option(t.rank,t.rank));if(el.name==='appType'&&t.appType&&![...el.options].some(o=>o.value===t.appType))el.add(new Option(t.appType,t.appType));el.value=t[el.name]??''}
 previewStaff();$('staffDialog').showModal();
}
function formStaff(){const o={};for(const el of form.elements)if(el.name)o[el.name]=el.value;return o}
function previewStaff(){const t=calculateSalary(cleanStaff(formStaff()),{months:1,festivalOption:'no'});$('staffPreview').textContent='मासिक कुल: रू. '+money(t.monthlyGross)+' · मासिक कट्टी: रू. '+money(t.epfDedMonthly+t.citDedMonthly+t.insDedMonthly)+(t.hasBima?' · बिमा लागू':'')}
form.addEventListener('input',previewStaff);
F('rank').onchange=()=>{const s=book.scales[F('rank').value];if(s){F('scale').value=s.basic;F('gradeRate').value=s.gradeRate}previewStaff()};
$('addStaff').onclick=()=>openStaff(null);
$('staffDialog').addEventListener('close',()=>{
 if($('staffDialog').returnValue!=='save')return;
 const data=formStaff();if(!data.name.trim()){message('नाम आवश्यक छ।','err');return}
 if(editingId){const i=book.staff.findIndex(t=>t.id===editingId);const old=book.staff[i];book.staff[i]=cleanStaff({...old,...data,id:old.id,advanceDed:old.advanceDed,partialDays:old.partialDays,included:old.included})}
 else{if(book.staff.length>=200){message('बढीमा २०० जना मात्र।','err');return}book.staff.push(cleanStaff({...data,id:newStaffId()}))}
 changed();message(data.name+(editingId?' सच्याइयो':' थपियो')+'। Save गर्न नबिर्सनुहोस्।');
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
 if(pendingImport.book){const b=pendingImport.book;book.staff=b.staff;book.scales=b.scales;book.bank=b.bank;for(const k of Object.keys(b.school))if(b.school[k])book.school[k]=b.school[k];book.settings={...b.settings,fiscalYear:book.settings.fiscalYear}}
 else book.staff=pendingImport.staff;
 $('importCancel').click();changed();showTab('staff');message('विवरण आयो। जाँचेर Save गर्नुहोस्।');
};
$('importAppend').onclick=()=>{
 if(!pendingImport)return;
 if(book.staff.length+pendingImport.staff.length>200){message('जम्मा २०० भन्दा बढी हुन्छ।','err');return}
 book.staff.push(...pendingImport.staff.map(t=>({...t,id:newStaffId()})));$('importCancel').click();changed();showTab('staff');message('थपियो। जाँचेर Save गर्नुहोस्।');
};
$('downloadTemplate').onclick=()=>download(excelWorkbook([...SALARY_EXCEL_HEADERS],[["बिना लामा तामाङ","BINA LAMA TAMANG","M.BS","मा. शि. द्वि.","शिक्षक","महिला","अस्थायी (करार)","2080","","","","53610","0","1787","No","","5000","0","0","0","","10","","0","","" ]],{sheetName:'Teacher_Master'}),'Teacher_Master_Template.xlsx');
$('exportStaffExcel').onclick=()=>download(excelWorkbook([...SALARY_EXCEL_HEADERS],book.staff.map(staffExcelRow),{sheetName:'Teacher_Master'}),fileBase()+'_Staff.xlsx');
$('exportBackup').onclick=()=>download(new Blob([backupJson(book,actor.schoolId)],{type:'application/json'}),fileBase()+'_Salary_Backup.json');

if(requestedSchool||location.pathname.endsWith('/salary.html'))queueMicrotask(()=>$('connect').click());
}
if(location.pathname.endsWith('/salary.html'))mountSalaryBook();
