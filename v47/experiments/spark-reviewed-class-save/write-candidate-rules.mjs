// The Teacher step of the browser acceptance runs on today's Rules: the candidate it once tried was
// activated long ago and is part of v47/firestore.rules (teacher-internal-candidate-rules.mjs keeps the step).
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import '../../diagnostics/teacher-internal-candidate-rules.mjs';
const here=dirname(fileURLToPath(import.meta.url));
writeFileSync(resolve(here,'teacher-internal-candidate.rules'),readFileSync(resolve(here,'../../firestore.rules'),'utf8'),'utf8');
