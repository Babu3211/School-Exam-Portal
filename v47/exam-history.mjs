import {EXAM_TERMS} from './term-catalog.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {validateCustomExamTermDocument} from './custom-exam-term-schema.mjs';
const terms={first:'1st',second:'2nd',third:'3rd',annual:'final',weekly:'weekly',monthly:'monthly','1st':'1st','2nd':'2nd','3rd':'3rd',final:'final'};
const label=t=>({weekly:'Weekly',monthly:'Monthly','1st':'First Term','2nd':'Second Term','3rd':'Third Term',final:'Final Term'}[t]||'Other');
function verifiedCustomTermMap(schoolId,records){
 if(!Array.isArray(records)||records.length>100)throw Error('Verified custom exam terms required');
 const map=new Map();
 for(const record of records){
  if(!record||record.schoolId!==schoolId||record.kind!=='custom'||typeof record.id!=='string'||typeof record.label!=='string'||typeof record.active!=='boolean'||!Number.isSafeInteger(record.order))
   throw Error('Invalid or unverified custom exam term');
  if(map.has(record.id))throw Error('Duplicate verified custom exam term');
  map.set(record.id,Object.freeze({...record}));
 }
 return map;
}
export function partitionSchoolExams(schoolId,docs,verifiedCustomTerms=[]){
 validateSchoolId(schoolId);
 if(!Array.isArray(docs)||docs.length>5000)throw Error('Invalid exam inventory');
 const customTerms=verifiedCustomTermMap(schoolId,verifiedCustomTerms);
 const configured=[],history=[],ids=new Set();
 for(const doc of docs){
  const id=doc.id,d=doc.data();
  if(typeof id!=='string'||!id||id.includes('/')||ids.has(id)||!d||d.schoolId!==schoolId)throw Error('Invalid or foreign exam');
  ids.add(id);
  if(EXAM_TERMS.includes(id)){
   if(d.term!==id||Object.keys(d).some(k=>!['schoolId','term'].includes(k)))throw Error('Invalid configured exam');
   configured.push({id,label:label(id),kind:'builtin',active:true});continue;
  }
  if(id.startsWith('custom_')){
   const verified=customTerms.get(id);
   if(!verified||d.term!==id)throw Error('Custom exam term requires verified school term');
   const validated=validateCustomExamTermDocument({id,data:d,schoolId});
   if(validated.label!==verified.label||validated.order!==verified.order||validated.active!==verified.active)
    throw Error('Custom exam term does not match verified term');
   configured.push({id:validated.id,schoolId:validated.schoolId,label:validated.label,normalizedLabel:validated.normalizedLabel,order:validated.order,active:validated.active,kind:validated.kind});continue;
  }
  const rawTerm=typeof d.term==='string'?d.term:null;
  const custom=rawTerm&&customTerms.get(rawTerm);
  const term=custom?rawTerm:(Object.hasOwn(terms,d.termKey)?terms[d.termKey]:null);
  if(d.term!==undefined&&d.term!==term)throw Error('Conflicting historical exam term');
  if(typeof d.className!=='string'||!d.className.trim()||!['string','number'].includes(typeof d.academicYear))throw Error('Invalid historical exam');
  history.push({id,year:String(d.academicYear),className:d.className,term:custom?custom.label:(term?label(term):String(d.termName||d.termKey||'Other')),termId:custom?custom.id:(term||null),termActive:custom?custom.active:true,name:String(d.examName||''),start:String(d.startDate||''),end:String(d.endDate||'')});
 }
 configured.sort((a,b)=>(a.order??EXAM_TERMS.indexOf(a.id))-(b.order??EXAM_TERMS.indexOf(b.id))||a.label.localeCompare(b.label,'en')||a.id.localeCompare(b.id));
 history.sort((a,b)=>b.year.localeCompare(a.year)||a.className.localeCompare(b.className,'en',{numeric:true})||a.start.localeCompare(b.start)||a.id.localeCompare(b.id));
 return {configured,history};
}
// Every owner-selected school term is independently creatable once.
export function availableSchoolExamTerms(configured){
 if(!Array.isArray(configured)||configured.some(r=>!EXAM_TERMS.includes(r?.id)&&!(r?.kind==='custom'&&typeof r.id==='string'&&r.id.startsWith('custom_'))))throw Error('Verified configured terms required');
 const existing=new Set(configured.map(r=>r.id));
 return ['1st','2nd','3rd','final'].filter(term=>!existing.has(term));
}
