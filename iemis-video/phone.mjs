// node phone.mjs <out> : drives the real App on the virtual phone with real touches, and pictures its display
import {execFileSync as X} from 'node:child_process'; import {writeFileSync,mkdirSync,readdirSync,rmSync,renameSync} from 'node:fs';
const OUT=process.argv[2];mkdirSync(OUT,{recursive:true});const wait=ms=>new Promise(r=>setTimeout(r,ms));
const adb=(...a)=>X('adb',a,{maxBuffer:1<<28}),sh=c=>adb('shell',c).toString();
class Pg{static async to(u){const p=new Pg();p.w=new WebSocket(u);p.n=0;p.q=new Map();p.w.onmessage=m=>{const d=JSON.parse(m.data),f=p.q.get(d.id);if(f){p.q.delete(d.id);f(d)}};await new Promise((a,b)=>{p.w.onopen=a;p.w.onerror=()=>b(Error('ws'))});return p}
 send(method,params={}){return new Promise((a,b)=>{const id=++this.n,t=setTimeout(()=>b(Error('slow '+method)),20000);this.q.set(id,d=>{clearTimeout(t);d.error?b(Error(d.error.message)):a(d.result)});this.w.send(JSON.stringify({id,method,params}))})}
 async run(expression){const r=await this.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
 on(s,fn,arg){return this.run(`(()=>{const e=${s.startsWith('js:')?s.slice(3):`document.querySelector(${JSON.stringify(s)})`};if(!e)throw Error('no '+${JSON.stringify(s)});return (${fn})(e,${JSON.stringify(arg)??'undefined'})})()`)}}
let web=null; const steps=[];let cur,n=0,last;
async function page(host,ms=60000){const t0=Date.now();for(;;){try{const s=sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/)?.[0];if(s){adb('forward','tcp:9444','localabstract:'+s);const T=await (await fetch('http://127.0.0.1:9444/json')).json(),t=T.find(x=>x.type==='page'&&x.url.includes(host));if(t){web=await Pg.to(t.webSocketDebuggerUrl);return web}}}catch(e){}if(Date.now()-t0>ms)throw Error('no page '+host);await wait(1000)}}
function nodes(){for(let i=0;i<8;i++){try{sh('uiautomator dump /sdcard/u.xml');const x=sh('cat /sdcard/u.xml');const L=[...x.matchAll(/<node [^>]*>/g)].map(m=>{const g=k=>m[0].match(new RegExp(' '+k+'="([^"]*)"'))?.[1]??'',b=g('bounds').match(/\d+/g).map(Number);return {text:g('text').replace(/&amp;/g,'&').replace(/&#10;/g,'\n'),desc:g('content-desc'),cls:g('class'),on:g('enabled')==='true',b:[b[0],b[1],b[2]-b[0],b[3]-b[1]]}});if(L.length)return L}catch(e){}X('sleep',['1'])}throw Error('no screen tree')}
async function native(text,ms=20000,need=true){const t0=Date.now();for(;;){const L=nodes(),h=L.filter(x=>x.b[2]>4&&(text instanceof RegExp?text.test(x.text):x.text.toLowerCase()===text.toLowerCase()));const e=need?h.find(x=>x.on):h[0];if(e)return e;if(Date.now()-t0>ms)throw Error('no native '+text+' in '+L.map(x=>x.text).filter(Boolean).join(' | ').slice(0,900));await wait(500)}}
let top=null;async function origin(){const L=nodes().filter(x=>/WebView/.test(x.cls)&&x.b[3]>400);return top=(L[0]??{b:[0,0,1080,2400]}).b}
const ev=e=>cur.ev.push(e);
async function pic(){const d='/tmp/emushot';rmSync(d,{recursive:true,force:true});mkdirSync(d);adb('emu','screenrecord','screenshot',d);for(let i=0;i<40;i++){const f=readdirSync(d).find(x=>x.endsWith('.png'));if(f){await wait(120);last=String(++n).padStart(4,'0')+'.png';X('cp',[d+'/'+f,OUT+'/'+last]);return last}await wait(100)}throw Error('no picture')}
async function shot(){ev({t:'shot',f:await pic()})}
async function step(id,fn){cur={id,ev:[]};steps.push(cur);console.log('--',id);await shot();await fn();save()}
const save=()=>writeFileSync(OUT+'/t.json',JSON.stringify({w:1080,h:2400,steps}));
const move=b=>ev({t:'move',x:b[0]+b[2]/2,y:b[1]+b[3]/2,box:b}),tap=b=>sh(`input tap ${Math.round(b[0]+b[2]/2)} ${Math.round(b[1]+b[3]/2)}`);
async function box(s,center=true){for(let i=0;;i++){if(await web.run(`!!(${s.startsWith('js:')?s.slice(3):`document.querySelector(${JSON.stringify(s)})`})?.getBoundingClientRect().height`))break;if(i>80)throw Error('not seen '+s);await wait(250)}
 if(center){const m=await web.on(s,e=>{const r=e.getBoundingClientRect();if(r.top<60||r.bottom>innerHeight-40||r.left<0||r.right>innerWidth){e.scrollIntoView({block:'center',inline:'center'});return true}});if(m){await wait(500);await shot()}}
 const o=await origin(),r=await web.on(s,e=>{const r=e.getBoundingClientRect(),v=visualViewport,k=devicePixelRatio*v.scale;return [(r.left-v.offsetLeft)*k,(r.top-v.offsetTop)*k,r.width*k,r.height*k]});return [Math.max(0,o[0]+r[0]),o[1]+r[1],r[2],r[3]]}
async function wpoint(s){const b=await box(s);move(b);return b} async function wclick(s,ms=900){const b=await wpoint(s);ev({t:'click'});tap(b);await wait(ms);await shot()}
async function npoint(t){const e=await native(t);move(e.b);return e.b} async function nclick(t,ms=900){const b=await npoint(t);ev({t:'click'});tap(b);await wait(ms);await shot()}
async function type(s,text){const b=await wpoint(s);ev({t:'click'});tap(b);await wait(400);const fs=[],ch=[...text],k=Math.ceil(ch.length/4);for(let i=k;;i+=k){await web.on(s,(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},ch.slice(0,i).join(''));await wait(150);fs.push(await pic());if(i>=ch.length)break}ev({t:'frames',fs,fps:5})}
async function pick(s,label){await wclick(s,1300);await nclick(label,900)}
async function until(re,ms=60000){return native(re,ms,false)}
const link=h=>`js:[...document.querySelectorAll('a[href="./${h}.html"]')].find(a=>a.closest('details'))`;
try{
 sh('am start -W -n com.smss.examportal/.MainActivity');await page('smss.');for(let i=0;i<120&&!await web.run(`document.getElementById('dashboardLogin')&&!document.getElementById('dashboardLogin').disabled`).catch(()=>false);i++)await wait(500);await wait(2500);
 await step('login',async()=>{await type('#dashboardSchool','999999999');await type('#dashboardEmail','admin@demo.invalid');await type('#dashboardPassword','Demo@2083');await wclick('#dashboardLogin',500);for(let i=0;i<120&&!await web.run(`document.body.classList.contains('verified-school')`);i++)await wait(500);await wait(5000);await shot()});
 await step('menu',async()=>{await wclick('#iemisImporterMenu > summary',900);await wclick('#iemisImporterMenu a[href="./iemis-mobile.html"]',4500)});
 await step('open',async()=>{const B=`js:[...document.querySelectorAll('#mobileIemisRoot button')].find(b=>/Open IEMIS/.test(b.textContent))`,C='section[aria-label="Native Marks Review Pilot"] input[type=checkbox]';await wclick(C,700);await wclick(B,6000);await page('emis.');await wait(1500);await shot()});
 await step('home',async()=>{await npoint(/IEMIS Login/);await wclick('#go',2500)});
 await step('class',async()=>{await pick('#ddlClass','8');await pick('#ddlTerm','Second Term')});
 await step('load',async()=>{await wclick('#native-load',1800);for(const i of [0,1,2])await wclick('#s'+i,600)});
 await step('read',async()=>{await nclick('Read IEMIS',2500);await until(/IEMIS Read complete/,20000);await shot()});
 await step('fetch',async()=>{await nclick('Read SMSS',3000);await until(/तुलना/,60000);await wait(600);await shot();await npoint(/तुलना/);for(let i=0;i<2;i++){sh('input swipe 880 1500 480 1500 700');await wait(500);await shot()}});
 await step('tools',async()=>{sh('input swipe 200 1500 1000 1500 300');sh('input swipe 200 1500 1000 1500 300');await wait(500);await shot();await npoint(/^All Subjects$/);await npoint(/^Replace$/);await npoint(/^Excel$/)});
 await step('fill',async()=>{await nclick('Fill IEMIS',1500);await nclick('Fill',400);await until(/^Fill Successful$/,90000);await wait(500);await shot();await npoint(/fields|marks|verified/i).catch(()=>{});await nclick('OK',1200)});
 await step('filled',async()=>{await web.run(`document.querySelector('#native-grid').scrollIntoView({block:'start'})`);await wait(700);await shot();console.log('filled',await web.run(`[...document.querySelectorAll('#native-grid input[type=number]')].filter(e=>e.value!=='').length`),'saves',await web.run('window.saves'));const w=await web.run(`(()=>{let e=document.querySelector('#native-grid');while(e&&!(e.scrollWidth>e.clientWidth+4&&/auto|scroll/.test(getComputedStyle(e).overflowX)))e=e.parentElement;window.__w=e||document.scrollingElement;return __w.scrollWidth-__w.clientWidth})()`),fs=[];for(let i=1;i<=6;i++){await web.run(`__w.scrollTo({left:${Math.min(w,900)*i/6},behavior:'instant'})`);await wait(150);fs.push(await pic())}ev({t:'frames',fs,fps:6});await web.run(`__w.scrollTo({left:0,behavior:'instant'})`)});
 await step('save',async()=>{await wclick('#native-save',900);console.log('saves',await web.run('window.saves'))});
 await step('back',async()=>{await nclick('SMSS',2500)});
 console.log('DONE',n)
}catch(e){console.log('FAILED',e.stack);try{cur?.ev.push({t:'shot',f:await pic()});console.log(nodes().map(x=>x.text).filter(Boolean).join(' | ').slice(0,1500))}catch(x){console.log(x.message)}save();process.exitCode=1}
save();process.exit();
