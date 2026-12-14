import {mkdirSync,copyFileSync,writeFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
export const site='exam-portal-smss-95016';
export const freezeRules="rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /{document=**} { allow read, write: if false; }\n  }\n}\n";
export function buildMaintenance(out){
 out=resolve(out);mkdirSync(out,{mode:0o700});const pub=join(out,'public');mkdirSync(pub,{mode:0o700});
 for(const [a,b] of [['maintenance.html','index.html'],['maintenance.html','maintenance.html'],['maintenance.js','maintenance.js'],['maintenance-sw.js','sw.js']])copyFileSync(join(here,a),join(pub,b));
 const config={hosting:{site,public:'public',ignore:['**/.*','**/node_modules/**'],headers:[{source:'**',headers:[{key:'Cache-Control',value:'no-store, no-cache, must-revalidate'},{key:'X-Content-Type-Options',value:'nosniff'}]}],rewrites:[{source:'**',destination:'/maintenance.html'}]}};
 writeFileSync(join(out,'firebase.json'),JSON.stringify(config,null,2)+'\n');return config;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){if(process.argv.length!==3)throw Error('New output directory required');buildMaintenance(process.argv[2]);}
