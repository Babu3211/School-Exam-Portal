/** Shared parts of the Class 6, 7 and 8 Mathematics papers: one CDC 2078 grid (12 questions, 50 marks). */
export const P=(m,l,ne,en,a)=>({m,l,ne,en,a});
export const people=[['रमेश','Ramesh'],['सीता','Sita'],['विमला','Bimala'],['हरि','Hari'],['सुनिता','Sunita'],['कमल','Kamal'],['प्रकाश','Prakash'],['गीता','Gita'],['सलिना','Salina'],['राजु','Raju']];
export const gcd=(a,b)=>b?gcd(b,a%b):a,lcm=(a,b)=>a*b/gcd(a,b);
export const fr=(a,b)=>{const g=gcd(Math.abs(a),b);return b/g===1?String(a/g):`[[${a/g}|${b/g}]]`;};
export const set=a=>'{'+a.join(', ')+'}';
export const isPrime=n=>n>1&&[...Array(n).keys()].slice(2).every(d=>n%d);
export const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
/** "2x + y" style terms: list of [coefficient, letters]. */
export const poly=terms=>terms.filter(x=>x[0]).map(([c,v],i)=>(c<0?(i?' – ':'–'):i?' + ':'')+(Math.abs(c)===1&&v?'':Math.abs(c))+v).join('');
/** pool: [Nepali, English, answer] one-mark knowledge questions. */
export const K=(t,pool)=>{const x=t.pick(pool);return P(1,'K',x[0],x[1],x[2]);};
/** slots in the order of the model question of that class. */
export const basicMath=(grade,slots)=>({key:`g${grade}-math`,grade,subject:'math',lang:'both',digits:'en',titleNe:'गणित',titleEn:'Mathematics',fullMarks:50,timeNe:'2 घण्टा',timeEn:'2 hours',allNe:'सबै प्रश्नहरू अनिवार्य छन् । (All the questions are compulsory.)',allEn:'All the questions are compulsory.',showPartMarks:true,
 source:'CDC: गणित विशिष्टीकरण तालिका (कक्षा 6–8) र कक्षा '+grade+' को नमुना प्रश्नपत्र',gridYear:'२०७८',areaNames:true,
 unitNames:{1:'समूह र तथ्याङ्क (Sets and Statistics)',3:'अङ्कगणित (Arithmetic)',4:'क्षेत्रमिति (Mensuration)',5:'बीजगणित (Algebra)',6:'ज्यामिति (Geometry)'},
 grid:{count:12,levels:{K:8,U:12,A:20,H:10},levelTolerance:grade===7?1:0,units:{1:6,3:14,4:5,5:10,6:15},unitTolerance:0},
 sections:[{slots:slots.map(([u,m,...v])=>({u,m,v}))}]});
