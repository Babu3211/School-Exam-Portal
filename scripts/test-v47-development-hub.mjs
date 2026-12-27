import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const html=readFileSync(new URL('../v47/index.html',import.meta.url),'utf8');
assert.match(html,/SMSS Exam Portal/);
assert.match(html,/Development only — not live for schools/);
assert.match(html,/आधिकारिक नतिजा प्रकाशन बन्द छ/);
assert.match(html,/viewport/);
assert.match(html,/grid-template-columns:repeat\(auto-fit/);
const scriptTags=[...html.matchAll(/<script\b[^>]*>/gi)].map(match=>match[0]);
assert.deepEqual(scriptTags,['<script type="module" src="./english-labels.mjs">','<script type="module" src="./pwa-install.mjs">','<script type="module" src="./workspace-comfort.mjs">','<script type="module" src="./dashboard-console.mjs">','<script type="module" src="./login-loader.mjs">'],'Landing page may load only the explicit local English labels, install, menu search and history, verified Dashboard and login loading-screen modules, with no inline scripts');
// Menu search, Back and refresh only press the menu's own links: no data, network, storage or credentials.
{const comfort=readFileSync(new URL('../v47/workspace-comfort.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(comfort,/\bimport\b|fetch\(|XMLHttpRequest|firebase|firestore|localStorage|sessionStorage|signIn|dashboardPassword|dashboardEmail/i,'Menu comforts stay passive');}
// The login loading screen only observes the login flow: no imports, network, storage, credentials or submit control.
{const loader=readFileSync(new URL('../v47/login-loader.mjs',import.meta.url),'utf8');
 assert.doesNotMatch(loader,/\bimport\b|fetch\(|XMLHttpRequest|firebase|localStorage|sessionStorage|\.value\b|preventDefault|stopPropagation|onsubmit\s*=|signIn|password/i,'Login loader must stay a passive observer');
 assert.match(loader,/addEventListener\('submit'/);assert.match(loader,/verified-school/);assert.match(loader,/aria-busy/);}
assert.doesNotMatch(html,/firebaseConfig|apiKey|password[^>]*value=/i,'Do not embed Firebase credentials or hard-coded passwords in HTML');
assert.match(html,/data-school-module/,'School modules must remain restricted until login verification');
const pages=['admin','school-admin','school-settings','students','staff','attendance','records','teacher-assigned-class','online-result-publish','subjects','assignments','question-paper','marks-entry','computer-marks','marks-preview','report-preview','grade-ledger','grade-sheet','ledger-exceptions','exams'];
for(const page of pages){
 assert.ok(html.includes('href="./'+page+'.html"'),'Missing navigation: '+page);
 assert.ok(existsSync(new URL('../v47/'+page+'.html',import.meta.url)),'Missing destination: '+page);
}
assert.equal((html.match(/class="tile(?: locked)?"/g)||[]).length,pages.length,'No duplicate or omitted modules');
console.log('V47 development hub navigation and non-production safety checks passed');
