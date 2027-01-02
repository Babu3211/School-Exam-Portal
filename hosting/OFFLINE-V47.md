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
An isolated prototype in `offline-draft-vault.mjs` encrypts immutable marks/attendance envelopes using WebCrypto AES-GCM and a separate PBKDF2-derived passphrase key (600,000 SHA-256 iterations). IndexedDB partitions by hashed school/UID, checks authenticated data, caps pending records and never uploads or deletes. Test `node hosting/test/test-offline-draft-vault-browser.mjs` on an invented local fixture. No production import, authorization grant, UI unlock, module-specific validation, or replay yet. Browser storage can be evicted; password recovery, durable export and explicit device trust still require design and review. A lost passphrase cannot currently recover the encrypted drafts.
- Explicit opt-in on private devices only, with revocable, time-limited verification. Do not store passwords. If the device is signed out, role is changed, school is switched, or the grant expires, lock access to offline data. Validate the authenticated user and active school membership on reconnection before any upload.
- Store only necessary authorized records in IndexedDB, encrypted with a key gated by local unlock. Fail closed on storage failure. A user-specific encrypted export/recovery flow is needed before allowing queued unsynced data to be discarded.
- Cache bounded, versioned academic snapshots including settings and subject assignments. Disallow offline privilege escalation, user/role management and unauthorized access. Never use stale role data as server authorization.
- Start with marks and attendance. Integrate explicitly at each original validated Save workflow; preserve confirmation, calculations, permissions, and result/ledger formats. Display local pending status separately from server-confirmed success.

## Stage 3 — automatic sync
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
