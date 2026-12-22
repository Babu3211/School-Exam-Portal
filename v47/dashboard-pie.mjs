// Students by school level, for computer screens. Uses the class counts Home already
// loaded, so it adds no database read. Exact class numbers stay in the bar chart.
export const SCHOOL_LEVELS=Object.freeze([
 {key:'pre',label:'ECD / LKG / UKG',color:'#257de0',has:c=>['ECD','LKG','UKG'].includes(c)},
 {key:'1-5',label:'Class 1–5',color:'#f47230',has:c=>+c>=1&&+c<=5},
 {key:'6-8',label:'Class 6–8',color:'#00b894',has:c=>+c>=6&&+c<=8},
 {key:'9-10',label:'Class 9–10',color:'#f2a600',has:c=>+c>=9&&+c<=10},
 {key:'11-12',label:'Class 11–12',color:'#ee7fac',has:c=>+c>=11&&+c<=12}
]);
export function levelTotals(rows){
 const total=rows.reduce((sum,r)=>sum+r.students,0);
 return SCHOOL_LEVELS.map(level=>{const students=rows.filter(r=>level.has(String(r.classId))).reduce((sum,r)=>sum+r.students,0);return {key:level.key,label:level.label,color:level.color,students,percent:total?students/total*100:0}}).filter(r=>r.students>0);
}
export function renderLevelPie(doc,rows){
 const data=levelTotals(rows),NS='http://www.w3.org/2000/svg';
 if(data.length<2)return null;
 const total=data.reduce((sum,r)=>sum+r.students,0);
 const wrap=doc.createElement('div');wrap.className='level-pie';
 const svg=doc.createElementNS(NS,'svg');svg.setAttribute('viewBox','-104 -104 208 208');svg.setAttribute('role','img');
 svg.setAttribute('aria-label',data.map(r=>r.label+': '+r.students).join(', '));
 let angle=-Math.PI/2;const at=(a,r)=>(Math.cos(a)*r).toFixed(2)+' '+(Math.sin(a)*r).toFixed(2);
 for(const r of data){
  const size=r.students/total*2*Math.PI,end=angle+size,path=doc.createElementNS(NS,'path'),title=doc.createElementNS(NS,'title');
  path.setAttribute('d','M0 0L'+at(angle,100)+'A100 100 0 '+(size>Math.PI?1:0)+' 1 '+at(end,100)+'Z');path.setAttribute('fill',r.color);
  title.textContent=r.label+': '+r.students+' विद्यार्थी ('+r.percent.toFixed(1)+'%)';path.append(title);svg.append(path);angle=end;
 }
 const legend=doc.createElement('table');legend.className='level-pie-legend';const body=doc.createElement('tbody');
 for(const r of data){
  const tr=doc.createElement('tr'),name=doc.createElement('th'),key=doc.createElement('i'),count=doc.createElement('td'),share=doc.createElement('td');
  name.scope='row';key.style.background=r.color;name.append(key,r.label);count.textContent=String(r.students);share.textContent=r.percent.toFixed(1)+'%';tr.append(name,count,share);body.append(tr);
 }
 legend.append(body);wrap.append(svg,legend);return wrap;
}
