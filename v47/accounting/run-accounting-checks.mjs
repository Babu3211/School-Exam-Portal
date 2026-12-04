// Runs only accounting tests, each in its own process; no SDK, no secrets.
import {readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('./',import.meta.url));
const tests=readdirSync(dir).filter(n=>/^test-[-a-z0-9]+\.mjs$/.test(n)).sort();
if(tests.length<20)throw Error('Incomplete Accounting test suite');
let failed=0;
for(const file of tests){
 const result=spawnSync(process.execPath,[dir+file],{stdio:'inherit',timeout:30000});
 if(result.status!==0){console.error('FAILED '+file);failed++}
}
console.log('Accounting test files:',tests.length,'failed:',failed);
if(failed)process.exitCode=1;
