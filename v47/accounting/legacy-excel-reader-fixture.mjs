// Independent reader fixture: only generated synthetic rows; no user workbooks.
import {writeFile} from 'node:fs/promises';
import {legacyExcelReviewWorkbook} from './nepal-legacy-excel-review.mjs';
const path=process.argv[2];if(!path)throw Error('Fixture output required');
const headers=['PAN','नाम','रकम','TDS'];
const rows=Array.from({length:200},(_,i)=>[String(i+1).padStart(9,'0'),'नमुना शिक्षक '+i+' '+('क'.repeat(100)),10000+i+0.25,1000+i+0.5]);
rows[0][1]='=1+1';
const blob=legacyExcelReviewWorkbook(headers,rows,{sheetName:'IRD review draft'});
await writeFile(path,Buffer.from(await blob.arrayBuffer()));
