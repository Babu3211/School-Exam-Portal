// The IEMIS apps are V46's own finished programs. This writes the portal's present address into one unpacked copy of them and nothing else.
// node iemis-apps/set-address.mjs <folder> [least number of files that must change]
import {readdirSync, readFileSync, writeFileSync} from 'node:fs'; import {join} from 'node:path';
import {OLD_ORIGIN, NEW_ORIGIN} from '../v47/build-iemis-connector.mjs';
const [dir, least = '1'] = process.argv.slice(2), host = s => s.slice('https://'.length); let changed = 0;
for (const e of readdirSync(dir, {recursive: true, withFileTypes: true})) {
  if (!e.isFile() || !/\.(java|js|mjs|cjs|html|json)$/.test(e.name) || /node_modules/.test(e.parentPath)) continue;
  const path = join(e.parentPath, e.name), text = readFileSync(path, 'utf8'); if (!text.includes(host(OLD_ORIGIN))) continue;
  writeFileSync(path, text.replaceAll(host(OLD_ORIGIN), host(NEW_ORIGIN))); changed++;
}
if (changed < Number(least)) throw Error(`Only ${changed} files held the old address`);
console.log(`Address set in ${changed} files of ${dir}`);
