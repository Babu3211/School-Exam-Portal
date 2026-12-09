// Candidate: only fills reviewed native IEMIS input controls. Never submits a form.
async function applyReviewedNativeMarks({readForm,fingerprint,makePlan,source,reviewed,stamp,overwrite,setValue,frame,stillCurrent}){
 const before=readForm();
 const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
 const valueOf=i=>i.type==='checkbox'?i.checked:i.value;
 const equal=(a,b)=>typeof a==='boolean'||typeof b==='boolean'?a===b:String(a).trim()!==''&&String(b).trim()!==''&&Number.isFinite(Number(a))&&Number.isFinite(Number(b))?Number(a)===Number(b):String(a??'')===String(b??'');
 const scope=g=>JSON.stringify([g.mode,g.route,g.context,g.columns,g.rows.map(r=>r.slice(0,4))]);
 assert(stillCurrent()&&!before.localOnly&&!before.readOnly&&before.mode==='marks'&&fingerprint(before)===stamp,'IEMIS फाराम वा Preview फेरियो।');
 assert(/^\d{5,20}$/.test(before.context.schoolCode)&&before.context.year==='2083','विद्यालय/वर्ष प्रमाणित छैन।');
 const next=makePlan(source,before,overwrite);
 assert(JSON.stringify(next)===JSON.stringify(reviewed)&&next.changes.length>0,'Preview फेरियो। पुनः Preview गर्नुहोस्।');
 const originalScope=scope(before),priority={absent:0,count:1};
 const changes=[...next.changes].sort((a,b)=>(priority[a.kind]??2)-(priority[b.kind]??2));
 const controls=new Set(),writes=[],touched=[];
 const check=(g,c)=>{const x=g.cells[c.row]?.[c.column],i=x?.input;
  assert(c.column>=4&&c.kind!=='full'&&i?.isConnected&&!x.readonly&&!x.disabled&&!x.unavailable&&!i.readOnly&&!i.disabled&&['text','number','tel','checkbox'].includes(i.type),'IEMIS input सुरक्षित रूपमा परिवर्तन गर्न मिलेन।');
  assert((c.kind==='absent')===(i.type==='checkbox'),'IEMIS input type मिलेन।');
  if(c.kind!=='absent')assert(typeof c.value==='number'&&Number.isFinite(c.value)&&c.value>=0&&(x.max==null||c.value<=x.max),'अङ्क सीमा मिलेन।');
  return i;
 };
 for(const c of changes){const i=check(before,c);assert(!controls.has(i)&&equal(valueOf(i),c.before),'IEMIS input दोहोरियो वा बदलियो।');controls.add(i);writes.push({c,i,old:valueOf(i),value:c.value});}
 const selections=[],requiredSelections=[];
 for(const row of new Set(changes.map(c=>c.row))){const i=before.cells[row].selection;assert(i?.isConnected&&i.type==='checkbox'&&!i.disabled&&!i.readOnly&&!controls.has(i),'विद्यार्थी Save selection प्रमाणित भएन।');controls.add(i);const selection={i,old:i.checked,value:true,row};requiredSelections.push(selection);if(!i.checked)selections.push(selection);}
 try{
  for(const w of [...writes,...selections]){
   assert(stillCurrent(),'Preview वा चयन फेरियो।');
   const fresh=readForm();assert(scope(fresh)===originalScope,'IEMIS विद्यालय वा विद्यार्थी बदलियो।');
   const i=w.c?check(fresh,w.c):fresh.cells[w.row]?.selection;
   assert(i===w.i&&equal(valueOf(i),w.old)&&i.isConnected&&!i.disabled&&!i.readOnly,'IEMIS input बदलियो।');
   touched.push(w);setValue(i,w.value);await frame();
   assert(stillCurrent()&&i.isConnected&&equal(valueOf(i),w.value),'IEMIS ले मान स्वीकार गरेन।');
  }
  const final=readForm();assert(scope(final)===originalScope&&stillCurrent(),'IEMIS फाराम फेरियो।');
  for(const w of writes)assert(check(final,w.c)===w.i&&equal(valueOf(w.i),w.value),'अन्तिम अङ्क मिलेन।');
  for(const w of requiredSelections)assert(final.cells[w.row]?.selection===w.i&&w.i.isConnected&&!w.i.disabled&&!w.i.readOnly&&w.i.checked,'विद्यार्थी चयन मिलेन।');
  return {students:next.students,changes:writes.length};
 }catch(e){
  let rollback=true;
  for(const w of touched.reverse()){try{if(!w.i.isConnected){rollback=false;continue;}setValue(w.i,w.old);if(!equal(valueOf(w.i),w.old))rollback=false;}catch{rollback=false;}}
  throw Error((rollback?'Fill रोकियो; परिवर्तन उल्ट्याउने प्रयास भयो। ':'Fill रोकियो; फाराम आंशिक परिवर्तन भएको हुन सक्छ। ')+String(e.message||e)+' IEMIS मा Save नगर्नुहोस्, फाराम पुनः Load गर्नुहोस्।');
 }
}
