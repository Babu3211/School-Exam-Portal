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
  const newReviewed="            reviewed='d17fe9e5473c899d20c7e9908c7ea5e292340137'";
  const expected=reference.replace(oldReviewed,newReviewed).replace(oldLine,newLine+"\n"+pinLine);
  finalIntegrationScopeSafe=reference.includes(oldLine) && reference.includes(oldReviewed) && expected===readFileSync(scopeWorkflow,"utf8");
 }
}
const unexpected=changed.filter(path=>!allowed(path) && !(path==="package.json" && packageScriptsSafe) && !(path===scopeWorkflow && finalIntegrationScopeSafe));
if(unexpected.length) {
 console.error("V47 branch modified V46 production files:",unexpected);
 process.exitCode=1;
} else {
 console.log("V47 production preservation verified: "+changed.length+" reviewed files changed; no V46 runtime production paths modified.");
}
