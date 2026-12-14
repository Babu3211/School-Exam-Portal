// Local synthetic workflow only. No production report or payment permission.
import {directCommonLedgerWorkbook} from './finance-browser-common-ledger-reports.mjs';
const labels={summary:'आय व्यय',trial:'Trial Balance',budget:'बजेट खाता',funding:'स्रोतगत खर्च',bank:'बैंक निकास',vouchers:'गोश्वारा भौचर',outstanding:'बाँकी कोष',ledger:'खातागत हिसाब',monthly:'महिनागत तलब तथा कोष मिलान'};
export function mountCommonLedgerDemo({root,client,verifiedSession,loadSnapshot,loadSelection}){
 const d=root.ownerDocument,w=d.defaultView;
 if(w.location.protocol!=='http:'||w.location.hostname!=='127.0.0.1')throw Error('Local demo only');
 const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const form=el('form'),choice=el('select'),prepare=el('button','Excel तयार गर्नुहोस्'),link=el('a','Excel Download'),status=el('p');
 choice.name='report';for(const [k,name] of Object.entries(labels)){const o=el('option',name);o.value=k;choice.append(o);}
 prepare.type='submit';link.hidden=true;status.setAttribute('role','status');
 form.append(choice,prepare,link);form.hidden=true;
 root.replaceChildren(el('h2','संयुक्त लेखा — स्थानीय परीक्षण'),el('p','नमुना सामान्य लेखा र छनोट गरिएका स्वीकृत तलब मात्र। वास्तविक रिपोर्ट वा भुक्तानी होइन।'),form,status);
 let epoch=0,busy=false,url=null,owner=null;
 const clear=()=>{link.hidden=true;link.removeAttribute('href');link.removeAttribute('download');if(url){w.URL.revokeObjectURL(url);url=null;}};
 const session=async()=>{const u=await verifiedSession();if(!['accountant','approver'].includes(u?.role)||!/^\d{9}$/.test(u.schoolId??'')||typeof u.uid!=='string'||!u.uid)throw Error('session');return u;};
 const same=(a,b)=>a&&b&&a.uid===b.uid&&a.schoolId===b.schoolId&&a.role===b.role;
 choice.addEventListener('change',()=>{epoch++;clear();status.textContent='';});
 link.addEventListener('click',()=>{ // one-time native link; retire after the current event
  const old=url;w.setTimeout(()=>{if(url===old)clear();},1000);
 });
 form.addEventListener('submit',e=>{e.preventDefault();if(busy)return;busy=true;prepare.disabled=true;clear();const x=++epoch,kind=choice.value;
  void(async()=>{try{
   const u=await session();if(!same(u,owner))throw Error('scope');
   const snap=await loadSnapshot(u.schoolId),selected=await loadSelection(u.schoolId);
   if(snap?.syntheticOnly!==true||snap.year?.schoolId!==u.schoolId||snap.chart?.schoolId!==u.schoolId||!Array.isArray(selected)||selected.length<1||selected.length>20||selected.some(s=>s.schoolId!==u.schoolId))throw Error('scope');
   const entries=[];
   for(const s of selected){if(x!==epoch||!same(u,await session()))throw Error('scope');entries.push(await client.readApprovedLedgerEntry(s));}
   const out=directCommonLedgerWorkbook({year:snap.year,chart:snap.chart,entries},kind);
   if(x!==epoch||kind!==choice.value||!same(u,await session())||out.schoolId!==u.schoolId)throw Error('scope');
   url=w.URL.createObjectURL(out.blob);link.href=url;link.download=out.filename;link.hidden=false;status.textContent='परीक्षण Excel तयार भयो।';
  }catch{if(x===epoch){clear();status.textContent='अभिलेख वा अनुमति पुष्टि भएन।';}}
  finally{busy=false;prepare.disabled=false;}})();
 });
 return {async show(){epoch++;clear();form.hidden=true;owner=null;owner=await session();form.hidden=false;status.textContent='';},reset(){epoch++;owner=null;clear();form.hidden=true;status.textContent='';}};
}
