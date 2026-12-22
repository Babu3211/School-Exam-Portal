import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {desktopLayoutStyle,DESKTOP_FIELD_WIDTH} from './desktop-layout-style.mjs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
// Computer screens only: phones and printed Grade Sheets/ledgers keep their own layout.
assert.match(desktopLayoutStyle,/^@media screen and \(min-width:851px\)\{/);
assert.equal((desktopLayoutStyle.match(/@media/g)||[]).length,1);
assert.equal(desktopLayoutStyle.split('{').length,desktopLayoutStyle.split('}').length);
assert.ok(DESKTOP_FIELD_WIDTH>=220&&DESKTOP_FIELD_WIDTH<=320);
// Buttons and fields keep the portal's 44px minimum height.
assert.doesNotMatch(desktopLayoutStyle,/min-height:(?!44px)/);
// Never force a hidden field to appear, and never resize table cells used for marks.
assert.doesNotMatch(desktopLayoutStyle,/inline-flex!important/);
assert.match(desktopLayoutStyle,/:not\(\[hidden\]\):not\(td \*\):not\(th \*\)/);
// Both rendering paths receive the same style, after their own rules.
assert.match(read('./native-academic-presentation.mjs'),/phoneAcademicPresentationStyle\(nativeAcademicRoute\(pathname\)\)\+desktopLayoutStyle;root\.append\(style\)/);
assert.match(read('./dashboard-console.mjs'),/child\.head\.append\(chrome\);\n const desktop=child\.createElement\('style'\);desktop\.textContent=desktopLayoutStyle;child\.head\.append\(desktop\);/);
console.log('PASS computer-width field layout: bounded fields, screen only, hidden fields and mark cells untouched');
