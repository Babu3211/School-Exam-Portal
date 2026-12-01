// Shared typed report data for on-screen, A4 print, and XLSX. Sample only; no official form certification.
export function reportPreview(p,report,period){
 if(!p||p.previewOnly!==true||p.postingAuthorized!==false||p.officialReport!==false||!Array.isArray(p.ledger)||!Array.isArray(p.cashBooks)||!Array.isArray(p.budget))throw Error("नमुना लेखा विवरण आवश्यक छ।");
 const rupees=x=>{if(!Number.isSafeInteger(x))throw Error("रकम मिलेन।");return x/100};
 const table=(title,headers,rows,numeric)=>({title,headers,rows,numeric});
 const titles={voucher:"गोश्वारा भौचर",cash:"बैंक नगदी किताब",ledger:"मूल खाता",budget:"बजेट खाता",advance:"बाँकी पेश्की",advanceLedger:"पेश्की सहायक खाता",deposit:"धरौटी विवरण",depositLedger:"धरौटी सहायक खाता",trial:"सन्तुलन परीक्षण",incomeExpense:"आम्दानी तथा खर्च सारांश",periodIncomeExpense:"आय–व्यय विवरण",monthlyIncome:"मासिक / अवधिगत आम्दानी खाता",monthlyExpense:"मासिक / अवधिगत खर्च खाता"};
 if(!Object.hasOwn(titles,report))throw Error("प्रतिवेदन छान्नुहोस्।");
 let tables=[];
 if(['periodIncomeExpense','monthlyIncome','monthlyExpense'].includes(report))return periodIncomeExpense(p,report,period);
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
 const columns=r.tables[0]?.headers??["विवरण"];
 if(r.tables.some(t=>JSON.stringify(t.headers)!==JSON.stringify(columns)))throw Error("प्रतिवेदन स्तम्भ मिलेन।");
 const headers=["स्थिति","आर्थिक वर्ष","मिति सम्म","प्रतिवेदन","खाता / व्यक्ति",...columns,"कैफियत"];
 const prefix=t=>["परीक्षण नमुना — आधिकारिक होइन",r.fiscalYear,r.asOf,r.title,t.title];
 const rows=r.tables.flatMap(t=>t.rows.map(row=>{if(row.length!==columns.length)throw Error("प्रतिवेदन स्तम्भ मिलेन।");return [...prefix(t),...row,r.note]}));
 if(!rows.length)rows.push([...prefix({title:""}),...Array(columns.length).fill(null),"अहिले कुनै विवरण छैन। "+r.note]);
 return {headers,rows,sheetName:"Accounting Preview"};
}

// Period movements from the same validated journal. No second ledger, no invented funding.
// Calendar month keys only; never assert a verified BS month-end day.
export function fiscalMonths(fy){
 if(typeof fy!=='string'||!/^\d{4}\/\d{2}$/.test(fy)||Number(fy.slice(5))!==(Number(fy.slice(0,4))+1)%100)throw Error('आर्थिक वर्ष मिलेन।');
 const y=Number(fy.slice(0,4)),names=['साउन','भदौ','असोज','कात्तिक','मंसिर','पुस','माघ','फागुन','चैत','वैशाख','जेठ','असार'];
 return names.map((name,i)=>({id:(i<9?y:y+1)+'-'+String((i+3)%12+1).padStart(2,'0'),name}));
}
function periodIncomeExpense(p,report,period){
 const months=fiscalMonths(p.fiscalYear),index=m=>months.findIndex(x=>x.id===m),start=index(period?.from),end=index(period?.to);
 if(start<0||end<start)throw Error('प्रतिवेदन अवधि मिलेन।');
 const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('रकम सीमा नाघ्यो।');return n;};
 const range=months.slice(start,end+1),scope=e=>{const i=index(e.date.slice(0,7));if(i<0||e.date>p.asOf||!Number.isSafeInteger(e.debitPaisa)||!Number.isSafeInteger(e.creditPaisa)||e.debitPaisa<0||e.creditPaisa<0)throw Error('कारोबारको मिति वा रकम मिलेन।');return i;};
 const movements=(a,i)=>a.entries.reduce((n,e)=>scope(e)===i?add(n,a.type==='income'?e.creditPaisa-e.debitPaisa:e.debitPaisa-e.creditPaisa):n,0);
 const income=p.ledger.filter(a=>a.type==='income'),expense=p.ledger.filter(a=>a.type==='expense');
 const sum=(accounts,i)=>accounts.reduce((n,a)=>add(n,movements(a,i)),0),cash=p.ledger.filter(a=>['bank','cash'].includes(a.type));
 const openingAt=i=>cash.reduce((n,a)=>add(n,a.entries.reduce((m,e)=>scope(e)<i?add(m,e.debitPaisa-e.creditPaisa):m,a.openingDebitPaisa-a.openingCreditPaisa)),0);
 const monthly=range.map((m,j)=>{const i=start+j,inc=sum(income,i),exp=sum(expense,i),opening=openingAt(i),closing=openingAt(i+1);return {id:m.id,name:m.name,inc,exp,diff:add(inc,-exp),opening,closing};});
 const total=k=>monthly.reduce((n,r)=>add(n,r[k]),0),money=p=>p/100;
 const label=range.map(m=>m.name).join(' · '),title=report==='monthlyIncome'?'आम्दानी खाता':report==='monthlyExpense'?'खर्च खाता':'आय–व्यय विवरण';
 let headers,rows;
 if(report==='periodIncomeExpense'){
  headers=['महिना','आम्दानी रु.','खर्च रु.','आय–व्यय फरक रु.','सुरु बैंक/नगद रु.','अन्तिम बैंक/नगद रु.'];
  rows=[...monthly.map(m=>[m.name+' ('+m.id+')',...['inc','exp','diff','opening','closing'].map(k=>money(m[k]))]),['जम्मा / मौज्दात',money(total('inc')),money(total('exp')),money(total('diff')),money(monthly[0].opening),money(monthly.at(-1).closing)]];
 }else{
  headers=['शीर्षक',...range.map(m=>m.name+' ('+m.id+')'), 'जम्मा रु.'];
  const accounts=report==='monthlyIncome'?income:expense;
  rows=accounts.map(a=>{const values=range.map((m,j)=>movements(a,start+j));return [a.name,...values.map(money),money(values.reduce(add,0))];});
  const k=report==='monthlyIncome'?'inc':'exp';rows.push(['जम्मा',...monthly.map(m=>money(m[k])),money(total(k))]);
 }
 return {title,schoolId:p.schoolId,fiscalYear:p.fiscalYear,asOf:p.asOf,period:{from:period.from,to:period.to},note:'अवधि '+period.from+' देखि '+period.to+' · उपलब्ध नमुना कारोबार '+p.asOf+' सम्म मात्र। आम्दानी–खर्च फरक र बैंक/नगद मौज्दात फरक हुन सक्छ (पेश्की/धरौटी)। शून्य रकमले पूर्ण महिना बन्द भएको प्रमाणित गर्दैन। स्रोतगत आधिकारिक फाराम होइन।',tables:[{title:label,headers,rows,numeric:headers.slice(1).map((_,i)=>i+1)}],previewOnly:true,officialReport:false};
}
