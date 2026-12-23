// Salary → payment history → school accounts, as one Admin does it. Synthetic data only.
import assert from 'node:assert/strict';
const digits=s=>String(s).replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
export const PAYROLL_STAFF=[
 {name:'राम थापा',nameNepali:'राम थापा',nameEnglish:'Ram Thapa',levelCategory:'मा.वि. तृतीय',appointmentType:'permanent',status:'कार्यरत'},
 {name:'सीता राई',nameNepali:'सीता राई',nameEnglish:'Sita Rai',levelCategory:'प्राथमिक तृतीय',appointmentType:'relief',status:'कार्यरत'},
 {name:'गीता मगर',nameNepali:'गीता मगर',nameEnglish:'Gita Magar',position:'Office',appointmentType:'officeHelper',status:'कार्यरत'}];
export async function runPayroll({page:p,openSalary,openAccounts,readVouchers,shot=async()=>{}}){
 const dialogs=[];let answer=()=>true;
 p.on('dialog',d=>{dialogs.push(d.message());return answer(d.message())?d.accept(d.type()==='prompt'?'परीक्षण':undefined):d.dismiss()});
 const said=text=>p.locator('#message').filter({hasText:text}).waitFor();
 await openSalary();await p.locator('#salaryWork').waitFor();
 await p.locator('#tabs [data-tab=staff]').click();
 await p.locator('#staffFromSchool').click();await said('3 जना कर्मचारी थपिए');
 assert.match(await p.locator('#message').textContent(),/1 जनाको/);
 assert.equal(await p.locator('#staffRows tr').count(),3);
 await p.locator('#staffFromSchool').click();await said('पहिल्यै तलब सूचीमा');
 await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();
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
 await p.locator('#tabs [data-tab=salary-sheet]').click();assert.match(await p.locator('#sheetHost').textContent(),/भदौ ६ गतेदेखि/);await shot('salary-promotion-sheet');
 await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();
 await p.locator('#tabs [data-tab=dashboard]').click();
 assert.match(await p.locator('#salaryTodo').textContent(),/बैंकको नाम.*राम थापा.*PAN/s);await shot('salary-todo');
 await p.locator('#tabs [data-tab=monthly]').click();
 await p.locator('#markPaid').click();await said('भुक्तानी मिति');
 await p.locator('#paidDate').fill('2083-06-30');await shot('salary-monthly');
 await p.locator('#markPaid').click();await said('भुक्तानी इतिहासमा राखियो');
 assert.equal(await p.locator('#paidRows tr').count(),1);await shot('salary-paid');
 // A second payment for the same period is stopped by the warning.
 await p.locator('#tabs [data-tab=monthly]').click();assert.match(await p.locator('#paidWarn').textContent(),/पहिले नै भुक्तानी/);
 answer=t=>!/दोहोरो/.test(t);await p.locator('#markPaid').click();answer=()=>true;
 assert.match(dialogs.at(-1),/दोहोरो भुक्तानी/);assert.equal(await p.locator('#paidRows tr').count(),1);
 await p.locator('#nextPeriod').click();await p.waitForFunction(()=>!document.getElementById('paidWarn').textContent);
 await p.locator('#saveBook').click();await p.locator('#saveState').filter({hasText:'सुरक्षित'}).waitFor();

 await openAccounts('home');await p.locator('#accountsWork').waitFor();
 assert.match(await p.locator('#homeSteps').textContent(),/लेखा सुरु गर्ने/);await shot('accounts-new');
 await p.locator('#homeGo [data-start=income]').click();await said('लेखा सुरु गर्ने');
 await p.locator('#homeSteps button').click();await said('Save भयो');
 // The next step opens only the bank part of the settings.
 await p.locator('#homeSteps button').click();assert.deepEqual(await p.locator('[data-panel=settings]>details[open]').evaluateAll(x=>x.map(d=>d.id)),['set-bank']);
 await p.locator('[data-bank="0.name"]').fill('परीक्षण बैंक');await p.locator('[data-bank="0.accountNo"]').fill('123');await p.locator('[data-bankopen=main]').fill('500000');await shot('accounts-settings');
 await p.locator('#set-budget>summary').click();await shot('accounts-budget');
 await p.locator('#saveSettings').click();await said('Save भयो');await p.locator('#tabs [data-tab=home]').click();await shot('accounts-home');
 // Four answers are enough to write an entry.
 await p.locator('#homeGo [data-start=expense]').click();
 assert.deepEqual(await p.locator('#entryForm [data-f]:visible').evaluateAll(x=>x.map(e=>e.dataset.f)),['date','amount','headId','party','source','mode']);
 assert.equal(await p.locator('#entryPreview').textContent(),'');
 await p.locator('#entryForm [name=date]').fill('2083-05-02');await p.locator('#entryForm [name=amount]').fill('1500');await p.locator('#entryForm [name=headId]').selectOption({index:2});await p.locator('#entryForm [name=party]').fill('परीक्षण पसल');
 await p.locator('#entryPreview').filter({hasText:'बाट रु. 1,500.00 घट्छ'}).waitFor();await shot('accounts-entry');
 await p.locator('#entrySave').click();await p.locator('#entryDone').filter({hasText:'लेखियो'}).waitFor();await shot('accounts-done');
 await p.locator('#entryDone [data-list]').click();assert.equal(await p.locator('#voucherRows tr').count(),1);await shot('accounts-list');
 await p.locator('#tabs [data-tab=reports]').click();await p.locator('#reportGo [data-report=budget]').click();await shot('accounts-reports');
 await p.locator('#moreToggle').click();
 await p.locator('#tabs [data-tab=payroll]').click();await p.locator('#payRows [data-post]').waitFor();await shot('accounts-payroll');
 await p.locator('#payRows [data-post]').click();await p.locator('#payRows .ok').waitFor();await said('भौचर बने');
 assert.equal(await p.locator('#payRows [data-post]').count(),0);await shot('accounts-posted');
 const vouchers=(await readVouchers()).filter(v=>/\[तलब:/.test(v.narration));assert.equal(vouchers.length,3);// salary, dearness, provident fund
 assert.equal(new Set(vouchers.map(v=>v.no)).size,3);assert(vouchers.every(v=>v.month===6&&v.type==='expense'));
 const row=(await p.locator('#payRows tr td:nth-child(3)').textContent()),net=Math.round(Number(digits(row).replace(/[^0-9.]/g,''))*100);
 const epf=vouchers.find(v=>/:epf\]/.test(v.narration)).amount;
 assert.equal(vouchers.reduce((a,v)=>a+v.amount-v.tds,0),net+epf);
 // The dashboard menu link opens the salary payment tab, and nothing can be posted twice.
 await openAccounts('payroll');await p.locator('#payRows .ok').waitFor();assert.equal(await p.locator('#payRows [data-post]').count(),0);
 for(const [width,height] of [[390,800],[1280,900]]){await p.setViewportSize({width,height});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'overflow '+width)}
 console.log('PASS staff import, gaps, paid history, double-payment warning, one-tap salary vouchers, balanced and posted once');
}
