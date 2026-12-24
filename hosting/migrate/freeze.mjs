// Same Rules file with every create/update/delete refused and every read left exactly as it was.
import {parseRules} from '../rules.mjs';
export function freezeRules(s) {
  let out = '', i = 0; const quoted = j => { const q = s[j]; for (j++; s[j] !== q; j++) if (s[j] === '\\') j++; return j + 1; }, comment = j => { if (s.startsWith('//', j)) { while (j < s.length && s[j] !== '\n') j++; return j; } return s.indexOf('*/', j) + 2; };
  while (i < s.length) {
    if (s.startsWith('//', i) || s.startsWith('/*', i)) { const e = comment(i); out += s.slice(i, e); i = e; continue; } if (s[i] === "'" || s[i] === '"') { const e = quoted(i); out += s.slice(i, e); i = e; continue; }
    const m = /^allow\s+([a-z,\s]+?)\s*(?=[:;])/.exec(s.slice(i, i + 200)); if (!m || /[\w$.]/.test(s[i - 1] ?? ' ')) { out += s[i++]; continue; }
    let e = i + m[0].length; while (s[e] !== ';') e = s[e] === "'" || s[e] === '"' ? quoted(e) : s.startsWith('//', e) || s.startsWith('/*', e) ? comment(e) : e + 1;
    const methods = m[1].split(',').map(x => x.trim()), reads = methods.filter(x => ['read', 'get', 'list'].includes(x)), writes = methods.filter(x => !reads.includes(x)), rest = s.slice(i + m[0].length, e);
    if (reads.length) out += `allow ${reads.join(', ')}${rest};`; if (writes.length) out += `${reads.length ? ' ' : ''}allow ${writes.join(', ')}: if false;`; i = e + 1;
  }
  const flat = (b, p = '') => [...b.allows.flatMap(a => [...a.methods].map(x => [p + '|' + x, JSON.stringify(a.e)])), ...b.matches.flatMap(x => flat(x, p + '/' + JSON.stringify(x.pattern)))], fns = b => JSON.stringify([b.fns, b.matches.map(fns)]), R = ['get', 'list'], isRead = ([k]) => R.includes(k.split('|').at(-1));
  const a = parseRules(s), z = parseRules(out); if (JSON.stringify(flat(a).filter(isRead)) !== JSON.stringify(flat(z).filter(isRead)) || fns(a) !== fns(z)) throw Error('Reads changed'); if (flat(z).some(x => !isRead(x) && x[1] !== '{"k":"lit","v":false}')) throw Error('A write is still open'); return out;
}
