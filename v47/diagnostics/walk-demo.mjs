// Walks every menu of the public demo school (invented data) as each role and reports what a person would see:
// old-version words, developer words, script errors, wrong menu highlight, sideways overflow. Changes nothing.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
const {chromium}=createRequire(import.meta.url)('playwright');
const SITE=process.env.SITE??'https://smss.babukrishnakhanal.com.np',out='walk';mkdirSync(out,{recursive:true});
const OLD=/\bv ?46\b/i,DEV=/test environment|preview only|read-only (?:preview|reference)|disabled pending|not integrated|staged|emulator|firestore|firebase|legacy|migrat|canonical|schema|provisional|\bundefined\b|\bNaN\b|\[object|Loading…$|permission-denied|Missing or insufficient/i;
const report=[],browser=await chromium.launch();
const settle=async p=>{await p.waitForLoadState('networkidle',{timeout:12000}).catch(()=>{});await p.waitForTimeout(700)};
// Only what is really shown; closed boxes are opened first.
const shown=p=>p.evaluate(()=>{const root=document.querySelector('#moduleWorkspace:not([hidden])')??document.querySelector('main')??document.body,lines=[];
 const see=e=>e.checkVisibility?.({opacityProperty:true,visibilityProperty:true});
 const nodes=[],walk=r=>{const w=document.createTreeWalker(r,NodeFilter.SHOW_TEXT);for(let n;n=w.nextNode();)nodes.push(n);for(const e of r.querySelectorAll('*'))if(e.shadowRoot)walk(e.shadowRoot)};walk(root);for(const n of nodes){const e=n.parentElement;if(!e||/^(SCRIPT|STYLE)$/.test(e.tagName))continue;const t=n.data.replace(/\s+/g,' ').trim();if(t&&(e.tagName==='OPTION'||see(e)))lines.push(t)}
 return {lines,wide:document.documentElement.scrollWidth-innerWidth,url:location.pathname+location.hash,heading:root.querySelector('h1,h2')?.textContent?.trim()??'',active:[...document.querySelectorAll('#verifiedSidebar [aria-current],#verifiedSidebar .active')].map(x=>x.textContent.trim().slice(0,40))}});
const openAll=p=>p.evaluate(()=>{const walk=r=>{for(const d of r.querySelectorAll('details:not([open])'))d.open=true;for(const e of r.querySelectorAll('*'))if(e.shadowRoot)walk(e.shadowRoot)};walk(document.querySelector('main'))});
for(const [size,width,height,roles] of [['desktop',1280,900,['school_admin','teacher','viewer']],['phone',390,844,['school_admin','teacher']]]){
 const page=await (await browser.newContext({viewport:{width,height}})).newPage();let errors=[];
 page.on('pageerror',e=>errors.push('error: '+e.message.slice(0,160)));page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text().slice(0,160))});page.on('response',r=>{if(r.status()>=400)errors.push('http '+r.status()+' '+new URL(r.url()).pathname.slice(0,90))});
 page.on('dialog',d=>d.dismiss());
 await page.goto(SITE+'/demo/start');await page.waitForSelector('#verifiedSidebar a',{timeout:60000,state:'attached'});await settle(page);
 for(const role of roles){
  if(role!=='school_admin'){await page.getByLabel('Demo role').selectOption({label:role==='teacher'?'Teacher':'Viewer'});await page.waitForTimeout(4000);await page.waitForSelector('#verifiedSidebar a',{timeout:60000,state:'attached'});await settle(page)}
  const links=await page.evaluate(()=>{const seen=new Set();return [...document.querySelectorAll('#verifiedSidebar a[href]')].filter(a=>!a.hidden&&!a.closest('[hidden]')).map((a,i)=>({i,href:a.getAttribute('href'),text:a.textContent.trim().replace(/\s+/g,' ')})).filter(x=>!seen.has(x.href+x.text)&&seen.add(x.href+x.text))});
  console.log(size,role,links.length,'menu links');
  let n=0;
  for(const link of links){
   errors=[];const name=[size,role,String(++n).padStart(2,'0'),link.href.replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')].join('_'),row={size,role,menu:link.text,href:link.href};
   try{
    await page.evaluate(({href,text})=>{const a=[...document.querySelectorAll('#verifiedSidebar a[href]')].find(x=>x.getAttribute('href')===href&&x.textContent.trim().replace(/\s+/g,' ')===text);for(let d=a.closest('details');d;d=d.parentElement?.closest('details'))d.open=true;a.click()},link);
    await settle(page);await page.screenshot({path:`${out}/${name}.jpg`,type:'jpeg',quality:55,fullPage:true});
    let s=await shown(page);Object.assign(row,{heading:s.heading,active:s.active,at:s.url,wide:s.wide>4?s.wide:0});
    row.first=[...new Set(s.lines.filter(t=>OLD.test(t)||DEV.test(t)))].map(t=>t.slice(0,200));
    // press the first "View / Show / Load" button, then open every closed box
    const go=page.locator('#moduleWorkspace button:visible:enabled').filter({hasText:/^(?:View|Show|Load) (?!.*Print)/}).first();
    if(await go.count()){row.pressed=(await go.textContent()).trim();await go.click({timeout:4000}).catch(e=>errors.push('press: '+e.message.slice(0,80)));await settle(page)}
    await openAll(page);await page.waitForTimeout(400);s=await shown(page);
    row.after=[...new Set(s.lines.filter(t=>OLD.test(t)||DEV.test(t)))].map(t=>t.slice(0,200));if(s.wide>4)row.wideAfter=s.wide;
    await page.screenshot({path:`${out}/${name}_open.jpg`,type:'jpeg',quality:50,fullPage:true});
   }catch(e){row.failed=e.message.slice(0,200)}
   row.errors=[...new Set(errors)].slice(0,6);report.push(row);
   if(!/\/demo\/(index\.html)?$/.test(new URL(page.url()).pathname)){row.leftPortal=new URL(page.url()).pathname;await page.goto(SITE+'/demo/index.html');await page.waitForSelector('#verifiedSidebar a',{state:'attached'});await settle(page)}
  }
 }
}
// Pages opened by their own address, as old bookmarks do.
{const page=await (await browser.newContext({viewport:{width:1280,height:900}})).newPage();await page.goto(SITE+'/demo/start');await page.waitForSelector('#verifiedSidebar a',{timeout:60000,state:'attached'});await settle(page);
 for(const f of (process.env.PAGES??'').split(/\s+/).filter(Boolean)){await page.goto(SITE+'/demo/'+f).catch(()=>{});await settle(page);const s=await shown(page);report.push({size:'address',href:f,at:s.url,heading:s.heading,shell:await page.locator('#verifiedSidebar').isVisible().catch(()=>false),after:[...new Set(s.lines.filter(t=>OLD.test(t)||DEV.test(t)))].map(t=>t.slice(0,160))})}}
await browser.close();writeFileSync(out+'/report.json',JSON.stringify(report,null,1));
console.log(report.length,'views;',report.filter(r=>r.after?.length||r.errors?.length||r.failed).length,'with findings');
