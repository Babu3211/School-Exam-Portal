/** Small line drawings used by CDC-style questions. Pure SVG strings, no user input. */
const svg=(w,h,b)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" fill="none" stroke="#000" stroke-width="1.3" font-family="'Times New Roman',serif" font-size="13" role="img">${b}</svg>`;
const T=(x,y,s,a='middle')=>`<text x="${x}" y="${y}" text-anchor="${a}" fill="#000" stroke="none">${s}</text>`;
const L=(a,b,c,d,x='')=>`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" ${x}/>`;
const dash='stroke-dasharray="4 3"';
const arrow='<defs><marker id="ar" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="#000" stroke="none"/></marker></defs>';
const res=(x,y,label)=>`<path d="M${x} ${y}l4 -6l6 12l6 -12l6 12l6 -12l6 12l4 -6"/>`+T(x+19,y-11,label);
const cell=(x,y,label)=>L(x-4,y-10,x-4,y+10)+L(x+4,y-5,x+4,y+5,'stroke-width="3"')+T(x,y+24,label);
export const figures={
 cylinder:({r='',h=''})=>svg(110,130,`<ellipse cx="50" cy="20" rx="34" ry="10"/><path d="M16 20V108A34 10 0 0 0 84 108V20"/><path d="M16 108A34 10 0 0 1 84 108" ${dash}/>`+(r?L(50,20,84,20)+T(66,16,r):'')+(h?T(90,68,h,'start'):'')),
 prism:({side='',len=''})=>svg(190,110,`<path d="M10 90L40 25L70 90Z"/><path d="M40 25L150 10L180 75L70 90"/><path d="M10 90L120 75L150 10M120 75L180 75" ${dash}/>`+T(40,105,side)+T(132,100,len)),
 box:({l='',b='',h=''})=>svg(190,120,`<path d="M10 40H130V105H10ZM10 40L45 12H165L130 40M165 12V77L130 105"/>`+T(70,118,l)+T(160,102,b)+T(172,48,h,'start')),
 rhombus:({n=['A','B','C','D']})=>svg(130,130,`<path d="M12 65L65 12L118 65L65 118Z"/>`+L(12,65,118,65)+L(65,12,65,118)+T(5,69,n[0])+T(65,129,n[1])+T(124,69,n[2])+T(65,10,n[3])),
 parallelogram:({n=['A','B','C','D'],a='',c=''})=>svg(180,105,`<path d="M15 85H125L160 20H50Z"/>`+T(8,97,n[0])+T(130,98,n[1])+T(168,18,n[2])+T(44,15,n[3])+T(38,80,a)+T(136,36,c)),
 chord:({n=['A','B','P','O']})=>svg(130,130,`<circle cx="65" cy="62" r="52"/>`+L(20,88,110,88)+L(65,62,65,88)+L(65,62,20,88)+L(65,62,110,88)+'<path d="M65 82h6v6"/>'+T(65,55,n[3])+T(11,97,n[0])+T(119,97,n[1])+T(65,103,n[2])),
 right:({n=['P','Q','R'],ang='θ'})=>svg(140,110,`<path d="M20 12V90H120Z"/><path d="M20 82h8v8"/><path d="M98 90A22 22 0 0 1 103 77"/>`+T(12,12,n[0])+T(12,102,n[1])+T(128,100,n[2])+T(88,86,ang)),
 exterior:({n=['A','B','C','D']})=>svg(180,110,`<path d="M15 90L60 15L105 90M15 90H170"/>`+T(60,11,n[0])+T(10,104,n[1])+T(105,104,n[2])+T(172,104,n[3])),
 dtgraph:({pts,xl='Time (s)',yl='Displacement (m)',xs,ys})=>{
  const X=v=>42+v/xs.at(-1)*170,Y=v=>125-v/ys.at(-1)*105;
  return svg(240,165,L(42,125,222,125)+L(42,125,42,8)+xs.map(v=>L(X(v),125,X(v),122)+T(X(v),139,v)).join('')+ys.map(v=>(v?L(42,Y(v),212,Y(v),'stroke-width=".4" '+dash):'')+T(37,Y(v)+4,v,'end')).join('')+`<polyline points="${pts.map(p=>X(p[0])+','+Y(p[1])).join(' ')}" stroke-width="2"/>`+T(130,156,xl)+`<g transform="translate(11 68) rotate(-90)">${T(0,0,yl)}</g>`);},
 series:({r1,r2,v})=>svg(190,115,L(20,25,45,25)+res(45,25,r1)+L(83,25,105,25)+res(105,25,r2)+L(143,25,170,25)+L(170,25,170,85)+L(170,85,99,85)+cell(95,85,v)+L(91,85,20,85)+L(20,85,20,25)),
 parallel:({r1,r2,v})=>svg(190,140,L(20,20,20,110)+L(170,20,170,110)+L(20,20,76,20)+res(76,20,r1)+L(114,20,170,20)+L(20,62,76,62)+res(76,62,r2)+L(114,62,170,62)+L(20,110,91,110)+cell(95,110,v)+L(99,110,170,110)),
 atom:({sym,shells})=>svg(170,170,'<circle cx="85" cy="85" r="15"/>'+T(85,89,sym)+shells.map((n,i)=>{const r=32+i*17;return `<circle cx="85" cy="85" r="${r}"/>`+Array.from({length:n},(_,k)=>{const a=(k/n)*2*Math.PI-Math.PI/2;return `<circle cx="${85+r*Math.cos(a)}" cy="${85+r*Math.sin(a)}" r="3" fill="#000"/>`;}).join('');}).join('')),
 chain:({n})=>svg(Math.max(300,n.length*88),30,arrow+n.map((s,i)=>T(40+i*88,19,s)+(i<n.length-1?L(68+i*88,15,96+i*88,15,'marker-end="url(#ar)"'):'')).join('')),
 web:({n})=>{const p=[[130,150],[45,100],[130,100],[215,100],[85,50],[185,50],[135,14]];
  const e=[[0,1],[0,2],[0,3],[1,4],[2,4],[2,5],[3,5],[4,6],[5,6]];
  return svg(270,165,arrow+e.map(([a,b])=>L(p[a][0],p[a][1]-13,p[b][0],p[b][1]+5,'marker-end="url(#ar)"')).join('')+n.map((s,i)=>T(p[i][0],p[i][1],s)).join(''));},
 pulley:()=>svg(110,150,L(15,8,95,8,'stroke-width="3"')+L(55,8,55,28)+'<circle cx="55" cy="48" r="20"/><circle cx="55" cy="48" r="2" fill="#000"/>'+L(35,48,35,105)+L(75,48,90,120)+'<rect x="22" y="105" width="26" height="22"/>'+T(35,143,'Load')+T(92,134,'Effort')),
 watergraph:()=>svg(210,150,L(30,125,195,125)+L(30,125,30,10)+'<path d="M35 45C60 110 75 112 90 108C125 95 150 65 180 25"/>'+L(76,109,76,125,dash)+[[35,0],[76,4],[118,8],[160,12]].map(([x,v])=>T(x,139,v)).join('')+T(120,149,'Temperature (°C)')+`<text transform="translate(18 75) rotate(-90)" text-anchor="middle" fill="#000" stroke="none">Volume</text>`),
 transformer:({p=4,s=8})=>svg(200,130,`<path d="M50 15H150V115H50ZM75 38H125V92H75Z"/>`+Array.from({length:p},(_,i)=>`<path d="M46 ${44+i*(42/Math.max(1,p-1))}H79"/>`).join('')+Array.from({length:s},(_,i)=>`<path d="M121 ${44+i*(42/Math.max(1,s-1))}H154"/>`).join('')+L(15,44,46,44)+L(15,86,46,86)+L(154,44,185,44)+L(154,86,185,86)+T(20,70,'P')+T(180,70,'S')),
 solenoid:()=>svg(220,110,'<rect x="10" y="38" width="62" height="20"/>'+L(41,38,41,58)+T(24,53,'N')+T(57,53,'S')+Array.from({length:7},(_,i)=>`<ellipse cx="${105+i*13}" cy="48" rx="7" ry="24"/>`).join('')+'<path d="M100 66V92H132M156 92H188V66"/><circle cx="144" cy="92" r="12"/>'+T(144,97,'G')),
 conceptmap:({n})=>svg(330,60,arrow+n.map((s,i)=>`<rect x="${4+i*112}" y="16" width="86" height="28"/>`+T(47+i*112,35,s)+(i<n.length-1?L(90+i*112,30,115+i*112,30,'marker-end="url(#ar)"'):'')).join('')),
 venn3:({n=['A','B','C']})=>svg(170,140,`<rect x="4" y="4" width="162" height="132"/><circle cx="65" cy="55" r="36"/><circle cx="105" cy="55" r="36"/><circle cx="85" cy="90" r="36"/>`+T(15,20,'U')+T(36,24,n[0])+T(134,24,n[1])+T(124,122,n[2]))
};
export const drawFigure=f=>f&&figures[f.type]?figures[f.type](f):'';
