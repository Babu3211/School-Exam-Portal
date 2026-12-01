# GitHub reviewed publication — owner-approved design, not live activation

Architecture preparation authorized 2026-11-30. The owner explicitly requires a separate approval before real marks publication, V46 unchanged, Firebase Spark only. Do not interpret this document, Admin draft approval, or a green synthetic test as authorization to publish.

## Operator flow
1. School Admin saves the full subject/class/term Draft and confirms the exact private review. A Teacher or Viewer cannot supply an arbitrary reviewer UID.
2. Existing read-only packet workflow produces bounded current review scope, roster count, settings/draft fingerprint, expected prior publication pointer, and an **UNAPPROVED** owner request tied to the reviewed source commit. No student names, marks or reviewer UID printed. Each request expires after 24 hours.
3. Owner must separately approve the exact request digest (one school, class, subject, term, roster, revision, prior pointer and reviewed commit). A GitHub approval phrase is not authentication on its own; a trusted repository operator must verify the separate owner decision. No automatic publication or bulk approval.
4. Before any live execution, require exact reviewed branch parent, first-attempt one-time invocation, dedicated V47-only credential, independent rules fingerprint, verified owner approval, declared remaining quota within reserve and current read-only authoritative review. Use existing stage/atomic CAS publication services; never enable browser raw mark writes. Quota estimates are not live telemetry; stop if usage is unknown or inadequate.
5. Verify exact committed header, pointer, audit, read view and committed-reader content after commit. On an interrupted or uncertain execution, inspect the pointer and audit first; never blindly retry. Retire the consumed live invocation.
6. Only after separate operational acceptance may an actual result be published. This is an operator-run workflow, not an automatic Teacher Save/Publish service. Firestore Spark quota, current V46 reconciliation, real backup/restore, IEMIS/CDC and live two-school acceptance remain release gates.

## Implemented here
- Pure request generator and approval validator with exact scope, SHA-256 request fingerprint, reviewed commit, expiry and bounded declared Spark budget. Extra postflight reads included in estimates.
- Existing read-only GitHub diagnostic emits unsigned/unapproved requests. It does not dispatch a live job. GitHub manual dispatch availability on a development-only workflow remains unverified.
- Real Admin SDK local emulator rehearsal using the existing exact packet executor, synthetic explicit owner consent, one-shot stage/commit, replay rejection and independent read-only postflight.
- No new live executor, live secret mapping, environment approval setting, production deployment, billing, Firestore Rules changes, student/mark mutations or V46 access. A separately reviewed exact one-time live invocation and independent acceptance are still required.

## Exact-request read-only preflight
The reusable `server-github-publication-preflight.mjs` revalidates a separately approved request against the exact current school, draft, reviewer membership, settings, roster and publication pointer in one read-only transaction. It is not a live invocation, credential-bearing workflow, owner identity proof, quota measurement, rules fingerprint verification, backup certification or write permit. The emulator covers stale revision, replay and matching digest rejection. An actual request still needs separately verified owner consent and operational preconditions; no automatic live publication is installed.
