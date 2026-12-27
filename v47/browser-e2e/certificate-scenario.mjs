// Transfer and character certificates in real Chromium, on the payroll fixture school.
import assert from 'node:assert/strict';
export async function runCertificates({page:p,open,seed,snapshot,shot,school}){
 await seed();const before=await snapshot();
 await open();await p.locator('#certificateWork').waitFor();
 assert.equal(await p.locator('#designs button').count(),10);
 await p.locator('#classId').selectOption('10');await p.locator('#student option').nth(2).waitFor({state:'attached'});
 await p.locator('#student').selectOption({label:'2. Sita Kumari Rai'});
 assert.equal(await p.locator('#f-name').inputValue(),'Sita Kumari Rai');assert.match(await p.locator('#nameNote').textContent(),/ठेगाना अभिलेखमा नेपालीमा मात्र/);
 await p.locator('#f-number').fill('12');await p.locator('#f-year').fill('2082');await p.locator('#f-gpa').fill('3.45');
 assert.equal(await p.locator('#f-exam').inputValue(),'Annual Examination');assert.equal(await p.locator('#f-conduct').inputValue(),'satisfactory');
 for(const id of ['excel','original','classic','gold','modern','wave','simple','letter','dhaka','table']){
  await p.locator('#design-'+id).click();
  const seen=await p.locator('#preview').evaluate(host=>{const c=host.querySelector('.cert'),i=c.querySelector('.inner');return {id:c.className,text:c.textContent,logos:c.querySelectorAll('img').length,over:c.querySelector('.signs').getBoundingClientRect().bottom-i.getBoundingClientRect().bottom+parseFloat(getComputedStyle(i).paddingBottom)*i.getBoundingClientRect().height/i.offsetHeight}});
  assert.ok(seen.id.includes('cert-'+id)&&seen.over<=1,id+' '+seen.over);assert.equal(seen.logos,1);
  assert.equal(seen.text.split(school).length-1,961,'Name in heading and watermark');assert.ok(seen.text.includes('Sita Kumari Rai')&&seen.text.includes('3.45')&&seen.text.includes('moral character'));
 }
 // Every blank left for handwriting: the longest text still ends above the frame.
 await p.locator('#student').selectOption('');await p.locator('#design-excel').click();
 assert.ok(await p.locator('#preview .cert').evaluate(c=>{const i=c.querySelector('.inner'),s=c.querySelector('.signs');return s.offsetTop+s.offsetHeight<=i.clientHeight-parseFloat(getComputedStyle(i).paddingBottom)+1}));
 await p.locator('#student').selectOption({label:'2. Sita Kumari Rai'});await p.locator('#design-gold').click();
 const [w]=await Promise.all([p.waitForEvent('popup'),p.locator('#print').click()]);await w.locator('.cert-gold').waitFor();
 const pdf=(await w.pdf({preferCSSPageSize:true,printBackground:true})).toString('latin1');
 assert.equal((pdf.match(/\/Type \/Page\b/g)??[]).length,1,'One A4 page');assert.match(pdf,/MediaBox \[0 0 84[12][.\d]* 59[45]/);await w.close();
 // The next student starts clean.
 await p.locator('#student').selectOption({index:1});assert.equal(await p.locator('#f-number').inputValue(),'');assert.equal(await p.locator('#f-gpa').inputValue(),'');
 for(const width of [390,1280]){await p.setViewportSize({width,height:900});await p.waitForTimeout(200);
  assert.ok(await p.evaluate(()=>{const edge=document.getElementById('designs').getBoundingClientRect().right+1;return document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#designs button')].every(b=>b.getBoundingClientRect().right<=edge)}),'No sideways scroll at '+width);await shot(width)}
 assert.deepEqual(await snapshot(),before,'Making a certificate writes nothing');
 console.log('PASS certificates: ten designs, one A4 page, phone width, nothing saved');
}
// From the portal menu: the same login, no second one, and the page fits on a phone.
export async function runPortalCertificates({page:q,menu,shot}){
 const entries=q.locator('#manageExamMenu a[href*="certificate"],#manageExamMenu a[href="./school-archive.html"]');
 assert.deepEqual(await entries.evaluateAll(all=>all.filter(a=>!a.hidden).map(a=>a.textContent)),['Transfer & Character Certificate'],'One certificate menu for the Admin');
 await menu('./certificate-make.html');const page=q.locator('#nativePage');await page.locator('#certificateWork').waitFor();
 assert.equal(await q.locator('#moduleWorkspaceFrame').count(),0);
 for(const id of ['logout','login','password'])assert.equal(await page.locator('#'+id).isVisible(),false,id);
 await page.locator('#classId').selectOption('10');await page.locator('#student option').nth(2).waitFor({state:'attached'});await page.locator('#student').selectOption({index:2});
 const size=q.viewportSize();
 for(const width of [390,1280]){await q.setViewportSize({width,height:900});await q.waitForTimeout(250);
  const look=await page.locator('#preview .cert').evaluate(c=>{const i=c.querySelector('.inner');return {over:c.querySelector('.signs').getBoundingClientRect().bottom-i.getBoundingClientRect().bottom+parseFloat(getComputedStyle(i).paddingBottom)*i.getBoundingClientRect().height/i.offsetHeight,right:c.getBoundingClientRect().right,wide:document.documentElement.scrollWidth}});
  assert.ok(look.over<=1&&look.right<=width&&look.wide<=width,width+' '+JSON.stringify(look));await shot(width)}
 const [w]=await Promise.all([q.waitForEvent('popup'),page.locator('#print').click()]);await w.locator('.cert').filter({hasText:'Sita Kumari Rai'}).waitFor();await w.close();await q.setViewportSize(size);
 await page.locator('#issued').click();await q.locator('#nativeSchoolArchive #certificates').waitFor();assert.equal(await page.count(),0);
 console.log('PASS certificates open inside the portal with its one login');
}
