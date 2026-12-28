// Salary → payment history → school accounts, as one Admin does it. Synthetic data only.
import assert from 'node:assert/strict';
const digits=s=>String(s).replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
export const PAYROLL_STAFF=[
 {name:'राम थापा',nameNepali:'राम थापा',nameEnglish:'Ram Thapa',levelCategory:'मा.वि. तृतीय',appointmentType:'permanent',status:'कार्यरत'},
 {name:'सीता राई',nameNepali:'सीता राई',nameEnglish:'Sita Rai',levelCategory:'प्राथमिक तृतीय',appointmentType:'relief',status:'कार्यरत'},
 {name:'गीता मगर',nameNepali:'गीता मगर',nameEnglish:'Gita Magar',position:'Office',appointmentType:'officeHelper',status:'कार्यरत'}];
export async function runPayroll({page:p,openSalary,staffPage=null,registerPerson=null,pupil=null,schoolProfile=null,openAccounts,readVouchers,keep=null,keepFile=null,shot=async()=>{}}){
 const dialogs=[];let answer=()=>true;
 // Salary pages stand in groups: open the group first, then the page.
 const openPart=async tab=>{const b=p.locator('#tabs [data-tab='+tab+']');if(!await b.isVisible())await p.locator('#tabs [data-group='+await b.evaluate(x=>x.parentElement.dataset.sub)+']').click();await b.click()};
 p.on('dialog',d=>{dialogs.push(d.message());return answer(d.message())?d.accept(d.type()==='prompt'?'परीक्षण':undefined):d.dismiss()});
 // Every list is a table with one line per record; it scrolls sideways inside its box the name stays in view and narrows to two lines while moved.
 const oneLine=async(table,last,name)=>{
  const size=p.viewportSize();for(const width of [390,1280]){await p.setViewportSize({width,height:800});
   const look=await p.locator(table).evaluate(async(t,last)=>{const box=t.parentElement,rows=[...t.querySelectorAll('tbody tr:not(.group)')],who=rows[0].querySelector('.who');
    box.scrollLeft=0;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);const tall=()=>Math.max(...rows.map(r=>r.getBoundingClientRect().height)),still=tall(),start=who.getBoundingClientRect().left-box.getBoundingClientRect().left;box.scrollLeft=1e4;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);box.scrollLeft=1e4;const b=box.getBoundingClientRect(),w=who.getBoundingClientRect();
    return {still,tall:tall(),columns:[t.querySelectorAll('thead th').length,rows[0].cells.length],name:Math.round(w.left-b.left-Math.max(0,start-box.scrollLeft)),nameWidth:w.width/b.width,last:rows[0].querySelector(last).getBoundingClientRect().right<=b.right+1,page:document.documentElement.scrollWidth<=innerWidth+2}},last);
   assert.ok(look.tall<=62&&look.still<=60&&look.columns[0]===look.columns[1]&&Math.abs(look.name)<=2&&look.nameWidth<.55&&look.last&&look.page,table+' '+width+' '+JSON.stringify(look));
   await shot(name+'-right-'+width);await p.locator(table).evaluate(t=>{t.parentElement.scrollLeft=0});await shot(name+'-left-'+width)}
  await p.setViewportSize(size)};
 const said=text=>p.locator('#message').filter({hasText:text}).waitFor();
 await openSalary();await p.locator('#salaryWork').waitFor();
 if(staffPage){await staffPage();await p.goto('about:blank');await openSalary();await p.locator('#salaryWork').waitFor()}
 await openPart('staff');
 // People registered in Teacher/Staff are already there: no button to press.
 await said('Teacher/Staff बाट 3 जना आफैं थपिए');
 assert.match(await p.locator('#message').textContent(),/1 जनाको/);
 assert.equal(await p.locator('#staffRows tr').count(),3);
 await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();
 if(registerPerson){
  // Someone added later appears on the next opening; taken out of the salary list, the person stays out until brought back.
  const reload=async()=>{await p.locator('#reloadBook').click();await said('तलब विवरण खुल्यो')},hari=p.locator('#staffRows tr').filter({hasText:'हरि'});
  await registerPerson();await reload();await said('बाट 1 जना आफैं थपिए');assert.equal(await p.locator('#staffRows tr').count(),4);
  await hari.locator('[data-remove]').click();await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();
  await reload();assert.equal(await hari.count(),0);await p.locator('#staffBringBack').click();await hari.waitFor();await hari.locator('[data-remove]').click();
  await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();
 }
 // Salary types: every standard type is listed; one can be added, corrected and removed, and used for a new staff member.
 await openPart('scale');assert.equal(await p.locator('[data-scale-edit]').count(),77);await shot('salary-types');
 const size0=p.viewportSize();await p.setViewportSize({width:390,height:800});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await shot('salary-types-phone');await p.setViewportSize(size0);
 await oneLine('#scaleTable','.act button:last-child','salary-types');
 await p.locator('[data-scale-source="गाउँपालिका"]').click();assert.equal(await p.locator('[data-scale-edit]').count(),8);await shot('salary-types-palika');
 // A local level decides its own amount: filled in once, it is in the dropdown for everyone.
 await p.locator('[data-scale-edit="गाउँपालिका शिक्षक (कक्षा ६–८)"]').click();await p.locator('#scaleForm [name=basic]').fill('25000');await p.locator('#scaleSave').click();await said('गाउँपालिका शिक्षक (कक्षा ६–८) सच्याइयो');
 assert.match(await p.locator('#scaleRows').textContent(),/25,000\.00/);await p.locator('[data-scale-source=""]').click();
 await p.locator('#addScale').click();const sf=p.locator('#scaleForm');await sf.locator('[name=name]').fill('परीक्षण प्रकार');await sf.locator('[name=basic]').fill('21000');await p.locator('#scaleSave').click();await said('परीक्षण प्रकार थपियो');
 await p.locator('[data-scale-edit="परीक्षण प्रकार"]').click();await sf.locator('[name=basic]').fill('22000');await p.locator('#scaleSave').click();await said('परीक्षण प्रकार सच्याइयो');
 assert.match(await p.locator('#scaleRows tr').filter({hasText:'परीक्षण प्रकार'}).textContent(),/22,000\.00/);
 await p.locator('[data-scale-remove="परीक्षण प्रकार"]').click();assert.equal(await p.locator('[data-scale-edit]').count(),77);
 await p.locator('[data-scale-staff="राहत नि. मा. शि. तृ."]').click();const st=p.locator('#staffForm'),value=k=>st.locator('[name='+k+']').inputValue();
 assert.deepEqual([await value('scale'),await value('appType'),await value('mahangi'),await value('incentive'),await value('epfPercent')],['38203','राहत','5000','0','0']);await shot('salary-type-staff');
 await st.locator('[name=rank]').selectOption('बालविकास सहजकर्ता (ECD)');
 assert.deepEqual([await value('scale'),await value('appType'),await value('mahangi'),await value('incentive')],['17000','बालविकास','0','0']);
 // Permanent: 10% of the scale alone, whatever the grade; it goes when the person is not permanent.
 await st.locator('[name=rank]').selectOption('मा. शि. द्वि.');await st.locator('[name=gradeCount]').fill('5');assert.deepEqual([await value('appType'),await value('incentive'),await value('epfPercent')],['स्थायी','5361.1','20']);await shot('salary-staff-permanent');
 await st.locator('[name=appType]').selectOption('करार');assert.equal(await value('incentive'),'0');
 await st.locator('button[value=cancel]').click();await openPart('staff');assert.equal(await p.locator('#staffRows tr').count(),3);
 // One dropdown choice in the staff list is enough; nothing is typed.
 const gita=p.locator('#staffRows tr').filter({hasText:'गीता मगर'}).locator('select');await gita.selectOption('प्राविधिक धार सहायक प्रशिक्षक');await said('गीता मगर मा प्राविधिक धार सहायक प्रशिक्षक राखियो');
 assert.match(await p.locator('#staffRows tr').filter({hasText:'गीता मगर'}).textContent(),/38,203\.00/);
 answer=()=>false;await gita.selectOption('विद्यालय सहयोगी');answer=()=>true;assert.equal(await gita.inputValue(),'प्राविधिक धार सहायक प्रशिक्षक');
 await gita.selectOption('विद्यालय सहयोगी');assert.match(await p.locator('#staffRows tr').filter({hasText:'गीता मगर'}).textContent(),/15,000\.00/);await shot('salary-staff-dropdown');
 // A table with one line per person; it scrolls sideways inside its box the name stays in view and narrows to two lines while moved.
 {
  const size=p.viewportSize();for(const width of [320,390,1280]){await p.setViewportSize({width,height:800});
   const look=await p.locator('#staffTable').evaluate(async t=>{const box=t.parentElement,row=t.querySelector('tbody tr'),who=row.querySelector('.who'),lines=[...t.querySelectorAll('tbody tr')].map(r=>r.getBoundingClientRect().height);
    box.scrollLeft=1e4;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);box.scrollLeft=1e4;const b=box.getBoundingClientRect(),w=who.getBoundingClientRect(),last=row.querySelector('[data-remove]').getBoundingClientRect();
    const r={lines,moved:Math.max(...[...t.querySelectorAll('tbody tr')].map(r=>r.getBoundingClientRect().height)),columns:[t.querySelectorAll('th').length,row.cells.length],name:Math.round(w.left-b.left),nameWidth:w.width/b.width,last:last.right<=b.right+1,page:document.documentElement.scrollWidth<=innerWidth+2};return r});
   assert.ok(look.lines.every(h=>h<=52)&&look.moved<=62,'one line per person '+JSON.stringify(look));assert.deepEqual(look.columns,[17,17]);assert.ok(Math.abs(look.name)<=2&&look.nameWidth<.55&&look.last&&look.page,JSON.stringify(look));
   await shot('salary-staff-right-'+width);await p.locator('#staffTable').evaluate(t=>{t.parentElement.scrollLeft=0});await shot('salary-staff-left-'+width)}
  const ram=p.locator('#staffRows tr').filter({hasText:'राम थापा'});
  const state=await ram.locator('.state').textContent(),gaps=await ram.locator('button.gap').count();assert.match(state,/बाँकी/);assert.ok(gaps>=2);
  await ram.locator('td[data-label=PAN] button.gap').click();await p.locator('#staffForm [name=pan]').fill('123456789');await p.locator('#staffSave').click();
  await ram.locator('td[data-label=PAN]').filter({hasText:'123456789'}).waitFor();assert.equal(await ram.locator('button.gap').count(),gaps-1);
  // Edit opens one form with every detail of the person; it fits the phone.
  await p.setViewportSize({width:390,height:800});assert.deepEqual(await ram.locator('.act button').allTextContents(),['Edit','बढुवा','Delete']);
  await ram.locator('.act [data-edit]').click();assert.equal(await p.locator('#staffForm [name]').count(),28);assert.equal(await p.locator('#staffForm [name=name]').inputValue(),'राम थापा');
  assert.equal(await p.locator('#staffDialog').evaluate(d=>d.scrollWidth<=d.clientWidth+2&&d.getBoundingClientRect().right<=innerWidth),true);await shot('salary-staff-edit-phone');await p.locator('#staffForm button[value=cancel]').click();
  await ram.locator('[data-edit].light').click();await p.locator('#staffForm [name=pan]').fill('');await p.locator('#staffSave').click();await ram.locator('td[data-label=PAN] button.gap').waitFor();
  await p.setViewportSize(size); }
 // Promotion on Bhadra 6: the old scale for 5 days, the new one for 25; it can be corrected and removed.
 await p.locator('#staffRows tr').filter({hasText:'सीता राई'}).locator('[data-promote]').click();
 const pf=p.locator('#promoteForm');await pf.locator('[name=month]').selectOption('5');await pf.locator('[name=day]').fill('७');await pf.locator('[name=rank]').selectOption('प्रा. शि. द्वि.');
 assert.equal(await pf.locator('[name=scale]').inputValue(),'38203');await p.locator('#changeAdd').click();
 await p.locator('[data-change-edit="0"]').click();await pf.locator('[name=day]').fill('6');await p.locator('#changeAdd').click();
 await pf.locator('[name=month]').selectOption('7');await pf.locator('[name=day]').fill('1');await pf.locator('[name=rank]').selectOption('प्रा. शि. प्र.');await p.locator('#changeAdd').click();
 assert.equal(await p.locator('#changeRows li').count(),3);await p.locator('[data-change-remove="1"]').click();assert.equal(await p.locator('#changeRows li').count(),2);
 assert.match(await p.locator('#promotePreview').textContent(),/३५ दिन; भदौ ६ गतेदेखि प्रा\. शि\. द्वि\. ५५ दिन.*37,867\.83/s);await shot('salary-promotion');
 const size=p.viewportSize();await p.setViewportSize({width:390,height:800});assert.equal(await p.locator('#promoteDialog').evaluate(d=>d.scrollWidth<=d.clientWidth+2),true);await shot('salary-promotion-phone');await p.setViewportSize(size);
 await p.locator('#promoteSave').click();await said('दर्जा परिवर्तन मिल्यो');
 await openPart('salary-sheet');assert.match(await p.locator('#sheetHost').textContent(),/भदौ ६ गतेदेखि/);await shot('salary-promotion-sheet');
 // The sheet itself: who is on it, which columns it shows and who signs; the pay stays the same.
 {
  const net=()=>p.locator('#sheetHost tfoot b').textContent(),before=await net(),people=await p.locator('#sheetPeople input:checked').count();
  await p.locator('#sheetNone').click();assert.equal(await p.locator('#sheetHost tbody .who').count(),0);
  await p.locator('#sheetAll').click();await said('थपिए');assert.ok(await p.locator('#sheetHost tbody .who').count()>=people);
  await p.locator('#sheetPeople label').filter({hasText:'गीता मगर'}).locator('input').uncheck();assert.ok(!(await p.locator('#sheetHost').textContent()).includes('गीता मगर'));
  if(people===3)await p.locator('#sheetPeople label').filter({hasText:'गीता मगर'}).locator('input').check();
  assert.equal(await net(),before);
  await p.locator('details.picks summary').click();await p.locator('[data-sheet-column=mahangi]').uncheck();assert.match(await p.locator('#sheetWarn').textContent(),/महँगी/);assert.equal(await net(),before);
  await p.locator('[data-sheet-column=mahangi]').check();assert.equal(await p.locator('#sheetWarn').textContent(),'');await p.locator('[data-sheet-column=account]').check();await p.locator('#sheetHideEmpty').click();await said('लुकाइयो');
  await p.locator('[data-sheet-sign="3"]').fill('अध्यक्ष');await p.locator('[data-sheet-sign="3"]').press('Tab');assert.match(await p.locator('#sheetHost').textContent(),/खाता नं\..*अध्यक्ष/s);assert.equal(await net(),before);
  const size=p.viewportSize();await p.setViewportSize({width:390,height:800});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await shot('salary-sheet-setup-phone');await p.setViewportSize(size);await shot('salary-sheet-setup');
 }
 await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();
 // Every row survives a save and a reload under the live Rules.
 await p.locator('#reloadBook').click();await said('तलब विवरण खुल्यो');assert.equal(await p.locator('[data-scale-edit]').count(),77);assert.match(await p.locator('#scaleRows').textContent(),/25,000\.00/);
 assert.match(await p.locator('#sheetHost').textContent(),/खाता नं\..*अध्यक्ष/s);
 await openPart('dashboard');
 assert.match(await p.locator('#salaryTodo').textContent(),/बैंकको नाम.*राम थापा.*PAN/s);await shot('salary-todo');
 // School and bank details: corrected in the table itself, with what is missing marked.
 await openPart('school');const bank=p.locator('[data-mark="bank.bankName"]');
 if(schoolProfile){
  // Name, address and logo come from School Profile, also on the printed sheet and the bank letter.
  for(const [k,v] of Object.entries(schoolProfile)){const el=p.locator('[data-school='+k+']');assert.equal(await el.inputValue(),v);assert.equal(await el.getAttribute('readonly'),'')}
  assert.equal(await p.locator('[data-school=principal]').getAttribute('readonly'),null);assert.equal(await p.locator('#logoShow').isVisible(),true);assert.equal(await p.locator('#schoolLogo').isVisible(),true);
  for(const id of ['#sheetHost','#letterHost']){assert.equal(await p.locator(id+' img').count(),1);const text=await p.locator(id).textContent();for(const v of Object.values(schoolProfile))assert.ok(text.includes(v),id+' '+v)}
  await p.locator('[data-school=estd]').fill('2046');await p.locator('[data-school=estd]').press('Tab');
  // The bank letter as a real Word file with the logo in it, and as a PDF to look at, print and save.
  await openPart('bank-letter');
  // The date is today's (Bikram Sambat) until another one is written; one tap brings today back.
  const day=p.locator('#bankLetterDate'),today=await day.inputValue();assert.match(today,/^२०८[३-९]\/[०१][०-९]\/[०-३][०-९]$/);assert.equal(await p.locator('#letterToday').isVisible(),false);
  await day.fill('2083-07-30');await day.press('Tab');await p.locator('#letterHost').filter({hasText:'२०८३/०७/३०'}).waitFor();await p.locator('#letterToday').click();assert.equal(await day.inputValue(),today);
  await p.locator('#letterCheque').fill('77001');await p.locator('#letterCheque').press('Tab');await p.locator('#letterHost').filter({hasText:'चेक नं. 77001'}).waitFor();
  assert.match(await p.locator('#letterHost').textContent(),/Estd\. 2046 B\.S\..*तलब भत्ता जम्मा गरिदिने बारे.*श्री प्रबन्धक ज्यू.*अक्षरेपी रु\..*रुपैयाँ.*मात्र.*तयार गर्ने.*प्रधानाध्यापक/s);
  const saved=async click=>{const wait=p.waitForEvent('download');await click();const d=await wait,chunks=[];for await(const c of await d.createReadStream())chunks.push(c);return {name:d.suggestedFilename(),bytes:Buffer.concat(chunks)}};
  const word=await saved(()=>p.locator('#letterWord').click()),inside=word.bytes.toString('utf8');
  assert.match(word.name,/_Bank_Letter\.docx$/);assert.ok(inside.includes('word/media/logo.png')&&inside.includes('r:embed="rId1"'));for(const v of Object.values(schoolProfile))assert.ok(inside.includes(v),'docx '+v);
  // On a phone the letter itself fits the screen: nothing runs out at the side, also with a logo.
  {const size=p.viewportSize();for(const width of [320,390]){await p.setViewportSize({width,height:800});
   const fit=await p.locator('#letterHost').evaluate(h=>{const box=h.getBoundingClientRect(),out=[...h.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>box.right+1.5||e.getBoundingClientRect().left<box.left-1.5||e.matches('td,th')&&e.scrollWidth>e.clientWidth+2);return {page:document.documentElement.scrollWidth<=innerWidth,out:out.map(e=>e.tagName+' '+e.textContent.slice(0,30))}});
   assert.deepEqual(fit,{page:true,out:[]},'bank letter at '+width)}
  await shot('bank-letter-phone');await p.setViewportSize(size)}
  const size=p.viewportSize();await p.setViewportSize({width:390,height:800});await p.locator('#letterPdf').click();await p.locator('#pdfPages img').first().waitFor();
  assert.equal(await p.locator('#pdfDialog').evaluate(d=>d.scrollWidth<=d.clientWidth+2&&d.getBoundingClientRect().right<=innerWidth),true);await shot('bank-letter-pdf-phone');
  const pdf=await saved(()=>p.locator('#pdfSave').click());assert.match(pdf.name,/_Bank_Letter\.pdf$/);assert.ok(pdf.bytes.toString('latin1').startsWith('%PDF-')&&pdf.bytes.toString('latin1').includes('/Count 1>>'));
  const [printed]=await Promise.all([p.context().waitForEvent('page'),p.locator('#pdfPrint').click()]);await printed.locator('img').first().waitFor();assert.equal(await printed.locator('img').evaluateAll(l=>l.every(i=>i.complete&&i.naturalWidth>1000)),true);await printed.close();
  await p.locator('#pdfClose').click();await p.setViewportSize(size);await shot('bank-letter');await openPart('school');
 }
 // The files for the online portals carry the published headings; what is missing is said beside them.
 {
  const get=async kind=>{await openPart(kind);const wait=p.waitForEvent('download');await p.locator('[data-export='+kind+']').click();const d=await wait,chunks=[];for await(const c of await d.createReadStream())chunks.push(c);return {name:d.suggestedFilename(),bytes:Buffer.concat(chunks)}};
  const wide=t=>Buffer.from(t,'utf16le');
  const tds=await get('tds');assert.match(tds.name,/_TDS\.xls$/);assert.equal(tds.bytes.subarray(0,4).toString('hex'),'d0cf11e0');assert.ok(tds.bytes.includes(wide('T Date'))&&tds.bytes.includes(wide('2083.06.30')));
  assert.match(await p.locator('#tdsProblems').textContent(),/PAN नभएका: /);
  await p.locator('#tdsDate').fill('२०८३/६/२५');await p.locator('#tdsDate').press('Tab');assert.equal(await p.locator('#tdsDate').inputValue(),'2083-06-25');assert.match(await p.locator('#tdsHost').textContent(),/2083\.06\.25/);
  await openPart('epf');assert.match(await p.locator('#epfProblems').textContent(),/कार्यालय कोड/);await p.locator('#epfOffice').fill('४३००१०७');await p.locator('#epfOffice').press('Tab');assert.equal(await p.locator('#epfOffice').inputValue(),'4300107');assert.doesNotMatch(await p.locator('#epfProblems').textContent(),/कार्यालय कोड/);
  const epf=await get('epf');assert.match(epf.name,/_EPF\.xls$/);assert.ok(epf.bytes.includes(wide('PF Contribution by Employeer')));
  const size=p.viewportSize();await shot('upload-epf');await p.setViewportSize({width:390,height:800});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await shot('upload-epf-phone');await openPart('tds');await shot('upload-tds-phone');await p.setViewportSize(size);
  // Above Rs 10 lakh a year: the higher rates, still one line of type 33. Then a contributor to the social security fund.
  const edit=async(name,v)=>{await openPart('staff');await p.locator('#staffRows tr').filter({hasText:name}).locator('.act [data-edit]').click();const was={};for(const [k,x] of Object.entries(v)){const el=p.locator('#staffForm [name='+k+']');was[k]=await el.inputValue();if(await el.evaluate(e=>e.tagName)==='SELECT')await el.selectOption(x);else await el.fill(x)}
   const text=await p.locator('#staffPreview').textContent();await shot('salary-tax-form');await p.locator('#message').evaluate(e=>{e.textContent=''});await p.locator('#staffSave').click();await said(name);return {was,text}};
  const high=await edit('राम थापा',{scale:'62466',gradeCount:'12',gradeRate:'2082',mahangi:'5000'});assert.match(high.text,/वर्षको करयोग्य आय: रू\. 1[0-9],/);
  await openPart('tds');assert.match(await p.locator('#taxHigher').textContent(),/१० लाख नाघेका: राम थापा/);assert.equal(await p.locator('#tdsHost tbody tr').filter({hasText:/Ram Thapa.*33$/}).count(),1);await shot('salary-tax-higher');
  await edit('राम थापा',high.was);assert.equal(await p.locator('#taxHigher').textContent(),'');
  assert.equal(await p.locator('#ssfPanel').evaluate(e=>e.hidden),true);const ssf=await edit('सीता राई',{ssf:'Yes',ssfNo:'123'});await openPart('epf');assert.match(await p.locator('#ssfHost').textContent(),/Sita Rai.*123/);await shot('salary-ssf');
  await edit('सीता राई',ssf.was);assert.equal(await p.locator('#ssfPanel').evaluate(e=>e.hidden),true);
  await openPart('school');
 }
 assert.match(await bank.textContent(),/बाँकी/);
 await p.locator('[data-bank=bankName]').fill('परीक्षण बैंक');await p.locator('[data-bank=bankName]').press('Tab');await bank.filter({hasText:'मिलेको'}).waitFor();await shot('salary-school');
 {const size=p.viewportSize();await p.setViewportSize({width:390,height:800});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await shot('salary-school-phone');await p.setViewportSize(size)}
 await p.locator('[data-bank=bankName]').fill('');await p.locator('[data-bank=bankName]').press('Tab');await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();
 await openPart('monthly');
 await oneLine('#monthlyTable','td:last-child','salary-monthly');
 await p.locator('#markPaid').click();await said('भुक्तानी मिति');
 await p.locator('#paidDate').fill('2083-06-30');await shot('salary-monthly');
 await p.locator('#markPaid').click();await said('भुक्तानी इतिहासमा राखियो');
 assert.equal(await p.locator('#paidRows tr').count(),1);await openPart('paid');await shot('salary-paid');
 // A second payment for the same period is stopped by the warning.
 await openPart('monthly');assert.match(await p.locator('#paidWarn').textContent(),/पहिले नै भुक्तानी/);
 answer=t=>!/दोहोरो/.test(t);await p.locator('#markPaid').click();answer=()=>true;
 assert.match(dialogs.at(-1),/दोहोरो भुक्तानी/);assert.equal(await p.locator('#paidRows tr').count(),1);
 await p.locator('#nextPeriod').click();await p.waitForFunction(()=>!document.getElementById('paidWarn').textContent);
 await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();

 const topicOf=(await import('../accounts-registers.mjs')).MANUAL_TOPICS;
 const openForm=async to=>{const t=topicOf.find(x=>x.parts.some(([,i])=>i.some(y=>y[2]===to)))??topicOf.find(x=>x.parts.some(([,i])=>i.some(y=>y[2].startsWith(to+':'))));await p.locator('#tabs [data-tab=reports]').click();await p.locator('#formIndex [data-topic='+t.id+']').click();await p.locator('#formIndex [data-open="'+to+'"]').click()};
 const targets=kind=>[...new Set(topicOf.flatMap(t=>t.parts.flatMap(([,i])=>i.map(x=>x[2].split(':').slice(0,2).join(':')))).filter(x=>x.startsWith(kind+':')))];
 await openAccounts('home');await p.locator('#accountsWork').waitFor();
 assert.match(await p.locator('#homeSteps').textContent(),/लेखा सुरु गर्ने/);await shot('accounts-new');
 await p.locator('#homeGo [data-start=income]').click();await said('लेखा सुरु गर्ने');
 await p.locator('#homeSteps button').click();await said('Save भयो');
 // The next step opens only the bank part of the settings.
 await p.locator('#homeSteps button').click();assert.deepEqual(await p.locator('[data-panel=settings]>details[open]').evaluateAll(x=>x.map(d=>d.id)),['set-bank']);
 await p.locator('[data-bank="0.name"]').fill('परीक्षण बैंक');await p.locator('[data-bank="0.accountNo"]').fill('123');await p.locator('[data-bankopen=main]').fill('500000');await shot('accounts-settings');
 await p.locator('#set-budget>summary').click();await shot('accounts-budget');
 await p.locator('#saveSettings').click();await said('Save भयो');await p.locator('#tabs [data-tab=home]').click();await shot('accounts-home');
 // Plain-language help: what to do when, and what the words mean.
 await p.locator('#dutyFold>summary').click();await p.locator('#wordFold>summary').click();assert.match(await p.locator('#dutyList').textContent(),/हरेक दिन.*हरेक महिना.*वर्षभरमा/s);assert.ok(await p.locator('#wordList tr').count()>=15);await shot('accounts-help');
 // Four answers are enough to write an entry.
 await p.locator('#homeGo [data-start=expense]').click();
 assert.deepEqual(await p.locator('#entryForm [data-f]:visible').evaluateAll(x=>x.map(e=>e.dataset.f)),['date','amount','headId','party','source','mode','tax']);
 assert.equal(await p.locator('#entryPreview').textContent(),'');
 await p.locator('#entryForm [name=date]').fill('2083-05-02');await p.locator('#entryForm [name=amount]').fill('1500');await p.locator('#entryForm [name=headId]').selectOption({index:2});await p.locator('#entryForm [name=party]').fill('परीक्षण पसल');
 await p.locator('#entryPreview').filter({hasText:'बाट रु. 1,500.00 घट्छ'}).waitFor();await shot('accounts-entry');
 // Choosing the kind of bill works out the tax held back; changing back clears it.
 const tds=()=>p.locator('#entryForm [name=tds]').inputValue();
 await p.locator('#taxKind').selectOption('service');assert.equal(await tds(),'225.00');await p.locator('#taxVat').check();assert.equal(await tds(),'19.91');await shot('accounts-tax');
 await p.locator('#taxKind').selectOption('goods');assert.equal(await tds(),'');assert.match(await p.locator('#taxNote').textContent(),/काट्नु पर्दैन/);await p.locator('#taxKind').selectOption('none');
 await p.locator('#entrySave').click();await p.locator('#entryDone').filter({hasText:'लेखियो'}).waitFor();await shot('accounts-done');
 await p.locator('#entryDone [data-list]').click();assert.equal(await p.locator('#voucherRows tr').count(),1);await shot('accounts-list');
 // The 2076 manual is the menu: its chapters, all forty forms once each, and a way back from every form.
 await p.locator('#tabs [data-tab=reports]').click();const chapters=await p.locator('#formIndex [data-topic]').evaluateAll(x=>x.map(b=>b.dataset.topic)),numbers=[];
 for(const id of chapters){await p.locator('#formIndex [data-topic='+id+']').click();numbers.push(...(await p.locator('#formIndex [data-open] .no').allTextContents()).map(t=>+digits(t)));await shot('accounts-topic-'+id);await p.locator('#formIndex [data-topic=""]').click()}
 assert.deepEqual(numbers.sort((a,b)=>a-b),Array.from({length:40},(_,i)=>i+1));
 await openForm('report:budget');assert.match(await p.locator('#reportTitle').textContent(),/फा\. १३/);await shot('accounts-reports');
 await p.locator('#formView [data-back]').click();assert.match(await p.locator('#formIndex h3').textContent(),/आय-व्ययको लेखाङ्कन/);
 await openForm('tab:payroll');await p.locator('#payRows [data-post]').waitFor();await shot('accounts-payroll');
 await p.locator('#payRows [data-post]').click();await p.locator('#payRows .ok').waitFor();await said('भौचर बने');
 assert.equal(await p.locator('#payRows [data-post]').count(),0);await shot('accounts-posted');
 const vouchers=(await readVouchers()).filter(v=>/\[तलब:/.test(v.narration));assert.equal(vouchers.length,3);// salary, dearness, provident fund
 assert.equal(new Set(vouchers.map(v=>v.no)).size,3);assert(vouchers.every(v=>v.month===6&&v.type==='expense'));
 // Every form and register opens, and its headings stand exactly over its columns.
 for(const to of [...targets('report'),...targets('reg')]){await openForm(to);const host=p.locator(to.startsWith('reg')?'#regHost':'#reportHost');await host.locator('table').waitFor();
  const wide=await host.locator('table').evaluate(t=>{const n=r=>[...r.cells].reduce((a,c)=>a+c.colSpan,0),[a,b]=t.tHead.rows,held=b?[...a.cells].filter(c=>c.rowSpan===2).length:0;return [n(a),b?n(b)+held:n(a),...[...t.tBodies[0].rows,...(t.tFoot?.rows??[])].map(n)]});
  assert.equal(new Set(wide).size,1,to+' '+wide.slice(0,4));if(process.env.V47_EVERY_FORM)await shot('form-'+to.replace(':','-'));
  // A wide form still fits the width of a sheet when printed.
  if(/^report:(income|expense|cashbook|advance_pending|ie_month|ie_year|stock_|balance)|^reg:f(1|2|4|8|23|30|34|35)$/.test(to)){const [w]=await Promise.all([p.waitForEvent('popup'),p.locator(to.startsWith('reg')?'#regPrint':'#reportPrint').click()]);await w.locator('table').first().waitFor();await w.setViewportSize({width:1047,height:740});
   const over=await w.evaluate(()=>Math.max(...[...document.querySelectorAll('table')].map(t=>Math.ceil(t.getBoundingClientRect().right)))-innerWidth);if(process.env.V47_EVERY_FORM)await w.screenshot({path:'v47-online-result-artifacts/print-'+to.replace(':','-')+'.png'});assert.ok(over<=0,to+' print '+over);await w.close()}}
 // A purchase order and the letter asking for budget money print as the manual's own sheet, and are kept.
 for(const [id,values,words] of [['f30',{number:'1',supplier:'परीक्षण पसल',item:'डेस्क',unit:'थान',qty:'4',rate:'2500',vat:'1300'},['मु.अ.कर (१३%)','11,300.00']],['f39',{number:'5',body:'परीक्षण नगरपालिका',period:'पहिलो चौमासिक',amount:'50000',attach:'फाँटवारी'},['बजेट रकम निकासा गरिदिने सम्बन्धमा','50,000.00','पहिलो चौमासिक']]]){
  await openForm('reg:'+id);await p.locator('#regAdd').click();for(const [k,v] of Object.entries(values)){await p.locator('[data-reg="0.'+k+'"]').fill(v);await p.locator('[data-reg="0.'+k+'"]').blur()}
  const [w]=await Promise.all([p.waitForEvent('popup'),p.locator('[data-regprint="0"]').click()]);await w.locator('h2').waitFor();const text=await w.locator('body').innerText();for(const x of words)assert.ok(text.includes(x),id+' '+x);assert.doesNotMatch(text,/undefined|NaN/);
  if(process.env.V47_EVERY_FORM)await w.screenshot({path:'v47-online-result-artifacts/sheet-'+id+'.png'});await w.close();await p.locator('#regSave').click();await said('Save भयो')}
 await openForm('tab:payroll');
 const row=(await p.locator('#payRows tr td:nth-child(3)').textContent()),net=Math.round(Number(digits(row).replace(/[^0-9.]/g,''))*100);
 const epf=vouchers.find(v=>/:epf\]/.test(v.narration)).amount;
 assert.equal(vouchers.reduce((a,v)=>a+v.amount-v.tds,0),net+epf);
 // गोश्वारा भौचर: the school's Excel layout, alone or several entries on one form, printed and as Excel.
 const sheetOf=async click=>{const [w]=await Promise.all([p.waitForEvent('popup'),click()]);await w.locator('.voucher table').first().waitFor();const got=await w.locator('.form-page').evaluateAll(x=>x.map(e=>({text:e.innerText,cols:e.querySelectorAll('col').length})));await keep?.(w,got.length);await w.close();return got};
 await p.locator('#tabs [data-tab=vouchers]').click();await p.locator('#vMonth').selectOption('');
 const total=await p.locator('#voucherRows tr').count();
 const one=await sheetOf(()=>p.locator('#voucherRows [data-print]').first().click());
 assert.equal(one.length,1);assert.equal(one[0].cols,11);for(const word of ['गोश्वारा भौचर','क्रियाकलाप / कार्यक्रम संकेत नं.','स्रोत व्यहोर्ने संस्था','भुक्तानी पाउनेको नाम','स्वीकृत गर्ने'])assert.ok(one[0].text.includes(word),word);
 for(const id of vouchers.slice(0,2).map(v=>v.id))await p.locator('[data-pick="'+id+'"]').check();
 const joined=await sheetOf(()=>p.locator('[data-pickdo=one]').click());assert.equal(joined.length,1);
 const waiting=p.waitForEvent('download');await p.locator('[data-pickdo=oneXlsx]').click();const book=await (await waiting).path();
 const bytes=(await import('node:fs')).readFileSync(book).toString('utf8');assert.ok(bytes.includes('गोश्वारा भौचर')&&bytes.includes('mergeCells'));
 assert.ok(bytes.includes('<v>'+((vouchers[0].amount+vouchers[1].amount)/100)+'</v>'),'combined total is a number in Excel');
 await keepFile?.(book);
 await p.locator('[data-pickdo=clear]').click();assert.equal(await p.locator('#pickBar').isVisible(),false);
 await p.locator('#voucherRows').locator('xpath=ancestor::div[@data-panel]').locator('summary').first().click();
 const every=await sheetOf(()=>p.locator('#printMonthVouchers').click());assert.equal(every.length,total);
 for(const id of ['daily','cash_summary','head_month','ie_range','advance_pending','balance_sheet']){await openForm('report:'+id);await p.locator('#reportHost table').waitFor();assert.equal(await p.locator('#toWrap').isVisible(),id==='ie_range');assert.equal(await p.locator('#headWrap').isVisible(),id==='head_month');await shot('accounts-report-'+id)}
 // Every report says in one line what it shows, and every register too.
 assert.equal(targets('report').length+1,await p.locator('#reportSelect option').count());assert.equal(targets('reg').length,await p.locator('#regSelect option').count());
 for(const to of targets('report')){await openForm(to);const id=to;assert.ok((await p.locator('#reportHelp').textContent()).length>10,id)}
 for(const id of targets('reg')){await openForm(id);assert.ok((await p.locator('#regHelp').textContent()).length>10,id)}
 for(const id of ['vehicle','guarantee']){const [w]=await Promise.all([p.waitForEvent('popup'),openForm('blank:'+id)]);await w.locator('table tbody tr').nth(17).waitFor();await w.close()}
 await shot('accounts-registers');await openForm('tab:stock');await shot('accounts-stock');
 // The dashboard menu link opens the salary payment tab, and nothing can be posted twice.
 await openAccounts('payroll');await p.locator('#payRows .ok').waitFor();assert.equal(await p.locator('#payRows [data-post]').count(),0);
 for(const [width,height] of [[390,800],[1280,900]]){await p.setViewportSize({width,height});
  for(const t of ['home','entry','vouchers','reports','settings']){await p.locator('#tabs [data-tab='+t+']').click();if(t==='settings')await p.locator('#set-bank>summary').click();await shot('accounts-'+t+'-'+width);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,t+' overflow '+width)}
  await openForm('report:cashbook');await shot('accounts-cashbook-'+width);await p.locator('#homeGo [data-start=expense]').evaluate(b=>b.click());await shot('accounts-expense-'+width);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'overflow '+width)}
 // Five bank accounts: every one is compared with its own statement, kept, and printed on its own sheet.
 await p.locator('#tabs [data-tab=settings]').click();if(!await p.locator('#addBank').isVisible())await p.locator('#set-bank>summary').click();
 for(let i=1;i<5;i++){await p.locator('#addBank').click();await p.locator('[data-bank="'+i+'.name"]').fill('परीक्षण बैंक '+(i+1));await p.locator('[data-bank="'+i+'.accountNo"]').fill('20'+i);const open=p.locator('[data-bankopen]').nth(i);await open.fill(String(i*1000));await open.blur()}
 await p.locator('#saveSettings').click();await said('Save भयो');
 await openForm('report:bankrec');assert.equal(await p.locator('#reportBank').inputValue(),'');assert.equal(await p.locator('[data-rec]').count(),5);
 const due=digits(await p.locator('#reportHost tbody tr').filter({hasText:'कायम हुने बैंकको मौज्दात'}).first().locator('td').last().textContent()).replace(/,/g,'');
 const fillRec=async(i,v)=>{await p.locator('[data-rec]').nth(i).fill(v);await p.locator('[data-rec]').nth(i).blur()};
 await fillRec(0,String(Number(due)-10));for(let i=1;i<5;i++)await fillRec(i,String(i*1000));
 assert.match(await p.locator('#recRows tr').first().textContent(),/10\.00/);assert.match(await p.locator('#recRows .sum-line').textContent(),/मिलेको छैन/);
 await fillRec(0,due);assert.match(await p.locator('#recRows .sum-line').textContent(),/सबै मिल्यो/);await p.locator('#recSave').click();await said('स्टेटमेन्ट रकम Save भयो');
 for(const width of [390,1280]){await p.setViewportSize({width,height:width===390?800:900});await shot('accounts-five-banks-'+width);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'five banks overflow '+width);assert.equal(await p.locator('#recBox .scroll').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'bank table '+width)}
 {const [w]=await Promise.all([p.waitForEvent('popup'),p.locator('#reportPrint').click()]);await w.locator('.page').nth(4).waitFor();assert.equal(await w.locator('.page').count(),5);await w.close()}
 // Read again from the server: the five amounts are still there, and a setting saved afterwards does not lose them.
 await p.locator('#tabs [data-tab=settings]').click();await p.locator('#saveSettings').click();await said('Save भयो');await p.locator('#reload').click();await p.waitForTimeout(800);
 await openForm('report:bankrec');await p.locator('#recRows .sum-line').filter({hasText:'सबै मिल्यो'}).waitFor();
 await openForm('report:cashbook');assert.equal(await p.locator('#reportBank option').count(),6);
 await openForm('reg:f39');await p.locator('[data-reg="0.bank"]').selectOption('परीक्षण बैंक 3');assert.equal(await p.locator('[data-reg="0.account"]').inputValue(),'202');
 {const [w]=await Promise.all([p.waitForEvent('popup'),p.locator('[data-regprint="0"]').click()]);await w.locator('h2').waitFor();assert.match(await w.locator('body').innerText(),/परीक्षण बैंक 3 मा रहेको बैंक खाता नं. 202 मा/);await w.close();await p.locator('#regSave').click();await said('Save भयो')}
 // The forms fill themselves: a change of budget, earlier years, staff, orders, cash, budget lines and the inspection.
 const fill=async(sel,v)=>{await p.locator(sel).fill(v);await p.locator(sel).blur()};
 await p.locator('#tabs [data-tab=settings]').click();if(!await p.locator('#budgetChange').isVisible())await p.locator('#set-budget>summary').click();await p.locator('#budgetChange>summary').click();
 await p.locator('#chHead').selectOption('e_misc');await p.locator('#chAmount').fill('2500');await p.locator('#chAdd').click();await said('बजेट मिलाइयो');await shot('accounts-budget-change');
 if(!await p.locator('#pastRows').isVisible())await p.locator('#set-past>summary').click();await fill('[data-past^="expense."][data-past$=".actual"] >> nth=0','777');await shot('accounts-past');
 await p.locator('#saveSettings').click();await said('Save भयो');
 await openForm('report:budget');assert.match(await p.locator('#reportHost tr').filter({hasText:'थप बजेट विनियोजन'}).textContent(),/2,500\.00/);
 await openForm('report:ie_year');assert.match(await p.locator('#reportHost').textContent(),/777\.00/);
 await openForm('reg:f22');await p.locator('#rl_staffName option').first().waitFor({state:'attached'});const who=await p.locator('#rl_staffName option').first().getAttribute('value');await p.locator('#regAdd').click();await fill('[data-reg="0.staffName"]',who);
 assert.ok(await p.locator('[data-reg="0.position"]').inputValue(),'post from the Salary Book');for(const [k,v] of [['destination','गजुरी'],['start','2083-06-01'],['end','2083-06-03']])await fill('[data-reg="0.'+k+'"]',v);await p.locator('#regSave').click();await said('Save भयो');
 await openForm('reg:f23');await p.locator('#regAdd').click();await fill('[data-reg="0.orderNo"]','1');assert.deepEqual([await p.locator('[data-reg="0.staffName"]').inputValue(),await p.locator('[data-reg="0.days"]').inputValue(),await p.locator('[data-reg="0.toPlace"]').inputValue()],[who,'3','गजुरी']);
 await p.locator('[data-regmore="0"]').click();assert.equal(await p.locator('[data-reg="1.staffName"]').inputValue(),who);await shot('accounts-travel');await p.locator('#regSave').click();await said('Save भयो');
 await openForm('reg:f38');await p.locator('#regBring').click();await said('विवरण आयो');assert.ok(await p.locator('#regHost tbody tr').count()>0);await p.locator('#regSave').click();await said('Save भयो');
 await openForm('reg:f8');await pupil?.(true);await p.locator('#regClass').selectOption('6');await p.locator('#regBring').click();if(pupil){await said('विवरण आयो');assert.equal(await p.locator('[data-reg="0.student"]').inputValue(),'परीक्षण विद्यार्थी');await p.locator('#regSave').click();await said('Save भयो');await pupil(false)}
 await openForm('tab:stock');await p.locator('#addItem').click();await fill('[data-item="0.name"]','परीक्षण डेस्क');await p.locator('[data-item="0.kind"]').selectOption('nonconsumable');await fill('[data-item="0.openingQty"]','10');await fill('[data-item="0.openingRate"]','500');await fill('[data-count]','9');
 await p.locator('#checkFold>summary').click();await fill('[data-check="0.repair"]','2');await shot('accounts-inspection');await p.locator('#saveItems').click();await said('Save भयो');
 await openForm('report:stock_inspection');assert.match(await p.locator('#reportHost tbody tr').first().innerText(),/9\s+0\s+1\s+500\.00\s+9\s+0\s+2\s+0\s+0\s+0\s+9/);
 await openForm('report:balance_sheet');assert.match(await p.locator('#reportHost tbody tr').filter({hasText:'फर्निचर'}).textContent(),/5,000\.00/);
 await p.setViewportSize({width:390,height:800});for(const to of ['reg:f23','report:deposit_statement','tab:stock']){await openForm(to);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,to+' phone')}await p.locator('#tabs [data-tab=settings]').click();await shot('accounts-budget-change-390');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'settings phone');assert.equal(await p.locator('#set-past .scroll').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true,'earlier years phone');await p.setViewportSize({width:1280,height:900});
 // All forty forms also print empty, for writing by hand, each on one sheet.
 let empties=0;for(const t of topicOf.filter(t=>t.parts.some(([,i])=>i.some(x=>x[0])))){await p.locator('#tabs [data-tab=reports]').click();await p.locator('#formIndex [data-topic='+t.id+']').click();await p.locator('#blankForms>summary').click();
  if(t.id==='ledger')await shot('accounts-blank-list');
  for(const b of await p.locator('[data-blankform]').all()){const to=await b.getAttribute('data-blankform'),[w]=await Promise.all([p.waitForEvent('popup'),b.click()]);await w.locator('h2,.school').first().waitFor();
   const wide=await w.evaluate(()=>[...document.styleSheets].some(x=>[...x.cssRules].some(r=>/landscape/.test(r.cssText)))),size=wide?{width:1047,height:718}:{width:718,height:1047};await w.setViewportSize(size);
   const got=await w.evaluate(()=>({right:Math.max(...[...document.querySelectorAll('table')].map(t=>Math.ceil(t.getBoundingClientRect().right)),0),low:Math.max(...[...document.querySelectorAll('.sign,.voucher')].map(t=>Math.ceil(t.getBoundingClientRect().bottom))),text:document.body.innerText}));
   if(process.env.V47_EVERY_FORM)await w.screenshot({path:'v47-online-result-artifacts/blank-'+to.replace(':','-')+'.png',fullPage:true});
   assert.doesNotMatch(got.text,/undefined|NaN|null|0\.00/,to);assert.ok(got.right<=size.width&&got.low<=size.height,to+' blank '+JSON.stringify([size,got.right,got.low]));await w.close();empties++}}
 assert.equal(empties,40);
 // The year-end packet and the social audit: every figure agrees, what a person writes is kept, all of it prints on the sheet.
 const pictures=process.env.V47_EVERY_FORM,narrow=async name=>{await p.setViewportSize({width:390,height:800});await shot(name+'-390');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,name+' phone');assert.deepEqual(await p.locator('#docHost .cards').evaluateAll(x=>x.filter(t=>t.getBoundingClientRect().right>innerWidth).length),0,name+' cards');await p.setViewportSize({width:1280,height:900});await shot(name)};
 const paper=async(name,click,pages)=>{const [w]=await Promise.all([p.waitForEvent('popup'),click()]);await w.locator('h2').first().waitFor();await w.setViewportSize({width:718,height:1047});const got=await w.evaluate(()=>({n:document.querySelectorAll('.page').length,text:document.body.innerText,over:[...document.querySelectorAll('.doc')].flatMap(x=>[...x.querySelectorAll('table')]).filter(t=>t.getBoundingClientRect().right>innerWidth).length}));if(pictures)await w.screenshot({path:'v47-online-result-artifacts/print-'+name+'.png',fullPage:true});assert.doesNotMatch(got.text,/undefined|NaN|\[object/,name);assert.equal(got.over,0,name+' print width');assert.ok(got.n>=pages,name+' '+got.n);await w.close();return got.text};
 const docKeep=async()=>{await p.locator('#docSave').click();await p.waitForFunction(()=>!document.getElementById('docState').textContent)};
 await pupil?.(true);await p.locator('#reload').click();await p.waitForTimeout(800);await openForm('tab:audit');const bankLeft=p.locator('#auditStatements input');for(const el of await bankLeft.all())if(!await el.inputValue()){await el.fill('0');await el.blur()}
 // A statement that differs is named with its amount; typed right, everything agrees.
 const off=digits(await p.locator('#auditChecks tr').filter({hasText:'फा. १६'}).innerText()),gaps=[...off.matchAll(/फरक रु\. ([\d,.]+\d)/g)].map(x=>x[1].replace(/,/g,''));assert.equal(gaps.length,await bankLeft.count());for(let i=0;i<gaps.length;i++){await bankLeft.nth(i).fill(gaps[i]);await bankLeft.nth(i).blur()}await p.locator('#auditSave').click();await said('Save भयो');
 await p.locator('#checkList').waitFor();await narrow('audit-checks');assert.doesNotMatch(await p.locator('#auditChecks .err').allTextContents().then(x=>x.filter(t=>/मिलेन/.test(t)).join()),/./,await p.locator('#auditChecks').innerText());
 await p.locator('#checkList>summary').click();assert.ok(await p.locator('#checkList tr').count()>=10);await shot('audit-checks-open');
 await openForm('doc:beruju');await p.locator('#docAdd').click();for(const [k,v] of [['ref','१२'],['detail','बिल नभएको भुक्तानी'],['amount','1000'],['settled','400'],['date','2083-08-01']]){await p.locator('[data-find="0.'+k+'"]').fill(v);await p.locator('[data-find="0.'+k+'"]').blur()}
 await docKeep();await narrow('audit-beruju');assert.match(await paper('audit-beruju',()=>p.locator('#docPrint').click(),1),/600\.00/);await paper('audit-beruju-blank',()=>p.locator('#docBlank').click(),1);
 await openForm('doc:policy');assert.match(await p.locator('#docHost').innerText(),/बेरुजु/);await p.locator('[data-doc="text.payable"]').fill('बिजुली महसुल बाँकी');await p.locator('[data-doc="text.payable"]').blur();assert.match(await p.locator('#docState').textContent(),/Save बाँकी/);await docKeep();await narrow('audit-policy');
 assert.match(await paper('audit-policy',()=>p.locator('#docPrint').click(),1),/बिजुली महसुल बाँकी/);await openForm('doc:letter');await narrow('audit-letter');await paper('audit-letter',()=>p.locator('#docPrint').click(),1);
 await openForm('doc:social1');await p.locator('#docHost:not([inert]) table').first().waitFor();if(pupil){assert.match(digits(await p.locator('#docHost').innerText()),/\n6\t0?\t1\t/);await pupil(false)}await narrow('social1');const typing=p.locator('#docHost [data-doc]').first(),key=await typing.getAttribute('data-doc');await typing.fill('परीक्षण विवरण');await typing.blur();await docKeep();assert.match(await paper('social1',()=>p.locator('#docPrint').click(),1),/परीक्षण विवरण/);assert.doesNotMatch(await paper('social1-blank',()=>p.locator('#docBlank').click(),1),/परीक्षण विवरण|0\.00/);
 await openForm('doc:social2');const mark=p.locator('#docHost .mark').first(),most=Number(await mark.getAttribute('data-max'));await mark.fill(String(most+1));await mark.blur();await said('अङ्क राख्नुहोस्');assert.equal(await mark.inputValue(),'');await mark.fill(String(most));await mark.blur();assert.match(digits(await p.locator('#docScore').innerText()),new RegExp('जम्मा '+most+' / 100'));await docKeep();await narrow('social2');await paper('social2',()=>p.locator('#docPrint').click(),1);
 {const waiting=p.waitForEvent('download');await p.locator('#docExcel').click();await (await waiting).path()}
 // Read again from the server; a setting saved afterwards loses nothing of it.
 await p.locator('#tabs [data-tab=settings]').click();await p.locator('#saveSettings').click();await said('Save भयो');await p.locator('#reload').click();await p.waitForTimeout(800);await openForm('doc:social1');assert.equal(await p.locator('[data-doc="'+key+'"]').first().inputValue(),'परीक्षण विवरण');await openForm('doc:beruju');assert.equal(await p.locator('[data-find="0.detail"]').inputValue(),'बिल नभएको भुक्तानी');
 await openForm('tab:audit');const packet=await paper('audit-packet',()=>p.locator('#auditPrint').click(),25);for(const words of ['प्राप्ति र भुक्तानी','सम्पत्ति रजिस्टर','बेरुजु','लेखा नीति'])assert.ok(packet.includes(words),words);await paper('social-both',()=>p.locator('#socialPrint').click(),2);
 {const waiting=p.waitForEvent('download');await p.locator('#auditExcel').click();await (await waiting).path()}
 console.log('PASS staff import, gaps, paid history, double-payment warning, one-tap salary vouchers, balanced and posted once');
}
