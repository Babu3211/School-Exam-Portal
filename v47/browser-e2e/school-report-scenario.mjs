// The full report in real Chromium, on the daily work fixture: opened from the Reports menu, two planted
// mistakes are found, the finding opens the page where it is corrected, nothing is written.
import assert from 'node:assert/strict';
export async function runSchoolReport({page:p,db,base,open}){
 await db.doc(base+'/students/d01').update({rollNo:'2',admissionNo:'A-2',phone:''});await db.doc(base+'/students/d02').update({rollNo:'2',admissionNo:'A-2'});
 const all=async()=>Object.fromEntries(await Promise.all(['students','marks','attendance','subjects','mark_settings','members'].map(async n=>[n,(await db.collection(base+'/'+n).get()).docs.map(d=>[d.id,JSON.stringify(d.data())])])));
 const before=await all();
 await open(p,'./school-report.html');const v=p.locator('#nativeSchoolReport');await v.locator('#body').waitFor();
 const area=id=>v.locator('[data-area='+id+']'),students=area('students');
 assert.equal(await v.locator('.area[open]').count(),0,'The page opens as a short list');assert.match(await students.locator('.pill.bad').textContent(),/not right/);
 await students.locator('summary').first().click();
 const check=students.locator('details.bad',{hasText:'भर्ना नम्बर एकभन्दा बढी'});await check.locator('summary').click();
 assert.match(await check.locator('li').first().textContent(),/A-2: Synthetic Student 1 .*रोल 1\), Synthetic Student 2 .*रोल 2\)/,'old roll numbers in the records do not count');
 assert.match(await students.textContent(),/Class 7400040/);await students.locator('.rights summary').click();assert.ok(await students.locator('.rights li').count()>3);
 for(const s of await v.locator('.area:not([open])>summary').all().then(l=>l.reverse()))await s.click();
 const size=p.viewportSize();
 for(const width of [360,1280]){await p.setViewportSize({width,height:800});await p.waitForTimeout(150);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No sideways page scroll at '+width)}
 await p.setViewportSize(size);
 const [file]=await Promise.all([p.waitForEvent('download'),v.locator('#excel').click()]);assert.match(file.suggestedFilename(),/^School-Report-\d+-[\d-]+\.xlsx$/);
 const [w]=await Promise.all([p.waitForEvent('popup'),v.locator('#print').click()]);await w.locator('h1').waitFor();assert.match(await w.locator('body').textContent(),/सम्पूर्ण रिपोर्ट/);await w.close();
 assert.deepEqual(await all(),before,'The report writes nothing');
 await check.locator('button').click();await p.waitForFunction(()=>!document.getElementById('nativeSchoolReport')&&!document.getElementById('moduleWorkspace').hidden);
 console.log('PASS full report: planted mistakes found, phone width, Excel, print, link to the page, nothing written');
}
