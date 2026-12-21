// Owner-run safe removal of an unneeded V47 subject or one subject setting (school 300160003).
//   node ... --list <class>                         list subjects with their usage
//   node ... --subject <class> "<name or id>" [--apply]
//   node ... --setting <class> "<name or id>" <1st|2nd|3rd|final|weekly|monthly> [--apply]
// Refuses when any marks, drafts, saves, attendance, CDC, elective or other record
// refers to the subject (or, for a setting, to that subject in that term).
// A subject removal also removes its settings and teacher assignments (access grants only).
import {execFileSync} from 'node:child_process';
const P='smss-exam-portal-v47',SID='300160003',TERMS=['weekly','monthly','1st','2nd','3rd','final'],OLD={first:'1st',second:'2nd',third:'3rd',annual:'final'};
const a=process.argv.slice(2),apply=a.includes('--apply'),args=a.filter(x=>x!=='--apply'),mode=args[0];
const tok=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
const H={Authorization:'Bearer '+tok,'x-goog-user-project':P,'Content-Type':'application/json'};
const root=`projects/${P}/databases/(default)/documents`,base=`${root}/schools/${SID}`,FS='https://firestore.googleapis.com/v1/';
const enc1=p=>p.split('/').map(encodeURIComponent).join('/');
const call=async(url,body)=>{const r=await fetch(url,{method:body?'POST':'GET',headers:H,body:body&&JSON.stringify(body),signal:AbortSignal.timeout(120e3)});if(r.status!==200)throw Error('HTTP '+r.status);return r.json()};
const dec=v=>!v||typeof v!=='object'?undefined:'stringValue' in v?v.stringValue:'integerValue' in v?Number(v.integerValue):'doubleValue' in v?Number(v.doubleValue):'booleanValue' in v?v.booleanValue:'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,dec(x)])):'arrayValue' in v?(v.arrayValue.values??[]).map(dec):null;
async function tree(){ // every document under the school, recursively
 const docs=[];let frontier=[base];
 while(frontier.length){const next=[];
  for(const parent of frontier){
   const ids=(await call(FS+enc1(parent)+':listCollectionIds',{pageSize:100})).collectionIds??[];
   for(const c of ids){let token='';do{const r=await call(FS+enc1(parent+'/'+c)+'?pageSize=300&showMissing=true'+(token?'&pageToken='+encodeURIComponent(token):''));for(const d of r.documents??[]){next.push(d.name);if(d.updateTime)docs.push({name:d.name,rel:d.name.slice(base.length+1),coll:d.name.slice(base.length+1).split('/')[0],updateTime:d.updateTime,f:Object.fromEntries(Object.entries(d.fields??{}).map(([k,v])=>[k,dec(v)]))})}token=r.nextPageToken}while(token)}
  }
  frontier=next;if(docs.length>20000)throw Error('Too many documents');
 }
 return docs;
}
const norm=s=>String(s??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
const docs=await tree();
const subjects=docs.filter(d=>d.coll==='subjects'&&d.rel.split('/').length===2);
function pick(cls,key){const m=subjects.filter(s=>s.f.class===cls&&(s.rel.split('/')[1]===key||norm(s.f.name)===norm(key)));if(m.length!==1)throw Error(m.length?'More than one subject matches; use the ID':'Subject not found in class '+cls);return m[0]}
function usage(subject,term){
 const id=subject.rel.split('/')[1],cls=subject.f.class,name=norm(subject.f.name),own=new Set(),refs={};
 for(const d of docs){
  if(d===subject)continue;
  const j=JSON.stringify(d.f),mentionsId=j.includes('"'+id+'"')||d.rel.includes(id);
  const legacyByName=d.coll==='marks'&&!d.f.subjectId&&String(d.f.class)===cls&&norm(d.f.subject)===name;
  if(!mentionsId&&!legacyByName)continue;
  if(d.coll==='teacher_assignments'){if(!term)own.add(d);continue}
  if(d.coll==='mark_settings'&&d.f.subjectId===id){if(!term||d.f.examId===term)own.add(d);continue}
  if(term){const t=d.f.term??d.f.examId??OLD[d.f.termKey];if(t!==undefined&&t!==term)continue}
  refs[d.coll]=(refs[d.coll]??0)+1;
 }
 return {id,own:[...own],refs};
}
if(mode==='--list'){
 const cls=args[1];
 for(const s of subjects.filter(s=>s.f.class===cls)){const u=usage(s);const set=u.own.filter(d=>d.coll==='mark_settings').map(d=>d.f.examId);console.log(JSON.stringify({id:u.id,name:s.f.name,settings:set,assignments:u.own.filter(d=>d.coll==='teacher_assignments').length,usedBy:u.refs}))}
 process.exit(0);
}
if(!['--subject','--setting'].includes(mode))throw Error('Use --list, --subject or --setting');
const subject=pick(args[1],args[2]),term=mode==='--setting'?args[3]:null;
if(mode==='--setting'&&!TERMS.includes(term))throw Error('Term must be one of '+TERMS.join(', '));
const u=usage(subject,term);
const targets=mode==='--subject'?[subject,...u.own]:u.own.filter(d=>d.coll==='mark_settings');
console.log('CLASS',subject.f.class,'SUBJECT',subject.f.name,'('+u.id+')'+(term?' TERM '+term:''));
console.log('WILL DELETE:',JSON.stringify(targets.reduce((m,d)=>(m[d.coll]=(m[d.coll]??0)+1,m),{})));
if(!targets.length)throw Error('Nothing to delete');
if(Object.keys(u.refs).length){console.log('IN USE BY:',JSON.stringify(u.refs));throw Error('Refused: records still use this. Nothing deleted.')}
console.log('IN USE BY: none');
if(!apply){console.log('PREVIEW ONLY. Add --apply to delete permanently.');process.exit(0)}
const r=await call(FS+root+':commit',{writes:targets.map(d=>({delete:d.name,currentDocument:{updateTime:d.updateTime}}))});
if((r.writeResults??[]).length!==targets.length)throw Error('Incomplete delete');
const left=(await call(FS+root+':batchGet',{documents:targets.map(d=>d.name)})).filter(x=>x.found).length;
if(left)throw Error('Verify failed');
console.log('DELETED (verified):',targets.length);
