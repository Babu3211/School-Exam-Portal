// Navigation contract: no Firebase, no secrets, no writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const capture=(s,re)=>[...s.matchAll(re)].map(m=>m[1]);
const sorted=a=>[...a].sort();
const unique=a=>assert.equal(new Set(a).size,a.length);
const index=read('../index.html'),salaryHtml=read('salary-setup-preview.html'),salaryJs=read('salary-setup-preview.mjs'),componentJs=read('nepal-payroll-2083.mjs'),settingsJs=read('nepal-payroll-settings-ui.mjs'),privateHtml=read('finance-persistent-emulator.html'),privateJs=read('finance-persistent-emulator.mjs'),docsJs=read('nepal-payroll-documents-ui.mjs'),accountingJs=read('dashboard-preview.mjs'),accountingHtml=read('dashboard-preview.html'),sampleJs=read('salary-document-sample.mjs');
const mainSalary=capture(index,/href="\.\/accounting\/salary-setup-preview\.html#([^"]+)"/g);
const mainAccounting=capture(index,/href="\.\/accounting\/dashboard-preview\.html#([^"]+)"/g);
const salaryNav=salaryHtml.match(/<nav id="salarySubmenu"[\s\S]*?<\/nav>/)[0];
const salary=capture(salaryNav,/data-salary-view="([^"]+)"/g);
unique(salary);unique(mainAccounting);assert.deepEqual(mainSalary,salary);
const components=capture(componentJs.slice(componentJs.indexOf('PAYROLL_COMPONENTS=Object.freeze'),componentJs.indexOf('export const FUNDING_TYPES')),/\['([^']+)','[^']+','(?:earning|deduction|employerContribution)'\]/g);
assert.equal(components.length,40);assert.deepEqual(sorted(salary.filter(x=>x.startsWith('component-')).map(x=>x.slice(10))),sorted(components));
const sectionLine=salaryJs.match(/const salarySections=\{([^\n]+)\};/)[1];
const pairs=[...sectionLine.matchAll(/(?:'([^']+)'|([a-z]+)):\['([^']+)','([^']+)'\]/g)];
const ids=new Set(capture(salaryHtml+settingsJs,/\bid="([^"]+)"/g));
for(const [,quoted,key,parent,target] of pairs){assert.ok(ids.has(parent)&&ids.has(target),'missing destination '+(quoted||key));}
const sampleViews=capture(sampleJs.match(/const views=\[([^\]]+)\]/)[1],/'([^']+)'/g);
const privateNav=privateHtml.match(/<nav id="privateSalaryNav"[\s\S]*?<\/nav>/)[0];
const privateRoutes=capture(privateNav,/data-private-salary="([^"]+)"/g);
const privateReports=capture(privateNav,/data-report="([^"]+)"/g);
const privateTargets=capture(privateNav,/data-target="([^"]+)"/g);
const documentKinds=capture(docsJs.match(/<select id="pdKind">([\s\S]*?)<\/select>/)[1],/value="([^"]+)"/g);
unique(privateRoutes);assert.deepEqual(sorted(privateReports),sorted(documentKinds));
for(const target of privateTargets)assert.ok((privateHtml+docsJs).includes('id="'+target+'"'),'missing private target '+target);
const restricted=salary.filter(x=>x.startsWith('restricted-')).map(x=>x.slice(11));
for(const id of restricted)assert.ok(privateRoutes.includes(id==='approval'?'monthly':id),'unmapped restricted '+id);
assert.deepEqual(sorted(salary),sorted([...pairs.map(m=>m[1]||m[2]),...components.map(x=>'component-'+x),...sampleViews,...restricted.map(x=>'restricted-'+x)]));
const entries=JSON.parse(accountingJs.match(/^const entryRoutes=(.*);$/m)[1]).map(x=>'entry-'+x[0]);
const reports=JSON.parse(accountingJs.match(/^const reports=(.*);$/m)[1]).map(x=>'report-'+x[0]);
const panels=JSON.parse(accountingJs.match(/^const menus=(.*);$/m)[1]).map(x=>x[0]);
assert.deepEqual(sorted(mainAccounting),sorted([...panels,...entries,...reports.filter(x=>!['report-periodIncomeExpense','report-auditReconciliation'].includes(x)),'income-expense','audit']));
assert.ok(!panels.includes('dashboard'));assert.ok(accountingHtml.includes('id="accountingWorkspace" hidden inert'));assert.ok(salaryHtml.includes('id="accountingWorkspace" hidden inert'));
assert.ok(privateJs.includes("location.hostname!=='127.0.0.1'"));assert.ok(privateJs.includes("session?.role==='auditor'&&['bank','letter'].includes(b.dataset.report)"));
console.log('PASS navigation contract: '+mainAccounting.length+' accounting, '+salary.length+' salary, '+privateRoutes.length+' private routes; '+components.length+' components; '+documentKinds.length+' private document types');

assert.equal((salaryNav.match(/class="finance-menu-icon"/g)??[]).length,74);assert.match(salaryHtml,/#salarySubmenu\{display:flex;flex-direction:column;gap:0/);assert.match(accountingHtml,/#nav\{display:flex;flex-direction:column;gap:2px/);assert.match(accountingJs,/decorateFinanceMenu\(b,route,title\)/);assert.match(accountingJs,/decorateFinanceMenu\(b,key,label\)/);console.log('PASS bilingual one-column finance menu icon contract');
