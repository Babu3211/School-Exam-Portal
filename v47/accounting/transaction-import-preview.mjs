import {createVoucherDraft} from './voucher-draft.mjs';
export const IMPORT_HEADERS=Object.freeze(['आर्थिक वर्ष','नेपाली मिति','कारोबार प्रकार','बैंक वा नगद खाता','आम्दानी वा खर्च शीर्षक','रकम रु.','प्रमाण नम्बर','विवरण']);
export function previewTransactionImport({schoolId,fiscalYear,accounts,state,cells}){
 if(!Array.isArray(cells)||cells.length<2||cells.length>101||!Array.isArray(accounts)||!state||!['transactions','advanceEvents','depositEvents'].every(k=>Array.isArray(state[k])))throw Error('Excel मा शीर्षकसहित १ देखि १०० कारोबार राख्नुहोस्।');
 if(!Array.isArray(cells[0])||cells[0].length!==IMPORT_HEADERS.length||IMPORT_HEADERS.some((v,i)=>cells[0][i]!==v))throw Error('Accounting को नमुना Excel शीर्षक जस्ताको तस्तै राख्नुहोस्।');
 const existing=[...state.transactions,...state.advanceEvents,...state.depositEvents],refs=new Set(existing.map(e=>e.reference)),ids=new Set(existing.map(e=>e.id));
 const rows=[],errors=[];let seq=existing.length+1;
 const account=(name,types)=>{const hits=accounts.filter(a=>a?.schoolId===schoolId&&a.active===true&&a.name===name&&types.includes(a.type));if(hits.length!==1)throw Error('सेटिङमा रहेको मिल्ने खाता नाम राख्नुहोस्: '+name);return hits[0].id;};
 for(let i=1;i<cells.length;i++){
  const raw=cells[i];
  if(Array.isArray(raw)&&raw.every(v=>typeof v==='string'&&!v.trim()))continue;
  try{
   if(!Array.isArray(raw)||raw.length!==IMPORT_HEADERS.length||raw.some(v=>typeof v!=='string'))throw Error('Excel स्तम्भ मिलेन।');
   const [fy,date,type,cash,title,amount,reference,description]=raw.map(v=>v.trim());
   if(fy!==fiscalYear)throw Error('खुलिरहेको आर्थिक वर्ष मिलेन।');
   const [y,m]=date.split('-').map(Number),year=Number(fiscalYear.slice(0,4));
   if(!((y===year&&m>=4&&m<=12)||(y===year+1&&m>=1&&m<=3)))throw Error('मिति आर्थिक वर्षभित्र हुनुपर्छ।');
   const kind=type==='आम्दानी'?'income':type==='खर्च'?'expense':null;
   if(!kind)throw Error('कारोबार प्रकार आम्दानी वा खर्च लेख्नुहोस्।');
   if(!reference||reference.length>100||refs.has(reference))throw Error('प्रमाण नम्बर खाली, लामो वा दोहोरिएको छ।');
   const cashAccountId=account(cash,['cash','bank']),otherAccountId=account(title,[kind]);
   const voucher=createVoucherDraft({schoolId,fiscalYear,date,kind,description,amount,cashAccountId,otherAccountId,accounts});
   while(ids.has('demo-'+seq))seq++;
   const id='demo-'+seq++;ids.add(id);refs.add(reference);
   rows.push({rowNumber:i+1,transaction:{schoolId,fiscalYear,id,date,kind,description,amount,reference,cashAccountId,otherAccountId},amountPaisa:voucher.totalDebitPaisa});
  }catch(e){errors.push({rowNumber:i+1,message:e.message});}
 }
 if(!rows.length&&!errors.length)throw Error('Excel मा कुनै कारोबार छैन।');
 return {rows,errors,canImport:rows.length>0&&errors.length===0,previewOnly:true,postingAuthorized:false};
}
