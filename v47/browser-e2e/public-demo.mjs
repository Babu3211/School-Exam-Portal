// No real school records, credentials, Firebase emulator, or deployment.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
const root=resolve('v47/dist');
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://127.0.0.1').pathname;
  if(!/^\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)?$/.test(path)||path.includes('..'))throw Error('Invalid path');
  const file=resolve(root,'.'+path);
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
 }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await chromium.launch({headless:true});
 for(const viewport of [{width:390,height:844},{width:360,height:800},{width:1366,height:768}]){
  const context=await browser.newContext({viewport,serviceWorkers:'block'});
  const outside=[],errors=[];
  await context.route('**/*',route=>{if(!route.request().url().startsWith(origin+'/')){outside.push(route.request().url());return route.abort()}return route.continue()});
  const page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const response=await page.goto(origin+'/public-demo.html');
  assert.equal(response.status(),200);
  const nav=page.locator('#demoNav'),panel=page.locator('#demoPanel');
  const go=name=>nav.getByRole('button',{name,exact:true}).click();
  const click=name=>panel.getByRole('button',{name,exact:true}).click();
  const has=async value=>assert.ok((await panel.innerText()).includes(value),value);
  await panel.getByRole('heading',{name:'Namaste! Welcome to Demo School'}).waitFor();
  await go('Marks Entry');await panel.locator('input').first().fill('76');await click('Save Demo Marks');assert.match(await page.locator('#status').innerText(),/पूर्णाङ्क/);
  await panel.locator('input').first().fill('70');await click('Save Demo Marks');await go('Mark Ledger');await has('92');
  await go('Attendance');await panel.locator('select').first().selectOption('Absent');await click('Save Demo Attendance');await go('Dashboard');await go('Attendance');assert.equal(await panel.locator('select').first().inputValue(),'Absent');
  await go('CDC Assessment');await panel.locator('select').nth(1).selectOption('4');await click('Save Demo Assessment');await has('87.5%');
  await go('Question Paper');await click('Generate Practice Paper');await has('Full marks 6');
  await go('IEMIS Importer');await click('Fetch Sample SMSS Marks');await click('Fetch Sample SMSS Marks');assert.equal(await panel.locator('table').count(),1);await has('46.00');
  await go('Online Result');await click('Publish Sample Result');await has('DEMO ONLY');
  await page.locator('#demoRole').selectOption('teacher');await go('Marks Entry');assert.equal(await panel.locator('select option').count(),1);
  await page.locator('#demoRole').selectOption('viewer');assert.equal(await nav.getByRole('button',{name:'Marks Entry',exact:true}).count(),0);await go('Online Result');assert.equal(await panel.getByRole('button',{name:'Publish Sample Result'}).count(),0);
  await page.locator('#demoRole').selectOption('admin');await go('Salary');await click('Calculate Demo Salary');await has('Net NPR 37100.00');
  await go('Accounting');await click('Preview Demo Voucher');await has('cash: Debit NPR 1500.00');
  await page.locator('#demoReset').click();await go('Online Result');await has('No sample results');
  await go('Mark Ledger');await has('86');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page overflows viewport');
  assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
  await context.close();
  console.log('PASS public demo in Chromium '+viewport.width+'x'+viewport.height+'; no external requests');
 }
}finally{await browser?.close();await new Promise(r=>server.close(r))}
