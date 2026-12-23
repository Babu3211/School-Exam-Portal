import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {EXAM_TERMS} from './term-catalog.mjs';

const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const parseTerms=source=>[...source.matchAll(/'([^']+)'/g)].map(match=>match[1]);
const expected=[...EXAM_TERMS];
assert.equal(new Set(expected).size,expected.length,'Duplicate built-in exam term');

function verifyTermGuards(source){
  // Check every term/examId allowlist, not just the first occurrence of a
  // repeated regex. A forgotten teacher/admin draft guard can otherwise drift.
  const termLists=[...source.matchAll(/(?:data|d|c)\.(?:term|examId)\s+in\s+(\[[^\]]+\])/g)]
    .map(match=>parseTerms(match[1]));
  assert.equal(termLists.length,7,'Unexpected number of term/examId guards (6 academic + Teacher direct Main Ledger)');
  const restricted=termLists.filter(list=>JSON.stringify(list)===JSON.stringify(['1st','2nd','final']));
  assert.equal(restricted.length,2,'Only the reviewed-save and Teacher direct Main Ledger paths may use the three-term allowlist');
  for(const list of termLists){
    assert.ok(
      JSON.stringify(list)===JSON.stringify(expected)
        || JSON.stringify(list)===JSON.stringify(['1st','2nd','final']),
      'Unexpected term allowlist: '+JSON.stringify(list)
    );
  }

  const examGuard=source.match(/function\s+validExamTerm\(\)\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(examGuard,'Missing Firestore exam-definition guard');
  const examList=examGuard[1].match(/\bid\s+in\s+(\[[^\]]+\])/);
  assert.ok(examList,'Missing exam-definition allowlist');
  assert.deepEqual(parseTerms(examList[1]),expected,'Term mismatch in exam definitions');

  // Component marks remain read-only until an audited publication path exists.
  const component=source.split('match /component_marks/{id} {')[1]?.split('match /subjects/{id}')[0]??'';
  assert.ok(component,'Component mark collection must exist');
  const writes=[...component.matchAll(/allow\s+([^:;]+):\s*if\s*([^;]+);/g)]
    .filter(match=>match[1].split(',').some(part=>['write','create','update','delete'].includes(part.trim())));
  assert.ok(writes.length,'Component marks must explicitly deny writes');
  // Only exception: records of a student whose document is deleted.
  for(const rule of writes)if(!(rule[1].trim()==='delete'&&rule[2].trim()==='goneStudentRecord(resource.data)'))assert.equal(rule[2].trim(),'false','Component marks must remain read-only');

  for(const path of ['/marks/{id}','/exams/{id}','/mark_settings/{id}'])
    assert.equal(source.split('match '+path).length-1,1,'Rules block must occur exactly once: '+path);
}

verifyTermGuards(rules);

// Mutation checks prove the guard rejects both a missing built-in term and an
// accidental broadening/narrowing of one dependent draft path.
assert.throws(
  ()=>verifyTermGuards(rules.replace("data.term in ['weekly','monthly','1st','2nd','3rd','final']","data.term in ['1st','2nd','final']")),
  /Only the reviewed-save and Teacher direct Main Ledger paths/
);
assert.throws(
  ()=>verifyTermGuards(rules.replace("d.examId in ['weekly','monthly','1st','2nd','3rd','final']","d.examId in ['weekly','monthly','1st','2nd','3rd','final','custom']")),
  /Unexpected term allowlist/
);
assert.throws(()=>verifyTermGuards(rules.replace(/function validExamTerm\(\)/,'function removedExamTerm()')),/Missing Firestore exam-definition guard/);

console.log('PASS V47 exhaustive Firestore term allowlist parity; custom terms remain disabled until full CRUD/rules support exists');
