// Salary, Accounts, Subject Settings, certificates and Darta / Chalani inside the portal: the same login as every other menu,
// so there is no second login, Sign out or school strip. The markup is the page's own file.
import {installSavePresentation} from './save-control-presentation.mjs';
import {desktopLayoutStyle} from './desktop-layout-style.mjs';
const pages={'salary.html':{url:'./salary.html',load:()=>import('./salary-console.mjs?v=payroll-9').then(m=>m.mountSalaryBook)},
 'accounts.html':{url:'./accounts.html',load:()=>import('./accounts-console.mjs?v=manual-4').then(m=>m.mountAccounts)},
 'certificate-make.html':{url:'./certificate-make.html',load:()=>import('./certificate-make.mjs').then(m=>m.mountCertificates)},
 'letters.html':{url:'./letters.html',load:()=>import('./letters-console.mjs').then(m=>m.mountLetters)},
 'subject-manager.html':{url:'./subject-manager.html',load:()=>import('./subject-manager-console.mjs').then(m=>m.mountSubjectManager)}};
const text=url=>fetch(url).then(r=>{if(!r.ok)throw Error('Page unavailable');return r.text()});
let sheet=null;const ready=new Map();
// Also called in the background after login, so that the first click finds everything here.
export function preparePage(name){
 if(!ready.has(name)){
  const page=pages[name],pending=Promise.all([text(page.url),sheet??=text('./mobile-module.css'),page.load()]).then(([html,css,mount])=>{
   const doc=new DOMParser().parseFromString(html,'text/html');
   return {style:[...doc.querySelectorAll('style')].map(s=>s.textContent).join('\n').replace(/(^|[\s}])body\s*\{/g,'$1:host{')+css,main:doc.querySelector('main'),mount};
  });
  ready.set(name,pending);pending.catch(()=>{ready.delete(name);sheet=null});
 }
 return ready.get(name);
}
const SHELL_STYLE=`:host{display:block;min-width:0;background:transparent!important}
@media screen{main{max-width:none!important;padding:4px 0 12px!important;margin:0!important}
main>h1,main>p:has(>a[href="./index.html"]),#loginArea,#signOutTop,.bar:has(>div>#schoolTitle)>div:first-child{display:none!important}
.bar:has(>div>#schoolTitle){justify-content:flex-start}
button:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}}`;
export function mountNativePage({host,connection,member,isCurrent,authorization=Promise.resolve(true),destination}){
 const file=destination.pathname.split('/').at(-1),element=document.createElement('div');element.id='nativePage';
 // The owner's rule: Salary Setup, Accounting and Darta / Chalani are worked in Nepali; every other page shows English labels.
 if(['salary.html','accounts.html','letters.html'].includes(file))element.toggleAttribute('data-keep-nepali',true);
 element.textContent=file==='letters.html'?'खुल्दैछ…':'Loading…';host.replaceChildren(element);
 // A page that is ready at once must not flash this word first.
 element.animate?.([{opacity:0},{opacity:0}],{duration:250});
 let disposed=false,view=null,hash=destination.hash;const active=()=>!disposed&&isCurrent();
 void Promise.all([preparePage(file),authorization]).then(([page,allowed])=>{
  if(allowed!==true||!active())return;
  const root=element.attachShadow({mode:'open'}),style=document.createElement('style');
  style.textContent=page.style+SHELL_STYLE+desktopLayoutStyle;
  const main=document.importNode(page.main,true);
  root.append(style,main);
  // The same blue "Save" every hosted page gets, for this page's own buttons.
  installSavePresentation({head:root,body:main,getElementById:id=>root.getElementById(id),createElement:tag=>document.createElement(tag)});
  view=page.mount({root,connection,requestedSchool:member.schoolId,search:destination.search,isCurrent:active,route:{get:()=>hash,set:value=>{hash=value}}});
 }).catch(()=>{if(active())element.textContent='कार्य क्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।'});
 const close=()=>{disposed=true;view?.dispose();element.remove()};
 close.mayLeave=()=>!isCurrent()||view?.mayLeave?.()!==false;
 // Another menu entry of the same page keeps the loaded book and anything typed.
 close.openHash=next=>{if(!view?.openHash)return false;hash=next;return view.openHash()};
 return close;
}
