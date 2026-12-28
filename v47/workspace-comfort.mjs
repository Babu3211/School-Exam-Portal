// Three comforts around the menu: Back and Forward move between the opened pages, a refresh opens the same page
// again, and the menu can be searched. Every page is still opened by its own menu link, so the login, role and
// school checks of that link always run. The address in the browser does not change.
const KEYWORDS={
 'school-settings':'विद्यालय स्कुल नाम ठेगाना logo photo लोगो फोटो','staff':'शिक्षक कर्मचारी','id-cards':'परिचयपत्र आईडी कार्ड प्रवेशपत्र admit id card','students':'विद्यार्थी नाम थप्ने excel','attendance':'हाजिरी उपस्थिति',
 'subjects':'विषय','exams':'परीक्षा term','subject-manager':'पूर्णाङ्क विषय सेटिङ full marks credit hour','question-paper':'प्रश्नपत्र','marks-entry':'अङ्क हाल्ने राख्ने नम्बर','teacher-assigned-class':'अङ्क हाल्ने राख्ने नम्बर',
 'primary-assessment':'मूल्याङ्कन कक्षा १ ५ cdc portfolio','mark-entry-ledger':'अङ्क लेजर','mark-ledger':'अङ्क लेजर','grade-ledger':'ग्रेड लेजर gpa भित्ते नतिजा wall','grade-sheet':'ग्रेडसिट मार्कसिट लब्धाङ्कपत्र marksheet gpa print',
 'online-result-publish':'नतिजा अनलाइन रिजल्ट result code प्रकाशन','certificate-make':'प्रमाणपत्र स्थानान्तरण चारित्रिक tc','letters':'दर्ता चलानी पत्र चिठी कागजपत्र darta chalani letter',
 'iemis-mobile':'आईईएमआईएस मोबाइल','iemis-importer':'आईईएमआईएस कम्प्युटर','report-preview':'प्रतिवेदन रिपोर्ट','school-report':'प्रतिवेदन पूरा रिपोर्ट',
 'salary':'तलब स्केल कर भत्ता','accounts':'लेखा हिसाब भौचर आम्दानी खर्च बजेट बैंक','school-admin':'प्रयोगकर्ता खाता पासवर्ड user password role','school-archive':'प्रमाणपत्र फोटो gallery',
};
export const menuText=value=>String(value??'').normalize('NFC').toLowerCase().replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d)).replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim();
export const pageName=href=>String(href??'').split(/[?#]/)[0].split('/').pop().replace(/\.html$/,'');
// Every typed word must be found; a match in the menu's own name comes before a match in the helping words.
export function searchMenu(links,query){
 const words=menuText(query).split(' ').filter(Boolean);if(!words.length)return [];
 const seen=new Set(),found=[];
 for(const link of links){
  const label=menuText(link.label),all=label+' '+menuText(link.also)+' '+menuText(KEYWORDS[pageName(link.href)]);
  if(seen.has(link.href+'|'+label)||!words.every(w=>all.includes(w)))continue;seen.add(link.href+'|'+label);
  found.push({link,score:label.startsWith(words[0])?0:words.every(w=>label.includes(w))?1:2});
 }
 return found.sort((a,b)=>a.score-b.score).map(x=>x.link);
}

export function installWorkspaceComfort(doc=document,win=window){
 const $=id=>doc.getElementById(id),sidebar=$('verifiedSidebar'),nav=$('schoolModuleNavigation'),workspace=$('moduleWorkspace'),home=$('moduleWorkspaceHome');
 if(!sidebar||!nav||!workspace||!home)return;
 const allowed=()=>[...nav.querySelectorAll('a[data-school-module]')].filter(a=>a.getAttribute('aria-disabled')==='false'&&!a.closest('[hidden]'));
 const signedIn=()=>!sidebar.hidden,current=()=>signedIn()&&!workspace.hidden?nav.querySelector('a[data-school-module][aria-current="page"]')?.getAttribute('href')??null:null;
 const open=href=>{const link=allowed().find(a=>a.getAttribute('href')===href);link?.click();return !!link};
 // Opened pages in the browser's history
 let following=false,queued=false;
 const state=()=>win.history.state?.smssPage??null;
 const note=()=>{queued=false;if(!signedIn()||following)return;const page=current();if(page!==state())win.history.pushState({...win.history.state,onlineResult:undefined,smssPage:page},'')};
 const later=()=>{if(!queued){queued=true;win.queueMicrotask(note)}};
 new win.MutationObserver(later).observe(workspace,{attributes:true,attributeFilter:['hidden']});
 new win.MutationObserver(later).observe(nav,{attributes:true,subtree:true,attributeFilter:['aria-current']});
 win.addEventListener('popstate',()=>{
  if(!signedIn())return;const page=state();if(page===current())return;
  following=true;try{if(page)open(page);else home.click()}finally{win.setTimeout(()=>{following=false;note()},0)} // a page with unsaved work may refuse to close: the history then follows the screen
 });
 // Refresh: the same page again, once the saved login has been checked. A new login always starts at Home.
 let again=win.performance?.getEntriesByType?.('navigation')?.[0]?.type==='reload'?state():null;
 if(!again&&state()!==null)win.history.replaceState({...win.history.state,smssPage:null},'');
 $('dashboardLoginForm')?.addEventListener('submit',()=>{again=null},true);
 const resume=()=>{if(!again||!signedIn())return;const page=again;again=null;watch.disconnect();if(!current())win.setTimeout(()=>{if(signedIn()&&!current())open(page)},0)};
 const watch=new win.MutationObserver(resume);if(again){following=true;watch.observe(sidebar,{attributes:true,attributeFilter:['hidden']});win.setTimeout(()=>{following=false},0);resume()}
 // Search box above the menu
 const box=doc.createElement('div');box.className='menu-search';
 const input=doc.createElement('input');input.type='search';input.id='menuSearch';input.autocomplete='off';input.placeholder='Search menu / खोज्नुहोस्';input.setAttribute('aria-label','Search menu');input.setAttribute('aria-controls','menuSearchResults');
 const results=doc.createElement('div');results.id='menuSearchResults';results.className='menu-search-results';results.hidden=true;
 box.append(input,results);nav.before(box);
 const clear=()=>{input.value='';show()};
 const show=()=>{
  const list=allowed().map(a=>({el:a,href:a.getAttribute('href'),also:a.title,label:a.textContent.replace(/^[^\p{L}\p{N}]+/u,'').trim(),group:a.closest('details')?.querySelector('summary')?.textContent.replace(/^[^\p{L}\p{N}]+/u,'').replace(/[⌄⌃]/g,'').trim()??''}));
  const typed=!!menuText(input.value),found=searchMenu(list,input.value).slice(0,8);
  results.replaceChildren(...found.map(x=>{const b=doc.createElement('button');b.type='button';b.textContent=x.label;if(x.group){const s=doc.createElement('small');s.textContent=x.group;b.append(s)}b.onclick=()=>{clear();x.el.click()};return b}));
  if(typed&&!found.length){const p=doc.createElement('p');p.textContent='यो नामको मेनु भेटिएन।';results.append(p)}
  results.hidden=!typed;nav.classList.toggle('menu-searching',typed);
 };
 input.addEventListener('input',show);
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}else if(e.key==='Escape'&&input.value){e.stopPropagation();clear()}});
 new win.MutationObserver(()=>{if(sidebar.hidden)clear()}).observe(sidebar,{attributes:true,attributeFilter:['hidden']});
}
if(typeof document!=='undefined')installWorkspaceComfort();
