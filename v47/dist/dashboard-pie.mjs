// Students by school level, for computer screens. Uses the class counts Home already
// loaded, so it adds no database read. Exact class numbers stay in the bar chart.
export const SCHOOL_LEVELS=Object.freeze([
 {key:'pre',label:'ECD / LKG / UKG',color:'#257de0',has:c=>['ECD','LKG','UKG'].includes(c)},
 {key:'1-5',label:'Class 1–5',color:'#f47230',has:c=>+c>=1&&+c<=5},
 {key:'6-8',label:'Class 6–8',color:'#00b894',has:c=>+c>=6&&+c<=8},
 {key:'9-10',label:'Class 9–10',color:'#f2a600',has:c=>+c>=9&&+c<=10},
 {key:'11-12',label:'Class 11–12',color:'#ee7fac',has:c=>+c>=11&&+c<=12}
]);
const TILT=.6,DEPTH=30;
const darker=hex=>'#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*.68).toString(16).padStart(2,'0')).join('');
export function levelTotals(rows){
 const total=rows.reduce((sum,r)=>sum+r.students,0);
 return SCHOOL_LEVELS.map(level=>{const students=rows.filter(r=>level.has(String(r.classId))).reduce((sum,r)=>sum+r.students,0);return {key:level.key,label:level.label,color:level.color,students,percent:total?students/total*100:0}}).filter(r=>r.students>0);
}
export function renderLevelPie(doc,rows){
 const data=levelTotals(rows),NS='http://www.w3.org/2000/svg';
 if(data.length<2)return null;
 const total=data.reduce((sum,r)=>sum+r.students,0);
 const wrap=doc.createElement('div');wrap.className='level-pie';
 // A tilted disc with a solid front edge. Angles run clockwise from the top, so only 0..PI faces the reader.
 const svg=doc.createElementNS(NS,'svg');svg.setAttribute('viewBox','-104 -64 208 158');svg.setAttribute('role','img');
 svg.setAttribute('aria-label',data.map(r=>r.label+': '+r.students).join(', '));
 const at=(a,drop=0)=>(Math.cos(a)*100).toFixed(2)+' '+(Math.sin(a)*TILT*100+drop).toFixed(2),arc=(from,to,sweep,drop=0)=>'A100 '+TILT*100+' 0 '+(Math.abs(to-from)>Math.PI?1:0)+' '+sweep+' '+at(to,drop);
 const slice=(r,d,fill)=>{const path=doc.createElementNS(NS,'path'),title=doc.createElementNS(NS,'title');path.setAttribute('d',d);path.setAttribute('fill',fill);title.textContent=r.label+': '+r.students+' विद्यार्थी ('+r.percent.toFixed(1)+'%)';path.append(title);return path};
 const edges=[],tops=[];let angle=-Math.PI/2;
 for(const r of data){
  const end=angle+r.students/total*2*Math.PI,from=Math.max(0,angle),to=Math.min(Math.PI,end);
  if(to>from)edges.push(slice(r,'M'+at(from)+arc(from,to,1)+'L'+at(to,DEPTH)+arc(to,from,0,DEPTH)+'Z',darker(r.color)));
  tops.push(slice(r,'M0 0L'+at(angle)+arc(angle,end,1)+'Z',r.color));angle=end;
 }
 svg.append(...edges,...tops);
 const legend=doc.createElement('table');legend.className='level-pie-legend';const body=doc.createElement('tbody');
 for(const r of data){
  const tr=doc.createElement('tr'),name=doc.createElement('th'),key=doc.createElement('i'),count=doc.createElement('td'),share=doc.createElement('td');
  name.scope='row';key.style.background=r.color;name.append(key,r.label);count.textContent=String(r.students);share.textContent=r.percent.toFixed(1)+'%';tr.append(name,count,share);body.append(tr);
 }
 legend.append(body);wrap.append(svg,legend);return wrap;
}
