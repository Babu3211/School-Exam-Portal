// Home's top banners and menu: the name of the person logged in, today in Nepali, the number on the bell, and the space
// between the menu entries. Invented data only: the free demo and the invented trial school.
// node hosting/test/test-home-header.mjs <packed folder> ; SMSS_TEST_DB as in test-trial.mjs, databases smss_header* are made here.
import assert from 'node:assert/strict'; import {spawn, execSync} from 'node:child_process'; import {writeFileSync, mkdirSync, cpSync} from 'node:fs'; import {createRequire} from 'node:module'; import {resolve} from 'node:path';
import {nepaliDay} from '../../v47/nepali-day.mjs';
const need = (name, ...places) => { for (const p of places) try { return createRequire(p + '/x.js')(name); } catch {} throw Error('missing ' + name); }, npm = execSync('npm root -g').toString().trim(), {chromium} = need('playwright', process.cwd(), npm, '/opt/npm-tools/node_modules'), pg = need('pg', process.cwd(), npm, '/opt/npm-tools/node_modules');
const dir = resolve(process.argv[2]) + '-header', server = {host: '127.0.0.1', port: 5432, user: 'postgres', password: 'postgres', ...JSON.parse(process.env.SMSS_TEST_DB || '{}')}, PORT = 4756, O = 'http://localhost:' + PORT, shots = 'v47-online-result-artifacts'; mkdirSync(shots, {recursive: true}); cpSync(resolve(process.argv[2]), dir, {recursive: true});
const root = new pg.Pool({...server, database: 'postgres'}); for (const d of ['smss_header', 'smss_header_demo']) { await root.query(`drop database if exists ${d} with (force)`); await root.query('create database ' + d); }
writeFileSync(dir + '/config.json', JSON.stringify({db: {...server, database: 'smss_header'}, inventedData: {super: 'super-pass-1', admin: 'admin-pass-1', teacher: 'teacher-pass-1', viewer: 'viewer-pass-1'}})); writeFileSync(dir + '/demo.json', JSON.stringify({db: {...server, database: 'smss_header_demo'}}));
const app = spawn('node', [dir + '/app.js'], {env: {...process.env, PORT}, stdio: 'inherit'}), errors = []; let browser;
const inside = p => p.waitForFunction(() => document.body?.classList.contains('verified-school'));
const tab = async (width, height) => { const p = await (await browser.newContext({viewport: {width, height}})).newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message)); return p; };
async function demo() {
  const p = await tab(1366, 650), greeting = p.locator('#dashboardGreeting'), count = p.locator('#dashboardBellCount'), box = p.locator('#homeNotices'), role = async r => { await Promise.all([p.waitForNavigation(), p.selectOption('#demoStrip select', r)]); await inside(p); };
  const before = nepaliDay(); await p.goto(O + '/demo/'); await inside(p); assert.equal(await greeting.innerText(), 'नमस्ते Demo Admin ज्यू, परीक्षा पोर्टलमा स्वागत छ।'); assert.equal(await p.locator('#dashboardUserName').innerText(), 'Demo Admin');
  const today = await p.locator('#dashboardToday').innerText(); assert.ok([before, nepaliDay()].some(d => today === `${d.weekday}, ${d.date}\nतिथि: ${d.tithi}`), today);
  // One class of the demo has one subject without marks: one notice, and it opens that class in Work Progress.
  await count.filter({hasText: /^1$/}).waitFor(); await p.screenshot({path: shots + '/home-header-computer.png'}); await p.click('#dashboardBell'); assert.equal(await box.locator('li').count(), 1); assert.match(await box.innerText(), /Class 8 — First Term 2083[\s\S]*Science and Technology/);
  await box.locator('li button').click(); await p.locator('#markProgressRows li').first().waitFor(); assert.deepEqual([await p.locator('#progressClass').inputValue(), await p.locator('#progressTerm').inputValue()], ['8', '1st']);
  // Every menu entry has the same height, and the same space to the next one, at each size of screen.
  for (const [w, h] of [[1366, 650], [1366, 768], [1600, 900], [1024, 600]]) {
    await p.setViewportSize({width: w, height: h}); const m = await p.evaluate(() => { const r = [...document.getElementById('schoolModuleNavigation').children].map(e => (e.matches('details') ? e.firstElementChild : e).getBoundingClientRect()); return {heights: r.map(x => Math.round(x.height)), gaps: r.slice(1).map((x, i) => Math.round(x.top - r[i].bottom)), search: document.getElementById('menuSearch').getBoundingClientRect().height, wide: document.documentElement.scrollWidth - innerWidth}; });
    assert.ok(Math.max(...m.heights) - Math.min(...m.heights) <= 1 && Math.max(...m.gaps) - Math.min(...m.gaps) <= 1 && Math.min(...m.gaps) >= 4, w + 'x' + h + ' ' + JSON.stringify(m)); assert.ok(m.search <= 36 && m.wide <= 0, JSON.stringify(m));
  }
  await role('teacher'); await count.filter({hasText: /^1$/}).waitFor(); assert.equal(await greeting.innerText(), 'नमस्ते Demo Teacher ज्यू, परीक्षा पोर्टलमा स्वागत छ।');
  await role('viewer'); assert.equal(await p.locator('#dashboardUserName').innerText(), 'Demo Viewer'); assert.equal(await p.locator('#dashboardBell').isVisible(), false);
}
async function names() { // accounts without any name: the School Admin writes their own once
  const p = await tab(390, 844), enter = async who => { await p.goto(O + '/'); await p.waitForFunction(() => !document.getElementById('dashboardLogin').disabled); const change = p.locator('#changeSchool'); if (await change.isVisible()) await change.click(); await p.fill('#dashboardSchool', '999990001'); await p.fill('#dashboardEmail', who + '.a@example.invalid'); await p.fill('#dashboardPassword', who + '-pass-1'); await p.click('#dashboardLogin'); await inside(p); }, name = text => p.locator('#dashboardUserName').filter({hasText: text}).waitFor();
  await enter('teacher'); await name('teacher.a'); assert.equal(await p.locator('#dashboardAddName').isVisible(), false); await p.click('#dashboardLogout'); await p.locator('#dashboardLogin').waitFor(); assert.equal(await p.locator('#dashboardGreeting').textContent(), '');
  await enter('admin'); await name('admin.a'); await p.click('#dashboardAddName'); await p.fill('#ownName', '  Invented   Head '); await p.locator('#ownNameDialog button', {hasText: 'Save'}).click(); await name('Invented Head'); assert.equal(await p.locator('#dashboardAddName').isVisible(), false);
  // Theme: white until a colour is chosen; the choice stays after a refresh and a new login, and White brings the first look back.
  const look = () => p.evaluate(() => [document.body, document.getElementById('verifiedSidebar'), document.getElementById('schoolModuleNavigation')].map(e => getComputedStyle(e).backgroundColor)), pick = async id => { await p.locator('.theme-open:visible').click(); await p.click(`[data-theme=${id}]`); await p.click('.theme-close'); }, plain = await look(), sky = ['rgb(217, 236, 255)', 'rgb(191, 224, 255)', 'rgb(191, 224, 255)'];
  assert.deepEqual(plain, ['rgb(235, 236, 249)', 'rgb(255, 255, 255)', 'rgb(255, 255, 255)']); await pick('sky'); assert.deepEqual(await look(), sky);
  await p.click('#dashboardLogout'); await p.locator('#dashboardLogin').waitFor(); await enter('admin'); assert.deepEqual(await look(), sky); await p.reload(); await inside(p); assert.deepEqual(await look(), sky); await pick('white'); assert.deepEqual(await look(), plain);
  await p.reload(); await inside(p); await name('Invented Head'); assert.equal(await p.locator('#dashboardGreeting').innerText(), 'नमस्ते Invented Head ज्यू, परीक्षा पोर्टलमा स्वागत छ।'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await p.locator('.dashboard-heading').scrollIntoViewIfNeeded(); await p.screenshot({path: shots + '/home-header-phone.png'});
}
try {
  for (let i = 0; i < 40; i++) { if ((await fetch(O + '/health').catch(() => null))?.ok) break; await new Promise(r => setTimeout(r, 250)); }
  browser = await chromium.launch(); await Promise.all([demo(), names()]); assert.deepEqual(errors, []); console.log('PASS Home banners, name, Nepali day, notices, menu spacing and theme');
} catch (e) { let n = 0; for (const c of browser?.contexts() ?? []) for (const p of c.pages()) await p.screenshot({path: `${shots}/home-header-failed-${++n}.png`}).catch(() => {}); throw e; } finally { await browser?.close(); app.kill(); await root.end(); }
