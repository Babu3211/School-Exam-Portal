import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./marks-entry.html',import.meta.url),'utf8');
const js=readFileSync(new URL('./marks-entry-console.mjs',import.meta.url),'utf8');
for(const id of ['settingsCreateArea','newSettingsComponents','createExamSettings','settingsCreateResult'])assert.ok(html.includes('id="'+id+'"'));
assert.match(js,/prepareNewSubjectExamSettings,createNewSubjectExamSettings/);
const start=js.indexOf("$('createExamSettings').onclick=async()=>"),end=js.indexOf('function invalidateClassMarks()',start);
assert.ok(start>=0&&end>start);
const handler=js.slice(start,end);
for(const pattern of [/confirmSaveReview\(/,/await revalidate\(\)/,/existing\.exists\(\)/,/createNewSubjectExamSettings\(\{db,api,actor,settings\}\)/,/invalidateClassMarks\(\)/])assert.match(handler,pattern);
assert.ok(handler.indexOf('confirmSaveReview(')<handler.indexOf('createNewSubjectExamSettings('));
assert.ok(handler.indexOf('await revalidate()')<handler.indexOf('existing.exists()'));
assert.ok(handler.indexOf('existing.exists()')<handler.indexOf('createNewSubjectExamSettings('));
assert.match(handler,/selectedSubject=await api\.getDoc/);
assert.match(handler,/selectedSubject\.data\(\)\.schoolId!==selectedSchoolId/);
assert.match(handler,/selectedSubject\.data\(\)\.class!==classId/);
assert.match(handler,/selectedSubject\.data\(\)\.active!==true/);
assert.ok(handler.indexOf('selectedSubject=await api.getDoc')<handler.indexOf('createNewSubjectExamSettings('));
assert.match(handler,/parseSettingsComponents\(\$\('newSettingsComponents'\)\.value\)/);
const {parseSettingsComponents}=await import('./settings-component-parser.mjs');
assert.deepEqual(parseSettingsComponents('assessment,Assessment,137.5\nproject,Project,62.5'),[{key:'assessment',name:'Assessment',fullMarks:137.5},{key:'project',name:'Project',fullMarks:62.5}]);
for(const invalid of ['x,Exam,','x,,10',',Exam,10','x,Exam,0','x,Exam,-2','x,Exam,100001','x,Exam,NaN','x,Exam,1e2','x,Exam,2,3'])assert.throws(()=>parseSettingsComponents(invalid));
assert.deepEqual(parseSettingsComponents(''),[]);
console.log('PASS shared component parser rejects invalid full marks and preserves valid decimal maxima');
const helper=readFileSync(new URL('./create-subject-exam-settings.mjs',import.meta.url),'utf8');
assert.match(helper,/await api\.runTransaction\(db,async transaction=>/);
assert.match(helper,/const existing=await transaction\.get\(ref\)/);
assert.match(helper,/if\(existing\.exists\(\)\)throw new Error/);
assert.match(helper,/const subject=await transaction\.get\(subjectRef\)/);
assert.match(helper,/subjectData\.schoolId!==prepared\.schoolId/);
assert.match(helper,/subjectData\.class!==prepared\.classId/);
assert.match(helper,/subjectData\.active!==true/);
assert.match(helper,/transaction\.set\(ref,prepared\)/);
assert.ok(helper.indexOf('transaction.get(ref)')<helper.indexOf('transaction.set(ref,prepared)'));
console.log('V47 create-once exam settings UI and transactional no-overwrite guard wired; emulator verification still required');

assert.doesNotMatch(html,/additionalSettingsTerms|Apply identical settings to additional terms/);
assert.doesNotMatch(handler,/additionalTerms|additionalSettingsTerms/);
assert.match(handler,/createNewSubjectExamSettings\(\{db,api,actor,settings\}\)/);
assert.match(helper,/additionalTerms/);
assert.match(helper,/Each examination term must be configured and saved independently/);

// Assigning onchange twice silently overrides the earlier safety handler.
assert.equal((js.match(/\$\('subjectId'\)\.onchange=/g)??[]).length,1);
assert.match(js,/\$\('subjectId'\)\.onchange=\(\)=>\{optionRequest\+\+;invalidateClassMarks\(\);clearSubjectSettingsEditor\(\);lock\(false\)\}/);
// Native unsaved-mark protection must precede invalidation; standalone behavior remains unchanged.
assert.match(js,/if\(collection==='subjects'\)\{if\(connection&&!canDiscardLocalMarks\(\)\)return;invalidateClassMarks\(\);clearSubjectSettingsEditor\(\)\}/);
assert.match(js,/const canDiscardLocalMarks=\(\)=>!busy&&\(!hasLocalMarkEdits\(\)\|\|window\.confirm/);
assert.match(js,/if\(connection\)for\(const id of Object\.keys\(markFilterKeys\)\)\$\(id\)\.addEventListener\('change',guardLocalMarkFilter,true\)/);
assert.match(js,/function clearSubjectSettingsEditor\(\)\{\$\('primaryAchievementCount'\)\.value='';clearLegacySettingsEditor\(\);\$\('newSettingsComponents'\)\.value='';/);

assert.match(html,/id="legacyTermCoverage"/);
assert.match(js,/const coverage=await Promise\.all\(terms\.map/);
assert.match(js,/api\.getDocFromServer\(api\.doc\(db,'schools',selectedSchoolId,'mark_settings',target\.id\)\)/);
assert.match(handler,/settings\.components\.map\(c=>c\.name\+' \/ '\+c\.fullMarks\)/);

assert.match(js,/explainLegacySettingsReview\(input,error\)/);
assert.match(js,/row\.source\|\|'—'/);
assert.match(js,/if\(row\.status==='Ready'\)/);

const {primarySettingsFromAchievementCount}=await import('./settings-component-parser.mjs');
for(const grade of ['1','2','3','4','5'])for(const [raw,count] of [['33',33],['४८',48],['225',225],['5000',5000]]){
 const parts=primarySettingsFromAchievementCount(raw,grade);
 assert.equal(parts[0].fullMarks,count);assert.equal(parts[1].fullMarks,count*4);
 assert.deepEqual(parseSettingsComponents(parts.map(c=>[c.key,c.name,c.fullMarks].join(',')).join('\n')),parts);
}
for(const raw of ['', '0','-1','1.5','5001','1e2','unknown'])assert.throws(()=>primarySettingsFromAchievementCount(raw,'4'));
assert.throws(()=>primarySettingsFromAchievementCount('33','6'));
const shortcut=js.slice(js.indexOf("$('fillPrimarySettings').onclick"),js.indexOf('function clearLegacyClass()'));
assert.match(shortcut,/actor\?\.role!=='school_admin'/);assert.match(shortcut,/window\.confirm/);
assert.doesNotMatch(shortcut,/createNewSubjectExamSettings|runTransaction|\.set\(/);
console.log('PASS primary settings shortcut: bilingual count, derived maxima, explicit form-only action and no writes');


assert.match(js,/prepareReviewableLegacySettingsEditor\(\{schoolId:selectedSchoolId,classId,subjectId,examId,subjects,records\}\)/);
assert.match(js,/result\.equivalentSources===true&&!window\.confirm/);
assert.match(js,/candidate=prepareReviewableLegacySettingsEditor\(input\)/);
assert.match(js,/JSON\.stringify\(now\.sourceIds\?\?\[now\.sourceId\]\)!==JSON\.stringify\(row\.sourceIds\?\?\[row\.sourceId\]\)/);
console.log('PASS shared equivalent source form preview and complete source identity revalidation before explicit Admin create');

// Changing term must discard even manually typed or generated later-term
// values, additional term selections, stale success notices, and batch previews.
const termChange=js.slice(js.indexOf("$('term').onchange="),js.indexOf("$('subjectId').onchange="));
assert.match(termChange,/clearSubjectSettingsEditor\(\);lock\(false\)/);
const clearScope=js.slice(js.indexOf('function clearSubjectSettingsEditor()'),js.indexOf('let classMarkRoster='));
assert.match(clearScope,/\$\('newSettingsComponents'\)\.value=''/);
assert.match(clearScope,/\$\('laterTermSettingsNotice'\)\.textContent=''/);
assert.doesNotMatch(html,/additionalSettingsTerms|additionalTerms/);
assert.match(clearScope,/clearLegacyClass\(\)/);
assert.match(clearScope,/\$\('settingsCreateResult'\)\.textContent=''/);
console.log('PASS changing examination term clears manual and suggested settings, stale batch selections and notices');


// Native workspace and standalone page must expose the same independent-term contract.
const nativeView=readFileSync(new URL('./native-marks-entry-view.mjs',import.meta.url),'utf8');
const nativeStart=nativeView.indexOf('export const VIEW_MARKUP=');
const nativeEnd=nativeView.indexOf('";',nativeStart);
const nativeMarkup=nativeView.slice(nativeStart,nativeEnd);
assert.match(nativeMarkup,/Set Independent Term Components/);
assert.match(nativeMarkup,/हरेक Term का आफ्नै स्वतन्त्र Assessment Settings हुन्छन्/);
assert.doesNotMatch(nativeMarkup,/additionalSettingsTerms|Apply identical settings to additional terms|Prepare Later Term from First Term|First Term बाट समीक्षा नमुना/);
assert.match(nativeMarkup,/छानिएको Term का Assessment Settings मात्र समीक्षा हुन्छन्/);
console.log('PASS native Assessment Settings UI matches independent per-term settings; no cross-term copy controls or stale First-Term guidance');
