// Runs only accounting tests, each in its own process; no SDK, no secrets.
import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('./',import.meta.url));
// DOM integration requires jsdom; its dedicated workflow always installs dependencies.
// Do not attempt to execute it in the dependency-free accounting contract suite.
const domTest='test-salary-role-screen.mjs';
const names=readdirSync(dir);
if(!names.includes(domTest))throw Error('Missing dedicated Salary DOM regression');
const tests=names.filter(n=>/^test-[-a-z0-9]+\.mjs$/.test(n)&&n!==domTest).sort();
console.log('Salary role DOM regression: separate installed-dependency workflow');
if(tests.length<20)throw Error('Incomplete Accounting test suite');
let failed=0;
for(const file of tests){
 const result=spawnSync(process.execPath,[dir+file],{stdio:'inherit',timeout:30000});
 if(result.status!==0){console.error('FAILED '+file);failed++}
}
console.log('Accounting test files:',tests.length,'failed:',failed);
if(failed)process.exitCode=1;
