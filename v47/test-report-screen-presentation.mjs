import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {REPORT_SCREEN_STYLE} from './report-screen-presentation.mjs';
const native=readFileSync(new URL('./native-grade-report-view.mjs',import.meta.url),'utf8');
assert.match(REPORT_SCREEN_STYLE,/@media screen/);
assert.match(REPORT_SCREEN_STYLE,/width:max-content;min-width:100%;max-width:none;table-layout:auto/);
assert.match(REPORT_SCREEN_STYLE,/min-width:82px;max-width:220px;overflow-wrap:normal;word-break:normal/);
assert.match(REPORT_SCREEN_STYLE,/overflow-x:auto/);
assert.match(native,/details\.append\(summary,sourceLabel\)/);
assert.match(native,/\.report-filters\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(native,/\.report-source-field\{grid-column:1\/-1\}/);
assert.match(native,/if\(warning\)warning\.remove\(\)/);
assert.match(native,/details\.append\(\$\('historicalReference'\)/);
assert.match(native,/errorDetail\.id='reportErrorDetail'/);
assert.match(native,/\['printSheet','Print \/ PDF'\]/);
assert.match(native,/filters\.after\(buttons\);buttons\.after\(\$\('progress'\),errorDetail,details\)/);
// Daily use: Class + Term + one button; report-source controls stay in the DOM but are not shown.
assert.match(native,/main #reportAdvanced,main #reportArea>button\[aria-controls=reportAdvanced\],main \.sheet-source-actions,main #sheetSourceNotice,main #sheetPreviousOptions\{display:none!important\}/);
console.log('PASS compact report presentation and screen-only horizontal scroll; warning retained');

assert.match(native,/if\(name==='grade-sheet'\)\{[\s\S]*?sourceLabel\.hidden=true;[\s\S]*?details\.hidden=true;/);
assert.match(native,/current\.id='reportCurrentSource';current\.textContent='Saved Marks'/);
assert.match(native,/previous\.textContent='Previous Marks'/);
assert.match(native,/design\.hidden=true;design\.dataset\.keepNativeDetails/);
assert.match(native,/#gradeSheetPaperScroll\{[^}]*overflow-x:auto/);
assert.match(native,/width:max\(100%,740px\)/);
console.log('PASS native Grade Sheet daily controls, hidden technical source and design sample, physical paper scroll');
{
 // Phone fit: Grade Sheet and Online Result scale the A4 sheet to the screen (screen media only);
 // the JPG export removes the fit before drawing so the image stays A4.
 const consoleSource=readFileSync(new URL('./grade-report-console.mjs',import.meta.url),'utf8');
 const jpeg=readFileSync(new URL('./grade-sheet-jpeg.mjs',import.meta.url),'utf8');
 const result=readFileSync(new URL('./online-result.mjs',import.meta.url),'utf8');
 assert.match(consoleSource,/function fitGradeSheetToScreen\(frame\)/);
 assert.match(consoleSource,/'@media screen\{html\{zoom:'/);
 assert.match(jpeg,/getElementById\?\.\('smssFitToScreen'\);fit\?\.remove\(\)/);
 assert.match(result,/frame\.style\.transform='scale\('/);assert.doesNotMatch(result,/zoom:'/);
 // iPhone Safari must not enlarge single lines (Remarks, notes, footer, watermark) on its own.
 assert.match(result,/-webkit-text-size-adjust:100%/);
 assert.match(readFileSync(new URL('./iemis-grade-sheet-print-preview.mjs',import.meta.url),'utf8'),/html\{-webkit-text-size-adjust:100%/);
 console.log('PASS phone fit for Grade Sheet and Online Result (screen only; print and JPG stay A4)');
}
