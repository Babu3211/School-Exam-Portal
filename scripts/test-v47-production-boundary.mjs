import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
const base=process.env.V47_BASE_REF || "origin/main";
// Compare the final files against the current production branch, not the merge-base.
// Three-dot history flags safely restored V46 files as changes even when contents match.
const output=execFileSync("git",["diff","--name-only",base,"HEAD"],{encoding:"utf8"});
const changed=output.trim().split("\n").filter(Boolean);
assert.ok(changed.length>0,"No V47 changes found");
const allowed=path=>
 // This PR changes only the V47 Hosting readiness gate and its exact legacy CI scope guard.
 (path===".github/workflows/v45-final-integration-check.yml" && process.env.GITHUB_HEAD_REF==="fix/v47-hosting-build-before-release-gate") ||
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
 packageScriptsSafe=Object.entries(originalScripts).every(([key,value])=>currentScripts[key]===value)
   && Object.keys(currentScripts).filter(key=>!(key in originalScripts)).every(key=>key.startsWith("test:v47"))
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
// Exact owner-requested V46 to V47 transition; no general V46 exception.
const transitionFiles=[
 "index.html",
 "android-update-notice.mjs",
 "android-app/capacitor.config.json",
 "android-app/RELEASE-GUIDE.md",
 ".github/workflows/android-release.yml",
 "scripts/test-pwa-upgrade.mjs",
 "scripts/test-v46-preservation.mjs",
 ".github/workflows/v45-final-integration-check.yml",
 "scripts/test-v47-production-boundary.mjs"
];
let transitionScopeSafe=false;
if(process.env.GITHUB_HEAD_REF==="feat/v46-open-v47-force-android-update"){
 const git=args=>execFileSync("git",args,{encoding:"utf8"}).trimEnd();
 const exactBase="56ebdad357829169a96e1909daffe8923a231a83";
 const reviewed=[["index.html","593450b88be2b8fee8b79ab033ca3d1fd9984089"],["android-update-notice.mjs","17e9c4d182f14705c1612afdc3bda8832a42bf87"],["android-app/capacitor.config.json","9d683b70e81c6d14b29c60ecc564822b2130f73f"],["android-app/RELEASE-GUIDE.md","2b2ba525a5bdd18a9c0c37db6e798f5ee7b800e3"],[".github/workflows/android-release.yml","cfc2000192e17289628eab93388c94e0d0631ecd"],["scripts/test-pwa-upgrade.mjs","d5154306b0552024893e915cfcf1e96cf936284a"],["scripts/test-v46-preservation.mjs","d5baac9063afa510c021f788570b435dfdfe51e4"]];
 if(git(["rev-parse",base])===exactBase &&
    changed.length===transitionFiles.length &&
    transitionFiles.every(path=>changed.includes(path)) &&
    reviewed.every(([path,blob])=>git(["rev-parse","HEAD:"+path])===blob)){
  const workflow=readFileSync(".github/workflows/v45-final-integration-check.yml","utf8");
  transitionScopeSafe=workflow.includes("Exact V46 to V47 migration requested by the owner") &&
    workflow.includes("feat/v46-open-v47-force-android-update") &&
    workflow.includes("V46 to V47 migration scope");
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
// Exact reviewed V47 teacher-ledger Save gate repair; no V46 runtime exceptions.
let teacherSaveGateScopeSafe=false;
if(process.env.GITHUB_HEAD_REF==="fix/v47-teacher-ledger-save-gates-20261217"){
 const git=args=>execFileSync("git",args,{encoding:"utf8"}).trimEnd();
 const exactBase="4112c775e50f58e5135b8257e9cd316856d7aa84";
 const reviewed=[
  ["v47/diagnostics/activate-school-internal-save.mjs","f23ce28b6033f9ddb4fd7cef5881d66de57e58ab"],
  ["v47/diagnostics/test-school-internal-save-opt-in.mjs","8fe027e0398c90132476782dd72c26ea7ead9206"]
 ];
 const scopeWorkflow=".github/workflows/v45-final-integration-check.yml";
 const androidWorkflow=".github/workflows/android-release.yml";
 const expected=new Set([...reviewed.map(([path])=>path),scopeWorkflow,"scripts/test-v47-production-boundary.mjs",androidWorkflow]);
 const workflow=readFileSync(scopeWorkflow,"utf8");
 teacherSaveGateScopeSafe=git(["rev-parse",base])===exactBase &&
  changed.length===expected.size && changed.every(path=>expected.has(path)) &&
  reviewed.every(([path,blob])=>git(["rev-parse","HEAD:"+path])===blob) &&
  git(["rev-parse","HEAD:"+androidWorkflow])==="d0f435ded6c61d047d8283e38147b888cdb47e4e" &&
  workflow.includes("fix/v47-teacher-ledger-save-gates-20261217") &&
  workflow.includes("Unexpected V47 teacher-ledger Save gate repair scope") &&
  workflow.includes("Teacher Save boundary test drift");
}
const unexpected=changed.filter(path=>!allowed(path) && !(path==="package.json" && packageScriptsSafe) && !(path===scopeWorkflow && finalIntegrationScopeSafe) && !(transitionScopeSafe && transitionFiles.includes(path)) && !(teacherSaveGateScopeSafe && (path==="scripts/test-v47-production-boundary.mjs" || path===".github/workflows/v45-final-integration-check.yml" || path===".github/workflows/android-release.yml")) );
if(unexpected.length) {
 console.error("V47 branch modified V46 production files:",unexpected);
 process.exitCode=1;
} else {
 console.log("V47 production preservation verified: "+changed.length+" reviewed files changed; no V46 runtime production paths modified.");
}
