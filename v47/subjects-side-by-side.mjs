// "Save all subjects": several subjects are saved at the same time, so the person does not wait for one
// after another. Each subject still goes through its own unchanged, verified Save from start to end, and
// writes only its own records; nothing is shared between subjects here except the waiting.
export const SUBJECTS_AT_ONCE=6;

/** Saves every item with at most `width` at a time. After the first failure (or when `check` says the page
 * has moved on) no new item is started, but the ones already started are always waited for: the answer
 * names exactly what was saved and what failed. It never throws for a failed item. */
export async function saveSideBySide(items,save,{width=SUBJECTS_AT_ONCE,check=()=>{},progress=()=>{}}={}){
 if(!Array.isArray(items)||typeof save!=='function'||!Number.isSafeInteger(width)||width<1||width>8)throw TypeError('Invalid group save');
 const done=[],failed=[],running=new Set();let next=0;
 const tell=()=>progress({done:[...done],running:[...running]});
 const lane=async()=>{
  while(next<items.length&&!failed.length){
   const item=items[next++];running.add(item);
   try{check();tell();await save(item);done.push(item)}catch(error){failed.push({item,error})}
   running.delete(item);
  }
 };
 await Promise.all(Array.from({length:Math.min(width,items.length)},lane));
 return {done:items.filter(x=>done.includes(x)),failed};
}

/** Saving an Optional I/II subject of Class 9/10 first brings the class's optional lists up to date, which
 * touches the records other subjects are checked against. So these come after all other subjects, and the
 * first of them alone; for the rest the lists are then already up to date and are only read. */
export function saveStages(items,updatesSharedLists){
 const lists=items.filter(updatesSharedLists),others=items.filter(x=>!lists.includes(x));
 return [others,lists.slice(0,1),lists.slice(1)].filter(x=>x.length);
}
