# V47 Spark-compatible local runtime (development only)

Firebase Hosting on Spark serves static browser assets; it cannot run this Node API. Firebase Cloud Functions/Cloud Run integration requires a billing-enabled project. Do not upgrade to Blaze without explicit owner approval.

A school-owned, already available computer can run the built UI and the isolated API on one origin, without deploying a paid Firebase compute service. This is a development option, **not a verified production hosting solution**. A continuously available machine, independently secured HTTPS reverse proxy for remote users, Firebase authorized domains, credential protection, backups, quota checks and release approval are still required. No public server or DNS is configured by this change.

From the repository checkout:
```sh
node v47/build-hosting.mjs
npm install --prefix v47-runtime --no-package-lock --no-audit --no-fund
V47_FIREBASE_PROJECT_ID=smss-exam-portal-v47 V47_SERVE_BUILT_UI=true npm --prefix v47-runtime start
```
Requires appropriately scoped V47 Application Default Credentials on that computer; never commit keys or place them in dist. Default binding is loopback port 8080. Open http://127.0.0.1:8080 locally. Firebase Auth must allow the local origin. Do not use V46 credentials or data. The runtime refuses non-loopback binding. A reverse proxy must not expose debug endpoints, credentials or other machine services.

After starting the existing local runtime, verify that you reached the Node process rather than Firebase static Hosting:
```sh
curl --fail --silent --show-error http://127.0.0.1:8080/api/v47/runtime-status
```
The response must be JSON with format `smss-v47-runtime-status-v1`, version `V47`, and publicationEnabled, atomicAttendanceEnabled, productionReady and cdcGradeApproved all false. A static HTML response, network failure or different format is not a runtime confirmation. This probe makes no Firebase requests and exposes no school data. It is not a credential, connectivity, quota or production acceptance check.

The marks staging, final publication and atomic attendance write routes remain disabled in this runtime until audited release approval. Existing development endpoints retain their respective authorization gates. No billing, production deployment or data migration occurs here. Firestore read/write/storage quotas still apply across all schools in the project.

References: https://firebase.google.com/docs/hosting/serverless-overview and https://firebase.google.com/docs/firestore/quotas

## Optional read-only Delete impact review

Set `V47_DELETE_REVIEW_ENABLED=true` in the local runtime environment before starting it to allow an authenticated School Admin to request the impact review. The handler permits one review at a time and at most three starts in a rolling minute per process, with a 2,000-document inventory ceiling. These limits are not a shared daily project quota monitor. Keep this flag off unless actively testing; use the V47-only project guard and do not start a production or public service. This does not enable any destructive API, authorize complete inventory, or permit publication. Firebase Hosting alone cannot run the endpoint. No runtime was started or configured on a school computer by this code change.


## Optional permanent Delete API (local rehearsal only)

The isolated Node runtime also exposes a separately gated `POST /api/v47/delete/execute` route. It is disabled by default. For a synthetic/local rehearsal only, configure all three environment values before starting the runtime:

```sh
export V47_DELETE_REVIEW_ENABLED=true
export V47_DELETE_EXECUTION_ENABLED=true
export V47_DELETE_RULES_FREEZE_VERIFIED=true
export V47_DELETE_BACKUP_KEY="$(openssl rand -hex 32)"
```

The execution route verifies the School Admin token, takes a temporary school academic-write freeze, rechecks the exact reviewed inventory fingerprint, writes an encrypted snapshot of affected records to the private Admin-only backup collection, applies one bounded Firestore transaction, verifies every changed document, and releases the temporary freeze only after successful verification. If commit verification fails, it deliberately leaves the school frozen for Admin review. The route never deletes the global Firebase Auth identity. Finance history and teacher-authored academic records are preserved.

This is **not production activation**: use only synthetic emulator/staging data until all cascade schemas, rollback/recovery, quota and independent HTTPS hosting have been audited. The approved active V47 Firestore Rules are deliberately unchanged; the freeze Rules are still a separate candidate in `v47/diagnostics/academic-delete-firestore.rules`. Do not set `V47_DELETE_RULES_FREEZE_VERIFIED=true` until that exact freeze policy has passed Rules review, emulator tests and approved deployment. The runtime now requires this separate acknowledgement in addition to `V47_DELETE_EXECUTION_ENABLED=true`. Never set these flags on a live school runtime or expose the loopback process directly to the internet. Firebase Hosting on Spark still cannot host this Node API; no public HTTPS runtime or DNS is configured by this change.
