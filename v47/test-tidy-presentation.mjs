import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {installTidyPresentation,isQuietMessage,tidyStyle} from './tidy-presentation.mjs';
const page=new JSDOM('',{url:'https://portal.example.invalid/'}).window;
Object.assign(globalThis,{window:page,document:page.document,location:page.location,MutationObserver:page.MutationObserver});
const {REPORT_VIEW_MARKUP}=await import('./native-report-view.mjs');
const {PROFILE_VIEW_MARKUP}=await import('./native-school-profile.mjs');
const {VIEWS}=await import('./native-review-workspace.mjs');
// Problems must never be hidden with the routine notes.
for(const text of ['विद्यालय प्रमाणित भयो।','3 सदस्य लोड भए।'])assert.equal(isQuietMessage(text),true);
for(const text of ['','Loading…','लगइन असफल: अनुमति छैन','विद्यालय प्रमाणित भएन।','Read-only — परीक्षा हेर्न मिल्छ; सिर्जना वा परिवर्तन गर्न मिल्दैन।','Saved successfully.'])assert.equal(isQuietMessage(text),false,text);
for(const [route,markup] of [['report-preview',REPORT_VIEW_MARKUP],['school-settings',PROFILE_VIEW_MARKUP],['question-paper',VIEWS['question-paper'].markup]]){
 const doc=new JSDOM('<main></main>').window.document;globalThis.MutationObserver=doc.defaultView.MutationObserver;
 doc.querySelector('main').innerHTML=markup;
 const root={getElementById:id=>doc.getElementById(id),querySelector:s=>doc.querySelector(s),querySelectorAll:s=>doc.querySelectorAll(s),append:(...n)=>doc.body.append(...n)};
 const controls=()=>[...doc.querySelectorAll('main :is(button,input,select,textarea,iframe,tbody,[id])')].filter(n=>!n.id.startsWith('tidy')).map(n=>n.tagName+'#'+n.id+(n.disabled?' off':'')+(n.hidden?' hidden':'')).sort();
 const before=controls();const stop=installTidyPresentation({root,route,doc});
 assert.deepEqual(controls(),before,route+' keeps every control, its id and its state');
 stop();
}
assert.match(readFileSync(new URL('./native-academic-presentation.mjs',import.meta.url),'utf8'),/stopTidy\(\);stopActions\(\)/);
assert.doesNotMatch(tidyStyle('attendance'),/#refresh/,'Attendance keeps its V46 look');
console.log('PASS clean screens keep every control; errors stay visible');
