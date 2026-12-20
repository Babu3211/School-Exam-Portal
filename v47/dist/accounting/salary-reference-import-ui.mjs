// Preview-only salary master workbook inspector. No network, local storage or writes.
import {REFERENCE_MASTER_HEADERS,REFERENCE_MASTER_KEYS,referenceMasterTemplate,readReferenceMasterPreview} from './salary-reference-layout.mjs';
export function mountReferenceMasterImport(root){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const title=el('h3','Excel File अपलोड (26 स्तम्भ)'),note=el('p','नमुना विवरण मात्र प्रयोग गर्नुहोस्। Import Preview ले दर्ता भएका शिक्षक कर्मचारी वा वास्तविक तलब बदल्दैन।');
 const actions=el('div'),download=el('button','नमूना Template'),cancel=el('button','रद्द'),label=el('label','Excel फाइल छनोट गर्नुहोस्'),input=el('input'),status=el('p'),wrap=el('div');
 actions.className='actions';download.type=cancel.type='button';input.type='file';input.accept='.xlsx';input.setAttribute('aria-label','Salary Main Data Excel');label.append(input);actions.append(download,cancel);wrap.className='salary-table-wrap';status.setAttribute('role','status');
 let revision=0,url=null;
 function clear(){revision++;input.value='';wrap.replaceChildren();status.textContent='';}
 function revoke(){if(url!==null){w.URL.revokeObjectURL(url);url=null;}}
 download.addEventListener('click',()=>{revoke();const sample=referenceMasterTemplate(),a=el('a');url=w.URL.createObjectURL(sample.blob);a.href=url;a.download=sample.filename;a.click();});
 async function preview(file){
  const current=++revision;wrap.replaceChildren();status.textContent='Excel जाँच हुँदैछ।';
  try{const result=await readReferenceMasterPreview(file);if(current!==revision)return;const table=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');table.className='salary-table';for(const h of ['Excel पङ्क्ति',...REFERENCE_MASTER_HEADERS])hr.append(el('th',h));head.append(hr);
   for(const row of result.rows){const tr=el('tr');for(const value of [row.rowNumber,...REFERENCE_MASTER_KEYS.map(k=>row[k])])tr.append(el('td',String(value??'')));body.append(tr);}
   table.append(head,body);wrap.append(table);status.textContent=result.rows.length+' जना भेटिए। नमुना Preview मात्र; कुनै विवरण सुरक्षित भएको छैन।';
  }catch{if(current===revision)status.textContent='Excel शीर्षक, फाइल वा विवरण मिलेन। २६ स्तम्भको नमुना प्रयोग गर्नुहोस्; परिचय नम्बर Text राख्नुहोस्।';}
 }
 input.addEventListener('change',()=>{const file=input.files?.[0];if(file)void preview(file);else clear();});
 cancel.addEventListener('click',clear);root.replaceChildren(title,note,actions,label,status,wrap);
 return {preview,clear,destroy(){clear();revoke();root.replaceChildren();}};
}
