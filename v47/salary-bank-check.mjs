// Salary Setup only. Read a local XLSX and compare already-loaded staff records.
// No save, database/API request, file upload, logging or browser storage.
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';

const text=v=>String(v??'').trim();
const digits=v=>text(v).replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966));
const nameKey=v=>text(v).normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g,'').replace(/\s+/gu,' ').toLowerCase();
const heading=v=>nameKey(v).replace(/[\s.।:()/_-]+/gu,'');
const nameHeaders=new Set(['शिक्षककर्मचारीकोनाम','शिक्षकतथाकर्मचारीकोनाम','शिक्षककर्मचारीनाम','कर्मचारीकोनाम','कर्मचारीनाम','नाम','name','staffname','teacherstaffname','teachername','employeename','teachernamestaffname','teacherstaff','teacher/staff']);
const accountHeaders=new Set(['खातान','खातानं','खातानम्बर','खातानंबर','बैंकखातान','बैंकखातानं','बैंकखातानम्बर','बैंकखातानंबर','bankaccount','bankaccountno','bankaccountnumber','account','accountno','accountnumber','salarysheetaccountno']);
const serialHeaders=new Set(['क्रस','क्रसं','क्रमसंख्या','क्रम','serial','serialno','sn','sno','no']);
const totalRows=new Set(['जम्मा','कुलजम्मा','कुल','total','grandtotal','subtotal']);

export function readBankSheetRows(rows){
 let head=-1,nameCol=-1,accountCol=-1,serialCol=-1;
 for(let i=0;i<rows.length;i++){
  const h=rows[i].map(heading);
  const n=h.findIndex(x=>nameHeaders.has(x)),a=h.findIndex(x=>accountHeaders.has(x));
  if(n!==-1&&a!==-1&&n!==a){head=i;nameCol=n;accountCol=a;serialCol=h.findIndex(x=>serialHeaders.has(x));break}
 }
 if(head===-1)throw Error('नाम र खाता नं. भएको शीर्षक भेटिएन।');
 const entries=[];
 for(let i=head+1;i<rows.length;i++){
  const row=rows[i],name=text(row[nameCol]),account=text(row[accountCol]);
  if(!name||totalRows.has(heading(name)))continue;
  if(serialCol!==-1&&!/^\d+$/.test(digits(row[serialCol])))continue;
  if(serialCol===-1&&!account)continue;
  entries.push({row:i+1,name,account});
 }
 if(!entries.length)throw Error('तुलना गर्न मिल्ने कर्मचारीको विवरण भेटिएन।');
 if(entries.length>200)throw Error('अधिकतम २०० कर्मचारीको Excel मात्र तुलना गर्न मिल्छ।');
 return {entries,accountColumn:accountCol+1};
}

function accountState(source,portal){
 const a=digits(source),b=digits(portal);
 if(!a)return 'SHEET ACCOUNT EMPTY';
 if(!b)return 'PORTAL ACCOUNT EMPTY';
 if(!/^\d{1,40}$/.test(a)||!/^\d{1,40}$/.test(b))return 'CHECK FORMAT';
 return a===b?'MATCHED':'NOT MATCHED';
}

// Overrides are selected by the administrator, never guessed. Duplicate links
// cannot produce a successful result, and account strings never enter the result.
export function compareBankRows(entries,staff,overrides=new Map()){
 const rows=entries.map(entry=>{
  const key=nameKey(entry.name);
  const candidates=staff.filter(person=>key&&[person.name,person.nameEn,person.regName].some(n=>nameKey(n)===key));
  const selected=overrides.get(entry.row);
  const auto=candidates.length===1?candidates[0]:null;
  const person=selected?staff.find(p=>p.id===selected):auto;
  const status=person?accountState(entry.account,person.account):candidates.length>1?'AMBIGUOUS NAME':'NAME NOT FOUND';
  return {row:entry.row,name:entry.name,portalId:person?.id??'',autoName:auto?.name||auto?.nameEn||'',status};
 });
 const used=new Map();
 for(const row of rows)if(row.portalId)used.set(row.portalId,(used.get(row.portalId)||0)+1);
 return rows.map(row=>used.get(row.portalId)>1?{...row,status:'DUPLICATE PERSON'}:row);
}

export function mountSalaryBankCheck({host,context,readFile=readV47StudentXlsx}){
 const doc=host.ownerDocument;
 const el=(tag,label,cls)=>{const node=doc.createElement(tag);if(label!==undefined)node.textContent=label;if(cls)node.className=cls;return node};
 const details=el('details');details.id='bankAccountCheck';details.style.margin='12px 0';
 const title=el('summary','Excel बाट बैंक खाता नं. जाँच (Bank Account Check)');details.append(title);
 const hint=el('p','तलबको Excel छान्नुहोस्। खाताको नतिजा यही उपकरणमा देखिन्छ; फाइल Upload वा Save हुँदैन।','hint');
 const input=el('input');input.type='file';input.accept='.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';input.id='bankCheckFile';input.setAttribute('aria-label','Salary Excel for bank account check');
 const clearButton=el('button','Clear','light');clearButton.type='button';clearButton.id='bankCheckClear';
 const message=el('p','','hint');message.id='bankCheckSummary';message.setAttribute('aria-live','polite');
 const warning=el('p','','hint');warning.id='bankCheckWarning';
 const scroll=el('div',undefined,'scroll');scroll.hidden=true;
 const table=el('table',undefined,'lines');const head=el('thead'),tr=el('tr');
 for(const h of ['क्र.सं.','Excel को नाम','पोर्टलको कर्मचारी','नतिजा'])tr.append(el('th',h));
 head.append(tr);const body=el('tbody');body.id='bankCheckRows';table.append(head,body);scroll.append(table);
 details.append(hint,input,clearButton,message,warning,scroll);
 host.insertBefore(details,host.querySelector('.scroll'));
 let entries=[],overrides=new Map(),token=0,loadedBook=null;
 function clear(){
  token++;entries=[];overrides=new Map();loadedBook=null;input.value='';
  body.replaceChildren();message.textContent='';warning.textContent='';scroll.hidden=true;
 }
 clearButton.onclick=clear;
 function draw(){
  const c=context();
  if(!c||c.book!==loadedBook||c.dirty||c.busy){clear();return}
  const results=compareBankRows(entries,c.book.staff,overrides);
  const match=results.filter(r=>r.status==='MATCHED').length,nonmatch=results.filter(r=>r.status==='NOT MATCHED').length;
  message.textContent='जम्मा '+results.length+' | मिलेको '+match+' | नमिलेको '+nonmatch+' | जाँच बाँकी '+(results.length-match-nonmatch);
  const output=results.map((result,i)=>{
   const row=el('tr');row.append(el('td',String(i+1)),el('td',result.name,'who'));
   const td=el('td'),select=el('select');select.setAttribute('aria-label',result.name+' को पोर्टल कर्मचारी');
   const automatic=el('option',result.autoName?'Auto: '+result.autoName:'नाम छान्नुहोस्');automatic.value='';select.append(automatic);
   for(const p of c.book.staff){
    const option=el('option',[p.name,p.nameEn].filter(Boolean).join(' / ')||'Unnamed staff');option.value=p.id;select.append(option)
   }
   select.value=overrides.get(result.row)||'';
   select.onchange=()=>{if(select.value)overrides.set(result.row,select.value);else overrides.delete(result.row);draw()};
   td.append(select);row.append(td);
   const cls=result.status==='MATCHED'?'saved':result.status==='NOT MATCHED'?'err':'dirty';
   const status=el('td',result.status,cls);status.dataset.bankCheckStatus=result.status;row.append(status);return row;
  });
  body.replaceChildren(...output);scroll.hidden=false;
 }
 input.onchange=async()=>{
  const file=input.files?.[0];clear();if(!file)return;
  const c=context();
  if(!c||c.busy||c.dirty){message.textContent='सुरक्षित तलब विवरण खुलेपछि मात्र Excel जाँच गर्नुहोस्। पहिले Refresh गर्नुहोस्।';return}
  const current=++token;
  message.textContent='Excel पढ्दै…';
  try{
   const opts={columns:60,maxDataRows:1500,formulaValues:true,everyday:true};
   const rows=await readFile(file,opts);
   const parsed=readBankSheetRows(rows);
   // A second pass detects a non-text account column. The parser reads XML
   // strings, never converts account identifiers to floating-point numbers.
   let nonText=false;
   try{await readFile(file,{...opts,textColumns:[parsed.accountColumn]})}catch{nonText=true}
   const now=context();
   if(current!==token||!now||now.book!==c.book||now.dirty||now.busy)return;
   entries=parsed.entries;loadedBook=c.book;
   warning.textContent=nonText?'Excel को खाता स्तम्भमा Text नभएका कोष छन्। फाइलमा सुरक्षित अङ्क मात्र तुलना भएका छन्; Excel ले १५ अङ्कपछि गोलाइ गरेको हुन सक्छ। मूल खातासँग पुनः पुष्टि गर्नुहोस्।':'Excel मा सुरक्षित अङ्कसँग तुलना। नाम नमिलेमा सूचीबाट व्यक्ति पुष्टि गर्नुहोस्।';
   draw();
  }catch{
   if(current===token)message.textContent='Excel पढ्न सकिएन वा नाम र खाता नं. को शीर्षक भेटिएन। मूल .xlsx फाइल पुनः छान्नुहोस्।';
  }
 };
 return {clear};
}

