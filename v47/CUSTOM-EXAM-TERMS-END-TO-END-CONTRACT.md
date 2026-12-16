# V47 Custom Exam Terms — End-to-End Contract (Design Only)

Status: IMPLEMENTATION IN PR #509 / NOT YET MERGED OR DEPLOYED. The schema, server-verified identity, custom-term creation, atomic rename/reorder, school-scoped history, configured grade/GPA preview, Excel review/import identity, and Admin-only term UI are implemented on the isolated branch and covered by regression/emulator tests. CI must pass on the latest PR head and browser acceptance remains required. This contract does not authorize production deployment, production data migration, marks publication, or deletion.

## User-visible requirement

School Admin can create, rename (display label only), reorder, and deactivate school-specific exam terms. Each term owns independent Subject Assessment Settings. The same immutable term ID must scope marks, mark settings, ledgers, grade sheets, GPA, exports, and audit records. Built-in First, Second, Third, and Final terms remain supported. Weekly/Monthly remain legacy/built-in identifiers only where already supported; do not silently add them to the regular exam-term UI.

## Canonical data model

Collection: `schools/{schoolId}/exams/{termId}`

Built-in records remain backward compatible:
```js
{ schoolId, term } // id is one of weekly, monthly, 1st, 2nd, 3rd, final
```

New custom records use a stable opaque ID (never the editable label):
```js
{
  schoolId,
  term: termId,                 // equals document ID
  label: "Unit Test",            // 1..60 chars, display only
  order: 5,                      // bounded non-negative integer
  kind: "custom",
  active: true,
  schemaVersion: 1,
  createdAt: serverTimestamp(),
  createdBy: uid,
  updatedAt: serverTimestamp(),
  updatedBy: uid
}
```

Term ID format: `custom_[a-z0-9]{12,32}`; generated once by a trusted client-side cryptographic UUID source, then validated server-side. Do not derive the ID from a label. Labels are not identifiers and may be duplicated only if the product explicitly chooses to allow it; default acceptance is case-insensitive uniqueness within one school.

## Identity and authorization rules

1. A term ID is accepted only after a server-authoritative lookup confirms that the term document exists, belongs to the active school, is active, and has a valid schema.
2. A syntax-only synchronous validator is not authorization. It may validate shape, but every read/write service must verify school ownership and active state.
3. School Admin may create a term and edit label/order. Term ID, schoolId, kind, schemaVersion, createdAt, and createdBy are immutable.
4. Teachers/viewers may only read terms according to existing school membership and assignment rules; no role escalation.
5. Deactivation is not physical deletion. It is blocked while any settings, drafts, reviewed saves, marks, ledger snapshots, published results, or exports refer to the term. Historical reporting may still read inactive terms.
6. Never permit browser-side delete of a term. Physical deletion remains disabled unless a separately audited server workflow proves zero dependencies and provides recoverable backup.
7. Firestore Rules must validate exact document shapes and changedKeys. No generic wildcard grant. All collection paths remain nested under the authenticated school.

## Required end-to-end integration

- Term catalog: built-in + school-scoped verified custom term records; deterministic sort by order, then label/ID.
- Exam Management: create form (label + order), list, rename/reorder, deactivate review; explicit confirmation; no silent removal.
- Subject Settings: key remains `classId_subjectId_termId`; each term has its own independent settings record. Settings are create-once until immutable versioning is implemented.
- Marks: retain `termId` in every mark/draft/reviewed-save identity. Replace any global allowlist with school-scoped verified term resolution before write.
- Ledgers and grade sheets: selected term ID must be passed through all queries and rendering. Display label comes from the verified term record; never use label as a query key.
- GPA and exports: include only the selected term's verified records; file metadata includes term ID and label; imported files cannot override schoolId or termId.
- Historical V46 adapter: continue recognizing existing aliases without rewriting historical records. Never infer custom terms from free-form text.
- Offline/cache: cache key includes schoolId + termId + settings version; revalidate term active state before writes after reconnect.
- Audit: create/edit/deactivate events record actor, school, term ID, previous/new label/order/state, timestamp, and request correlation ID.

## Rollout sequence (must be separate, reviewable steps)

1. [x] Add schema validators and pure tests; no production data changes.
2. [x] Add server-authoritative term resolver and emulator tests for school isolation, inactive terms, malformed docs, role changes, and cross-school IDs.
3. [x] Add Firestore Rules for custom term document shape, immutable identity, and atomic rename/reorder; update rules parity tests. Test every existing built-in path remains unchanged. Deactivation remains blocked.
4. [x] Update settings and marks services to require verified term context. Update all term allowlists atomically; never leave one draft/review/teacher path on a stale list.
5. [x] Update grade ledger, Grade Sheet preview, GPA, report selectors, Excel review/import identity and regression tests. Browser acceptance remains outstanding.
6. [x] Add School Admin Exam Management UI for create, rename and reorder. Safe deactivation UI is intentionally not enabled until complete dependency inventory and emulator coverage exist.
7. [ ] Run all CI suites on the latest PR head, then complete browser acceptance for Admin/Teacher/Viewer, custom-term settings, marks, history, GPA, Grade Sheet and Excel. Do not treat CI alone as browser acceptance.
8. [ ] Stage only after CI and browser acceptance pass. No production deployment or real school data migration without explicit approval.

## Acceptance tests (release blockers)

- Custom term can be created once; duplicate ID and duplicate normalized label are rejected.
- A teacher/viewer cannot create, rename, reorder, or deactivate terms.
- School A cannot resolve or write using School B's term ID.
- Inactive terms remain visible for historical read-only reports but reject new settings/marks writes.
- Two terms for the same class/subject produce distinct settings IDs and never overwrite one another.
- Marks, draft review, ledger, Grade Sheet, GPA, Excel import/export all use the same term ID.
- Existing six built-in IDs continue to pass all legacy and current rules tests.
- Missing marks remain visibly "Missing"; no synthetic score/grade/GPA is created.
- No real marks are published by tests; all test data is synthetic.
- No V46 production file changes, no billing activation, no deployment.

## Explicit non-goals

- Do not change V46.
- Do not change existing marks or historical term IDs.
- Do not enable term deletion.
- Do not publish marks or modify production school data.
- Do not enable paid Firebase billing.
- Do not merge this design branch into the V47 work branch as an implementation.
