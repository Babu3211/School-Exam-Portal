// V46-style ready data, only for the current visible class/term and one
// Show Students click. No durable cache; a second click reloads from server.
export function createReadyGridData({now=()=>Date.now(),maxAge=60_000}={}){
 let slot=null;
 return {
  invalidate(){slot=null;},
  start(key,prepare){
   if(slot?.key===key&&(slot.pending||now()-slot.readyAt<=maxAge&&now()>=slot.readyAt))return slot.promise;
   const entry={key,pending:true,readyAt:0,promise:null};
   slot=entry;
   entry.promise=Promise.resolve().then(prepare).then(data=>{
    entry.pending=false;entry.readyAt=now();return data;
   },error=>{if(slot===entry)slot=null;throw error;});
   return entry.promise;
  },
  async take(key,prepare){
   const promise=this.start(key,prepare),entry=slot;
   const data=await promise;
   if(slot!==entry)throw Error('Prepared grid scope changed');
   slot=null;return data;
  }
 };
}
