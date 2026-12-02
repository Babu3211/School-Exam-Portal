// Fixed fictitious data, never use registered staff or real bank account values.
// Original owner document is Word-compatible HTML (.doc), not a binary .doc.
const htmlEscape=v=>String(v??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const ownerLetterStyle='@page{size:A4;margin:1cm;} body{font-family:"Noto Sans Devanagari",Arial;font-size:10px;} table{width:100%;border-collapse:collapse;} th,td{border:1px solid #333;padding:2px 4px;font-size:9px;text-align:center;}';
export function ownerBankLetterMarkup(d,letter,sheet,{logoData='',amountWords='पैंतालीस हजार मात्र'}={}){
 const e=htmlEscape,fy=e(d.fiscalYear.replace(/\d/g,x=>'०१२३४५६७८९'[Number(x)]).replace('/','/०'));
 const logo=/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(logoData)&&logoData.length<=2000000?'<img alt="विद्यालयको लोगो" src="'+e(logoData)+'" style="max-width:80px;max-height:80px;">':'<span style="display:inline-block;width:80px;height:80px;border:1px dashed #aaa;text-align:center;line-height:80px;">Logo</span>';
 const base='border:1px solid #334155;padding:2px 4px;',headerStyles=['text-align:center;width:30px;','text-align:center;width:70px;','text-align:left;','text-align:center;width:130px;','text-align:right;width:80px;','text-align:center;width:60px;'],bodyStyles=['text-align:center;font-family:monospace;','text-align:center;','font-weight:600;text-align:left;','text-align:center;font-family:monospace;','text-align:right;font-family:monospace;font-weight:bold;',''];
 const total=sheet.rows.at(-1),data=sheet.rows.slice(0,-1);
 if(sheet.headers.length!==6||total?.[1]!=='जम्मा'||data.some(r=>r.length!==6||!Number.isSafeInteger(Math.round(r[4]*100))||r[4]<0)||data.reduce((n,r)=>n+Math.round(r[4]*100),0)!==Math.round(total[4]*100))throw Error('बैंक रकम मिलेन।');
 return '<div class="owner-letterhead" style="display:flex;justify-content:space-between;margin-bottom:6px;"><div style="width:80px;">'+logo+'</div><div style="flex:1;text-align:center;"><h1 style="font-size:15px;font-weight:bold;color:#1e3a8a;margin:0;">'+e(letter.schoolName)+'</h1><h2 style="font-size:12px;font-weight:bold;color:#1e40af;margin:0;">'+e(letter.schoolNameEnglish)+'</h2><p style="font-size:10px;margin:2px 0;">'+e(letter.schoolAddress)+'</p></div><div style="width:80px;"></div></div>'+
 '<div class="owner-letter-meta" style="display:flex;justify-content:space-between;font-size:10px;margin-bottom:8px;"><div><p style="margin:1px 0;">प.सं. <strong>'+fy+'</strong></p><p style="margin:1px 0;">च.नं. '+e(letter.dispatchNo)+'</p></div><div><p style="margin:1px 0;">मिति: <strong>'+e(letter.letterDate)+'</strong></p></div></div>'+
 '<div class="owner-bank-address" style="font-size:10px;margin-bottom:6px;"><p style="margin:1px 0;">श्रीमान् प्रबन्धक ज्यू,</p><p style="margin:1px 0;font-weight:600;">'+e(letter.bankName)+'</p><p style="margin:1px 0;">'+e(letter.bankBranch)+'</p></div>'+
 '<div style="text-align:center;margin:6px 0;"><p style="font-weight:bold;font-size:11px;text-decoration:underline;">विषय :- रकम जम्मा गरिदिने बारे ।</p></div>'+
 '<p style="text-align:justify;font-size:10px;margin:6px 0;line-height:1.3;">प्रस्तुत सम्बन्धमा यस विद्यालयमा कार्यरत शिक्षक कर्मचारीहरूको आ.व. <strong>'+fy+'</strong> को <strong>'+e(d.monthName)+' महिना</strong> महिनाको तलब भत्ता गरी जम्मा रू. <strong>'+Number(total[4]).toFixed(2)+'</strong> (अक्षरमा <strong>'+e(amountWords)+'</strong>) तपसिल बमोजिमको खातामा जम्मा गरिदिनु हुन अनुरोध छ ।</p>'+
 '<p style="font-size:10px;font-weight:bold;margin:6px 0 2px 0;">तपसिल :</p><table class="owner-bank-table" style="width:100%;border-collapse:collapse;font-size:9px;"><thead><tr style="background:#f1f5f9;font-weight:bold;">'+sheet.headers.map((h,i)=>'<th style="'+base+headerStyles[i]+'background:#f1f5f9;font-size:9px;">'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+
 data.map(r=>'<tr>'+r.map((v,i)=>'<td style="'+base+bodyStyles[i]+'font-size:9px;">'+e(i===4?Number(v).toFixed(2):v)+'</td>').join('')+'</tr>').join('')+
 '<tr style="background:#f1f5f9;font-weight:bold;"><td colspan="4" style="'+base+'text-align:center;background:#f1f5f9;font-size:9px;">जम्मा</td><td style="'+base+'text-align:right;font-family:monospace;background:#f1f5f9;font-size:9px;">'+Number(total[4]).toFixed(2)+'</td><td style="'+base+'background:#f1f5f9;font-size:9px;">'+e(total[5])+'</td></tr></tbody></table>';
}
export function sampleOwnerBankLetterDoc(month,logoData=''){
 const r=sampleSalaryDocument(month);
 const markup=ownerBankLetterMarkup(r.d,r.letter,r.sheet,{logoData});
 const html='\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta charset="utf-8"><title>Bank Letter</title><style>'+ownerLetterStyle+'</style></head><body><p style="text-align:center;font-weight:bold;color:#8a491f;">'+htmlEscape(r.letter.warning)+'</p>'+markup+'</body></html>';
 return {blob:new Blob([html],{type:'application/msword'}),filename:'sample-bank-letter-'+month+'.doc',previewOnly:true,paymentAuthorized:false};
}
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
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;};let view='bank-letter',urls=[],logoData='';
 const logoInput=el('sampleBankLogo');logoInput.addEventListener('change',()=>{const file=logoInput.files?.[0];if(!file){logoData='';draw();return;}if(!['image/png','image/jpeg'].includes(file.type)||file.size>1000000){logoInput.value='';status.textContent='PNG/JPEG लोगो १ MB सम्म राख्नुहोस्।';return;}const reader=new FileReader();reader.onload=()=>{logoData=String(reader.result);draw();};reader.readAsDataURL(file);});
 for(const m of months){const o=node('option',m.name);o.value=m.id;month.append(o);}
 function retire(){const old=urls;urls=[];for(const url of old)setTimeout(()=>URL.revokeObjectURL(url),30000);for(const a of [word,excel]){a.href='#';a.removeAttribute('download');}}
 function table(sheet){const wrap=node('div');wrap.className='salary-table-wrap';const t=node('table');t.className='salary-table'+(sheet.headers.length===27?' owner-salary-sheet':' owner-bank-table');const head=node('thead'),tr=node('tr');for(const h of sheet.headers)tr.append(node('th',h));head.append(tr);t.append(head);const body=node('tbody');for(const row of sheet.rows){const tr=node('tr');if(sheet.headers.length===6&&row[1]==='जम्मा'){const total=node('td','जम्मा');total.colSpan=4;tr.append(total,node('td',money(row[4])),node('td',row[5]));}else for(const [i,v] of row.entries())tr.append(node('td',typeof v==='number'&&i>1&&!(sheet.headers.length===27&&i===4)?money(v):v));body.append(tr);}t.append(body);wrap.append(t);return wrap;}
 function draw(){retire();status.textContent='';const r=sampleSalaryDocument(month.value),warn=node('p',warning);warn.className='sample-doc-warning';out.dataset.reportView=view;
 const letterhead=node('div');letterhead.className='owner-letterhead';const logo=node('div','Logo');logo.className='owner-logo-placeholder';logo.setAttribute('aria-label','नमुना लोगो स्थान');const identity=node('div');identity.className='owner-school-identity';identity.append(node('h2',r.letter.schoolName),node('h3',r.letter.schoolNameEnglish),node('p',r.letter.schoolAddress));letterhead.append(logo,identity,node('div'));out.replaceChildren(warn,letterhead);word.hidden=view!=='bank-letter';
 logoInput.closest('label').hidden=view!=='bank-letter';
 if(view==='bank-letter'){
  const paper=node('div');paper.className='owner-original-letter';paper.innerHTML=ownerBankLetterMarkup(r.d,r.letter,r.sheet,{logoData});out.replaceChildren(warn,paper);

 }else{const sheet=view==='salary-sheet'?r.salary:r.sheet;out.append(node('p','आ.व. '+r.d.fiscalYear+' · '+r.d.monthName),node('h3',sheet.title),table(sheet));}
 }

 function prepare(a,blob,filename){retire();const url=URL.createObjectURL(blob);urls.push(url);a.href=url;a.download=filename;status.textContent='नमुना कागजात तयार भयो।';}
 word.addEventListener('click',e=>{if(panel.hidden||!panel.open||view!=='bank-letter'){e.preventDefault();return;}try{const x=sampleOwnerBankLetterDoc(month.value,logoData);prepare(word,x.blob,x.filename);}catch{e.preventDefault();status.textContent='Word तयार भएन।';}});
 excel.addEventListener('click',e=>{if(panel.hidden||!panel.open){e.preventDefault();return;}try{const x=sampleSalaryWorkbook(view,month.value);prepare(excel,x.blob,x.filename);}catch{e.preventDefault();status.textContent='Excel तयार भएन।';}});
 month.addEventListener('change',()=>{if(!panel.hidden)draw();});el('sampleReportPrint').addEventListener('click',()=>{if(panel.hidden||!panel.open)return;document.body.classList.add('printing-sample-salary');try{window.print();}finally{document.body.classList.remove('printing-sample-salary');}});
 window.addEventListener('pagehide',()=>{for(const url of urls)URL.revokeObjectURL(url);urls=[];});
 return {supports:key=>views.includes(key),hide(){retire();panel.hidden=true;panel.open=false;out.replaceChildren();status.textContent='';},show(key,scroll=true){if(!views.includes(key))return;view=key;panel.hidden=false;panel.open=true;draw();if(scroll)panel.scrollIntoView({block:'start'});}};
}
