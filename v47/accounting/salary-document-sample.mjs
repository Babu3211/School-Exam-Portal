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
 const salary={title:'तलबी भरपाई — नमुना',headers:['क्र.सं.','कर्मचारी','कुल तलब रु.','कट्टी रु.','खुद पाउने रु.','हस्ताक्षर'],rows:[...people.map((p,i)=>[i+1,p.name,p.gross/100,p.deduction/100,p.net/100,'']),['','जम्मा',total('gross')/100,total('deduction')/100,amount,'']]};
 const sheet={title:'बैंक खातामा खुद तलब जम्मा गर्ने सूची — नमुना',headers:['क्र.सं.','शिक्षक/कर्मचारी','खातावालाको नाम','बैंक','शाखा','खाता नं.','खुद जम्मा रु.'],rows:[...people.map((p,i)=>[i+1,p.name,p.name,'नमुना बैंक','नमुना शाखा',p.account,p.net/100]),['','जम्मा','','','','',amount]]};
 const letter={schoolName,schoolAddress,title:'विषय: शिक्षक तथा कर्मचारीको तलब खातामा जम्मा गर्ने सम्बन्धमा।',dispatchNo:'SAMPLE-ONLY',letterDate:'नमुना मिति',to:'श्री शाखा प्रबन्धकज्यू, नमुना बैंक, नमुना शाखा',body:m.name+' महिनाको काल्पनिक तलबी भरपाईको खुद पाउने तलब जम्मा रु. '+money(amount)+' नमुना विद्यालयको DEMO-SCHOOL खाताबाट संलग्न नमुना सूचीअनुसार जम्मा गर्ने पत्रको परीक्षण ढाँचा।',attachment:'संलग्न: खातागत नमुना सूची र तलबी भरपाई।',warning,signatures:['अधिकृत खातासञ्चालक','प्रधानाध्यापक / अधिकृत खातासञ्चालक']};
 return {d,letter,sheet,salary,amount,previewOnly:true,paymentAuthorized:false};
}
export function sampleSalaryWorkbook(view,month){
 if(!views.includes(view))throw Error('नमुना प्रतिवेदन मिलेन।');
 const r=sampleSalaryDocument(month),t=view==='salary-sheet'?r.salary:r.sheet;
 const meta=[warning,r.letter.schoolName+' · आ.व. '+r.d.fiscalYear+' · '+r.d.monthName+' ('+r.d.month+')',t.title];
 const rows=meta.map(text=>[text,...Array(t.headers.length-1).fill('')]);
 return {blob:excelWorkbook(t.headers,[...rows,...t.rows],{sheetName:'Sample salary report'}),filename:'sample-'+view+'-'+month+'.xlsx',previewOnly:true,paymentAuthorized:false};
}
export function mountSampleSalaryReports(){
 const el=id=>document.getElementById(id),panel=el('sampleSalaryReports'),out=el('sampleSalaryDocument'),month=el('sampleReportMonth'),word=el('sampleReportWord'),excel=el('sampleReportExcel'),status=el('sampleReportStatus');
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};let view='bank-letter',urls=[];
 for(const m of months){const o=node('option',m.name);o.value=m.id;month.append(o);}
 function retire(){const old=urls;urls=[];for(const url of old)setTimeout(()=>URL.revokeObjectURL(url),30000);for(const a of [word,excel]){a.href='#';a.removeAttribute('download');}}
 function table(sheet){const wrap=node('div');wrap.className='salary-table-wrap';const t=node('table');t.className='salary-table';const head=node('thead'),tr=node('tr');for(const h of sheet.headers)tr.append(node('th',h));head.append(tr);t.append(head);const body=node('tbody');for(const row of sheet.rows){const tr=node('tr');for(const [i,v] of row.entries())tr.append(node('td',typeof v==='number'&&i>1?money(v):v));body.append(tr);}t.append(body);wrap.append(t);return wrap;}
 function draw(){retire();status.textContent='';const r=sampleSalaryDocument(month.value),warn=node('p',warning);warn.className='sample-doc-warning';out.replaceChildren(warn,node('h2',r.letter.schoolName),node('p',r.letter.schoolAddress+' · आ.व. '+r.d.fiscalYear+' · '+r.d.monthName));word.hidden=view!=='bank-letter';
 if(view==='bank-letter')out.append(node('p','च.नं.: '+r.letter.dispatchNo+' · '+r.letter.letterDate),node('p',r.letter.to),node('h3',r.letter.title),node('p',r.letter.body),node('p','अक्षरेपी: ................................'),node('p',r.letter.attachment),node('p',r.letter.warning),node('h3',r.sheet.title),table(r.sheet));
 else{const sheet=view==='salary-sheet'?r.salary:r.sheet;out.append(node('h3',sheet.title),table(sheet));}
 for(const name of r.letter.signatures)out.append(node('p','........................    '+name));
 }
 function prepare(a,blob,filename){retire();const url=URL.createObjectURL(blob);urls.push(url);a.href=url;a.download=filename;status.textContent='नमुना कागजात तयार भयो।';}
 word.addEventListener('click',e=>{if(panel.hidden||!panel.open||view!=='bank-letter'){e.preventDefault();return;}try{const r=sampleSalaryDocument(month.value),x=renderBankLetterDocx(r.d,r.letter,r.sheet);prepare(word,x.blob,'sample-'+x.filename);}catch{e.preventDefault();status.textContent='Word तयार भएन।';}});
 excel.addEventListener('click',e=>{if(panel.hidden||!panel.open){e.preventDefault();return;}try{const x=sampleSalaryWorkbook(view,month.value);prepare(excel,x.blob,x.filename);}catch{e.preventDefault();status.textContent='Excel तयार भएन।';}});
 month.addEventListener('change',()=>{if(!panel.hidden)draw();});el('sampleReportPrint').addEventListener('click',()=>{if(panel.hidden||!panel.open)return;document.body.classList.add('printing-sample-salary');try{window.print();}finally{document.body.classList.remove('printing-sample-salary');}});
 window.addEventListener('pagehide',()=>{for(const url of urls)URL.revokeObjectURL(url);urls=[];});
 return {supports:key=>views.includes(key),hide(){retire();panel.hidden=true;panel.open=false;out.replaceChildren();status.textContent='';},show(key,scroll=true){if(!views.includes(key))return;view=key;panel.hidden=false;panel.open=true;draw();if(scroll)panel.scrollIntoView({block:'start'});}};
}
