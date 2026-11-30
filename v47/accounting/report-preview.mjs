// Shared typed report data for on-screen, A4 print, and XLSX. Sample only; no official form certification.
export function reportPreview(p,report){
 if(!p||p.previewOnly!==true||p.postingAuthorized!==false||p.officialReport!==false||!Array.isArray(p.ledger)||!Array.isArray(p.cashBooks)||!Array.isArray(p.budget))throw Error("नमुना लेखा विवरण आवश्यक छ।");
 const rupees=x=>{if(!Number.isSafeInteger(x))throw Error("रकम मिलेन।");return x/100};
 const sum=(rows,k)=>rows.reduce((n,r)=>{const v=n+r[k];if(!Number.isSafeInteger(v))throw Error("रकमको सीमा नाघ्यो।");return v},0);
 const table=(title,headers,rows,numeric)=>({title,headers,rows,numeric});
 const titles={voucher:"गोश्वारा भौचर",cash:"बैंक नगदी किताब",ledger:"मूल खाता",budget:"बजेट खाता",advance:"बाँकी पेश्की",advanceLedger:"पेश्की सहायक खाता",deposit:"धरौटी विवरण",depositLedger:"धरौटी सहायक खाता",trial:"सन्तुलन परीक्षण",incomeExpense:"आम्दानी तथा खर्च सारांश"};
 if(!Object.hasOwn(titles,report))throw Error("प्रतिवेदन छान्नुहोस्।");
 let tables=[];
 if(report==="voucher"){
  const rows=p.ledger.flatMap(a=>a.entries.map(e=>[e.date,e.draftId,e.description,a.name,rupees(e.debitPaisa),rupees(e.creditPaisa)]));
  rows.sort((a,b)=>a[0].localeCompare(b[0])||a[1].localeCompare(b[1]));
  tables=[table("",["मिति","नमुना नं.","विवरण","खाता","डेबिट रु.","क्रेडिट रु."],rows,[4,5])];
 }else if(report==="cash"){
  tables=p.cashBooks.map(b=>table(b.name,["मिति","भौचर नं.","विवरण","प्राप्ति रु.","भुक्तानी रु.","मौज्दात रु."],[["","", "सुरु मौज्दात",0,0,rupees(b.openingPaisa)],...b.entries.map(e=>[e.date,e.draftId,e.description,rupees(e.receivedPaisa),rupees(e.paidPaisa),rupees(e.balancePaisa)]),["","","जम्मा / अन्तिम मौज्दात",rupees(b.receivedPaisa),rupees(b.paidPaisa),rupees(b.balancePaisa)]],[3,4,5]));
 }else if(report==="ledger"){
  tables=p.ledger.map(a=>table(a.name,["मिति","भौचर नं.","विवरण","डेबिट रु.","क्रेडिट रु.","खुद मौज्दात (Dr−Cr) रु."],[["","","सुरु मौज्दात",rupees(a.openingDebitPaisa),rupees(a.openingCreditPaisa),rupees(a.openingDebitPaisa-a.openingCreditPaisa)],...a.entries.map(e=>[e.date,e.draftId,e.description,rupees(e.debitPaisa),rupees(e.creditPaisa),rupees(e.balancePaisa)]),["","","अन्तिम मौज्दात",rupees(a.closingDebitPaisa),rupees(a.closingCreditPaisa),rupees(a.closingDebitPaisa-a.closingCreditPaisa)]],[3,4,5]));
 }else if(report==="budget"){
  tables=[table("",["खर्च शीर्षक","बजेट रु.","खर्च रु.","बाँकी रु."],p.budget.map(b=>[b.name,b.approvedPaisa===null?null:rupees(b.approvedPaisa),rupees(b.expensePaisa),b.remainingPaisa===null?null:rupees(b.remainingPaisa)]),[1,2,3])];
 }else if(report==="advance"){
  tables=[table("",["व्यक्ति/संस्था","दिएको मिति","प्रमाण नं.","दिएको रु.","खर्च फर्छ्योट रु.","फिर्ता रु.","बाँकी रु."],p.advances.outstanding.map(a=>[a.partyName,a.issuedDate,a.issueReference,rupees(a.issuedPaisa),rupees(a.expenseSettledPaisa),rupees(a.refundedPaisa),rupees(a.outstandingPaisa)]),[3,4,5,6])];
 }else if(report==="advanceLedger"){
  tables=p.advances.advances.map(a=>table(a.partyName+" / "+a.advanceId,["मिति","प्रमाण नं.","दिएको रु.","खर्च फर्छ्योट रु.","फिर्ता रु.","बाँकी रु."],a.entries.map(e=>[e.date,e.reference,rupees(e.issuedPaisa),rupees(e.expenseSettledPaisa),rupees(e.refundedPaisa),rupees(e.outstandingPaisa)]),[2,3,4,5]));
 }else if(report==="deposit"){
  tables=[table("",["व्यक्ति/संस्था","प्राप्त मिति","प्राप्त रु.","फिर्ता रु.","बाँकी रु."],p.deposits.deposits.map(d=>[d.partyName,d.receivedDate,rupees(d.receivedPaisa),rupees(d.returnedPaisa),rupees(d.balancePaisa)]),[2,3,4])];
 }else if(report==="depositLedger"){
  tables=p.deposits.deposits.map(d=>table(d.partyName+" / "+d.depositId,["मिति","प्रमाण नं.","प्राप्त रु.","फिर्ता रु.","बाँकी रु."],d.entries.map(e=>[e.date,e.reference,rupees(e.receivedPaisa),rupees(e.returnedPaisa),rupees(e.balancePaisa)]),[2,3,4]));
 }else if(report==="trial"){
  tables=[table("",["खाता","डेबिट रु.","क्रेडिट रु."],[...p.ledger.map(a=>[a.name,rupees(a.closingDebitPaisa),rupees(a.closingCreditPaisa)]),["जम्मा",rupees(p.trialBalance.debitPaisa),rupees(p.trialBalance.creditPaisa)]],[1,2])];
 }else{
  const rows=p.ledger.filter(a=>["income","expense"].includes(a.type));
  tables=[table("",["प्रकार","शीर्षक","आम्दानी रु.","खर्च रु."],[...rows.map(a=>[a.type==="income"?"आम्दानी":"खर्च",a.name,a.type==="income"?rupees(a.closingCreditPaisa):0,a.type==="expense"?rupees(a.closingDebitPaisa):0]),["","जम्मा",rupees(p.summary.incomePaisa),rupees(p.summary.expensePaisa)]],[2,3])];
 }
 const note=report==="budget"?"सरकारी बजेटमा पेश्कीको उपचार प्रमाणित छैन।":"आधिकारिक फाराम वा स्वीकृत लेखा होइन।";
 return {title:titles[report],schoolId:p.schoolId,fiscalYear:p.fiscalYear,asOf:p.asOf,note,tables,previewOnly:true,officialReport:false};
}
export function reportExcelRows(r){
 if(!r||r.previewOnly!==true||r.officialReport!==false||!Array.isArray(r.tables))throw Error("नमुना प्रतिवेदन आवश्यक छ।");
 const width=Math.max(1,...r.tables.map(t=>t.headers.length));
 const headers=["स्थिति","आर्थिक वर्ष","मिति सम्म","प्रतिवेदन","खाता / व्यक्ति",...Array.from({length:width},(_,i)=>"विवरण "+(i+1))];
 const pad=a=>[...a,...Array(width-a.length).fill(null)];
 const prefix=t=>["परीक्षण नमुना — आधिकारिक होइन",r.fiscalYear,r.asOf,r.title,t.title];
 const rows=r.tables.flatMap(t=>[[...prefix(t),...pad(t.headers)],...t.rows.map(row=>[...prefix(t),...pad(row)])]);
 if(!rows.length)rows.push([...prefix({title:""}),...pad(["अहिले कुनै विवरण छैन।"])]);
 rows.push([...prefix({title:""}),...pad([r.note])]);
 return {headers,rows,sheetName:"Accounting Preview"};
}
