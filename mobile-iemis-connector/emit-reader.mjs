// Build-time generation only. The signed native package contains the exact
// pinned, reviewed reader; no remote script is fetched at runtime.
import {buildReaderSource} from './build-reader.mjs';
import {writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
const dest=process.argv[2];
if(!dest)throw Error('Destination required');
const path=resolve(dest);
mkdirSync(dirname(path),{recursive:true});
writeFileSync(path,buildReaderSource()+'\n',{encoding:'utf8'});
console.log('Bundled pinned IEMIS read-only reader');
