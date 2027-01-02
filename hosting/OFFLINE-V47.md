# V47 offline-first development (own hosting only)

Base: successful `ops/hosting-release` commit `05e56b354352643776afd751b5796c81ba20560b`.
Production deployment is triggered by pushing to that branch. Work must remain in a separate development branch. No V46, production database, authentication, permissions, hosting configuration, or module UI/calculation changes.

## Stage 1 — public application shell (experimental)
The normal build is unchanged. Only an isolated build with `SMSS_OFFLINE_SHELL=1 node hosting/build-release.mjs rel` generates a static-cache worker instead of the network-only worker. Never deploy this experimental build to a domain that uses real school data. The worker pre-downloads public, versioned build files without credentials, checks ETag and immutable version, and falls back to the exact static shell only after a network failure. No API responses, login credentials, runtime records, dynamic result lookups, demo traffic, or writes enter the cache. Failed installs keep the previous worker. No forced activation or cache mixing.

Local targeted tests:
- `node hosting/test/test-offline-shell.mjs`
- `node hosting/test/test-offline-shell-browser.mjs` (Playwright Chromium must be installed; optional SMSS_CHROMIUM_PATH)
- syntax check the new files and build script.

The shell alone does not enable offline login, data reads or saves. The current SDK substitute speaks to the school's same-origin HTTPS API; the current server authorizes every call and stores records in PostgreSQL. Do not turn on a Firebase offline API; it is not the deployment architecture.

## Stage 2 — trusted-device, school/account-scoped local data
An isolated prototype in `offline-draft-vault.mjs` encrypts immutable marks/attendance envelopes using WebCrypto AES-GCM and a separate PBKDF2-derived passphrase key (600,000 SHA-256 iterations). IndexedDB partitions by hashed school/UID, checks authenticated data, caps pending records and never uploads or deletes. Test `node hosting/test/test-offline-draft-vault-browser.mjs` on an invented local fixture. No production import, authorization grant, or UI unlock yet. The experimental attendance replay path described below now records validated server receipts or review-required outcomes inside the encrypted vault; original drafts are retained. Browser storage can be evicted; password recovery, durable export and explicit device trust still require design and review. A lost passphrase cannot currently recover the encrypted drafts.
- Explicit opt-in on private devices only, with revocable, time-limited verification. Do not store passwords. If the device is signed out, role is changed, school is switched, or the grant expires, lock access to offline data. Validate the authenticated user and active school membership on reconnection before any upload.
- Store only necessary authorized records in IndexedDB, encrypted with a key gated by local unlock. Fail closed on storage failure. A user-specific encrypted export/recovery flow is needed before allowing queued unsynced data to be discarded.
- Cache bounded, versioned academic snapshots including settings and subject assignments. Disallow offline privilege escalation, user/role management and unauthorized access. Never use stale role data as server authorization.
- Start with marks and attendance. Integrate explicitly at each original validated Save workflow; preserve confirmation, calculations, permissions, and result/ledger formats. Display local pending status separately from server-confirmed success.

## Stage 3 — automatic sync (daily attendance experimental, marks not enabled)
Implemented an isolated daily-attendance adapter in `offline-academic-replay.mjs` using the **original** `saveReviewedSchoolAttendance` and `saveAssignedTeacherAttendance` and V47 Rules. It captures a signed, short-lived (maximum 24 h) online baseline with exact school/member/assignment/student/attendance record versions. A valid reconnect requires the same currently authenticated account and school, active membership and assignment, matching version evidence and original validated fields. A server-only receipt is committed atomically with the academic write; a lost response can be retried by operation ID/digest without rewriting data. Internal receipt paths are blocked from public Record APIs. No raw queued HTTP writes and no unrestricted backend authorization.
 
The foreground/reconnect coordinator in `offline-attendance-sync.mjs` uses the encrypted local vault, fresh current-session owner checks, an explicit same-origin API transport, Web Locks single owner, bounded retry and durable receipt/review states. It never deletes drafts or marks local success without a matching receipt. Changed versions/expired baseline/invalid record or revoked assignment retain the draft for review. If Web Locks or valid account is unavailable, it pauses; no background sync claim. The 100-draft experimental cap includes settled drafts; production needs a separately reviewed retention/export and bulk attendance workflow. No normal screen imports it, no live API registration, no schema or rules changes.
 
Tests: `node hosting/test/test-offline-academic-replay.mjs` (memory, actual Rules and Save functions); `SMSS_OFFLINE_TEST_PG=1 ...` only against the isolated CI database; `node hosting/test/test-offline-attendance-sync-browser.mjs` for real Chromium IndexedDB/HTTP/reconnect, loss of response, conflict and session checks.
 
Marks replay remains deliberately blocked until the full-class roster, optional subject, settings, reviewed-draft and main-ledger revision contract is implemented and verified for Admin and assigned Teacher. Never reduce the original marks review or validation to a generic write. Remaining requirements:
- Queue immutable, durably saved operation identifiers bound to school, user, document/version, module and original validation inputs. Use one sync owner across tabs, retry only retryable failures with bounded backoff, and check real connectivity and current authorization. Process on app foreground/reopen and reconnect, not just the browser's online event. Never replay arbitrary recorded HTTP requests.
- Reuse the existing server transaction preconditions (document `version`, `expect`, verify writes) after auditing the module save contract. Add server-side operation receipts atomically with verified writes so loss of response cannot duplicate changes. Reject conflicts; retain both versions for authorized resolution. For multiple documents, commit atomically. No blind last-write-wins or automatic deletion.
- Extend one module at a time: student/staff, reports/ID cards, settings, salary/finance. Financial postings, irreversible deletions, public result publication, password resets, IEMIS live access, registration and external services are online-only until their distinct validated workflows can be guaranteed safe. For public lookup and external service requests, an internet connection remains necessary.
- iOS suspends closed apps and may reclaim storage; sync resumes on reopen. Never promise background completion or permanent browser storage.

## Release gates (all must pass before any live change)
- Unit tests, actual own-hosting full-build test, synthetic local Postgres and authenticated browser tests; never copy real school records into the test environment.
- Existing portal Login, roles and school isolation, Student/Staff, Subjects, Marks (all terms, CDC levels, optional subjects), Attendance, Grade Ledger/Sheet, QR/ID Card, salary/accounting and IEMIS regressions.
- Two tabs/devices editing the same data, lost response, stale server version, double sync, quota exhaustion, browser restart, session expiry, logout, changed role, stale build and app upgrade; verify no loss/duplicate/overwrite and retry after reopen.
- Chromium desktop and Android plus Safari/iPhone physical or supported real-device testing; inspect all pending/synced/conflict states.
- Owner-approved backup and a reversible, separately approved release. No push to production branch, deploy, schema/rules or live-data changes during development.
