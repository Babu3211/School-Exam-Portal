// Fixed fictitious data, never use registered staff or real bank account values.
import {renderBankLetterDocx} from './bank-letter-docx-renderer.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
const views=['salary-sheet','bank-letter','bank-list'],months=['साउन','भदौ','असोज','कात्तिक','मंसिर','पुस','माघ','फागुन','चैत','वैशाख','जेठ','असार'].map((name,i)=>({name,id:(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0')}));
const money=n=>n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const warning='परीक्षण मस्यौदा — वास्तविक भुक्तानी वा बैंकमा पेश नगर्नुहोस्।';
export function sampleSalaryDocument(month){
 const m=months.find(x=>x.id===month);if(!m)throw Error('महिना मिलेन।');
 const people=[{name:'नमुना शिक्षक',gross:3000000,deduction:300000,net:2700000,account:'DEMO-001'},{name:'नमुना कर्मचारी',gross:2000000,deduction:200000,net:1800000,account:'DEMO-002'}];
 const total=key=>people.reduce((n,p)=>n+p[key],0);if(people.some(p=>p.gross-p.deduction!==p.net)||total('gross')-total('deduction')!==total('net'))throw Error('नमुना रकम मिलेन।');
 const d={schoolId:'000000000',fiscalYear:'2083/84',month,monthName:m.name},amount=total('net')/100,schoolName='नमुना विद्यालय',schoolAddress='काल्पनिक ठेगाना';
 // Column names and order transcribed from the owner's supplied Salary_Report.
 // Synthetic values only; the uploaded workbook contains no formulas.
 const headers=['SN','नाम','दर्जा','तलब स्केल','ग्रेड','ग्रेड रकम','जम्मा','क.सं.को','बिमा','प्रोत्साहन','महंगी','प्र.अ.','स्थानीय','प्रोत्साहन भत्ता','मासिक कुल','क.सं.को','ना.ल.को','बिमा','क.सं.को अवधि','ना.ल.को अवधि','बिमा अवधि','जम्मा कट्टी','चाडपर्व','कर सहित','सा.सु. कर','पेश्की','खुद'];
 const rows=people.map((p,i)=>[i+1,p.name,i?'कर्मचारी':'शिक्षक',p.gross/100,0,0,p.gross/100,0,0,0,0,0,0,0,p.gross/100,0,p.deduction/100,0,0,p.deduction/100,0,p.deduction/100,0,p.net/100,0,0,p.net/100]);
 const totals=headers.map((_,i)=>i===0?'':i===1?'जम्मा':i===2?'':rows.reduce((n,row)=>n+row[i],0));
 const salary={title:'तलबी भरपाई — नमुना',headers,rows:[...rows,totals]};
 const sheet={title:'बैंक खातामा खुद तलब जम्मा गर्ने सूची — नमुना',headers:['क्र.सं.','पद','शिक्षक तथा कर्मचारीको नाम थर','खाता नम्बर','खातामा जम्मा हुने रकम','कैफियत'],rows:[...people.map((p,i)=>[i+1,i?'कर्मचारी':'शिक्षक',p.name,p.account,p.net/100,'']),['','जम्मा','','',amount,'']]};
 const letter={layout:'owner-bank-letter-v1',schoolName,schoolNameEnglish:'Sample School',schoolAddress,title:'विषय :- रकम जम्मा गरिदिने बारे ।',dispatchNo:'SAMPLE-ONLY',letterDate:'नमुना मिति',to:'श्रीमान् प्रबन्धक ज्यू,',bankName:'नमुना बैंक',bankBranch:'नमुना शाखा',body:'प्रस्तुत सम्बन्धमा यस विद्यालयमा कार्यरत शिक्षक कर्मचारीहरूको आ.व. '+d.fiscalYear+' को '+m.name+' महिनाको तलब भत्ता गरी जम्मा रू. '+money(amount)+' (अक्षरमा पैंतालीस हजार मात्र) तपसिल बमोजिमको खातामा जम्मा गरिदिनु हुन अनुरोध छ ।',attachment:'तपसिल :',warning,signatures:[]};

 return {d,letter,sheet,salary,amount,previewOnly:true,paymentAuthorized:false};
}
export function sampleSalaryWorkbook(view,month){
 if(!views.includes(view))throw Error('नमुना प्रतिवेदन मिलेन।');
 const r=sampleSalaryDocument(month),t=view==='salary-sheet'?r.salary:r.sheet;
 const meta=[warning,r.letter.schoolName+' · आ.व. '+r.d.fiscalYear+' · '+r.d.monthName+' ('+r.d.month+')',t.title];
 const rows=meta.map(text=>[text,...Array(t.headers.length-1).fill('')]);
 return {blob:excelWorkbook(t.headers,[...t.rows,...rows],{sheetName:view==='salary-sheet'?'Salary_Report':'Bank Letter'}),filename:'sample-'+view+'-'+month+'.xlsx',previewOnly:true,paymentAuthorized:false};
}
export function mountSampleSalaryReports(){
 const el=id=>document.getElementById(id),panel=el('sampleSalaryReports'),out=el('sampleSalaryDocument'),month=el('sampleReportMonth'),word=el('sampleReportWord'),excel=el('sampleReportExcel'),status=el('sampleReportStatus');
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};let view='bank-letter',urls=[];
 for(const m of months){const o=node('option',m.name);o.value=m.id;month.append(o);}
 function retire(){const old=urls;urls=[];for(const url of old)setTimeout(()=>URL.revokeObjectURL(url),30000);for(const a of [word,excel]){a.href='#';a.removeAttribute('download');}}
 function table(sheet){const wrap=node('div');wrap.className='salary-table-wrap';const t=node('table');t.className='salary-table'+(sheet.headers.length===27?' owner-salary-sheet':' owner-bank-table');const head=node('thead'),tr=node('tr');for(const h of sheet.headers)tr.append(node('th',h));head.append(tr);t.append(head);const body=node('tbody');for(const row of sheet.rows){const tr=node('tr');if(sheet.headers.length===6&&row[1]==='जम्मा'){const total=node('td','जम्मा');total.colSpan=4;tr.append(total,node('td',money(row[4])),node('td',row[5]));}else for(const [i,v] of row.entries())tr.append(node('td',typeof v==='number'&&i>1&&!(sheet.headers.length===27&&i===4)?money(v):v));body.append(tr);}t.append(body);wrap.append(t);return wrap;}
 function draw(){retire();status.textContent='';const r=sampleSalaryDocument(month.value),warn=node('p',warning);warn.className='sample-doc-warning';out.dataset.reportView=view;
 const letterhead=node('div');letterhead.className='owner-letterhead';const logo=node('div','Logo');logo.className='owner-logo-placeholder';logo.setAttribute('aria-label','नमुना लोगो स्थान');const identity=node('div');identity.className='owner-school-identity';identity.append(node('h2',r.letter.schoolName),node('h3',r.letter.schoolNameEnglish),node('p',r.letter.schoolAddress));letterhead.append(logo,identity,node('div'));out.replaceChildren(warn,letterhead);word.hidden=view!=='bank-letter';
 if(view==='bank-letter'){
  const meta=node('div');meta.className='owner-letter-meta';const refs=node('div');refs.append(node('p','प.सं. '+r.d.fiscalYear),node('p','च.नं. '+r.letter.dispatchNo));meta.append(refs,node('span','मिति: '+r.letter.letterDate));
  const subject=node('h3',r.letter.title);subject.className='owner-letter-subject';
  const bank=node('div');bank.className='owner-bank-address';bank.append(node('p',r.letter.to),node('strong',r.letter.bankName),node('p',r.letter.bankBranch));const body=node('p',r.letter.body);body.className='owner-letter-body';out.append(meta,bank,subject,body,node('p',r.letter.attachment),table(r.sheet),node('small','नमुना स्रोत खाता: DEMO-SCHOOL — परीक्षण मात्र'));
 }else{const sheet=view==='salary-sheet'?r.salary:r.sheet;out.append(node('p','आ.व. '+r.d.fiscalYear+' · '+r.d.monthName),node('h3',sheet.title),table(sheet));}
 }

 function prepare(a,blob,filename){retire();const url=URL.createObjectURL(blob);urls.push(url);a.href=url;a.download=filename;status.textContent='नमुना कागजात तयार भयो।';}
 word.addEventListener('click',e=>{if(panel.hidden||!panel.open||view!=='bank-letter'){e.preventDefault();return;}try{const r=sampleSalaryDocument(month.value),x=renderBankLetterDocx(r.d,r.letter,r.sheet);prepare(word,x.blob,'sample-'+x.filename);}catch{e.preventDefault();status.textContent='Word तयार भएन।';}});
 excel.addEventListener('click',e=>{if(panel.hidden||!panel.open){e.preventDefault();return;}try{const x=sampleSalaryWorkbook(view,month.value);prepare(excel,x.blob,x.filename);}catch{e.preventDefault();status.textContent='Excel तयार भएन।';}});
 month.addEventListener('change',()=>{if(!panel.hidden)draw();});el('sampleReportPrint').addEventListener('click',()=>{if(panel.hidden||!panel.open)return;document.body.classList.add('printing-sample-salary');try{window.print();}finally{document.body.classList.remove('printing-sample-salary');}});
 window.addEventListener('pagehide',()=>{for(const url of urls)URL.revokeObjectURL(url);urls=[];});
 return {supports:key=>views.includes(key),hide(){retire();panel.hidden=true;panel.open=false;out.replaceChildren();status.textContent='';},show(key,scroll=true){if(!views.includes(key))return;view=key;panel.hidden=false;panel.open=true;draw();if(scroll)panel.scrollIntoView({block:'start'});}};
}
