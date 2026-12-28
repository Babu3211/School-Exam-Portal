// Darta / Chalani from the portal menu, in real Chromium, on the payroll fixture school.
import assert from 'node:assert/strict';
export async function runPortalLetters({page:q,menu,shot,stored,dropAnswer}){
 const size=q.viewportSize(),page=q.locator('#nativePage'),f=id=>page.locator('#f-'+id),said=text=>page.locator('#message').filter({hasText:text}).waitFor();
 const save=async text=>{await page.locator('#save').click();await said(text)};
 await menu('./letters.html#in');await page.locator('#lettersWork').waitFor();
 assert.equal(await q.locator('#moduleWorkspaceTitle').textContent(),'Darta (Incoming)');
 for(const id of ['logout','login','password'])assert.equal(await page.locator('#'+id).isVisible(),false,id);
 // Labels in English, guidance in Nepali.
 assert.deepEqual((await page.locator('label,button,th,h2,h3,summary').allTextContents()).filter(t=>/[\u0900-\u097f]/.test(t)),[]);
 await save('कसले');await f('party').fill('नमुना नगरपालिका, शिक्षा शाखा');await save('विषय');await f('subject').fill('शिक्षक तालिम सम्बन्धमा');await save('First No');
 await f('first').fill('146');await f('letterNo').fill('२०८३/८४');await save('दर्ता नं. १४६');
 assert.equal(await page.locator('#formNo').textContent(),'No. 147');assert.equal(await f('first').isVisible(),false);
 // The answer is lost after the letter was written: it still gets one number only.
 await f('party').fill('विद्यालय व्यवस्थापन समिति');await f('subject').fill('बैठकको निर्णय');
 const restore=await dropAnswer();await page.locator('#save').click();await said('दर्ता नं. १४७');await restore();assert.equal((await stored()).filter(l=>l.kind==='in').length,2);
 // What is typed in one book waits while the other is used.
 await f('party').fill('अधुरो');await page.locator('#tab-out').click();assert.equal(await q.locator('#moduleWorkspaceTitle').textContent(),'Chalani (Outgoing)');
 assert.equal(await f('party').inputValue(),'');assert.match(await f('letterNo').inputValue(),/^20\d\d\/\d\d$/);
 await f('party').fill('राष्ट्रिय वाणिज्य बैंक');await f('subject').fill('खाता सञ्चालन सम्बन्धमा');await f('first').fill('1');if(!await f('peon').isVisible())await page.locator('#more summary').click();await f('peon').fill('४');await f('file').fill('बैंक');await save('च.नं. १');
 await page.locator('#tab-in').click();assert.equal(await f('party').inputValue(),'अधुरो');await f('party').fill('');
 // Correct, then cancel with a reason; the number stays.
 await page.locator('#rows tr').filter({hasText:'बैठकको'}).getByRole('button').click();assert.equal(await page.locator('#formNo').textContent(),'147');
 await f('person').fill('सीता राई');await f('file').fill('समिति');await save('सुरक्षित भयो');
 await page.locator('#rows tr').filter({hasText:'बैठकको'}).getByRole('button').click();assert.match(await page.locator('#changes').textContent(),/Before: Received By: —, File: —|Before: File: —, Received By: —|Before: .*Received By: —/);
 await page.locator('#askCancel').click();await page.locator('#doCancel').click();await said('कारण');await page.locator('#cancelReason').fill('दोहोरो दर्ता');await page.locator('#doCancel').click();await said('रद्द भयो');
 assert.deepEqual((await stored()).filter(l=>l.kind==='in').map(l=>[l.no,l.status]).sort(),[[146,'active'],[147,'cancelled']]);
 await page.locator('#search').fill('तालिम');assert.equal(await page.locator('#rows tr').count(),1);await page.locator('#search').fill('');
 for(const width of [360,390,1280]){await q.setViewportSize({width,height:900});await q.waitForTimeout(250);
  const look=await page.locator('#rows').evaluate(b=>({page:document.documentElement.scrollWidth<=innerWidth,table:b.closest('table').getBoundingClientRect().right<=innerWidth,tall:Math.max(...[...b.rows].map(r=>r.getBoundingClientRect().height))}));
  assert.ok(look.page&&look.table&&look.tall<=56,width+' '+JSON.stringify(look));await shot(width)}
 await q.setViewportSize(size);
 for(const [tab,columns,text] of [['in',11,'दर्ता किताब'],['out',13,'चलानी किताब']]){
  await page.locator('#tab-'+tab).click();const [w]=await Promise.all([q.waitForEvent('popup'),page.locator('#print').click()]);await w.locator('h2').filter({hasText:text}).waitFor();
  assert.equal(await w.locator('tbody tr').first().locator('td').count(),columns);assert.ok(await w.evaluate(()=>[...document.querySelectorAll('th')].every(c=>c.scrollWidth<=c.clientWidth+1)),'Headings fit');
  assert.match((await w.pdf({preferCSSPageSize:true})).toString('latin1'),/MediaBox \[0 0 84[12][.\d]* 59[45]/);await w.setViewportSize({width:1123,height:500});await shot('print-'+tab,w);await w.close();
  const [d]=await Promise.all([q.waitForEvent('download'),page.locator('#excel').click()]);assert.match(d.suggestedFilename(),/^(darta|chalani)-20\d\d-\d\d\.xlsx$/);await shot('excel-'+tab,d);
 }
 console.log('PASS Darta / Chalani: own numbers, one letter one number, corrections kept, print and Excel, phone width');
}
