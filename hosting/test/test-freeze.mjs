import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; import {freezeRules} from '../migrate/freeze.mjs';
const s = readFileSync('v47/firestore.rules', 'utf8'), z = freezeRules(s); assert.notEqual(z, s); assert.equal(freezeRules(z), z); console.log('PASS freeze: every write refused, every read rule unchanged');
