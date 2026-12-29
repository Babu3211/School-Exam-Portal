// Darta / Chalani from the portal menu, in real Chromium, on the payroll fixture school.
import assert from 'node:assert/strict';
export async function runPortalLetters({page:q,menu,shot,stored,dropAnswer}){
 const size=q.viewportSize(),page=q.locator('#nativePage'),f=id=>page.locator('#f-'+id),said=text=>page.locator('#message').filter({hasText:text}).waitFor();
 const save=async text=>{await page.locator('#save').click();await said(text)};
 await menu('./letters.html#in');await page.locator('#lettersWork').waitFor();
 assert.equal(await q.locator('#moduleWorkspaceTitle').textContent(),'दर्ता (आएका पत्र)');
 for(const id of ['logout','login','password'])assert.equal(await page.locator('#'+id).isVisible(),false,id);
 // Everything in Nepali: words, digits and the values already filled in.
 const foreign=()=>page.locator('#lettersWork').evaluate(w=>[...w.querySelectorAll('label,button,th,td,h2,h3,p,summary,option,li,[title],[aria-label]')].flatMap(e=>[e.textContent,e.title,e.getAttribute('aria-label')??'']).concat([...w.querySelectorAll('input')].map(i=>i.value)).filter(t=>/[A-Za-z0-9]/.test(t)));
 assert.deepEqual(await foreign(),[]);assert.doesNotMatch((await q.locator('#lettersMenu').textContent()),/[A-Za-z0-9]/);
 // A phone's number keys have no "-" or ":".
 const day=await f('date').inputValue(),clock=await f('time').inputValue();assert.match(day,/^[०-९]{4}-[०-९]{2}-[०-९]{2}$/);assert.match(clock,/^[०-९]{2}:[०-९]{2}$/);
 const type=async(id,keys)=>{await f(id).fill('');await f(id).pressSequentially(keys)};
 await type('letterDate','20830401');assert.equal(await f('letterDate').inputValue(),'२०८३-०४-०१');await type('letterDate','2083/4/2');assert.equal(await f('letterDate').inputValue(),'२०८३-०४-२');
 for(let i=0;i<3;i++)await f('letterDate').press('Backspace');assert.equal(await f('letterDate').inputValue(),'२०८३-०');await f('letterDate').pressSequentially('413');assert.equal(await f('letterDate').inputValue(),'२०८३-०४-१३');
 if(!await f('time').isVisible())await page.locator('#more summary').click();await type('time','0005');assert.equal(await f('time').inputValue(),'००:०५');await f('time').fill(clock);
 await save('कसले');await f('party').fill('नमुना नगरपालिका, शिक्षा शाखा');await save('विषय');await f('subject').fill('शिक्षक तालिम सम्बन्धमा');await save('सुरुको नम्बर');
 await f('first').fill('146');await f('letterNo').fill('२०८३/८४');await save('दर्ता नं. १४६');
 assert.equal(await page.locator('#formNo').textContent(),'नं. १४७');assert.equal(await f('first').isVisible(),false);
 // The answer is lost after the letter was written: it still gets one number only.
 await f('party').fill('विद्यालय व्यवस्थापन समिति');await f('subject').fill('बैठकको निर्णय');
 const restore=await dropAnswer();await page.locator('#save').click();await said('दर्ता नं. १४७');await restore();assert.equal((await stored()).filter(l=>l.kind==='in').length,2);
 // What is typed in one book waits while the other is used.
 await f('party').fill('अधुरो');await page.locator('#tab-out').click();assert.equal(await q.locator('#moduleWorkspaceTitle').textContent(),'चलानी (पठाएका पत्र)');
 assert.equal(await f('party').inputValue(),'');assert.match(await f('letterNo').inputValue(),/^२०[०-९]{2}\/[०-९]{2}$/);
 await f('party').fill('राष्ट्रिय वाणिज्य बैंक');await f('subject').fill('खाता सञ्चालन सम्बन्धमा');await f('first').fill('1');if(!await f('peon').isVisible())await page.locator('#more summary').click();await f('peon').fill('४');await f('file').fill('बैंक');await save('च.नं. १');
 await page.locator('#tab-in').click();assert.equal(await f('party').inputValue(),'अधुरो');await f('party').fill('');
 // Correct, then cancel with a reason; the number stays.
 await page.locator('#rows tr').filter({hasText:'बैठकको'}).getByRole('button').click();assert.equal(await page.locator('#formNo').textContent(),'नं. १४७');
 await f('person').fill('सीता राई');await f('file').fill('समिति');await save('सुरक्षित भयो');
 await page.locator('#rows tr').filter({hasText:'बैठकको'}).getByRole('button').click();assert.match(await page.locator('#changes').textContent(),/पहिले: .*बुझ्नेको नाम: —/);
 await page.locator('#askCancel').click();await page.locator('#doCancel').click();await said('कारण');await page.locator('#cancelReason').fill('दोहोरो दर्ता');await page.locator('#doCancel').click();await said('रद्द भयो');
 assert.deepEqual((await stored()).filter(l=>l.kind==='in').map(l=>[l.no,l.status]).sort(),[[146,'active'],[147,'cancelled']]);
 assert.deepEqual(await foreign(),[]);await page.locator('#search').fill('तालिम');assert.equal(await page.locator('#rows tr').count(),1);await page.locator('#search').fill('');
 for(const width of [360,390,1280]){await q.setViewportSize({width,height:900});await q.waitForTimeout(250);
  const look=await page.locator('#rows').evaluate(b=>({page:document.documentElement.scrollWidth<=innerWidth,table:b.closest('table').getBoundingClientRect().right<=innerWidth,tall:Math.max(...[...b.rows].map(r=>r.getBoundingClientRect().height))}));
  assert.ok(look.page&&look.table&&look.tall<=60,width+' '+JSON.stringify(look));await shot(width)}
 await q.setViewportSize(size);
 for(const [tab,columns,text] of [['in',11,'दर्ता किताब'],['out',13,'चलानी किताब']]){
  await page.locator('#tab-'+tab).click();const [w]=await Promise.all([q.waitForEvent('popup'),page.locator('#print').click()]);await w.locator('h2').filter({hasText:text}).waitFor();
  assert.equal(await w.locator('tbody tr').first().locator('td').count(),columns);assert.ok(await w.evaluate(()=>[...document.querySelectorAll('th')].every(c=>c.scrollWidth<=c.clientWidth+1)),'Headings fit');
  assert.match((await w.pdf({preferCSSPageSize:true})).toString('latin1'),/MediaBox \[0 0 84[12][.\d]* 59[45]/);await w.setViewportSize({width:1123,height:500});await shot('print-'+tab,w);await w.close();
  const [d]=await Promise.all([q.waitForEvent('download'),page.locator('#excel').click()]);assert.match(d.suggestedFilename(),/^(darta|chalani)-20\d\d-\d\d\.xlsx$/);await shot('excel-'+tab,d);
 }
 console.log('PASS Darta / Chalani: own numbers, one letter one number, corrections kept, print and Excel, phone width');
}
