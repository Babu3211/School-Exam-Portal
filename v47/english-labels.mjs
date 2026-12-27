// Shows every fixed word of the screen in English. Only what is displayed changes: values, records, prints and
// messages stay as they are, and a text that is not in the list is never guessed.
import {LABELS,POSTS} from './english-labels-data.mjs';
import {englishSubjectName} from './subject-english-name.mjs';
const NEPALI=/[\u0900-\u097f]/,DIGITS='०१२३४५६७८९',ascii=v=>v.replace(/[०-९]/g,d=>DIGITS.indexOf(d));
const tidy=v=>ascii(String(v).normalize('NFC')).replace(/\s+/g,' ').trim(),NUMBER=/\d+/g;
const MAP=new Map(LABELS.trim().split('\n').map(line=>{const i=line.lastIndexOf('|');return [tidy(line.slice(0,i)).replace(/ ?\?$/,''),line.slice(i+1).replace(/\?$/,'')]}));
const POST_PARTS=POSTS.map(([a,b])=>[tidy(a),b]);
const MONTHS=['बैशाख','जेठ','असार','साउन','भदौ','असोज','कात्तिक','मंसिर','पुष','माघ','फागुन','चैत'];
const MONTH=new RegExp('^('+MONTHS.join('|')+') (महिना|सम्म|बन्द)$');
function known(text){
 if(MAP.has(text))return MAP.get(text);
 const numbers=text.match(NUMBER)??[],key=text.replace(NUMBER,'#');
 if(!MAP.has(key))return null;
 let i=0;return MAP.get(key).replace(/#/g,()=>numbers[i++]??'#');
}
function post(text){
 let left=text;for(const [ne,en] of POST_PARTS)left=left.replaceAll(ne,en);
 return NEPALI.test(left)||left===text?null:left;
}
function whole(text){
 if(!NEPALI.test(text))return text;
 const found=known(text);if(found!==null)return found;
 // Signs around the words, such as "+", "✓", "1." or "*", keep their place.
 const [,before,core,after]=/^((?:\d+\.\s+|[^\p{L}\p{N}(]+)*)(.*?)([^\p{L}\p{M}\p{N})%.।]*)$/su.exec(text);
 if(core!==text&&core){const inner=known(core);if(inner!==null)return before+inner+after}
 const span=/^(\S+) देखि (\S+) सम्म \((\d+) महिना\)$/.exec(text);if(span&&known(span[1])&&known(span[2]))return known(span[1])+' to '+known(span[2])+' ('+span[3]+' months)';
 const owner=/^(नाम नजोडिएको खाता|तपाईंको खाता) (\([^)]*\))$/.exec(text);if(owner)return known(owner[1])+' '+owner[2];
 const month=MONTH.exec(core);if(month)return before+known(month[1])+{महिना:'',सम्म:' (until)',बन्द:' closed'}[month[2]]+after;
 return null;
}
export function englishLabel(value){
 const raw=String(value??'');if(!NEPALI.test(raw))return null;
 const text=tidy(raw);if(!NEPALI.test(text))return text; // only Nepali digits
 if(/।/.test(text))return null; // a sentence is guidance and stays Nepali
 const direct=whole(text);if(direct!==null)return direct;
 // Both languages together: the English half is enough.
 const pair=/^([^()]*[\u0900-\u097f][^()]*) \(([A-Za-z][^()\u0900-\u097f]{2,})\)$/.exec(text);if(pair&&!/[A-Za-z]/.test(pair[1]))return /^\P{L}+/u.exec(pair[1])?.[0].concat(pair[2])??pair[2];
 const halves=text.split(' / ');if(halves.length===2&&NEPALI.test(halves[0])!==NEPALI.test(halves[1])&&!/[A-Za-z]/.test(halves.find(x=>NEPALI.test(x)))){const en=halves.find(x=>!NEPALI.test(x));if(/[A-Za-z]{3}/.test(en)&&!/^(PDF|Excel|CSV|Word|Print|TDS)$/i.test(en))return (en===halves[0]?'':/^(?:\d+\.\s+)?/.exec(halves[0])[0])+en}
 for(const mark of [' → ',' — ',' · ',' / ',': ',', ']){
  if(!text.includes(mark))continue;
  const parts=text.split(mark).map(part=>englishLabel(part)??(NEPALI.test(part)?null:part));
  if(parts.every(part=>part!==null))return parts.join(mark);
 }
 const kind=post(text);if(kind!==null)return kind;
 return /[A-Za-z]/.test(text)?null:englishSubjectName(text);
}
// Papers that are printed as they stand on the screen, the cards' own pictures, names and typed text.
const KEEP='[data-keep-nepali],#sheetHost,#letterHost,#epfHost,#insuranceHost,#citHost,#tdsHost,#pdfDialog canvas,#reportHost,#regHost,#entryPreview,.mini,#pages,.cert,.sheet,.paper,.wall,#cdcAssessmentDialog table,#cdcAssessmentDialog .cdc-form,#cdcReportHub table,#cdcModelResult .paper,#cdcModelPaper,#sourceList,#wordList,#loginSchoolIdentity,#dashboardSchoolNepali,#dashboardSchoolAddress,textarea,script,style,[contenteditable]';
// Salary Setup and Accounting stay in Nepali: their pages are left as they are, and their menus say the Nepali name.
const NEPALI_PAGES='[data-keep-nepali]',NEPALI_MENUS='#salaryMenu,#accountingMenu';
const MESSAGE='[role=status],[role=alert],[aria-live]:not(ul):not(table):not(tbody):not(section):not(div)';
function showText(node){
 if(!NEPALI.test(node.data))return;
 const parent=node.parentElement;if(!parent||parent.closest(KEEP)||parent.closest(MESSAGE))return;
 const english=englishLabel(node.data);if(english===null)return;
 // An option without a value is read by its words, so the words stay as its value.
 if(parent.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.setAttribute('value',parent.textContent.replace(/\s+/g,' ').trim());
 // The menu shows "English<small>Nepali</small>": the same words are not said twice.
 const twin=parent.parentElement;
 if(['SMALL','SPAN'].includes(parent.tagName)&&twin?.closest('.portal-submenu')&&/[A-Za-z]{3}/.test([...twin.childNodes].filter(n=>n!==parent).map(n=>n.textContent).join(''))){
  if(!parent.closest(NEPALI_MENUS)){node.data='';return}
  for(const other of twin.childNodes)if(other.nodeType===3&&other.data.trim()){if(!twin.title)twin.title=other.data.trim();other.data=''} // the menu search still finds the English name
  return;
 }
 if(parent.closest(NEPALI_MENUS))return;
 node.data=/^\s*/.exec(node.data)[0]+english+/\s*$/.exec(node.data)[0];
}
function showHint(el){const hint=el.getAttribute('placeholder'),english=hint&&!el.closest(KEEP)?englishLabel(hint):null;if(english!==null&&english!==hint)el.setAttribute('placeholder',english)}
function show(node){
 if(node.nodeType===3){showText(node);return}
 if(node.nodeType!==1&&node.nodeType!==11&&node.nodeType!==9)return;
 if(node.nodeType===1&&node.matches(KEEP))return;
 const walk=(node.ownerDocument??node).createTreeWalker(node,4),texts=[];while(walk.nextNode())if(NEPALI.test(walk.currentNode.data))texts.push(walk.currentNode);
 for(const text of texts)showText(text);
 if(node.nodeType===1&&node.hasAttribute('placeholder'))showHint(node);
 for(const el of node.querySelectorAll('[placeholder]'))showHint(el);
}
export function installEnglishLabels(root){
 show(root);
 const observer=new MutationObserver(records=>{for(const r of records){if(r.type==='characterData')showText(r.target);else if(r.type==='attributes')showHint(r.target);else for(const n of r.addedNodes)show(n)}});
 observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder']});
 return ()=>observer.disconnect();
}
if(typeof document!=='undefined'&&!globalThis.__v47EnglishLabels){
 globalThis.__v47EnglishLabels=true;
 // Every page of the portal lives in its own shadow root; each one is followed from the moment it is made.
 const attach=Element.prototype.attachShadow;
 Element.prototype.attachShadow=function(options){const root=attach.call(this,options);if(!this.matches(NEPALI_PAGES))installEnglishLabels(root);return root};
 installEnglishLabels(document.documentElement);
}
