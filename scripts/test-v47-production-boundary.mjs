import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
const base=process.env.V47_BASE_REF || "origin/main";
// Compare the final files against the current production branch, not the merge-base.
// Three-dot history flags safely restored V46 files as changes even when contents match.
const output=execFileSync("git",["diff","--name-only",base,"HEAD"],{encoding:"utf8"});
const changed=output.trim().split("\n").filter(Boolean);
// V47's shared package manifest is intentionally different from V46 main.
// Ignore it only when byte-identical to the exact PR base or previous V47
// push commit. A package change remains subject to the strict allowlist below.
const packageBaseline=process.env.GITHUB_BASE_REF?.startsWith("smss-v47-")
 ? "origin/"+process.env.GITHUB_BASE_REF
 : ["push","workflow_dispatch"].includes(process.env.GITHUB_EVENT_NAME)&&process.env.GITHUB_REF_NAME?.startsWith("smss-v47-")
  ? "HEAD^" : null;
if(packageBaseline){
 try{
  const baselineBlob=execFileSync("git",["rev-parse",packageBaseline+":package.json"],{encoding:"utf8"}).trim();
  const headBlob=execFileSync("git",["rev-parse","HEAD:package.json"],{encoding:"utf8"}).trim();
  if(baselineBlob===headBlob){
   const index=changed.indexOf("package.json");
   if(index>=0)changed.splice(index,1);
  }
 }catch{
  // Missing comparison history is not permission to ignore package.json.
 }
}
assert.ok(changed.length>0,"No V47 changes found");
// Root-level Render Blueprint is allowed only as one tightly constrained V47
// free preview service. Validate its complete security/deployment boundary here.
let renderBlueprintSafe=false;
if(changed.includes("render.yaml")){
 const blueprint=readFileSync("render.yaml","utf8");
 const serviceCount=(blueprint.match(/^  - type: web$/gm)||[]).length;
 renderBlueprintSafe=serviceCount===1 &&
  blueprint.includes("name: smss-v47-free-runtime") &&
  blueprint.includes("runtime: node") &&
  blueprint.includes("plan: free") &&
  blueprint.includes("branch: feat/v47-free-https-delete-runtime-20261218") &&
  blueprint.includes("autoDeployTrigger: off") &&
  blueprint.includes("value: smss-exam-portal-v47") &&
  blueprint.includes("value: render") &&
  blueprint.includes("value: /etc/secrets/v47-service-account.json") &&
  blueprint.includes("value: \"false\"") &&
  blueprint.includes("key: V47_DELETE_EXECUTION_ENABLED") &&
  blueprint.includes("key: V47_DELETE_RULES_FREEZE_VERIFIED") &&
  !/V47_DELETE_EXECUTION_ENABLED\s+value:\s*["']?true/i.test(blueprint) &&
  !/V47_DELETE_RULES_FREEZE_VERIFIED\s+value:\s*["']?true/i.test(blueprint) &&
  !/V47_DELETE_BACKUP_KEY|BEGIN PRIVATE KEY|private_key\s*:/i.test(blueprint);
 assert.ok(renderBlueprintSafe,"Root render.yaml must remain one V47-only Free service with Delete execution disabled and no credentials");
}
const allowed=path=>
 path.startsWith("src/v47/") ||
 path.startsWith("v47/") ||
 path.startsWith(".github/workflows/v47-") ||
 path==="v47-runtime/server.mjs" ||
 path==="v47-runtime/package.json" ||
 path==="v47-runtime/static-handler.mjs" ||
 // Explicit reviewed V47-only private finance entrypoints; no wildcard or V46 exceptions.
 path==="v47-runtime/finance-bootstrap-readiness.mjs" ||
 path==="v47-runtime/finance-identity-preflight.mjs" ||
 path==="v47-runtime/finance-release-readiness.mjs" ||
 path==="v47-runtime/finance-salary-activation-preflight.mjs" ||
 path==="v47-runtime/finance-salary-command.mjs" ||
 path==="v47-runtime/finance-salary-receipt-check.mjs" ||
 path==="v47-runtime/SPARK-LOCAL-OPTION.md" ||
 path==="render.yaml" && renderBlueprintSafe ||
 path.startsWith("scripts/test-v47-") ||
 path==="scripts/build-v47-spark-staging.mjs" ||
 path==="scripts/audit-v46-tenant-migration.mjs" ||
 path==="scripts/prepare-v47-v46-ui-port.mjs" ||
 path==="firebase.v47.spark.json" ||
 path.startsWith("prototypes/v47/") ||
 path.startsWith("docs/V47-") ||
 path===".github/workflows/v47-development-checks.yml" ||
 path==="firestore.v47.prototype.rules" ||
 path==="firebase.v47.emulator.json";
// package.json is shared; only additive V47 test scripts are allowed.
let packageScriptsSafe=true;
if(changed.includes("package.json")){
 const baseline=JSON.parse(execFileSync("git",["show",base+":package.json"],{encoding:"utf8"}));
 const current=JSON.parse(readFileSync("package.json","utf8"));
 const originalScripts=baseline.scripts||{};
 const currentScripts=current.scripts||{};
 const privateSaveScript="node v47/test-teacher-private-save-only.mjs";
 const privateSaveAppend=" && npm run test:v47:teacher-private-save";
 const subjectSettingsScript="node v47/test-create-subject-exam-settings.mjs";
 const subjectNameEditScript="node v47/test-subject-name-edit.mjs";
 const subjectAttendanceExcelScript="node v47/test-subject-attendance-excel.mjs";
 const incompleteGradePreviewScript="node v47/test-iemis-class-ledger-preview.mjs && node v47/test-iemis-gpa-preview.mjs && node v47/test-iemis-grade-ledger-preview.mjs && node v47/test-iemis-grade-sheet-preview.mjs";
 const subjectAppend=" && npm run test:v47:subject-settings && npm run test:v47:subject-name-edit";
 const subjectAttendanceExcelAppend=" && npm run test:v47:subject-attendance-excel";
 const incompleteGradePreviewAppend=" && npm run test:v47:incomplete-grade-preview";
 packageScriptsSafe=Object.entries(originalScripts).every(([key,value])=>
     key==="test:v47" ? currentScripts[key]===value+privateSaveAppend+subjectAppend+subjectAttendanceExcelAppend+incompleteGradePreviewAppend : currentScripts[key]===value)
   && currentScripts["test:v47:teacher-private-save"]===privateSaveScript
   && currentScripts["test:v47:subject-settings"]===subjectSettingsScript
   && currentScripts["test:v47:subject-name-edit"]===subjectNameEditScript
   && currentScripts["test:v47:subject-attendance-excel"]===subjectAttendanceExcelScript
   && currentScripts["test:v47:incomplete-grade-preview"]===incompleteGradePreviewScript
   && Object.keys(currentScripts).filter(key=>!(key in originalScripts)).every(key=>
     ["test:v47:teacher-private-save","test:v47:subject-settings","test:v47:subject-name-edit","test:v47:subject-attendance-excel","test:v47:incomplete-grade-preview"].includes(key))
   && Object.entries(baseline).filter(([key])=>key!=="scripts").every(([key,value])=>JSON.stringify(current[key])===JSON.stringify(value))
   && Object.keys(current).every(key=>key==="scripts" || key in baseline);
}
// One-time final-main CI reconciliation: no runtime or legacy file exception.
 // Exact base, branch, and byte-for-byte scope-workflow transformation only.
 // Normal development branches retain the original deny-by-default boundary.
const scopeWorkflow=".github/workflows/v45-final-integration-check.yml";
let finalIntegrationScopeSafe=false;
if(process.env.GITHUB_HEAD_REF==="integration/v47-main-preflight-20261213" && changed.includes(scopeWorkflow)){
 const git=(args)=>execFileSync("git",args,{encoding:"utf8"}).trimEnd();
 const exactBase="edb1ffed4c1abe9c312f8911023ca622eeedbce3";
 if(git(["rev-parse",base])===exactBase){
  const reference=execFileSync("git",["show","ba2004f373dd1cb300d82c70b6458ead7a152253:"+scopeWorkflow],{encoding:"utf8"});
  const selfBlob=git(["rev-parse","HEAD:scripts/test-v47-production-boundary.mjs"]);
  const oldLine="            assert delta=={scheduler,scope_check}, 'Integration tree differs from reviewed V47 snapshot'";
  const newLine="            assert delta=={scheduler,scope_check,'scripts/test-v47-production-boundary.mjs'}, 'Integration tree differs from reviewed V47 snapshot'";
  const pinLine="            assert subprocess.check_output(['git','rev-parse','HEAD:scripts/test-v47-production-boundary.mjs'],text=True).strip()=="+"'"+selfBlob+"', 'Boundary test drift'";
  const oldReviewed="            reviewed='59aa56725f1985aaa61fd57d184e2cf01b88df4d'";
  const newReviewed="            reviewed='25294b01455af5528d8989acd072301ba590a2d7'";
  const expected=reference.replace(oldReviewed,newReviewed).replace(oldLine,newLine+"\n"+pinLine);
  finalIntegrationScopeSafe=reference.includes(oldLine) && reference.includes(oldReviewed) && expected===readFileSync(scopeWorkflow,"utf8");
 }
}
// Exact one-time login audit review against the already integrated V47 main.
if(process.env.GITHUB_HEAD_REF==="fix/v47-login-quota-safe-20261214" && changed.includes(scopeWorkflow)){
 const git=args=>execFileSync("git",args,{encoding:"utf8"}).trimEnd();
 const exactBase="edf80f6efd26dce1d35c52f17f24616f51326f3d";
 if(git(["rev-parse",base])===exactBase){
  const reference=execFileSync("git",["show",exactBase+":"+scopeWorkflow],{encoding:"utf8"});
  const marker="          unexpected=changed-allowed";
  const block="          # Exact one-time V47 read-only quota diagnostic review, not runtime or deployment permission.\n          if os.environ.get('GITHUB_HEAD_REF')=='fix/v47-login-quota-safe-20261214':\n            reviewed=[[\".github/workflows/v47-live-login-diagnosis.yml\",\"3ff9b89ea3d276af14d5cf120a7df6ffac77ce2b\"],[\"v47/diagnostics/check-live-school-login.mjs\",\"6aeca76f2687ce58af1e28c3e4b832d259323270\"],[\"v47/diagnostics/login-inventory-readonly.mjs\",\"518ed602d6e004b56ee4b0aacfae251bf5e2a4ee\"],[\"v47/diagnostics/test-login-inventory-readonly.mjs\",\"bfd7f4d1379f7e6fa35c3a4cfcc7705b040c4249\"]]\n            expected={p[0] for p in reviewed}|{'.github/workflows/v45-final-integration-check.yml','scripts/test-v47-production-boundary.mjs'}\n            assert changed==expected, 'Unexpected login diagnostic scope'\n            assert subprocess.check_output(['git','rev-parse','origin/main'],text=True).strip()=='edf80f6efd26dce1d35c52f17f24616f51326f3d', 'Main changed: repeat review'\n            for path,blob in reviewed:\n              assert subprocess.check_output(['git','rev-parse','HEAD:'+path],text=True).strip()==blob, 'Reviewed login diagnostic drift: '+path\n            assert subprocess.check_output(['git','rev-parse','HEAD:scripts/test-v47-production-boundary.mjs'],text=True).strip()=='__BOUNDARY_BLOB__', 'Login boundary test drift'\n            allowed=expected\n".replace("__BOUNDARY_BLOB__",git(["rev-parse","HEAD:scripts/test-v47-production-boundary.mjs"]));
  finalIntegrationScopeSafe=reference.split(marker).length===2 && reference.replace(marker,block+marker)===readFileSync(scopeWorkflow,"utf8");
 }
}
// Exact one-time registration of previously reviewed opt-in tooling, not live activation.
if(process.env.GITHUB_HEAD_REF==="fix/v47-save-opt-in-main-registration-20261214" && changed.includes(scopeWorkflow)){
 const git=args=>execFileSync("git",args,{encoding:"utf8"}).trimEnd();
 const exactBase="e1e60535d36e3d8b0c0e578d229235dc82fb66fd";
 if(git(["rev-parse",base])===exactBase){
  const reference=execFileSync("git",["show",exactBase+":"+scopeWorkflow],{encoding:"utf8"});
  const marker="          unexpected=changed-allowed";
  const block="          # Exact one-time registration of tested school Save opt-in; not activation permission.\n          if os.environ.get('GITHUB_HEAD_REF')=='fix/v47-save-opt-in-main-registration-20261214':\n            reviewed=[[\".github/workflows/v47-school-internal-save-opt-in.yml\",\"64e7a3a3e95a45f7d11df4f3a1886b7d051b8b1d\"],[\"v47/diagnostics/activate-school-internal-save.mjs\",\"fde0119167ac2707ecc975c64c7b1ad0e694c082\"],[\"v47/diagnostics/test-school-internal-save-opt-in.mjs\",\"92fd02460180a49988bab087c7e6e9bab1bbdccd\"]]\n            expected={p[0] for p in reviewed}|{'.github/workflows/v45-final-integration-check.yml','scripts/test-v47-production-boundary.mjs'}\n            assert changed==expected, 'Unexpected school Save registration scope'\n            assert subprocess.check_output(['git','rev-parse','origin/main'],text=True).strip()=='e1e60535d36e3d8b0c0e578d229235dc82fb66fd', 'Main changed: repeat review'\n            for path,blob in reviewed:\n              assert subprocess.check_output(['git','rev-parse','HEAD:'+path],text=True).strip()==blob, 'Reviewed school Save file drift: '+path\n            assert subprocess.check_output(['git','rev-parse','HEAD:scripts/test-v47-production-boundary.mjs'],text=True).strip()=='__BOUNDARY_BLOB__', 'Save registration boundary drift'\n            allowed=expected\n".replace("__BOUNDARY_BLOB__",git(["rev-parse","HEAD:scripts/test-v47-production-boundary.mjs"]));
  finalIntegrationScopeSafe=reference.split(marker).length===2 && reference.replace(marker,block+marker)===readFileSync(scopeWorkflow,"utf8");
 }
}
// Exact #478 integration; canonical Rules remain unchanged.
if(process.env.GITHUB_HEAD_REF==="fix/v47-teacher-save-main-integration-20261214" && changed.includes(scopeWorkflow)){
 const git=args=>execFileSync("git",args,{encoding:"utf8"}).trimEnd();
 const exactBase="c7249080f0fc4fe4d99992308ea71cd717bbbc8f";
 if(git(["rev-parse",base])===exactBase){
  const reference=execFileSync("git",["show",exactBase+":"+scopeWorkflow],{encoding:"utf8"});
  const marker="          unexpected=changed-allowed";
  const block="          # Exact #478 integration, no permission to activate candidate Rules.\n          if os.environ.get('GITHUB_HEAD_REF')=='fix/v47-teacher-save-main-integration-20261214':\n            reviewed=[[\".github/workflows/v47-assigned-teacher-internal-save.yml\",\"36f25efb003246d8295b014be069e0fc3ed48333\"],[\"v47/browser-e2e/run.mjs\",\"ef2088669b14a7d7ba56d1241a83a47f9833b8fa\"],[\"v47/diagnostics/activate-school-internal-save.mjs\",\"0c9d95f17f577f5b2e03520e801d4870b0e6a433\"],[\"v47/diagnostics/teacher-internal-candidate-rules.mjs\",\"3215470f79790852b7c3f9c40aba632c7f3aaa33\"],[\"v47/diagnostics/test-school-internal-save-opt-in.mjs\",\"fd7a828a0b24b9409494d115ab0a80bc5497e340\"],[\"v47/experiments/spark-reviewed-class-save/test-assigned-teacher-candidate.mjs\",\"53f8e2b11404a0c5256512c9ee651e733f488309\"],[\"v47/spark-reviewed-class-save.mjs\",\"3d4a81dfb49f5c7e637303f26d2df94d72da6e02\"],[\"v47/teacher-assigned-class-console.mjs\",\"238ee1cfcc8830cb9ddc7eeb26817552a8042870\"],[\"v47/teacher-internal-ledger-plan.mjs\",\"3c2819f645d3d276fd7c986ebe137f800359f0c7\"],[\"v47/teacher-internal-ledger-save.mjs\",\"eff23411b5120223350dd366092c503651fad713\"],[\"v47/teacher-v46-grid-workspace.mjs\",\"cedee0123de736b2c99b4ce57e497efcaddd6701\"],[\"v47/test-teacher-internal-ledger-plan.mjs\",\"41aa88b375256bda809d5964db1a703393f71417\"]]\n            expected={p[0] for p in reviewed}|{'.github/workflows/v45-final-integration-check.yml','scripts/test-v47-production-boundary.mjs'}\n            assert changed==expected, 'Unexpected Teacher Save integration scope'\n            assert subprocess.check_output(['git','rev-parse','origin/main'],text=True).strip()=='c7249080f0fc4fe4d99992308ea71cd717bbbc8f', 'Main changed: repeat review'\n            for path,blob in reviewed:\n              assert subprocess.check_output(['git','rev-parse','HEAD:'+path],text=True).strip()==blob, 'Reviewed Teacher Save file drift: '+path\n            assert subprocess.check_output(['git','rev-parse','HEAD:scripts/test-v47-production-boundary.mjs'],text=True).strip()=='__BOUNDARY_BLOB__', 'Teacher Save boundary drift'\n            allowed=expected\n".replace("__BOUNDARY_BLOB__",git(["rev-parse","HEAD:scripts/test-v47-production-boundary.mjs"]));
  finalIntegrationScopeSafe=reference.split(marker).length===2 && reference.replace(marker,block+marker)===readFileSync(scopeWorkflow,"utf8");
 }
}
const unexpected=changed.filter(path=>!allowed(path) && !(path==="package.json" && packageScriptsSafe) && !(path===scopeWorkflow && finalIntegrationScopeSafe));
if(unexpected.length) {
 console.error("V47 branch modified V46 production files:",unexpected);
 process.exitCode=1;
} else {
 console.log("V47 production preservation verified: "+changed.length+" reviewed files changed; no V46 runtime production paths modified.");
}
