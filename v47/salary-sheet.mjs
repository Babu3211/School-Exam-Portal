// The salary sheet (तलवी भरपाइ): the columns of the school's earlier system, of which each school shows
// the ones it needs. Showing or hiding a column never changes the calculation.
import {money} from './salary-calc.mjs?v=payroll-8';

const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ADD='थप रकम',MONTH='१ महिना कट्टी',PERIOD='अवधि कट्टी';
// k: key, h: heading, g: group heading, x: Excel heading, text: not an amount, split: one line per rate after a
// promotion, sum: has a total, off: shown only when chosen.
export const SHEET_COLUMNS=Object.freeze([
 {k:'rank',h:'दर्जा',x:'दर्जा',text:true},
 {k:'post',h:'पद',x:'पद',text:true,off:true},{k:'account',h:'खाता नं.',x:'खाता नं.',text:true,off:true},{k:'pan',h:'PAN',x:'PAN',text:true,off:true},{k:'partialDays',h:'दिन',x:'दिन',plain:true,off:true},
 {k:'scale',h:'तलब स्केल',x:'तलब स्केल',split:true},{k:'gradeCount',h:'ग्रेड',x:'ग्रेड',split:true,plain:true},{k:'gradeAmount',h:'ग्रेड रकम',x:'ग्रेड रकम',split:true},{k:'gradeInclusiveBasic',h:'जम्मा',x:'जम्मा',split:true},
 {k:'epfAdd',h:'क.सं.को.',g:ADD,x:'क.सं.को थप',split:true},{k:'insAdd',h:'बिमा',g:ADD,x:'बिमा थप',split:true},{k:'ssfAdd',h:'सा.सु.को.',g:ADD,x:'सा.सु.को थप',split:true,off:true},{k:'incAdd',h:'प्रोत्साहन',g:ADD,x:'प्रोत्साहन थप',split:true},
 {k:'mahangi',h:'महँगी',x:'महँगी'},{k:'ht',h:'प्र.अ.',x:'प्र.अ.'},{k:'local',h:'स्थानीय',x:'स्थानीय'},{k:'incentive',h:'प्रोत्साहन',x:'प्रोत्साहन भत्ता',split:true},
 {k:'monthlyGross',h:'मासिक कुल',x:'मासिक कुल',sum:true},
 {k:'epfDedMonthly',h:'क.सं.को.',g:MONTH,x:'क.सं.को (१ महिना)',sum:true},{k:'citDedMonthly',h:'ना.ल.को',g:MONTH,x:'ना.ल.को (१ महिना)',sum:true},{k:'insDedMonthly',h:'बिमा',g:MONTH,x:'बिमा (१ महिना)',sum:true},{k:'ssfDedMonthly',h:'सा.सु.को.',g:MONTH,x:'सा.सु.को (१ महिना)',sum:true,off:true},
 {k:'epfPeriod',h:'क.सं.को.',g:PERIOD,x:'क.सं.को अवधि',sum:true},{k:'citPeriod',h:'ना.ल.को',g:PERIOD,x:'ना.ल.को अवधि',sum:true},{k:'insPeriod',h:'बिमा',g:PERIOD,x:'बिमा अवधि',sum:true},{k:'ssfPeriod',h:'सा.सु.को.',g:PERIOD,x:'सा.सु.को अवधि',sum:true,off:true},{k:'periodTotalDed',h:'जम्मा',g:PERIOD,x:'जम्मा कट्टी',sum:true},
 {k:'festivalAllowance',h:'चाडपर्व',x:'चाडपर्व/पोशाक',sum:true},{k:'taxableGross',h:'कर सहित',x:'कर सहित',sum:true},{k:'taxAmount',h:'सा.सु. कर',x:'सा.सु. कर',sum:true},{k:'advanceDed',h:'पेश्की',x:'पेश्की',sum:true},
 {k:'netPayable',h:'खुद पाउने',x:'खुद',sum:true,must:true},{k:'sign',h:'हस्ताक्षर',sign:true}]);
export const DEFAULT_SIGNS=Object.freeze(['तयार गर्ने','लेखापाल','प्रधानाध्यापक']);
export const defaultKeys=()=>SHEET_COLUMNS.filter(c=>!c.off).map(c=>c.k);

// Saved choice: {columns:[key…],signs:[text…]}; anything left out means the usual sheet.
export function cleanSheet(v){
 const out={},usual=defaultKeys();
 if(Array.isArray(v?.columns)){const keys=SHEET_COLUMNS.filter(c=>c.must||v.columns.includes(c.k)).map(c=>c.k);if(keys.join()!==usual.join())out.columns=keys}
 if(Array.isArray(v?.signs)){const signs=v.signs.slice(0,4).map(s=>String(s??'').trim().slice(0,40)).filter(Boolean);if(signs.join('\n')!==DEFAULT_SIGNS.join('\n'))out.signs=signs}
 return Object.keys(out).length?out:null;
}
export const sheetKeys=sheet=>sheet?.columns??defaultKeys();
export const sheetSigns=sheet=>sheet?.signs??DEFAULT_SIGNS;
const shown=sheet=>{const keys=new Set(sheetKeys(sheet));return SHEET_COLUMNS.filter(c=>c.must||keys.has(c.k))};
const heading=(c,festival)=>c.k==='festivalAllowance'&&festival==='dress'?'पोशाक':c.h;
export const columnName=(c,festival)=>(c.g?c.g+': ':'')+heading(c,festival);
const sumOf=(rows,k)=>rows.reduce((a,t)=>a+(Number(t[k])||0),0);
// Columns in which nobody has an amount this time.
export const emptyColumns=(rows,sheet)=>shown(sheet).filter(c=>!c.text&&!c.must&&!c.sign&&rows.every(t=>!Number(t[c.k]))).map(c=>c.k);
// Hidden parts of the pay that somebody has: without them the shown figures do not add up.
export const hiddenAmounts=(rows,sheet)=>{const keys=new Set(sheetKeys(sheet));return SHEET_COLUMNS.filter(c=>['mahangi','ht','local','incentive','festivalAllowance','taxAmount','advanceDed','periodTotalDed','ssfAdd','ssfPeriod'].includes(c.k)&&!keys.has(c.k)&&rows.some(t=>Number(t[c.k])))};

export function sheetTable(rows,sheet,festival=''){
 const cols=shown(sheet),grouped=cols.some(c=>c.g),span=grouped?' rowspan="2"':'',tint={netPayable:'#fef9c3',sign:'#dbeafe'};
 const shade=c=>tint[c.k]?' style="background:'+tint[c.k]+'"':'';
 let first='<th'+span+'>क्र.सं.</th><th'+span+'>नाम थर</th>',second='';
 cols.forEach((c,i)=>{
  if(!c.g){first+='<th'+span+shade(c)+'>'+heading(c,festival)+'</th>';return}
  second+='<th>'+c.h+'</th>';
  if(cols[i-1]?.g!==c.g)first+='<th colspan="'+cols.filter(x=>x.g===c.g).length+'" style="text-align:center">'+c.g+'</th>';
 });
 const figure=(c,v)=>c.plain?esc(v):money(v);
 const cell=(c,t)=>c.sign?'<td style="min-width:60px"></td>':c.text?'<td style="white-space:nowrap">'+esc(t[c.k]||'-')+'</td>':c.must?'<td class="n"><b>'+money(t[c.k])+'</b></td>':
  '<td class="n">'+(c.split&&t.rateSplit?t.rateSplit.segments.map(s=>figure(c,s.calc[c.k])).join('<br>'):figure(c,t[c.k]))+'</td>';
 const body=rows.map((t,i)=>'<tr><td>'+(i+1)+'</td><td class="who">'+esc(t.name)+'</td>'+cols.map(c=>cell(c,t)).join('')+'</tr>').join('')||'<tr><td colspan="'+(cols.length+2)+'">कुनै कर्मचारी समावेश छैन।</td></tr>';
 const lead=cols.findIndex(c=>c.sum),foot='<tr><th colspan="'+(lead+2)+'">जम्मा</th>'+cols.slice(lead).map(c=>c.sum?'<td class="n">'+(c.must?'<b>'+money(sumOf(rows,c.k))+'</b>':money(sumOf(rows,c.k)))+'</td>':'<td></td>').join('')+'</tr>';
 // Fewer columns leave room for larger letters on the printed page.
 const size=cols.length>28?7:cols.length>23?8:cols.length>17?9.5:11;
 return '<table class="sheet lines" style="--print:'+size+'px"><thead><tr>'+first+'</tr>'+(grouped?'<tr>'+second+'</tr>':'')+'</thead><tbody>'+body+'</tbody><tfoot>'+foot+'</tfoot></table>';
}
export const signsHtml=sheet=>'<table style="border:0;margin-top:40px;width:100%"><tr>'+sheetSigns(sheet).map(x=>'<td style="border:0;text-align:center">.....................<br>'+esc(x)+'</td>').join('')+'</tr></table>';
export function sheetExcel(rows,sheet){
 const cols=shown(sheet).filter(c=>!c.sign);
 return {headers:['SN','नाम',...cols.map(c=>c.x)],rows:rows.map((t,i)=>[i+1,t.name,...cols.map(c=>c.text?t[c.k]??'':Math.round((Number(t[c.k])||0)*100)/100)])};
}
