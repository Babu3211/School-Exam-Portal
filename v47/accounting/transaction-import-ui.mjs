import {readV47StudentXlsx} from '../read-v47-student-xlsx.mjs';
import {previewTransactionImport,IMPORT_HEADERS} from './transaction-import-preview.mjs';
export function mountTransactionImport({scope,accounts,el,node,table,fmt,download,getState,calculate,commit,canApply,readFile=readV47StudentXlsx}){
 let token=0,reviewed=null,busy=false;
 const snapshot=()=>JSON.stringify([accounts,getState()]);
 function invalidate(message=''){token++;reviewed=null;busy=false;el('importApply').disabled=true;el('importCheck').disabled=false;el('importRows').replaceChildren();el('importMessage').textContent=message;}
 const clear=()=>{el('importFile').value='';invalidate();};
 const preview=cells=>{
  const state=getState(),result=previewTransactionImport({...scope,accounts,state,cells});
  const next={...state,transactions:[...state.transactions,...result.rows.map(r=>r.transaction)]};
  if(result.canImport)calculate(next);
  return {result,next};
 };
 const guarded=fn=>()=>{try{fn()}catch(e){el('importMessage').textContent=e.message;}};
 el('importFile').addEventListener('change',()=>invalidate('फाइल फेरिएको छ। विवरण जाँच्नुहोस्।'));
 el('importTemplate').addEventListener('click',guarded(()=>download([...IMPORT_HEADERS],[], 'Accounting Import','import-template')));
 el('importAccounts').addEventListener('click',guarded(()=>download(['खाता नाम','प्रकार','आर्थिक वर्ष'],accounts.filter(a=>a.active&&['income','expense','bank','cash'].includes(a.type)).map(a=>[a.name,({income:'आम्दानी',expense:'खर्च',bank:'बैंक',cash:'नगद'})[a.type],scope.fiscalYear]),'Account Names','import-accounts')));
 el('importCheck').addEventListener('click',async()=>{
  invalidate();const request=token,file=el('importFile').files?.[0],before=snapshot();
  if(!file||!/\.xlsx$/i.test(file.name)){el('importMessage').textContent='Accounting को .xlsx फाइल छान्नुहोस्।';return;}
  busy=true;el('importCheck').disabled=true;el('importMessage').textContent='Excel जाँच भइरहेको छ।';
  try{
   const cells=await readFile(file,{columns:IMPORT_HEADERS.length,maxDataRows:100});
   if(request!==token)return;
   if(before!==snapshot())throw Error('खाता वा कारोबार बदलिएको छ। फेरि जाँच्नुहोस्।');
   const {result}=preview(cells);
   el('importRows').replaceChildren(node('h3','मान्य विवरण'),table(['Excel पङ्क्ति','मिति','प्रकार','प्रमाण','विवरण','रकम रु.'],result.rows.map(r=>[r.rowNumber,r.transaction.date,r.transaction.kind==='income'?'आम्दानी':'खर्च',r.transaction.reference,r.transaction.description,fmt(r.amountPaisa)]),[5]));
   if(result.errors.length)el('importRows').append(node('h3','सच्याउनुपर्ने विवरण'),table(['Excel पङ्क्ति','त्रुटि'],result.errors.map(e=>[e.rowNumber,e.message])));
   el('importMessage').textContent=result.rows.length+' मान्य · '+result.errors.length+' त्रुटि। '+(result.canImport?'थप्नुअघि जाँच गर्नुहोस्।':'Excel सच्याएर पुनः जाँच्नुहोस्।');
   if(result.canImport){reviewed={cells,before,file};el('importApply').disabled=false;}
  }catch(e){if(request===token){el('importMessage').textContent='Excel जाँच रोकियो: '+e.message;el('importApply').disabled=true;}}
  finally{if(request===token){busy=false;el('importCheck').disabled=false;}}
 });
 el('importApply').addEventListener('click',guarded(()=>{
  if(busy||!reviewed||reviewed.before!==snapshot()||reviewed.file!==el('importFile').files?.[0]){invalidate('विवरण बदलिएको छ। फेरि Excel जाँच्नुहोस्।');return;}
  if(!canApply())throw Error('पहिले खुलिरहेको कारोबार सच्याउने काम पूरा वा रद्द गर्नुहोस्।');
  const {result,next}=preview(reviewed.cells);
  if(!result.canImport)throw Error('त्रुटि भएको Excel थप्न मिल्दैन।');
  if(!window.confirm(result.rows.length+' नमुना कारोबार मस्यौदामा थप्ने?'))return;
  commit(next);clear();el('importMessage').textContent=result.rows.length+' कारोबार मस्यौदामा थपिए। वास्तविक डाटा सुरक्षित भएको छैन।';
 }));
 return {invalidate,reset:clear};
}
