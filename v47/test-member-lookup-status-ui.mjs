import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./school-admin.html',import.meta.url),'utf8');
const js=readFileSync(new URL('./school-admin-console.mjs',import.meta.url),'utf8');
const view=readFileSync(new URL('./native-school-admin-view.mjs',import.meta.url),'utf8');
const toggle=js.slice(js.indexOf('async function toggleMember('),js.indexOf('function reviewMemberDelete('));
assert.ok(toggle.length>200);
assert.match(js,/const managed=\['teacher','viewer'\]\.includes\(member\.role\);\s*if\(managed\)menu\.append\([^\n]*toggleMember/,'Only Teacher/Viewer rows may change status');
assert.match(js,/if\(managed\)menu\.append\([^\n]*reviewMemberDelete/,'Only Teacher/Viewer rows may be removed');
assert.match(toggle,/if\(busy\|\|loggingIn\|\|signingOut\)return/);
const order=['session=requireCurrentAdmin()','const latest=await findSchoolMember({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid})','latest.role!==member.role||latest.active!==member.active','if(!confirm(','assertSameAdmin(session);\n  await setSchoolMemberActive({db,api,actor:session.actor,schoolId:session.schoolId,uid:member.uid,active:!member.active,expectedActive:member.active})'].map(x=>toggle.indexOf(x));
assert.ok(order.every((x,i)=>x>=0&&(!i||x>order[i-1])),'Session, fresh server status, confirmation, then expected-value update');
// One simple page: no raw UID/Subject text inputs, no stale V46 banner, no partial list.
for(const source of [html,view.replaceAll('\\"','"')]){
 for(const id of ['findMemberUid','memberUid','assignmentUid','assignmentClass','assignmentSubject'])assert.match(source,new RegExp('<select id="'+id+'"'));
 assert.doesNotMatch(source,/सञ्चालनमा रहेको V46|moreMembers|activateAssignment|deactivateAssignment|toggleFoundMember/);
 const advanced=source.slice(source.indexOf('<details id="advancedTools">'));
 for(const id of ['exportSchoolSnapshot','snapshotStatus','manualMemberUid'])assert.ok(advanced.includes('id="'+id+'"'),'Advanced only: '+id);
}
// Both entries show the same workspace markup.
const area=source=>source.slice(source.indexOf('<section id="schoolArea"'),source.lastIndexOf('</section>')).trim();
const markup=JSON.parse(view.slice('const MARKUP='.length,view.indexOf(';\nconst STYLE=')));
assert.equal(area(html),area(markup));
// Rules only allow an inactive create, so giving a duty is create then activate.
const duty=js.slice(js.indexOf('async function changeDuty('),js.indexOf("$('assignTeacher').onclick"));
assert.ok(duty.indexOf('confirm(')<duty.indexOf('createTeacherAssignment(')&&duty.indexOf('createTeacherAssignment(')<duty.indexOf('setTeacherAssignmentActive('));
assert.match(duty,/e\?\.message!=='Assignment already exists'\)throw e/);
// One job per tab: every part of the page is behind exactly one of them, and only the list is open at first.
for(const source of [area(html),area(markup)]){
 const panes=source.split(/<div id="pane/).slice(1),names=['Members','Duty','Add','More'];assert.deepEqual(panes.map(p=>p.slice(0,p.indexOf('"'))),names);
 assert.deepEqual(panes.map(p=>/^\w+" class="pane" hidden>/.test(p)),[false,true,true,true]);
 for(const [i,ids] of [['findMemberUid','members','refresh','financeRolePanel'],['assignmentUid','assignmentClass','assignmentSubject','assignTeacher','dutyList'],['role','newMemberAccount','memberUid','add','teacherBatch'],['memberResetPanel','advancedTools','manualMemberUid']].entries())for(const id of ids)assert.ok(panes[i].includes('id="'+id+'"'),names[i]+': '+id);
}
console.log('PASS Users & Roles table, fresh status check, dropdown-only inputs, one-step duty and Advanced tools');
