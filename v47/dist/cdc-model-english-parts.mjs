/** Question shapes shared by the Class 9 and Class 10 English papers (same CDC question frame). */
export const S=(u,m,...v)=>({u,m,v});
export const five='5 × 1 = 5',abc='abcdefghij';
export const askPart=(list,letter)=>({m:5,letter,en:'Answer the following questions.',mark:five,items:list.map(x=>x[0]),a:list.map((x,i)=>abc[i]+'. '+x[1]).join('   ')});
export const matchPart=(pairs,extra,letter,vocab)=>t=>{
 const right=t.shuffle([...pairs.map(x=>x[1]),extra]),ro=['i','ii','iii','iv','v','vi'];
 return {m:5,letter,en:vocab?'Match the words from the text in Column A with their meanings in Column B. There is one extra meaning.':'Match the information that begins in Column A with its correct ending in Column B. There is one extra ending that you may not use.',mark:five,
  table:{plain:true,head:['Column A','Column B'],rows:right.map((r,i)=>[pairs[i]?abc[i]+'. '+pairs[i][0]:'',ro[i]+'. '+r])},a:pairs.map((p,i)=>abc[i]+' – '+ro[right.indexOf(p[1])]).join(', ')};};
export const fillPart=(list,letter)=>({m:5,letter,en:'Fill in the blanks with the correct words from the text above.',mark:five,items:list.map(x=>x[0]),a:list.map((x,i)=>abc[i]+'. '+x[1]).join('   ')});
export const tfPart=(list,letter)=>({m:5,letter,en:"Write 'True' for the true statements and 'False' for the false ones.",mark:five,items:list.map(x=>x[0]),a:list.map((x,i)=>abc[i]+'. '+(x[1]?'True':'False')).join('   ')});
export const mcqPart=list=>t=>{const ro=['i','ii','iii','iv'];const q=list.map(x=>[x[0],t.shuffle(x.slice(1)),x[1]]);
 return {m:5,en:'Choose the correct answer.',mark:five,items:q.map(x=>x[0]),itemOptions:q.map(x=>x[1]),a:q.map((x,i)=>abc[i]+' – '+ro[x[1].indexOf(x[2])]).join(', ')};};
export const read=(title,passage,by,...parts)=>t=>({en:'Read the text given below and do the tasks.',passageTitle:title,passage,by,parts:parts.map(p=>typeof p==='function'?p(t):p)});
export const poem=(title,lines,by,q)=>read(title,lines.join('\n'),by,mcqPart(q));
export const write=(en,clues,a)=>({en,clues,a});
export const guided='Format (1); use of all clues (2); language and accuracy (2)';

/** count sentences from the grammar pools in turn; only(list) keeps the ticked pools (fewer sentences when they are short). */
export const fromPools=(pools,count,each,make)=>{
 const size=Math.min(count,pools.reduce((n,p)=>n+p.length,0));
 const f=t=>{const bag=pools.map(t.shuffle),q=[];for(let i=0;q.length<size;i++){const x=bag[i%bag.length].pop();if(x)q.push(x);}return {...make(q,t),mark:`${size} × ${each} = ${size*each}`};};
 return Object.assign(f,{marks:size*each,only:list=>fromPools(list.map(i=>pools[i]),count,each,make)});};
export const grammar=(...pools)=>fromPools(pools,6,1,q=>{return {en:'Reproduce the following sentences as instructed in the brackets.',items:q.map(x=>x[0]),a:q.map((x,i)=>abc[i]+'. '+x[1]).join('   ')};});
export const cloze=(text,...gaps)=>{let i=0;return {en:'Choose and copy the best answer for the numbered blanks below. Rewriting is not compulsory.',mark:'10 × 0.5 = 5',
 passage:text.replace(/#/g,()=>{const g=gaps[i];return '('+abc[i++]+') ............ ('+g[0]+')';}),a:gaps.map((g,j)=>abc[j]+'. '+g[1]).join('   ')};};

