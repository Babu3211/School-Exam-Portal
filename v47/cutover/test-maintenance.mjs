import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {buildMaintenance,freezeRules,site} from './build-maintenance.mjs';
const root=mkdtempSync(join(tmpdir(),'smss-maintenance-test-'));
try{
 const out=join(root,'new');const config=buildMaintenance(out);
 assert.equal(site,'exam-portal-smss-95016');assert.deepEqual(Object.keys(config),['hosting']);assert.equal(config.hosting.site,site);
 assert.deepEqual(readdirSync(join(out,'public')).sort(),['index.html','maintenance.html','maintenance.js','sw.js']);
 assert.equal(readFileSync(join(out,'public/index.html'),'utf8'),readFileSync(join(out,'public/maintenance.html'),'utf8'));
 const html=readFileSync(join(out,'public/index.html'),'utf8'),sw=readFileSync(join(out,'public/sw.js'),'utf8');
 assert.match(html,/smss-v46-maintenance/);assert.match(html,/महत्वपूर्ण सूचना/);assert.doesNotMatch(html,/<form|firebaseConfig|apiKey/);assert.match(html,/http-equiv="refresh" content="3;url=https:\/\/smss-exam-portal-v47\.web\.app\/"/);assert.doesNotMatch(html.replaceAll('https://smss-exam-portal-v47.web.app/',''),/https?:\/\//);
 assert.match(sw,/cache:'no-store'/);assert.doesNotMatch(sw,/caches\.|indexedDB|firebase/);
 assert.match(freezeRules,/allow read, write: if false;/);assert.doesNotMatch(freezeRules,/if true/);
 assert.throws(()=>buildMaintenance(out));
 console.log('PASS isolated maintenance page, all-route fallback, no database code, no cache deletion, temporary client deny-all rule');
}finally{rmSync(root,{recursive:true,force:true})}
