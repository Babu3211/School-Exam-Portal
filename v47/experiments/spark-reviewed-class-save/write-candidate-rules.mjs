import {writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {teacherInternalCandidateRules} from '../../diagnostics/teacher-internal-candidate-rules.mjs';

const target=resolve(dirname(fileURLToPath(import.meta.url)),'teacher-internal-candidate.rules');
const rules=teacherInternalCandidateRules();
writeFileSync(target,rules,'utf8');
