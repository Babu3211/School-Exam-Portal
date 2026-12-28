// गोश्वारा भौचर in the school's own Excel layout: eleven columns, school head, short
// description, payment table and three signatures. One table is used for print and Excel.
import {SOURCES,journalLines,accountName,rememberParties,sortVouchers,rupees,nepaliDigits} from './accounts-core.mjs';
import {amountInNepaliWords} from './salary-calc.mjs?v=payroll-8';

const LEVEL={federal:'संघ',province:'प्रदेश',local:'स्थानीय तह',internal:'आन्तरिक',other:'अन्य',equal:'संघ',donation:'अन्य',org:'अन्य'};
const BLANK_ROWS=15,PAYEE_ROWS=3;
const INCOME=new Set(['income','deposit_in','deposit_forfeit']),PAID=new Set(['expense','advance_issue','advance_settle','deposit_out','tds_pay']);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isMoney=a=>a==='cash'||a.startsWith('bank:');
// Salary entries carry a hidden tag that stops double posting; it is not for the paper.
const story=v=>String(v.narration||'').replace(/\s*\[तलब:[^\]]*\]/g,'').trim()||(v.type==='bank_transfer'?'बैंक खाताबीच रकमान्तर':'');
const unique=list=>[...new Set(list.filter(Boolean))];
const headOf=(book,acct)=>{const [k,id]=acct.split(':');return k==='inc'?book.heads.income.find(h=>h.id===id):k==='exp'?book.heads.expense.find(h=>h.id===id):null};
const method=v=>v.mode==='cash'?'नगदबाट':v.chequeNo?'चेकबाट':'बैंकबाट';

// Rows of one form. Several entries can share one form, as in the Excel: their cash and
// bank lines are added together, every income or expense line stays separate.
export function voucherRows(book,vouchers){
 rememberParties(book,vouchers);
 const rows=[],money=new Map();
 for(const v of sortVouchers(vouchers)){
  if(v.status==='cancelled')continue;
  for(const l of journalLines(v)){
   const head=headOf(book,l.acct),side=l.dr?'dr':'cr',full=accountName(l.acct,book),name=head?.name??full;
   const row={side,code:head?.code??'',activity:v.activityCode||'',page:v.ledgerPage||'',text:name,level:LEVEL[v.source]??'',source:SOURCES[v.source]??'',kind:v.mode==='cash'?'नगद':'बैंक',method:method(v),dr:l.dr,cr:l.cr};
   if(isMoney(l.acct)){
    row.kind=l.acct==='cash'?'नगद':'बैंक';if(l.acct==='cash')row.method='नगदबाट';
    const key=side+l.acct,seen=money.get(key);
    if(seen){seen.dr+=row.dr;seen.cr+=row.cr;for(const k of ['level','source','method','activity','page'])if(seen[k]!==row[k])seen[k]=k==='activity'||k==='page'?unique([seen[k],row[k]]).join(', '):seen[k].split(', ').includes(row[k])?seen[k]:unique([seen[k],row[k]]).join(', ');continue}
    money.set(key,row);
   }else if(vouchers.length>1&&(story(v)||v.party))row.text+=' — '+(story(v)||v.party);
   rows.push(row);
  }
 }
 return [...rows.filter(r=>r.side==='dr'),...rows.filter(r=>r.side==='cr')];
}

// `blank` ('५' or '९') prints the form with nothing filled in.
export function voucherForm(book,vouchers,fyLabel,{blank=''}={}){
 const list=sortVouchers(vouchers),live=list.filter(v=>v.status!=='cancelled'),cancelled=!live.length&&!blank;
 const rows=voucherRows(book,list),dr=rows.reduce((a,r)=>a+r.dr,0),cr=rows.reduce((a,r)=>a+r.cr,0);
 if(dr!==cr)throw Error('डेबिट र क्रेडिट बराबर भएन');
 const s=book.school,heads=unique(live.flatMap(v=>[headOf(book,'exp:'+v.headId)?.code,...(v.lines||[]).map(l=>headOf(book,'exp:'+l.headId)?.code)]));
 const dates=unique(list.map(v=>v.date)),date=dates.length>1?dates[0]+' — '+dates.at(-1):dates[0];
 const forms=blank?[blank]:unique(live.map(v=>INCOME.has(v.type)?'५':PAID.has(v.type)?'९':''));
 const td=(text,{w=1,h=1,align='left',plain=true,title=false,bold=false,n=null,cls=''}={})=>'<'+(bold?'th':'td')+(w>1?' colspan="'+w+'"':'')+(h>1?' rowspan="'+h+'"':'')+(plain?' data-plain':'')+(title?' data-title':'')+' data-align="'+align+'"'+(n===null?'':' data-n="'+n/100+'"')+(cls?' class="'+cls+'"':'')+'>'+(n===null?esc(text):rupees(n))+'</'+(bold?'th':'td')+'>';
 const box=(text,o={})=>td(text,{plain:false,...o}),tr=(cells,cls='')=>'<tr'+(cls?' class="'+cls+'"':'')+'>'+cells.join('')+'</tr>';
 const out=[];
 out.push(tr([td(s.name,{w:11,align:'center',bold:true,cls:'school'})]),tr([td(s.address,{w:11,align:'center'})]));
 if(s.province)out.push(tr([td(s.province,{w:11,align:'center'})]));
 out.push(tr([td('गोश्वारा भौचर',{w:11,align:'center',title:true,cls:'title'})]));
 if(cancelled)out.push(tr([td('रद्द भौचर — '+(list[0]?.cancelReason||''),{w:11,align:'center',bold:true,cls:'void'})]));
 const meta=(a,b,c,d)=>out.push(tr([td(a,{w:3}),td(b,{w:3}),td(c,{w:3}),td(d,{w:2})]));
 meta('आर्थिक वर्ष:',fyLabel+(forms.length?'   (फाराम नं. '+forms.join(', ')+')':''),'मिति:',nepaliDigits(date??''));
 meta('बजेट उपशीर्षक नं.:',s.budgetSub||heads.join(', '),'मूल गो.भौ.नं.:',list.map(v=>nepaliDigits(v.no)).join(', '));
 meta('विद्यालय कोड नं.:',s.code,'विद्युतीय कारोबार नं.:',unique(live.map(v=>v.bankVoucherNo)).join(', '));
 out.push(tr(['क्र.सं.','संकेत / उपशीर्षक नं.','क्रियाकलाप / कार्यक्रम संकेत नं.','कारोबारको व्यहोरा','खाता पाना नं.','तह','स्रोत व्यहोर्ने संस्था','प्रकार','भुक्तानी विधि','डेबिट','क्रेडिट'].map(x=>box(x,{bold:true,align:'center'}))));
 rows.forEach((r,i)=>out.push(tr([box(nepaliDigits(i+1),{align:'center'}),box(r.code),box(r.activity),box((r.side==='dr'?'डे. ':'क्रे. ')+r.text),box(r.page),box(r.level),box(r.source),box(r.kind),box(r.method),r.dr?box('',{n:r.dr,align:'right'}):box(''),r.cr?box('',{n:r.cr,align:'right'}):box('')])));
 for(let i=rows.length;i<BLANK_ROWS;i++)out.push(tr(Array.from({length:11},()=>box('')),'blank'));
 out.push(tr([td('',{w:8}),box('जम्मा',{bold:true}),box('',{n:blank?null:dr,align:'right',bold:true}),box('',{n:blank?null:cr,align:'right',bold:true})]));
 out.push(tr([td('जम्मा रकम अक्षरमा: '+(blank?'':amountInNepaliWords(dr/100)),{w:11})]));
 const summary=unique(live.map(v=>[v.party,story(v)].filter(Boolean).join(' — '))).join('; ');
 out.push(tr([box('कारोबारको संक्षिप्त व्यहोरा',{w:2,align:'center'}),box(summary,{w:9})],'story'));
 const papers=live.reduce((a,v)=>a+(v.attachments||0),0);
 out.push(tr([td('',{w:2}),td('भुक्तानी प्रयोजनका लागि',{w:5}),td('संलग्न कागजात संख्या: '+(papers?nepaliDigits(papers):''),{w:4})]));
 out.push(tr([box('क्र.सं.',{bold:true,align:'center'}),box('भुक्तानी पाउनेको नाम',{w:2,bold:true,align:'center'}),box('बैंक खाता नं. / भरपाई नं. / चेक नं.',{w:3,bold:true,align:'center'}),box('मूल्य अभिवृद्धि कर / स्थायी लेखा नम्बर',{w:3,bold:true,align:'center'}),box('भुक्तानी रकम',{w:2,bold:true,align:'center'})]));
 const paid=live.filter(v=>PAID.has(v.type)).map(v=>({v,amount:journalLines(v).filter(l=>isMoney(l.acct)).reduce((a,l)=>a+l.cr-l.dr,0)})).filter(x=>x.amount>0);
 for(const [i,{v,amount}] of paid.entries())out.push(tr([box(nepaliDigits(i+1),{align:'center'}),box(v.party||(v.type==='tds_pay'?'आन्तरिक राजस्व कार्यालय':''),{w:2}),box([v.chequeNo&&'चेक '+v.chequeNo,v.receiptNo].filter(Boolean).join(' / ')||(v.mode==='cash'?'नगद':''),{w:3}),box(v.pan,{w:3}),box('',{w:2,n:amount,align:'right'})]));
 for(let i=paid.length;i<PAYEE_ROWS;i++)out.push(tr([box(''),box('',{w:2}),box('',{w:3}),box('',{w:3}),box('',{w:2})],'blank'));
 const total=paid.reduce((a,x)=>a+x.amount,0);
 out.push(tr([td('',{w:6}),box('जम्मा',{w:3,bold:true,align:'center'}),total?box('',{w:2,n:total,align:'right',bold:true}):box('',{w:2})]));
 const sign=(a,b,c)=>out.push(tr([td(a,{w:4}),td(b,{w:4}),td(c,{w:3})],'signs'));
 sign('तयार गर्ने: '+s.accountant,'पेश गर्ने:','स्वीकृत गर्ने: '+s.headTeacher);sign('मिति:','मिति:','मिति:');sign('दर्जा:','दर्जा:','दर्जा:');
 const sheet=blank?'खाली भौचर':'भौचर '+nepaliDigits(list[0].no)+(list.length>1?'-'+nepaliDigits(list.at(-1).no):'');
 return '<div class="form-page voucher" data-orientation="portrait" data-fit data-sheet="'+esc(sheet)+'"><table><colgroup>'+[5,10,8,22,6.5,8,10,7,9,12,12].map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup><tbody>'+out.join('')+'</tbody></table></div>';
}
export const VOUCHER_CSS='.voucher table{table-layout:fixed;border:1.5px solid #000;font-size:10.5px}.voucher td,.voucher th{overflow-wrap:anywhere;vertical-align:middle;padding:2px 3px;background:none;font-weight:400}.voucher th{font-weight:700}.voucher [data-plain]{border:0}.voucher [data-align=center]{text-align:center}.voucher [data-align=right]{text-align:right}.voucher td[data-align=left]{text-align:left}.voucher .school{font-size:17px}.voucher .title{font-size:20px;font-weight:700;text-decoration:underline}.voucher .void{color:#b00;font-size:14px}.voucher .blank td{height:16px}.voucher .story td{height:36px}.voucher .signs td{padding-top:5px}.form-page{page-break-after:always;break-after:page}.form-page:last-child{page-break-after:auto;break-after:auto}';
