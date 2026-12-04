// Pure demonstration state transitions only. Grants, timestamps and history are synthetic client inputs, not verified identity or authorization. No posting or persistence. Validate approved sources through unified-preview before presenting totals.
export function accountingReviewAction({schoolId,fiscalYear,records,grants,actorUid,action,recordId,expectedRevision,at,reason="",source}){
 const fail=m=>{throw Error(m)},id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const validText=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
 const types=["transaction","advance","deposit"];
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100||!Array.isArray(records)||!Array.isArray(grants)||!id(actorUid)||!id(recordId)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||typeof at!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at)||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)fail("लेखा समीक्षा विवरण मिलेन।");
 const matches=grants.filter(g=>g?.uid===actorUid&&g.schoolId===schoolId);
 if(matches.length!==1||matches[0].active!==true||!["accountant","approver","auditor"].includes(matches[0].role))fail("लेखा कार्यको अनुमति छैन।");
 const role=matches[0].role;
 const allowed={create:"accountant",edit:"accountant",submit:"accountant",return:"approver",approve:"approver"};
 if(!Object.hasOwn(allowed,action)||role!==allowed[action])fail("यो कार्यको अधिकार छैन।");
 const seen=new Set();
 for(const r of records){if(!r||!id(r.id)||seen.has(r.id)||r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||!Number.isSafeInteger(r.revision)||r.revision<1||!["draft","submitted","returned","approved"].includes(r.status)||!id(r.createdBy)||!Array.isArray(r.history)||r.history.length!==r.revision||!r.source||!types.includes(r.source.type)||!r.source.data||r.source.data.id!==r.id||r.source.data.schoolId!==schoolId||r.source.data.fiscalYear!==fiscalYear||r.previewOnly!==true||r.postingAuthorized!==false)fail("समीक्षा अभिलेख अमान्य छ।");seen.add(r.id);}
 const old=records.find(r=>r.id===recordId);
 if(action==="create"?old||expectedRevision!==0:!old||old.revision!==expectedRevision)fail("विवरण फेरिएको छ। पुनः खोल्नुहोस्।");
 if(old&&at<old.history.at(-1).at)fail("समीक्षा समय मिलेन।");
 const copySource=()=>{
  if(!source||!types.includes(source.type)||!source.data||source.data.id!==recordId||source.data.schoolId!==schoolId||source.data.fiscalYear!==fiscalYear||!validText(source.data.reference)||!validText(source.data.description))fail("कारोबारको विवरण र प्रमाण नम्बर आवश्यक छ।");
  const fields={transaction:["id","schoolId","fiscalYear","date","kind","reference","description","amount","cashAccountId","otherAccountId"],advance:["id","schoolId","fiscalYear","date","kind","reference","description","partyId","advanceAccountId","expenseAccountId","cashAccountId","amountPaisa","advanceId","expensePaisa","refundPaisa","billReference"],deposit:["id","schoolId","fiscalYear","date","kind","reference","description","partyId","depositAccountId","cashAccountId","amountPaisa","depositId"]};
  const data={};
  for(const k of fields[source.type])if(Object.hasOwn(source.data,k)){const v=source.data[k];if(typeof v!=="string"&&!(typeof v==="number"&&Number.isSafeInteger(v)))fail("कारोबारको विवरण मिलेन।");data[k]=v;}
  return {type:source.type,data};
 };
 let next;
 if(action==="create")next={id:recordId,schoolId,fiscalYear,createdBy:actorUid,source:copySource(),status:"draft",revision:1,history:[],previewOnly:true,postingAuthorized:false};
 else{
  next={...old,revision:old.revision+1,history:[...old.history]};
  if(["edit","submit"].includes(action)&&old.createdBy!==actorUid)fail("आफूले तयार गरेको कारोबार मात्र संशोधन वा पेश गर्न मिल्छ।");
  if(action==="edit"){if(!["draft","returned"].includes(old.status))fail("स्वीकृतिका लागि पेश भएको कारोबार संशोधन गर्न मिल्दैन।");next.source=copySource();next.status="draft";}
  if(action==="submit"){if(!["draft","returned"].includes(old.status))fail("मस्यौदा कारोबार मात्र पेश गर्न मिल्छ।");next.status="submitted";next.submittedBy=actorUid;}
  if(["return","approve"].includes(action)){
   if(old.status!=="submitted"||old.createdBy===actorUid||old.submittedBy===actorUid)fail("आफ्नो कारोबार आफैं स्वीकृत वा फिर्ता गर्न मिल्दैन।");
   if(action==="return"&&!validText(reason))fail("फिर्ता गर्नुको कारण लेख्नुहोस्।");
   next.status=action==="approve"?"approved":"returned";
  }
 }
 if(records.some(r=>r.id!==recordId&&r.source.data.reference===next.source.data.reference))fail("प्रमाण नम्बर दोहोरियो।");
 if(reason!==""&&!validText(reason))fail("कैफियत मिलेन।");
 next.history.push({action,actorUid,at,reason:reason.trim(),revision:next.revision});
 return {records:[...records.filter(r=>r.id!==recordId),next],record:next,previewOnly:true,postingAuthorized:false};
}

export function approvedSourcePreview({schoolId,fiscalYear,records}){
 if(!Array.isArray(records))throw Error("समीक्षा विवरण मिलेन।");
 const result={transactions:[],advanceEvents:[],depositEvents:[]},seen=new Set();
 for(const r of records){
  if(!r||r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||typeof r.id!=="string"||seen.has(r.id)||r.previewOnly!==true||r.postingAuthorized!==false||!["draft","submitted","returned","approved"].includes(r.status)||!r.source||!["transaction","advance","deposit"].includes(r.source.type)||r.source.data?.id!==r.id||r.source.data?.schoolId!==schoolId||r.source.data?.fiscalYear!==fiscalYear)throw Error("समीक्षा अभिलेख मिलेन।");
  seen.add(r.id);
  if(r.status==="approved"){
   const last=r.history?.at(-1);
   if(last?.action!=="approve"||last.actorUid===r.createdBy||last.actorUid===r.submittedBy||last.revision!==r.revision)throw Error("स्वीकृतिको अभिलेख मिलेन।");
   result[{transaction:"transactions",advance:"advanceEvents",deposit:"depositEvents"}[r.source.type]].push({...r.source.data});
  }
 }
 return {...result,previewOnly:true,postingAuthorized:false};
}
