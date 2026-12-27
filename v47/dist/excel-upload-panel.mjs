// What an uploaded Excel file will do, shown before anything is saved. Presentation only.
import {ExcelFileError} from './record-excel-file.mjs';
import {neError} from './nepali-feedback.mjs';
export const uploadError=e=>e instanceof ExcelFileError||/[\u0900-\u097f]/.test(e?.message??'')?e.message:neError(e);
const GROUPS=[['errors','⚠ सच्याउनुपर्ने','bad'],['add','✓ नयाँ, थपिन्छ','new'],['skip','पहिले नै छ, छोडिन्छ','old']];
export const UPLOAD_STYLE=`
 .upload-counts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.upload-counts span{border:1px solid #dbe5ef;border-radius:8px;padding:6px 12px;font-weight:650;font-size:14px}
 .upload-table{margin-top:10px}.upload-new{color:#15803d}.upload-bad{color:#b42318}.upload-old{color:#526b83}
 .upload-table{max-height:60vh;overflow:auto;border:1px solid #dbe5ef;border-radius:8px}.upload-table table{width:100%;border-collapse:collapse}
 .upload-table :is(th,td){text-align:left;padding:8px 10px;border-bottom:1px solid #e4ebf4;font-size:13px;vertical-align:top;overflow-wrap:break-word;word-break:normal}.upload-table th{position:sticky;top:0;background:#e8f2fc;color:#194b78}`;
// rows: the tbody; counts: the element above the table; save: the button that adds the new rows.
export function uploadPanel({rows,counts,save,noun}){
 const doc=rows.ownerDocument,wrap=rows.closest('.upload-table');
 const clear=()=>{rows.replaceChildren();counts.replaceChildren();wrap.hidden=true;save.hidden=true;save.disabled=true};
 const cell=(tr,text,cls)=>{const td=doc.createElement('td');td.textContent=String(text??'');if(cls)td.className=cls;tr.append(td)};
 clear();
 return {clear,show(plan){
  clear();
  for(const [key,title,cls] of GROUPS){
   if(!plan[key].length)continue;
   const chip=doc.createElement('span');chip.className='upload-'+cls;chip.textContent=title+': '+plan[key].length+' जना';counts.append(chip);
   for(const item of plan[key]){const tr=doc.createElement('tr');cell(tr,item.row);cell(tr,item.label);cell(tr,item.detail);cell(tr,title.replace(/^[⚠✓] /,'')+(item.note?' — '+item.note:''),'upload-'+cls);rows.append(tr)}
  }
  wrap.hidden=!rows.children.length;
  save.hidden=save.disabled=!plan.add.length;save.textContent=plan.add.length+' '+noun+' थप्नुहोस्';
 }};
}
