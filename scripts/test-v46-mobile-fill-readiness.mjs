import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const source=readFileSync(new URL('../mobile-iemis-connector/android/IemisBrowserActivity.java',import.meta.url),'utf8');
const start=source.indexOf('    static String fillAction(');
const end=source.indexOf('    private void fetchWorkspace(',start);
assert.ok(start>=0&&end>start);
const fixture='public class FillReadinessFixture {\n'+source.slice(start,end)+`
 static void check(String expected,String actual){if(!expected.equals(actual))throw new AssertionError(expected+" vs "+actual);}
 public static void main(String[] a){
  check("",fillAction(true,true,"",10,20));
  check("F03",fillAction(false,false,"",10,20));
  check("M06",fillAction(false,true,"M06",10,0));
  check("M05",fillAction(false,true,"M05",10,0));
  check("MATCHED",fillAction(false,true,"",10,0));
  check("M10",fillAction(false,true,"",10,20));
  check("M10",fillAction(false,true,"",0,0));
  System.out.println("PASS Fill action routes: ready, verify Load, review replacement, incompatible assessment, identical marks and incomplete handoff");
 }
}`;
const dir=mkdtempSync(join(tmpdir(),'smss-fill-readiness-'));
try{const file=join(dir,'FillReadinessFixture.java');writeFileSync(file,fixture);execFileSync('java',[file],{stdio:'inherit'});}finally{rmSync(dir,{recursive:true,force:true});}
assert.ok(source.includes('workspaceFill.setEnabled(matched>0&&!workspaceBusy&&!manualMode)'));
assert.ok(source.includes('verifyCurrentForFill(notice,prepare,review,school)'));
assert.ok(!source.includes('workspaceRecovery.performClick()'));
assert.ok(!source.includes('browser.loadAndCaptureMarks('));
const verify=source.slice(source.indexOf('private void verifyCurrentForFill('),source.indexOf('private void refreshAndFill('));
assert.ok(verify.includes('browser.verifyCurrentForm(school,'));
assert.match(verify,/offerFillAfterRead=true;fillStage\("[^"\n]+"\);fetchWorkspace\(notice,prepare,review\);/);
assert.ok(verify.includes('fillResult(false,'));
assert.ok(source.includes('if(continueFill){closeFillProgress();if(workspaceFillRequest!=null&&workspaceFill.isEnabled())workspaceFill.performClick();'));
assert.ok(source.includes('fillResult(true,result.optInt("students")'));
assert.ok(verify.includes('No automatic refresh or Fill.'));
assert.ok(!verify.includes('beginNativeLoad')&&!verify.includes('loadAndCaptureMarks'));
assert.ok(source.includes('refreshAndFill(approved,notice,prepare,approvedSubject)'));
console.log('PASS native Fill and recovery use existing verified form; no automatic official Load or refresh');

assert.ok(!source.includes('Select SMSS attendance term')&&!source.includes('Select attendance term'));
assert.ok(source.includes('Verify loaded IEMIS form')&&source.includes('already pressed official Load'));
