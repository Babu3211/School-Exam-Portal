// Transfer and character certificates in real Chromium, on the payroll fixture school.
import assert from 'node:assert/strict';
export async function runCertificates({page:p,open,seed,snapshot,shot,school}){
 await seed();const before=await snapshot();
 await open();await p.locator('#certificateWork').waitFor();
 assert.equal(await p.locator('#designs button').count(),8);
 await p.locator('#classId').selectOption('10');await p.locator('#student option').nth(2).waitFor({state:'attached'});
 await p.locator('#student').selectOption({label:'2. Sita Kumari Rai'});
 assert.equal(await p.locator('#f-name').inputValue(),'सीता कुमारी राई');assert.equal(await p.locator('#nameNote').isVisible(),true);
 await p.locator('#f-number').fill('12');await p.locator('#f-reason').fill('बसाइँसराइ');await p.locator('#f-status').selectOption('passed');
 for(const id of ['classic','gold','modern','wave','simple','letter','dhaka','table']){
  await p.locator('#design-'+id).click();
  const seen=await p.locator('#preview .cert').evaluate(c=>{const i=c.querySelector('.inner');return {id:c.className,text:c.textContent,logos:c.querySelectorAll('img').length,over:i.scrollHeight-i.clientHeight}});
  assert.ok(seen.id.includes('cert-'+id)&&seen.over<=1,id+' '+seen.over);assert.equal(seen.logos,2);
  assert.equal(seen.text.split(school).length-1,2,'Name in heading and watermark');assert.ok(seen.text.includes('सीता कुमारी राई')&&seen.text.includes('बसाइँसराइ'));
 }
 await p.locator('#design-gold').click();
 const [w]=await Promise.all([p.waitForEvent('popup'),p.locator('#print').click()]);await w.locator('.cert-gold').waitFor();
 const pdf=(await w.pdf({preferCSSPageSize:true,printBackground:true})).toString('latin1');
 assert.equal((pdf.match(/\/Type \/Page\b/g)??[]).length,1,'One A4 page');assert.match(pdf,/MediaBox \[0 0 84[12][.\d]* 59[45]/);await w.close();
 // Typed details stay when only the language changes; the next student starts clean.
 await p.locator('#lang').selectOption('en');assert.equal(await p.locator('#f-name').inputValue(),'Sita Kumari Rai');assert.equal(await p.locator('#f-number').inputValue(),'12');
 await p.locator('#student').selectOption({index:1});assert.equal(await p.locator('#f-number').inputValue(),'');assert.equal(await p.locator('#f-status').inputValue(),'studied');
 for(const width of [390,1280]){await p.setViewportSize({width,height:900});await p.waitForTimeout(200);
  assert.ok(await p.evaluate(()=>{const edge=document.getElementById('designs').getBoundingClientRect().right+1;return document.documentElement.scrollWidth<=innerWidth&&[...document.querySelectorAll('#designs button')].every(b=>b.getBoundingClientRect().right<=edge)}),'No sideways scroll at '+width);await shot(width)}
 assert.deepEqual(await snapshot(),before,'Making a certificate writes nothing');
 console.log('PASS certificates: eight designs, one A4 page, phone width, nothing saved');
}
