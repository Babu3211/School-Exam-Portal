/** Standalone V47-only local/staging API process. Never imported by V46. */
import {fileURLToPath} from "node:url";
import {createV47StaticHandler} from "./static-handler.mjs";
import {initializeApp,applicationDefault,getApps} from "firebase-admin/app";
import {getAuth} from "firebase-admin/auth";
import {getFirestore} from "firebase-admin/firestore";
import {createV47ApiServer} from "../src/v47/node-api-server.mjs";
import {requireV47FirebaseProjectId} from "../src/v47/isolated-project-guard.mjs";

// Explicit opt-in prevents accidental connection to the production V46 project.
const projectId=requireV47FirebaseProjectId(process.env.V47_FIREBASE_PROJECT_ID);
const port=Number(process.env.PORT ?? 8080);
if(!Number.isInteger(port) || port<1 || port>65535)throw new Error("Invalid PORT");
const app=getApps().find(app=>app.name==="v47-staging") ?? initializeApp({credential:applicationDefault(),projectId},"v47-staging");
const staticHandler=process.env.V47_SERVE_BUILT_UI==="true"?await createV47StaticHandler(fileURLToPath(new URL("../v47/dist/",import.meta.url))):null;
// Destructive Delete is disabled by default. Enabling it requires a frozen school,
// exact reviewed fingerprint, encrypted backup key and trusted loopback runtime.
const deleteReviewEnabled=process.env.V47_DELETE_REVIEW_ENABLED==='true';
const deleteBackupKey=process.env.V47_DELETE_BACKUP_KEY;
const deleteExecutionEnabled=deleteReviewEnabled&&process.env.V47_DELETE_EXECUTION_ENABLED==='true'&&process.env.V47_DELETE_RULES_FREEZE_VERIFIED==='true'&&typeof deleteBackupKey==='string'&&/^[a-f0-9]{64}$/i.test(deleteBackupKey);
const departedWorkEnabled=process.env.V47_DEPARTED_WORK_READ_ENABLED==='true';
const server=createV47ApiServer({auth:getAuth(app),firestore:getFirestore(app),staticHandler,deleteReviewEnabled,deleteExecutionEnabled,deleteBackupKey,departedWorkEnabled});
const host=process.env.HOST ?? "127.0.0.1";
const renderExternalUrl=process.env.RENDER_EXTERNAL_URL;
let trustedRenderProxy=false;
if(process.env.V47_TRUSTED_HTTPS_PROXY==="render"&&typeof renderExternalUrl==="string"){
 try{trustedRenderProxy=new URL(renderExternalUrl).protocol==="https:";}catch{}
}
if(!["127.0.0.1","::1","localhost"].includes(host)&&!(host==="0.0.0.0"&&trustedRenderProxy))
 throw Error("V47 runtime must bind to loopback unless the verified Render HTTPS proxy is explicitly enabled");
server.listen(port,host,()=>{
 console.log("V47 isolated API listening on port "+port+" for "+projectId);
});
