// Read-only: open the encrypted migration backup and list the items the
// migration held for review (settings, assignments, accounts), with names.
// Also lists marks whose subject is not in the active catalogue.
// Usage: node ... <backup.enc> <passphrase.txt>
import {readFileSync} from 'node:fs';
import {open,buildPlan,SOURCE,root,dec} from './cloud-shell-v46-to-v47-migrate.mjs';
const [file,passFile]=process.argv.slice(2);
const backup=JSON.parse(open(readFileSync(file),readFileSync(passFile,'utf8').trim()));
const plan=buildPlan(backup);
for(const d of plan.details)console.log(JSON.stringify(d));
const marks=backup[SOURCE].documents.filter(d=>d.name.startsWith(root(SOURCE)+'/marks/'));
const hidden=new Map();
for(const n of plan.out.keys())if(n.includes('/marks/')&&!plan.out.get(n).subjectId){const f=plan.out.get(n);const k=dec(f.class)+' | '+dec(f.subject)+' | '+dec(f.termKey);hidden.set(k,(hidden.get(k)??0)+1)}
for(const [k,c] of hidden)console.log(JSON.stringify({type:'hidden-marks',scope:k,count:c}));
console.log('READ ONLY. NO FIREBASE CALLS.');
// Extra read-only context for the review decisions.
const P=root(SOURCE)+'/';
const docs=c=>backup[SOURCE].documents.filter(d=>d.name.startsWith(P+c+'/')&&d.name.split('/').length===7).map(d=>Object.fromEntries(Object.entries(d.fields??{}).map(([k,v])=>[k,dec(v)])));
const want=new Set(['3','4','5']);
const cls=v=>String(v??'').replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d)).replace(/^(class|कक्षा)\s*/i,'').trim();
for(const c of want)console.log(JSON.stringify({type:'catalogue',class:c,subjects:[...plan.out].filter(([n,f])=>n.includes('/subjects/')&&dec(f.class)===c).map(([n,f])=>dec(f.name))}));
const sec={};for(const s of docs('students'))if(want.has(cls(s.class))){const k=cls(s.class);(sec[k]??={})[String(s.section??'')||'(blank)']=(sec[k]?.[String(s.section??'')||'(blank)']??0)+1}
console.log(JSON.stringify({type:'sections',bySection:sec}));
const scopes=[['4','Social Studies and Human Values Education'],['4','अनिवार्य विज्ञान तथा प्रविधि'],['4','Health, Physical and Creative Arts'],['5','Social Studies and Human Values Education'],['5','Health, Physical and Creative Arts'],['4','Hamro Serofero']];
for(const [c,s] of scopes){
 const rows=docs('marks').filter(m=>cls(m.className)===c&&String(m.subject).trim().toLowerCase()===s.toLowerCase()&&m.termKey==='first');
 const comp={};
 for(const m of rows)for(const x of m.scores??[]){const k=String(x.name);const v=[x.fullMarks,x.max,x.total].find(n=>typeof n==='number');(comp[k]??={});const key=v===undefined?'?':String(v);comp[k][key]=(comp[k][key]??0)+1}
 console.log(JSON.stringify({type:'v46-marks-components',class:c,subject:s,records:rows.length,fullMarksSeen:comp,scoreKeys:[...new Set(rows.flatMap(m=>(m.scores??[]).flatMap(x=>Object.keys(x))))]}));
}
