// Isolated V47 accounting draft engine. No Firebase imports, storage, posting, or academic changes.
// Date validation is syntactic only; official BS calendar, fiscal boundaries, account codes and approval must be verified before activation.
export function amountToPaisa(value) {
 if(typeof value!=="string" || !/^(?:0|[1-9]\d{0,10})(?:\.\d{1,2})?$/.test(value)) throw Error("रकम अङ्कमा लेख्नुहोस् (बढीमा दुई दशमलव)।");
 const [whole,decimal=""]=value.split(".");
 const p=Number(whole)*100+Number(decimal.padEnd(2,"0"));
 if(!Number.isSafeInteger(p)||p<=0) throw Error("रकम शून्यभन्दा बढी हुनुपर्छ।");
 return p;
}

export function createVoucherDraft({schoolId,fiscalYear,date,kind,description,amount,cashAccountId,otherAccountId,accounts}) {
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId))throw Error("विद्यालयको IEMIS ID मिलेन।");
 if(typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)throw Error("आर्थिक वर्ष मिलेन।");
 if(typeof date!=="string"||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(date))throw Error("नेपाली मिति YYYY-MM-DD मा लेख्नुहोस्।");
 if(typeof description!=="string"||!description.trim()||description.length>500)throw Error("कारोबारको विवरण लेख्नुहोस्।");
 if(!["income","expense"].includes(kind))throw Error("आम्दानी वा खर्च छान्नुहोस्।");
 if(!Array.isArray(accounts)||cashAccountId===otherAccountId)throw Error("दुई अलग खाता छान्नुहोस्।");
 function account(id,type){
  if(typeof id!=="string"||!id.trim())throw Error("खाता छान्नुहोस्।");
  const matches=accounts.filter(a=>a?.id===id);
  if(matches.length!==1||matches[0].schoolId!==schoolId||matches[0].active!==true||!type.includes(matches[0].type))throw Error("यस विद्यालयको सक्रिय र मिल्ने खाता छान्नुहोस्।");
  return matches[0];
 }
 const cash=account(cashAccountId,["cash","bank"]),other=account(otherAccountId,[kind==="income"?"income":"expense"]),p=amountToPaisa(amount);
 const debit=kind==="income"?cash:other,credit=kind==="income"?other:cash;
 return Object.freeze({schoolId,fiscalYear,date,kind,description:description.trim(),status:"draft",currency:"NPR",lines:Object.freeze([Object.freeze({accountId:debit.id,debitPaisa:p,creditPaisa:0}),Object.freeze({accountId:credit.id,debitPaisa:0,creditPaisa:p})]),totalDebitPaisa:p,totalCreditPaisa:p,previewOnly:true,postingAuthorized:false});
}
