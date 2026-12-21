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
