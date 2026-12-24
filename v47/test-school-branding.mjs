import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {brandingMain,brandingPhotos,safeImage,MAX_LOGIN_PHOTOS} from './school-branding.mjs';
import {levelTotals,renderLevelPie} from './dashboard-pie.mjs';
const S='12345678',img='data:image/jpeg;base64,AAAA';
assert.equal(MAX_LOGIN_PHOTOS,5);
assert.deepEqual(brandingMain(S,{schoolId:S,version:3,logo:img,banner:'https://x.test/a.jpg'}),{version:3,logo:img,banner:''});
assert.equal(brandingMain(S,{schoolId:'87654321',version:3,logo:img}),null);assert.equal(brandingMain(S,null),null);
assert.equal(brandingPhotos(S,{schoolId:S,photos:Array(9).fill(img)}).length,5);
assert.deepEqual(brandingPhotos(S,{schoolId:S,photos:[img,'data:image/svg+xml;base64,AAAA',4]}),[img]);
assert.deepEqual(brandingPhotos(S,{schoolId:'1',photos:[img]}),[]);assert.equal(safeImage('javascript:alert(1)'),'');
const rows=['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))].map(classId=>({classId,students:10}));
const levels=levelTotals(rows);assert.deepEqual(levels.map(r=>r.students),[30,50,30,20,20]);assert.ok(Math.abs(levels.reduce((n,r)=>n+r.percent,0)-100)<1e-9);
assert.deepEqual(levelTotals([{classId:'9',students:4}]).map(r=>r.key),['9-10']);assert.deepEqual(levelTotals([]),[]);
// 3D pie: one top per level, a darker front edge only for levels that face the reader.
{const el=name=>({name,attrs:{},kids:[],style:{},setAttribute(k,v){this.attrs[k]=v},append(...k){this.kids.push(...k)}}),doc={createElement:el,createElementNS:(_,n)=>el(n)};
 const [svg,legend]=renderLevelPie(doc,rows).kids,paths=svg.kids,tops=paths.filter(p=>p.attrs.d.startsWith('M0 0L'));
 assert.equal(tops.length,5);assert.ok(paths.length>5&&paths.length<10);assert.equal(paths.indexOf(tops[0]),paths.length-5,'tops are drawn over the edges');
 assert.ok(paths.every(p=>!/NaN|undefined/.test(p.attrs.d)));assert.equal(legend.kids[0].kids.length,5);assert.equal(renderLevelPie(doc,[{classId:'9',students:4}]),null)}
// Computer-only presentation: every new visible rule sits inside a wide-screen query.
const css=readFileSync(new URL('./dashboard-layout.css',import.meta.url),'utf8'),added=css.slice(css.indexOf('/* Login photos (School Admin'));
assert.match(added,/#loginPhotos,\.verified-school #loginPhotos\{display:none\}\n\.verified-school #dashboardLevelAnalytics\{display:none\}\n@media\(min-width:1000px\)/);
assert.match(added,/@media\(min-width:701px\)\{\n \.verified-school #dashboardLevelAnalytics:not\(\[hidden\]\)\{display:block\}/);assert.doesNotMatch(added,/@media[^{]*max-width/);
// Teacher and Viewer have no attendance panel; that must not hide the pie beside it.
assert.match(css,/\.dashboard-right-column:has\(>#dashboardCurrentAttendance\[hidden\]\):not\(:has\(>#dashboardLevelAnalytics:not\(\[hidden\]\)\)\)\{display:none\}/);
console.log('PASS school branding: own school pictures only, five photos, school level totals, computer-only layout');
