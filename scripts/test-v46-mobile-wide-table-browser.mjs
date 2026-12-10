import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';
import {buildOwnOfficialScrollSource,buildOfficialMarksScrollSource} from '../mobile-iemis-connector/mobile-official-layout.mjs';
const browser=await chromium.launch({executablePath:execFileSync('which',['google-chrome'],{encoding:'utf8'}).trim(),args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:360,height:700},isMobile:true,hasTouch:true});
 const html='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}main{width:320px;overflow:hidden}#clip{width:320px;overflow:hidden}table{width:1200px}td,th{min-width:120px;white-space:nowrap}</style><main><div id="clip"><table><thead><tr><th>S.N.</th><th>Student Name</th><th>Regd. No.</th><th>English</th><th>Mathematics</th><th>Nepali</th></tr></thead><tbody><tr><td>1</td><td>Fictional</td><td>12345</td><td><input value="12"></td><td><input value="14"></td><td><input value="16"></td></tr></tbody></table></div></main>';
 await page.route('https://emis.cehrd.gov.np/**',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.goto('https://emis.cehrd.gov.np/result-processing/result-entry');
 const result=await page.evaluate(({own,scroll})=>{
  const table=document.querySelector('table'),input=table.querySelector('input'),parent=table.parentElement;
  const fit=eval(own),move=eval(scroll);const r=fit(document);
  const before=table.scrollLeft;const moved=move(document,1);
  const after=table.scrollLeft;const range=table.scrollWidth-table.clientWidth;
  return {same:r?.table===table&&table.parentElement===parent&&table.querySelector('input')===input,range,moved,before,after,values:[...table.querySelectorAll('input')].map(i=>i.value)};
 },{own:buildOwnOfficialScrollSource(),scroll:buildOfficialMarksScrollSource()});
 assert.ok(result.same);assert.ok(result.range>200,JSON.stringify(result));assert.ok(result.moved&&result.after>result.before,JSON.stringify(result));assert.deepEqual(result.values,['12','14','16']);
 console.log('PASS actual Chromium mobile viewport: original official table scroll range '+result.range+'px; moved '+result.after+'px; original inputs unchanged (fictional)');
}finally{await browser.close();}
