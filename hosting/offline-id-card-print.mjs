// Original V47 card artwork and QR; only explicit local preview/printing.
import {designsFor,idCardHtml,idCardCss,idCardPages,PAGE_CSS,pageRule,fitCards,nepaliDate} from '../v47/id-card-designs.mjs';
import {admitCardHtml,simpleAdmitHtml,admitCss,admitPages,fitAdmits} from '../v47/admit-card.mjs';
import {safePicture} from '../v47/card-parts.mjs';
import {checkedCardData} from './offline-id-card-contract.mjs';
const views=new WeakMap(),pending=new WeakMap();
const csp='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">';
function localPictures(allowed,photos,sign){
 if(!(photos instanceof Map)||typeof sign!=='string'||sign.length>400000||sign&&!safePicture(sign))throw Error('Invalid offline card preview');
 let size=0;for(const [id,photo] of photos){if(!allowed.has(id)||typeof photo!=='string'||photo.length>400000||!safePicture(photo)||(size+=photo.length)>8000000)throw Error('Invalid local photo');}
}
function renderAdmit(snapshot,{ids,language='en',form='simple',number,photos,sign,token}){
 const data=checkedCardData(snapshot.data,snapshot.selection),allowed=new Set(data.people.map(p=>p.id));ids??=data.people.map(p=>p.id);number??=data.number;
 if(typeof token!=='string'||!/^[-a-f0-9]{36}$/.test(token)||!['en','ne'].includes(language)||!['simple','routine'].includes(form)||!['roll','symbol'].includes(number)||!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id)))throw Error('Invalid offline admit preview');
 localPictures(allowed,photos,sign);
 if(form==='routine'&&!data.routine)throw Error('Complete saved exam routine required; prepare it online');
 const simple=form==='simple',chosen=new Set(ids),words=data.routine?.words[language],render=simple?simpleAdmitHtml:admitCardHtml;
 const cards=data.people.filter(p=>chosen.has(p.id)).map(p=>render({person:{...p[language],photo:photos.get(p.id)||''},school:data.school[language],term:snapshot.selection.term,year:data.year,language,number,hasLogo:!!data.logo,hasSign:!!sign,time:words?.time,note:words?.note,rows:simple?undefined:data.routine.rows.find(r=>r.id===p.id).subjects}));
 return '<!doctype html><html><head><meta charset="utf-8">'+csp+'<meta name="smss-offline-card-view" content="'+token+'"><style>html,body{margin:0;padding:0;background:#fff}'+PAGE_CSS+admitCss({logo:data.logo,sign})+pageRule({landscape:simple})+'</style></head><body>'+admitPages(cards,simple)+'</body></html>';
}
export function renderOfflineCards(snapshot,{ids,language,design,paper='a4',photos=new Map(),sign='',valid,token=crypto.randomUUID(),form,number}={}){
 if(snapshot.selection.kind==='admit')return renderAdmit(snapshot,{ids,language,form,number,photos,sign,token});
 const data=checkedCardData(snapshot.data,snapshot.selection),teacher=snapshot.selection.kind==='teacher';
 language??=data.language;design??=data.design;valid??=data.valid;ids??=data.people.map(p=>p.id);
 if(typeof token!=='string'||!/^[-a-f0-9]{36}$/.test(token))throw Error('Invalid preview token');
 const d=designsFor(teacher).find(d=>d.id===design),allowed=new Set(data.people.map(p=>p.id));
 if(!d||!['ne','en'].includes(language)||!['a4','pvc'].includes(paper)||typeof valid!=='string'||valid.length>40||!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id))||!(photos instanceof Map)||typeof sign!=='string'||sign.length>400000||sign&&!safePicture(sign))throw Error('Invalid offline card preview');
 let size=0;for(const [id,photo] of photos){if(!allowed.has(id)||typeof photo!=='string'||photo.length>400000||!safePicture(photo)||(size+=photo.length)>8000000)throw Error('Invalid local photo');}
 const picked=new Set(ids),cards=data.people.filter(p=>picked.has(p.id)).map(p=>idCardHtml({design,person:{...p[language],photo:photos.get(p.id)||''},school:data.school[language],valid:nepaliDate(valid,language),language,teacher,hasLogo:!!data.logo,hasSign:!!sign,schoolId:snapshot.scope.schoolId,academicYear:data.year}));
 // No separate banner on the printed card: the saved design is retained.
 // The caller must show snapshot date in its own toolbar before offering print.
 return '<!doctype html><html><head><meta charset="utf-8">'+csp+'<meta name="smss-offline-card-view" content="'+token+'"><style>html,body{margin:0;background:#fff}'+PAGE_CSS+idCardCss({logo:data.logo,sign})+pageRule({upright:!!d.upright,paper})+'</style></head><body>'+idCardPages(cards,{upright:!!d.upright,paper})+'</body></html>';
}
export function clearOfflineCards(frame){
 pending.delete(frame);const v=views.get(frame);if(v){clearTimeout(v.timer);views.delete(frame);}
 if(frame){frame.removeAttribute('srcdoc');frame.hidden=true;}
}
const docFor=(frame,token)=>frame.contentDocument?.querySelector('meta[name="smss-offline-card-view"]')?.content===token?frame.contentDocument:null;
async function waitForFrame(frame,token){
 const stop=Date.now()+5000;
 while(Date.now()<stop){const doc=docFor(frame,token);if(doc?.readyState==='complete')return doc;await new Promise(r=>setTimeout(r,20));}
 throw Error('Offline card preview failed to load');
}
export async function showOfflineCards({device,selection,frame,...options}){
 if(!frame||frame.tagName!=='IFRAME')throw Error('Sandboxed print frame required');
 clearOfflineCards(frame);const token=crypto.randomUUID();pending.set(frame,token);
 try{
  const snapshot=await device.cachedCards(selection);
  const html=renderOfflineCards(snapshot,{...options,token});
  if(pending.get(frame)!==token)throw Error('Offline preview changed');
  frame.setAttribute('sandbox','allow-same-origin allow-modals');frame.srcdoc=html;frame.hidden=false;
  const doc=await waitForFrame(frame,token);
  if(pending.get(frame)!==token)throw Error('Offline preview changed');
  if(selection.kind==='admit')fitAdmits(doc.body);else fitCards(doc.body);
  // Validate the device again after preview creation.
  const current=await device.cachedCards(selection);
  if(pending.get(frame)!==token||current.snapshotId!==snapshot.snapshotId)throw Error('Offline preview changed');
  const view={device,selection:{...selection},snapshotId:snapshot.snapshotId,token,html,timer:null};
  view.timer=setTimeout(()=>{if(views.get(frame)===view)clearOfflineCards(frame);},Math.max(0,snapshot.expiresAt-Date.now()));
  views.set(frame,view);return {issuedAt:snapshot.issuedAt,expiresAt:snapshot.expiresAt};
 }catch(e){if(pending.get(frame)===token)clearOfflineCards(frame);throw e;}
}
export async function printOfflineCards({device,frame}){
 const view=views.get(frame);if(!view||view.device!==device)throw Error('Open verified offline ID cards first');
 try{
  const current=await device.cachedCards(view.selection),doc=docFor(frame,view.token);
  if(views.get(frame)!==view||current.snapshotId!==view.snapshotId||frame.hidden||frame.srcdoc!==view.html||doc?.readyState!=='complete'||!doc.querySelector(view.selection.kind==='admit'?'.xadmit,.admit':'.wallet')||!frame.contentWindow)throw Error('Offline ID preview changed; reopen first');
  frame.contentWindow.focus();frame.contentWindow.print();
 }catch(e){clearOfflineCards(frame);throw e;}
}
