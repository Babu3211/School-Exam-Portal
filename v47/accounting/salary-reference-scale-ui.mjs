// Reference-style, editable in-memory scale catalogue. Never activates pay.
import {REFERENCE_SALARY_ROWS,referenceSalaryComparison} from './salary-reference-school-catalog.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
export function mountReferenceScaleTable(root){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const clone=()=>REFERENCE_SALARY_ROWS.map(r=>({...r}));
 let saved=clone(),draft=clone(),nextId=0,downloadUrl=null;
 const heading=el('h3','तलब स्केल सेटिङ (दर्जाअनुसार)'),note=el('p','सन्दर्भ वेबसाइटका १५ स्केल। विद्यालयको स्वीकृत प्रमाणबिना वास्तविक तलबमा लागू हुँदैन।'),actions=el('div'),wrap=el('div'),table=el('table'),body=el('tbody'),status=el('p');
 actions.className='actions';wrap.className='salary-table-wrap';table.className='salary-table';status.setAttribute('role','status');
 const head=el('thead'),hr=el('tr');for(const name of ['दर्जा','तलब स्केल (रु.)','ग्रेड दर (रु.)','कार्य'])hr.append(el('th',name));head.append(hr);table.append(head,body);wrap.append(table);
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);actions.append(b);return b;};
 const comparisons=new Map(referenceSalaryComparison().map(r=>[r.id,r]));
 const revoke=()=>{if(downloadUrl!==null){w.URL.revokeObjectURL(downloadUrl);downloadUrl=null;}};
 const readMoney=value=>{if(!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(value))throw Error('रकम मिलेन।');const [r,p='']=value.split('.');return Number(r)*100+Number(p.padEnd(2,'0'));};
 const inputs=new Map();
 function read(){
  return draft.map(row=>{const fields=inputs.get(row.id),label=fields.name.value.trim();if(!label||label.length>80||/[\u0000-\u001f]/.test(label))throw Error('दर्जा मिलेन।');return {...row,label,basePaisa:readMoney(fields.base.value.trim()),gradePaisa:readMoney(fields.grade.value.trim())};});
 }
 function render(){
  body.replaceChildren();inputs.clear();
  for(const row of draft){
   const tr=el('tr');tr.dataset.referenceScaleId=row.id;const fields={};
   for(const [k,value,title] of [['name',row.label,'दर्जा'],['base',String(row.basePaisa/100),'तलब स्केल'],['grade',String(row.gradePaisa/100),'ग्रेड दर']]){
    const td=el('td'),input=el('input');input.value=value;input.setAttribute('aria-label',row.id+' '+title);input.inputMode=k==='name'?'text':'decimal';input.addEventListener('input',()=>{status.textContent='संशोधन सुरक्षित गर्न बाँकी।';revoke();});fields[k]=input;td.append(input);tr.append(td);
   }
   inputs.set(row.id,fields);
   const td=el('td'),remove=el('button','हटाउनुहोस्');remove.type='button';remove.addEventListener('click',()=>{try{draft=read().filter(x=>x.id!==row.id);render();status.textContent='नमुना पङ्क्ति हटाइयो; सुरक्षित गर्न बाँकी।';}catch(e){status.textContent=e.message;}});
   td.append(remove);const comparison=comparisons.get(row.id);if(comparison?.state==='difference-review-required')td.append(el('small',' सरकारी दरसँग फरक — रुजु आवश्यक'));
   tr.append(td);body.append(tr);
  }
 }
 button('नयाँ तह थप्नुहोस्',()=>{try{if(draft.length>=100)throw Error('अधिकतम १०० तह।');draft=read();draft.push({id:'custom-'+(++nextId),label:'नयाँ तह',basePaisa:0,gradePaisa:0,officialId:null});render();}catch(e){status.textContent=e.message;}});
 button('स्केल सुरक्षित (नमुना)',()=>{try{saved=read();draft=saved.map(r=>({...r}));revoke();status.textContent=saved.length+' दर्जाको नमुना सुरक्षित भयो। वास्तविक तलब परिवर्तन भएको छैन।';}catch(e){status.textContent=e.message;}});
 button('पुनः राख्नुहोस्',()=>{draft=clone();saved=clone();revoke();render();status.textContent='मूल सन्दर्भ स्केल पुनः राखियो।';});
 button('Excel Export (नमुना)',()=>{try{const rows=read();revoke();const blob=excelWorkbook(['दर्जा','तलब स्केल','ग्रेड दर'],rows.map(r=>[r.label,r.basePaisa/100,r.gradePaisa/100]),{sheetName:'Reference_Scales'});downloadUrl=w.URL.createObjectURL(blob);const a=el('a');a.href=downloadUrl;a.download='Reference_Salary_Scales.xlsx';a.click();}catch(e){status.textContent=e.message;}});
 root.replaceChildren(heading,note,actions,wrap,status);render();
 return {snapshot:()=>saved.map(r=>({...r})),destroy(){revoke();root.replaceChildren();}};
}
