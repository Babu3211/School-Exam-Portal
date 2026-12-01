// Shared typed report data for on-screen, A4 print, and XLSX. Sample only; no official form certification.
export function reportPreview(p,report,period){
 if(!p||p.previewOnly!==true||p.postingAuthorized!==false||p.officialReport!==false||!Array.isArray(p.ledger)||!Array.isArray(p.cashBooks)||!Array.isArray(p.budget))throw Error("नमुना लेखा विवरण आवश्यक छ।");
 const rupees=x=>{if(!Number.isSafeInteger(x))throw Error("रकम मिलेन।");return x/100};
 const table=(title,headers,rows,numeric)=>({title,headers,rows,numeric});
 const titles={voucher:"गोश्वारा भौचर",cash:"बैंक नगदी किताब",ledger:"मूल खाता",budget:"बजेट खाता",advance:"बाँकी पेश्की",advanceLedger:"पेश्की सहायक खाता",deposit:"धरौटी विवरण",depositLedger:"धरौटी सहायक खाता",trial:"सन्तुलन परीक्षण",incomeExpense:"आम्दानी तथा खर्च सारांश",auditReconciliation:"लेखापरीक्षण — हिसाब रुजु",balanceSheetDraft:"वासलात — परीक्षण मस्यौदा",periodIncomeExpense:"आय–व्यय विवरण",monthlyIncome:"मासिक / अवधिगत आम्दानी खाता",monthlyExpense:"मासिक / अवधिगत खर्च खाता"};
 if(!Object.hasOwn(titles,report))throw Error("प्रतिवेदन छान्नुहोस्।");
 let tables=[];
 if(report==='auditReconciliation')return auditReconciliationReport(p);
 if(report==='balanceSheetDraft')return balanceSheetDraft(p);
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

// Annex 3, Forms 5 and 9: text-verified fields, draft only; never allocate official numbers.
export function voucherFormChoices(p,kind){
 if(!p||p.previewOnly!==true||p.postingAuthorized!==false||p.officialReport!==false||!Array.isArray(p.ledger)||!['income','expense'].includes(kind))throw Error('नमुना भौचर आवश्यक छ।');
 const map=new Map();
 for(const a of p.ledger)for(const e of a.entries){if(e.kind!==kind)continue;
  const r=map.get(e.draftId)??{id:e.draftId,date:e.date,description:e.description,lines:[]};
  if(r.date!==e.date||r.description!==e.description||r.lines.some(l=>l.accountId===a.accountId)||!Number.isSafeInteger(e.debitPaisa)||!Number.isSafeInteger(e.creditPaisa)||e.debitPaisa<0||e.creditPaisa<0||Boolean(e.debitPaisa)===Boolean(e.creditPaisa))throw Error('भौचर विवरण मिलेन।');
  r.lines.push({accountId:a.accountId,name:a.name,type:a.type,debit:e.debitPaisa,credit:e.creditPaisa});map.set(r.id,r);
 }
 return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export function voucherForm2076(p,kind,id){
 const v=voucherFormChoices(p,kind).find(r=>r.id===id);if(!v)throw Error('भौचर छान्नुहोस्।');
 const sum=k=>v.lines.reduce((n,l)=>{const t=n+l[k];if(!Number.isSafeInteger(t))throw Error('रकम सीमा नाघ्यो।');return t;},0);
 const d=sum('debit'),c=sum('credit');if(v.lines.length!==2||d<=0||d!==c)throw Error('डेबिट र क्रेडिट मिलेन।');
 const income=kind==='income',formNo=income?5:9;
 const headers=income?['क्र.सं.','संकेत / उपशीर्षक नम्बर','कारोबारको ब्यहोरा','खाता पाना नं.','डेबिट','क्रेडिट']:['क्र.सं.','खर्च शीर्षक नम्बर','खर्च शीर्षकको नाम','कारोबारको ब्यहोरा','खाता पाना नं.','स्रोतको तह','स्रोत व्यहोर्ने संस्था','प्रकार','भुक्तानी विधि','डेबिट','क्रेडिट'];
 const rows=v.lines.slice().sort((a,b)=>b.debit-a.debit).map((l,i)=>income?[i+1,'',l.name+' — '+v.description,'',l.debit/100||null,l.credit/100||null]:[i+1,'',l.name,v.description,'','','','','',l.debit/100||null,l.credit/100||null]);
 const total=Array(headers.length).fill('');total[income?2:3]='जम्मा';total[headers.length-2]=d/100;total[headers.length-1]=c/100;rows.push(total);
 const subHeaders=income?['रसिद नं.','बैंक भौचर नं.','रकम अंकमा']:['क्र.सं.','भुक्तानी पाउनेको नाम','बैंक खाता नं. / भरपाई नं.','मूल्य अभिवृद्धि / स्थायी लेखा नं.','भुक्तानी रकम'];
 const subRows=[Array(subHeaders.length).fill('')];
 return {title:'गोश्वारा भौचर — '+(income?'आम्दानी':'खर्च'),formNo,kind,id:v.id,date:v.date,description:v.description,schoolId:p.schoolId,fiscalYear:p.fiscalYear,asOf:p.asOf,headers,rows,subHeaders,subRows,subTitle:income?'बजेट निकासा / आन्तरिक आय प्रयोजनका लागि':'भुक्तानी प्रयोजनका लागि',signatures:['तयार गर्ने','पेश गर्ने','स्वीकृत गर्ने'],note:'नमुना — आधिकारिक होइन। मूल दिग्दर्शनको पाठअनुसार स्तम्भ राखिएका छन्। आधिकारिक गो.भौ.नं., बजेट संकेत, स्रोत, प्रमाण, अक्षरेपी, हस्ताक्षर तथा वास्तविक विद्यालय विवरण पुष्टि बाँकी।',previewOnly:true,officialReport:false};
}
export function voucherFormExcel(f){
 if(!f||f.previewOnly!==true||f.officialReport!==false||![5,9].includes(f.formNo))throw Error('नमुना फाराम आवश्यक छ।');
 const width=f.headers.length,pad=r=>[...r,...Array(width-r.length).fill('')];
 const rows=[pad(['नमुना — आधिकारिक होइन','फाराम नं. '+f.formNo]),pad(['विद्यालयको नाम','नमुना विद्यालय']),pad([f.title]),pad(['आर्थिक वर्ष',f.fiscalYear,'मिति',f.date]),pad(['बजेट उपशीर्षक नं.','','गो.भौ.नं.','']),pad(['विद्यालय कोड नं.','','विद्युतीय कारोबार नं.','']),pad(['नमुना अभिलेख ID',f.id]),f.headers,...f.rows,pad(['जम्मा रकम अक्षरमा','']),pad(['कारोबारको संक्षिप्त ब्यहोरा',f.description]),pad([f.subTitle]),pad(f.subHeaders),...f.subRows.map(pad),...(f.kind==='expense'?[pad(['संलग्न कागजात संख्या',''])]:[]),pad(f.signatures),pad(['मिति / दर्जा','','']),pad([f.note])];
 return {headers:pad(['गोश्वारा भौचर — परीक्षण मस्यौदा']),rows,sheetName:'Voucher '+f.formNo};
}

// Independent consistency checks against the projected journal, not an audit opinion.
// Every calculation is integer paisa; a mismatch is visible and never auto-corrected.
export function auditReconciliationReport(p){
 if(!p||p.previewOnly!==true||p.postingAuthorized!==false||p.officialReport!==false||!Array.isArray(p.ledger)||!Array.isArray(p.cashBooks)||!Array.isArray(p.budget)||!Array.isArray(p.advances?.advances)||!Array.isArray(p.deposits?.deposits))throw Error('सम्पूर्ण नमुना लेखा आवश्यक छ।');
 const int=x=>{if(!Number.isSafeInteger(x))throw Error('रकम वा सङ्ख्या मिलेन।');return x;};
 const add=(a,b)=>int(int(a)+int(b)),sum=(rows,fn)=>rows.reduce((n,r)=>add(n,fn(r)),0),diff=(a,b)=>add(a,-int(b));
 const checks=[],flags=[],vouchers=new Map(),accounts=new Map();
 function check(label,expected,actual){const d=diff(actual,expected);checks.push({label,expected,actual,difference:d,matched:d===0});}
 function flag(label,ok){flags.push({label,ok:ok===true});}
 const closed=a=>diff(a.closingDebitPaisa,a.closingCreditPaisa);
 for(const a of p.ledger){
  if(!a.accountId||accounts.has(a.accountId)||!Array.isArray(a.entries))throw Error('मूल खाता दोहोरियो वा मिलेन।');accounts.set(a.accountId,a);
  let running=diff(a.openingDebitPaisa,a.openingCreditPaisa);
  for(const e of a.entries){
   running=add(running,diff(e.debitPaisa,e.creditPaisa));
   check(a.name+' · '+e.draftId+' क्रमिक मौज्दात',running,e.balancePaisa);
   const v=vouchers.get(e.draftId)??{date:e.date,kind:e.kind,description:e.description,accounts:new Set(),debit:0,credit:0,valid:true};
   v.valid=v.valid&&typeof e.draftId==='string'&&e.draftId.length>0&&typeof e.date==='string'&&e.date<=p.asOf&&v.date===e.date&&v.kind===e.kind&&v.description===e.description&&!v.accounts.has(a.accountId)&&e.debitPaisa>=0&&e.creditPaisa>=0&&Boolean(e.debitPaisa)!==Boolean(e.creditPaisa);
   v.accounts.add(a.accountId);v.debit=add(v.debit,e.debitPaisa);v.credit=add(v.credit,e.creditPaisa);vouchers.set(e.draftId,v);
  }
  check(a.name+' · डेबिट जम्मा',sum(a.entries,e=>e.debitPaisa),a.debitPaisa);
  check(a.name+' · क्रेडिट जम्मा',sum(a.entries,e=>e.creditPaisa),a.creditPaisa);
  check(a.name+' · अन्तिम मौज्दात',running,closed(a));
  flag(a.name+' · गैरऋणात्मक, एकतर्फी अन्तिम मौज्दात',a.closingDebitPaisa>=0&&a.closingCreditPaisa>=0&&!(a.closingDebitPaisa&&a.closingCreditPaisa));
 }
 for(const [id,v] of vouchers){check('भौचर '+id+' डेबिट/क्रेडिट',v.debit,v.credit);flag('भौचर '+id+' मिति, शीर्षक र पङ्क्ति',v.valid&&v.accounts.size>=2&&v.debit>0);}
 flag('भौचर संख्या मूल खातासँग',vouchers.size===p.summary.voucherCount);
 const dr=sum(p.ledger,a=>a.closingDebitPaisa),cr=sum(p.ledger,a=>a.closingCreditPaisa);
 check('सन्तुलन परीक्षण — डेबिट/क्रेडिट',dr,cr);check('प्रतिवेदित डेबिट',dr,p.trialBalance.debitPaisa);check('प्रतिवेदित क्रेडिट',cr,p.trialBalance.creditPaisa);flag('प्रतिवेदित सन्तुलन स्थिति',p.trialBalance.balanced===true);
 const typeBalance=type=>sum(p.ledger.filter(a=>a.type===type),closed);
 const income=-typeBalance('income'),expense=typeBalance('expense'),advance=typeBalance('advance'),deposit=-typeBalance('deposit'),cash=add(typeBalance('cash'),typeBalance('bank'));
 for(const [label,expected,key] of [['आम्दानी',income,'incomePaisa'],['खर्च',expense,'expensePaisa'],['पेश्की',advance,'advancePaisa'],['धरौटी',deposit,'depositPaisa'],['बैंक/नगद',cash,'cashBankPaisa']])check(label+' सारांश र मूल खाता',expected,p.summary[key]);
 const cashIds=new Set();
 for(const b of p.cashBooks){const a=accounts.get(b.accountId);if(!a||!['cash','bank'].includes(a.type)||cashIds.has(b.accountId)||!Array.isArray(b.entries))throw Error('बैंक नगदी किताब मिलेन।');cashIds.add(b.accountId);
  check(b.name+' · सुरु मौज्दात',diff(a.openingDebitPaisa,a.openingCreditPaisa),b.openingPaisa);
  check(b.name+' · प्राप्ति',sum(a.entries,e=>e.debitPaisa),b.receivedPaisa);check(b.name+' · भुक्तानी',sum(a.entries,e=>e.creditPaisa),b.paidPaisa);
  check(b.name+' · किताब र मूल खाता',closed(a),b.balancePaisa);check(b.name+' · मौज्दात गणना',add(b.openingPaisa,diff(b.receivedPaisa,b.paidPaisa)),b.balancePaisa);
  flag(b.name+' · कारोबार पङ्क्ति मिलान',b.entries.length===a.entries.length&&b.entries.every((e,i)=>{const x=a.entries[i];return e.draftId===x.draftId&&e.date===x.date&&e.description===x.description&&e.receivedPaisa===x.debitPaisa&&e.paidPaisa===x.creditPaisa&&e.balancePaisa===x.balancePaisa;}));
 }
 flag('सबै बैंक/नगद खाताको किताब',cashIds.size===p.ledger.filter(a=>['cash','bank'].includes(a.type)).length);
 check('सबै नगदी किताबको जम्मा',cash,sum(p.cashBooks,b=>b.balancePaisa));
 const advances=p.advances.advances,deposits=p.deposits.deposits;
 for(const a of advances)check('पेश्की '+a.advanceId+' बाँकी',diff(diff(a.issuedPaisa,a.expenseSettledPaisa),a.refundedPaisa),a.outstandingPaisa);
 for(const d of deposits)check('धरौटी '+d.depositId+' बाँकी',diff(d.receivedPaisa,d.returnedPaisa),d.balancePaisa);
 check('पेश्की सहायक खाता / मूल खाता',advance,sum(advances,a=>a.outstandingPaisa));
 check('धरौटी सहायक खाता / मूल खाता',deposit,sum(deposits,d=>d.balancePaisa));
 check('पेश्की प्रतिवेदित जम्मा',advance,p.advances.totals.outstandingPaisa);check('धरौटी प्रतिवेदित जम्मा',deposit,p.deposits.totals.balancePaisa);
 for(const a of p.ledger.filter(a=>a.type==='advance'))check(a.name+' · व्यक्तिगत पेश्की जम्मा',closed(a),sum(advances.filter(r=>r.advanceAccountId===a.accountId),r=>r.outstandingPaisa));
 for(const a of p.ledger.filter(a=>a.type==='deposit'))check(a.name+' · व्यक्तिगत धरौटी जम्मा',-closed(a),sum(deposits.filter(r=>r.depositAccountId===a.accountId),r=>r.balancePaisa));
 flag('व्यक्तिगत पेश्की/धरौटी खाताको वैध सम्बन्ध',advances.every(r=>accounts.get(r.advanceAccountId)?.type==='advance'&&r.outstandingPaisa>=0)&&deposits.every(r=>accounts.get(r.depositAccountId)?.type==='deposit'&&r.balancePaisa>=0));
 const budgetIds=new Set();for(const b of p.budget){const a=accounts.get(b.accountId);if(!a||a.type!=='expense'||budgetIds.has(b.accountId))throw Error('बजेट खाता मिलेन।');budgetIds.add(b.accountId);check(b.name+' · बजेट र खर्च खाता',closed(a),b.expensePaisa);if(b.approvedPaisa!==null)check(b.name+' · बजेट बाँकी',diff(b.approvedPaisa,b.expensePaisa),b.remainingPaisa);else flag(b.name+' · बजेट नतोकिएको स्थिति',b.remainingPaisa===null);}
 flag('सबै खर्च शीर्षकको बजेट विवरण',budgetIds.size===p.ledger.filter(a=>a.type==='expense').length);
 const failed=checks.filter(x=>!x.matched).length+flags.filter(x=>!x.ok).length;
 const rows=[...checks.map(x=>[x.label,x.expected/100,x.actual/100,x.difference/100,x.matched?'मिल्यो':'फरक']),...flags.map(x=>[x.label,null,null,null,x.ok?'मिल्यो':'फरक'])];
 const external=['वास्तविक बैंक स्टेटमेन्ट र नगद गणना','तलब स्वीकृति, कर/कोष दायित्व, भुक्तानी र मूल खाता मिलान','जिन्सी भौतिक निरीक्षण र सम्पत्ति मूल्याङ्कन','स्वीकृत बजेट/स्रोत संकेत र स्थानीय तहको निकासा','मूल बिल, रसिद, हस्ताक्षर र जिम्मेवार अधिकारीको रुजु','वर्ष सुरु मौज्दात, पुरानो पेश्की/धरौटी र वर्ष बन्द','लेखापरीक्षकको प्रतिवेदन र बेरुजु फर्छ्योट'];
 return {title:'लेखापरीक्षण — हिसाब रुजु',schoolId:p.schoolId,fiscalYear:p.fiscalYear,asOf:p.asOf,note:'आन्तरिक गणितीय परीक्षण '+(checks.length+flags.length)+' · फरक '+failed+'। वास्तविक बैंक, तलब, जिन्सी, प्रमाण र बाह्य लेखापरीक्षण पुष्टि बाँकी। यो लेखापरीक्षकको राय वा आधिकारिक प्रतिवेदन होइन।',tables:[{title:'आन्तरिक रुजु',headers:['रुजु विवरण','अपेक्षित रु.','अभिलेख रु.','फरक रु.','स्थिति'],rows,numeric:[1,2,3]},{title:'अनिवार्य बाह्य प्रमाण / बाँकी रुजु',headers:['रुजु विवरण','अपेक्षित रु.','अभिलेख रु.','फरक रु.','स्थिति'],rows:external.map(x=>[x,null,null,null,'प्रमाण आवश्यक']),numeric:[1,2,3]}],internalChecks:checks.length+flags.length,failed,internalMatched:failed===0,externalVerified:false,auditReady:false,previewOnly:true,officialReport:false};
}

// Financial-position reconciliation derived from existing ledger, not an official Form 28.
// Negative assets/liabilities are shown separately, never silently netted.
export function balanceSheetDraft(p){
 const audit=auditReconciliationReport(p);
 if(!audit.internalMatched)throw Error('हिसाब नमिलेकोले वासलात तयार गर्न मिल्दैन।');
 const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('रकम सीमा नाघ्यो।');return n;};
 const groups={assets:[],liabilities:[],equity:[]},warnings=[];
 const put=(group,label,amount)=>groups[group].push({label,amount});
 const names={bank:'बैंक',cash:'नगद',advance:'पेश्की',asset:'अन्य सम्पत्ति',deposit:'धरौटी',liability:'अन्य दायित्व',equity:'कोष / जगेडा'};
 for(const a of p.ledger){
  if(['income','expense'].includes(a.type))continue;
  const net=add(a.closingDebitPaisa,-a.closingCreditPaisa);
  if(!Object.hasOwn(names,a.type))throw Error('खाता प्रकार मिलेन।');
  const group=['cash','bank','advance','asset'].includes(a.type)?'assets':a.type==='equity'?'equity':'liabilities';
  const balance=group==='assets'?net:-net;
  if(balance<0&&group!=='equity')warnings.push(a.name+' विपरीत मौज्दात — वर्गीकरण रुजु');
  put(group,names[a.type]+' — '+a.name,balance);
 }
 const surplus=add(p.summary.incomePaisa,-p.summary.expensePaisa);
 put('equity','चालु अवधिको आय–व्यय बचत / घाटा',surplus);
 const total=k=>groups[k].reduce((n,r)=>add(n,r.amount),0),assets=total('assets'),liabilities=total('liabilities'),equity=total('equity'),right=add(liabilities,equity),difference=add(assets,-right);
 if(difference!==0)throw Error('सम्पत्ति र दायित्व/कोषको जम्मा मिलेन।');
 const headers=['विवरण','रकम रु.'],table=(title,group,label,value)=>({title,headers,rows:[...groups[group].map(r=>[r.label,r.amount/100]),[label,value/100]],numeric:[1]});
 const note='मूल खातामा भएको रकमको मात्र वित्तीय स्थिति मस्यौदा। नगद, बैंक, सम्पत्ति मूल्याङ्कन, पुराना मौज्दात, दायित्व र कोषको वास्तविक प्रमाण, वर्ष बन्द तथा आधिकारिक फाराम २८ को ढाँचा रुजु बाँकी।'+(warnings.length?' चेतावनी: '+warnings.join(' · '):'');
 return {title:'वासलात — परीक्षण मस्यौदा',schoolId:p.schoolId,fiscalYear:p.fiscalYear,asOf:p.asOf,note,tables:[table('सम्पत्ति','assets','सम्पत्ति जम्मा',assets),table('दायित्व','liabilities','दायित्व जम्मा',liabilities),table('कोष तथा जगेडा','equity','कोष तथा जगेडा जम्मा',equity),{title:'वासलात मिलान',headers,rows:[['सम्पत्ति जम्मा',assets/100],['दायित्व + कोष जम्मा',right/100],['फरक',difference/100]],numeric:[1]}],assetsPaisa:assets,liabilitiesPaisa:liabilities,equityPaisa:equity,surplusPaisa:surplus,differencePaisa:difference,internalMatched:true,auditReady:false,previewOnly:true,officialReport:false};
}
