/** A paper from the taught part only, for any full marks (Classes 6–10).
 * The model question's groups, question types, order and marks per question stay. Only the number of
 * questions changes, in proportion, until the marks are exactly the chosen full marks. The CDC Grid
 * shares of the ticked areas and of the cognitive levels are the target. customSpec() returns an
 * ordinary spec, so the usual builder, printing, Word file and recount are used as they are. */
import {LEVELS,seededRandom,tools} from './cdc-model-engine.mjs';
import {allTopics,byUnit,openVariants} from './cdc-model-topics.mjs';
const DRAWS=4,sum=a=>a.reduce((x,y)=>x+y,0),same=(a,b)=>Math.abs(a-b)<1e-9;
const levelsOf=(q,level,m)=>{const o={K:0,U:0,A:0,H:0};if(q.parts?.some(p=>p.l))for(const p of q.parts)o[p.l]+=p.m;else if(level)o[level]+=m;return o;};
/** Words of a question, to keep the same fact from being asked twice. */
const words=q=>new Set(((q.ne||q.en||'')+' '+(q.parts||[]).map(p=>p.ne||'').join(' ')).replace(/\[\[|\]\]|[।?.,:;|()'"‘’“”–]/g,' ').split(/\s+/).filter(x=>x.length>2));
const alike=(a,b)=>{if(!a.size||!b.size)return 0;let n=0;for(const x of a)if(b.has(x))n++;return n/Math.min(a.size,b.size);};

/** Marks a question can have when its last parts (or sentences) are left out. */
function cuts(q,m){
 const out=[];let n=0;
 if(q.parts&&!q.choose&&!q.partsHead)for(const p of q.parts.slice(0,-1))out.push(n+=p.m);
 else if(q.items?.length===m&&typeof q.a==='string'&&q.a.split('   ').length===m)for(let i=2;i<m;i++)out.push(i);
 else if(q.partsHead&&q.parts?.every(p=>p.m===1))for(let i=2;i<q.parts.length;i++)out.push(i);
 return out;
}
function cut(q,m,full){
 if(same(m,full))return q;
 if(q.parts){const parts=[];let n=0;for(const p of q.parts){if(n>=m-1e-9)break;parts.push(p);n+=p.m;}return {...q,parts,mark:q.mark?String(m):undefined};}
 return {...q,items:q.items.slice(0,m),a:q.a.split('   ').slice(0,m).join('   '),mark:`${m} × 1 = ${m}`};
}
const shares=spec=>{
 const slots=spec.sections.flatMap(s=>s.slots),levels=spec.grid.levels;
 return {slots,levels:levels&&Object.fromEntries(LEVELS.map(l=>[l,levels[l]/spec.fullMarks]))};
};

// ── Science, Social Studies, Creative Arts: separate questions of a few types ──
function typedPool(spec,more,chosen){
 const pool=[];let index=0;
 spec.sections.forEach((s,sec)=>s.slots.forEach(slot=>{const i=index++;for(const v of openVariants(spec,i,slot,chosen))pool.push({id:i+'.'+v.id,near:'s'+i,sec,u:slot.u,l:slot.l,t:slot.t,m:slot.m,q:v.q});}));
 const secOf=Object.fromEntries(spec.sections.map((s,i)=>[s.slots[0].t,i]));
 (more||[]).forEach((x,i)=>{if(chosen.has('unit-'+x.u)){const sec=secOf[x.t];pool.push({id:'x'+x.u+x.t+x.l+(x.id??i),near:'x'+i,sec,u:x.u,l:x.l,t:x.t,m:spec.sections[sec].slots[0].m,q:x.q});}});
 for(const x of pool)x.words=words(typeof x.q==='function'?{}:x.q);
 return pool;
}
/** Number of questions of every type: exact total, as near the model's shares as the questions allow. */
function typeCounts(spec,cap,full){
 const kinds=spec.sections.map((s,i)=>({m:s.slots[0].m,want:sum(s.slots.map(q=>q.m))/spec.fullMarks*full,cap:cap[i]}));let best=null;
 const walk=(i,left,list,cost)=>{
  if(best&&cost>=best.cost)return;
  const k=kinds[i];
  if(i===0){const c=left/k.m;if(Number.isInteger(c)&&c<=k.cap){const d=left-k.want,total=cost+d*d/k.want;if(!best||total<best.cost)best={cost:total,list:[c,...list]};}return;}
  for(let c=0;c<=k.cap&&c*k.m<=left;c++){const d=c*k.m-k.want;walk(i-1,left-c*k.m,[c,...list],cost+d*d/k.want);}
 };
 walk(kinds.length-1,full,[],0);
 return best&&{list:best.list,far:sum(best.list.map((c,i)=>Math.abs(c*kinds[i].m-kinds[i].want)))/2};
}
function typedPaper(spec,pool,full,t,used){
 const max=sum(pool.map(x=>x.m)),counts=full<=max&&typeCounts(spec,spec.sections.map((_,i)=>pool.filter(x=>x.sec===i).length),full);
 if(!counts)return {max};
 const {slots,levels}=shares(spec),units=[...new Set(pool.map(x=>x.u))],weight=u=>sum(slots.filter(q=>q.u===u).map(q=>q.m));
 const all=sum(units.map(weight)),want=Object.fromEntries(units.map(u=>[u,weight(u)/all*full])),order=counts.list.map((_,i)=>i).sort((a,b)=>spec.sections[b].slots[0].m-spec.sections[a].slots[0].m);
 let best=null;
 for(let run=0;run<30;run++){
  const has=Object.fromEntries(units.map(u=>[u,0])),lv={K:0,U:0,A:0,H:0},near={},taken=[];let cost=0;
  for(const sec of order){
   const need=Object.fromEntries(LEVELS.map(l=>[l,spec.sections[sec].slots.filter(q=>q.l===l).length/spec.sections[sec].slots.length*counts.list[sec]]));
   for(let c=0;c<counts.list[sec];c++){
    let pick=null,low=Infinity;
    for(const x of pool){
     if(x.sec!==sec||taken.includes(x))continue;
     let s=(has[x.u]+x.m-want[x.u])*3/Math.max(want[x.u],2)-need[x.l]*1.2+(near[x.near]||0)*2+(used.has(x.id)?1.5:0)+t.rng()*.9;
     if(s<low){let like=0;for(const y of taken)like=Math.max(like,alike(x.words,y.words));if(like>.6)s+=like*6;}
     if(s<low){low=s;pick=x;}
    }
    taken.push(pick);has[pick.u]+=pick.m;lv[pick.l]+=pick.m;need[pick.l]--;near[pick.near]=(near[pick.near]||0)+1;
   }
  }
  for(const u of units)cost+=(has[u]-want[u])**2/Math.max(want[u],1)+(has[u]?0:30);
  for(const l of LEVELS)if(levels[l])cost+=(lv[l]-levels[l]*full)**2/Math.max(levels[l]*full,1);
  cost+=sum(Object.values(near).map(n=>(n-1)*1.5))+taken.filter(x=>used.has(x.id)).length*.4;
  taken.forEach((x,i)=>{for(let j=0;j<i;j++)if(alike(x.words,taken[j].words)>.6)cost+=4;});
  if(!best||cost<best.cost)best={cost,taken};
 }
 const place=l=>LEVELS.indexOf(l);
 const lists=spec.sections.map((_,i)=>best.taken.filter(x=>x.sec===i).sort((a,b)=>a.u-b.u||place(a.l)-place(b.l)));
 // A question with changing numbers gets its numbers here, never the same ones twice.
 const asked=new Set();
 for(const list of lists)for(const [i,x] of list.entries()){
  let q;for(let k=0;k<40;k++){q=typeof x.q==='function'?x.q(t):x.q;if(!asked.has(whole(q)))break;}
  if(asked.has(whole(q)))return {max,retry:true};
  asked.add(whole(q));list[i]={...x,q};
 }
 return {max,lists,far:counts.far,ids:best.taken.map(x=>x.id)};
}

// ── Mathematics, Nepali, English: every question of the model has its own form ──
function areaPool(spec,chosen,t){
 return shares(spec).slots.map((slot,index)=>{
  const open=openVariants(spec,index,slot,chosen).map(v=>{
   const live=typeof v.q==='function'&&!v.q.tag,sample=typeof v.q==='function'?v.q(t):v.q,m=v.m??(sample.parts&&sample.either===undefined&&spec.subject==='nepali'?sum(sample.parts.map(p=>p.m)):slot.m);
   return {...v,live,m,sample,cuts:cuts(sample,m)};
  });
  // Generators give new numbers each time; a fixed question is used once.
  const cap=open.some(v=>v.live)?DRAWS:Math.min(DRAWS,free(open).length);
  return {index,slot,open,cap,m:open.length?Math.max(...open.map(v=>v.m)):0};
 });
}
/** The whole printed question, so that no question is printed twice. */
const whole=q=>JSON.stringify([q.ne,q.en,q.lines,q.passage,q.parts,q.items,q.either,q.table,q.fig]);
/** Longest list of variants that share no text. */
function free(open){const seen=new Set(),out=[];for(const v of open)if(!v.uses.some(x=>seen.has(x))){v.uses.forEach(x=>seen.add(x));out.push(v);}return out;}
function areaCounts(spec,pool,full,t){
 const open=pool.filter(p=>p.cap),total=sum(open.map(p=>p.m)),{levels}=shares(spec);
 const area={};for(const p of open)area[p.slot.u]=(area[p.slot.u]||0)+p.m/total*full;
 let best=null;
 for(let run=0;run<1500;run++){
  const n=new Map(open.map(p=>[p,0])),got={},noise=run?t.rng()*(run<500?2.5:14):0;const short=new Map();let left=full;
  while(left>1e-9){
   let pick=null,low=Infinity;
   for(const p of open){if(n.get(p)>=p.cap||p.m>left+1e-9||short.has(p))continue;const s=n.get(p)*4+((got[p.slot.u]||0)+p.m-area[p.slot.u])/area[p.slot.u]+t.rng()*noise;if(s<low){low=s;pick=p;}}
   // Marks that whole questions cannot reach: at most two questions get fewer parts.
   if(!pick||left<12&&run%3===2&&t.rng()<.4){
    if(short.size>1)break;
    const at=open.filter(p=>n.get(p)<p.cap&&!short.has(p)).flatMap(p=>[...new Set(p.open.flatMap(v=>v.cuts))].filter(c=>c<left+1e-9).map(c=>({p,c}))),exact=at.filter(x=>same(x.c,left)),list=exact.length?exact:at;
    if(!list.length)break;
    const {p,c}=list.sort((a,b)=>n.get(a.p)-n.get(b.p))[Math.floor(t.rng()*(exact.length?Math.min(3,list.length):list.length))];
    short.set(p,c);n.set(p,n.get(p)+1);got[p.slot.u]=(got[p.slot.u]||0)+c;left-=c;continue;
   }
   n.set(pick,n.get(pick)+1);got[pick.slot.u]=(got[pick.slot.u]||0)+pick.m;left-=pick.m;
  }
  if(left>1e-9)continue;
  let cost=short.size*1.5;
  for(const u of Object.keys(area))cost+=((got[u]||0)-area[u])**2/Math.max(area[u],1);
  const r=full/total;for(const p of open)cost+=Math.max(0,Math.abs(n.get(p)-r)-.99)*6;
  if(levels){const lv={K:0,U:0,A:0,H:0};for(const p of open){const x=levelsOf(p.open[0].sample,null,p.m);for(const l of LEVELS)lv[l]+=x[l]*n.get(p);}for(const l of LEVELS)cost+=(lv[l]-levels[l]*full)**2/Math.max(levels[l]*full,1)*.3;}
  if(!best||cost<best.cost)best={cost,n,short};
  if(best.cost<.01)break;
 }
 return best;
}
function areaPaper(spec,pool,full,t,used){
 const max=sum(pool.map(p=>p.cap*p.m)),plan=full<=max&&areaCounts(spec,pool,full,t);
 if(!plan)return {max};
 const ids=[],lessons=new Map(),list=[],asked=new Set();
 for(const p of pool){
  const n=plan.n.get(p)||0,taken=new Set(),shown=[];
  for(let k=0;k<n;k++){
   const cutHere=plan.short.has(p)&&k===n-1,need=cutHere?plan.short.get(p):p.m;
   const fits=p.open.filter(v=>(v.live||!v.uses.some(x=>taken.has(x)))&&(cutHere?v.cuts.some(c=>same(c,need)):same(v.m,need)));
   const rest=n-k-1,ok=v=>{if(!rest||v.live)return true;const blocked=new Set([...taken,...v.uses]);return free(p.open.filter(x=>same(x.m,p.m)&&!x.uses.some(y=>blocked.has(y)))).length>=Math.min(rest,1);};
   const score=v=>(used.has(p.index+'.'+v.id)?2:0)+sum((v.q.tag||[]).map(x=>(lessons.get(x)||0)*3))+(ok(v)?0:9)+(v.live&&taken.has(v.id)?1:0)+t.rng();
   const v=fits.map(x=>[score(x),x]).sort((a,b)=>a[0]-b[0])[0]?.[1];if(!v)return {max,retry:true};
   let q=null,low=Infinity;
   for(let i=0;i<40&&low>0;i++){
    const x=typeof v.q==='function'?v.q(t):v.q,text=[x.ne,x.en,...(x.lines||[]),...(x.parts||[]).map(y=>y.ne||y.en),...(x.items||[])].filter(y=>y&&y.length>12&&!/प्रश्नहरूको उत्तर|Answer the/.test(y)),all=whole(x),again=text.filter(y=>shown.includes(y)).length+(asked.has(all)?100:0);
    if(x.parts&&!same(sum(x.parts.map(y=>y.m)),v.m)&&!x.choose)continue;
    if(again<low){low=again;q={x,text,all};}
    if(typeof v.q!=='function')break;
   }
   if(!q||low>=100)return {max,retry:true};
   asked.add(q.all);
   shown.push(...q.text);taken.add(v.live?v.id:'');v.uses.forEach(x=>taken.add(x));(v.q.tag||[]).forEach(x=>lessons.set(x,(lessons.get(x)||0)+1));ids.push(p.index+'.'+v.id);
   list.push({u:p.slot.u,l:p.slot.l,t:p.slot.t,m:need,q:cut(q.x,need,v.m)});
  }
 }
 return {max,lists:[list],far:0,ids};
}

/** An error whose text is shown to the teacher as it is. */
export const forTeacher=text=>Object.assign(Error(text),{forTeacher:true});
const NE='०१२३४५६७८९',neText=s=>String(s).replace(/[0-9]/g,d=>NE[d]);
/** The model gives 2 hours for 50 marks and 3 hours for 75. */
export function paperTime(full){
 const q=Math.min(12,Math.max(2,Math.round(full*2.4/15))),h=Math.floor(q/4),m=q%4*15;
 return {timeNe:[h?h+' घण्टा':'',m?m+' मिनेट':''].filter(Boolean).join(' '),timeEn:[h?h+(h>1?' hours':' hour'):'',m?m+' minutes':''].filter(Boolean).join(' ')};
}
const pool=(spec,more,chosen,t)=>byUnit(spec)?typedPool(spec,more,chosen):areaPool(spec,chosen,t);
const solve=(spec,list,full,t,used)=>byUnit(spec)?typedPaper(spec,list,full,t,used):areaPaper(spec,list,full,t,used);
/**
 * topics: ticked topic ids; full: the full marks to reach exactly; used: ids of the last papers.
 * Returns {spec, ids, notes} or {max, near}: the largest total and the nearest totals that can be made.
 */
export function customSpec(spec,{topics,fullMarks,seed=1,used=[],more=[]}){
 const full=Number(fullMarks),chosen=new Set(topics),t=tools(seededRandom(seed)),old=new Set(used);
 if(!(Number.isInteger(full)&&full>=5&&full<=100))throw forTeacher('पूर्णाङ्क ५ देखि १०० सम्म राख्नुहोस्।');
 if(!allTopics(spec).some(x=>chosen.has(x)))throw forTeacher('कम्तीमा एउटा पाठ वा एकाइ छान्नुहोस्।');
 const open=pool(spec,more,chosen,t);let made=null;
 for(let i=0;i<8&&!made?.lists;i++){made=solve(spec,open,full,t,old);if(!made.lists&&!made.retry&&(byUnit(spec)||full>made.max))break;}
 if(!made.lists){
  const near=[];for(let d=1;d<100&&near.length<2;d++)for(const f of [full-d,full+d])if(f>=5&&f<=Math.min(100,made.max)&&near.length<2&&solve(spec,open,f,t,old).lists)near.push(f);
  near.sort((a,b)=>a-b);
  return {max:full>made.max?near.at(-1)||0:Math.floor(Math.min(100,made.max)),near};
 }
 const names=[];let shown=0;
 const sections=spec.sections.flatMap((s,i)=>{
  const list=made.lists[i];if(!list?.length)return [];
  const head=spec.sections[shown++],n=list.length,total=sum(list.map(x=>x.m)),m=list[0].m,calc=x=>x?.replace(/\d+ × \d+ = \d+/,`${n} × ${m} = ${total}`);
  return [{...s,ne:head.ne,en:head.en,calc:calc(s.calc),marks:total,asOne:s.asOne&&{...s.asOne,calc:calc(s.asOne.calc)},numbering:s.numbering?.startsWith('start:')?'continue':s.numbering,
   slots:list.map(x=>({u:x.u,l:x.l,t:x.t,m:x.m,v:[x.q]}))}];
 });
 const {levels}=shares(spec),notes=[],slots=sections.flatMap(s=>s.slots),weight=(list,u)=>sum(list.filter(q=>q.u===u).map(q=>q.m));
 const units=byUnit(spec)?[...new Set(open.map(x=>x.u))]:[...new Set(open.filter(p=>p.cap).map(p=>p.slot.u))];
 const base=byUnit(spec)?units.map(u=>weight(spec.sections.flatMap(s=>s.slots),u)):units.map(u=>sum(open.filter(p=>p.cap&&p.slot.u===u).map(p=>p.m)));
 if(made.far>full*.1)notes.push('छानिएको भागमा कुनै प्रकारका प्रश्न कम भएकाले प्रश्नको सङ्ख्या नमुना प्रश्नपत्रभन्दा केही फरक छ।');
 if(!byUnit(spec)&&spec.subject!=='math'){
  const none=open.filter(p=>!p.cap).map(p=>spec.unitNames[p.slot.u]).filter((x,i,a)=>a.indexOf(x)===i&&!units.some(u=>spec.unitNames[u]===x));
  if(none.length&&topics.length)names.push(...none);
 }
 return {ids:made.ids,notes,left:names,spec:{...spec,custom:true,fullMarks:full,...paperTime(full),uniqueTags:false,sections,
  grid:{count:slots.length,target:Object.fromEntries(units.map((u,i)=>[u,base[i]/sum(base)*full])),levelTarget:levels&&Object.fromEntries(LEVELS.map(l=>[l,levels[l]*full]))}}};
}
