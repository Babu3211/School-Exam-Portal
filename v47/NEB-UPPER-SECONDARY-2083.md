# Grade 11/12 — NEB/CDC 2083 review foundation
Source: CDC Letter Grading Directive 2083, sections 5 and 6(2)(a,b), Schedule 1:
https://moecdc.gov.np/content/647/letter-grading-directory--2083/
PDF: https://giwmscdnone.gov.np/media/pdf_upload/LetterGrading083_k5pneb6.pdf
Readable duplicate used for page 3 and page 6 verification:
https://goreto.edu.np/wp-content/uploads/2026/06/CDC-Nepal-Grading-System-PDF-NEB-SEE.pdf
NEB annual reference: https://butwal.neb.gov.np/get-file/downloads/Downloads-202607241641052900.pdf#page=86
NEB Grade 12 framework: https://neb.gov.np/detail/234

The new pure review module accepts explicitly verified theory/internal maxima,
component marks, credit splits and an independently verified student subject
roster. No fixed curricular subject count, no invented code, no assumed 75/25.
Grade 12 minimum is D in TH and C in IN; grade 11 uses the same conservative
review threshold, not a school promotion decision. Missing and absent remain
distinct. Credit-weighted points are an unrounded review candidate. Final
letter mapping/rounding, subject code catalogue, elective registration,
terminal conversion, pure-theory/practical exceptions, NEB sheet layout,
official GPA and publication require further independent verification.
No authentication, persistence or production route is connected by this
foundation. It does not modify class 1–10 or the V46 calculation or hosting.

## Selected annual reference prefill
Seven general-stream subject pairs were transcribed from the official NEB Ashadh 2083 PDF text: separate Grade 11/12 code, TH/IN maxima and credit split. The PDF screenshot endpoint failed, so these rows are a review reference rather than a certified complete catalogue. The existing Admin Final settings form offers explicit selection/confirmation, fills only the unsaved editor, and displays (does not persist) credit splits. No mandatory list, no automatic writes, no use in terminal terms. Full subject catalogue and grade-sheet integration remain pending.

## Explicit student subject assignment review
Existing subject_assignments documents use studentId:subjectId identity. The separate inventory validates school/class, active catalogue and roster, exact assignment IDs and duplicates. It never assumes all pupils take all subjects, never infers registration from marks and never certifies a complete enrollment even when every pupil has at least one subject. The exact registration comparison is a consistency check only, not an authenticated registration source. The 15,000 assignment cap is a technical review bound, not a subject-count requirement. No grade-report route or Firestore write is enabled until an independently verified registration source and read bounds are integrated.

## Admin enrollment inventory UI
The existing Student Subject Assignment workspace now provides a server-read-only Grade 11/12 inventory with explicit per-student subjects, missing assignments, 25-row pages, class/session invalidation and a 2,000 scanned-document safety limit. No certification of NEB registration or snapshot consistency, no official grades. No new data fields, writes or Rules. Larger inventories fail closed and require a reviewed paginated design. Browser tests cover separate schools and synthetic records.

## Private component grade ledger
Grade 11/12 Final Admin-only source reuses the existing exact Draft transaction and roster/settings rechecks. Observed explicit assignments are read before/after, never treated as authenticated registration. Grade rows show only assigned subjects, exact Theory/Internal maxima and component grades; missing registration/settings remain visibly missing. Current Draft reader requires whole-class saved drafts, so sparse elective entry is not yet supported. No official GPA, student sheet, Excel/print, or publication. This source is a private review, not a NEB-certified result.

## Grade XI blank design and private per-student component review
Official NEB source screenshot verified, PDF page 72 (printed page 66), https://surkhet.neb.gov.np/neb-notice-file/Notices-202508301214059778.pdf#page=72 . The older 2082 sample explicitly includes separate TH/IN subject codes, credits, GPA, extra-credit subjects, and prepared/checked/head teacher fields. The blank XI reference uses only clearly shown rows and does not certify 2083 or Grade XII design. Actual Grade 11/12 private student component review derives from the same verified Draft and observed assignments, not a forged official grade sheet. No inferred code, credit split, final grade or GPA; print and Excel remain blocked. Scope and role tests added.

## School-configured terminal review
The same verified private source now supports 1st, 2nd and 3rd Terms. It uses actual saved component maxima and totals; shows a reference letter grade from the unrounded total percentage, not NEB-certified terminal grading. Annual D/C eligibility is not applied to terminal terms. Student sheets remain private, print/export/pairing and official GPA disabled. Full-class saved Draft limitation and authenticated registration requirements remain. Two-school emulator coverage and separate term regressions added.

## Incomplete saved Drafts and private credit review
An absent Draft or absent settings is shown as unavailable for explicitly assigned students; invalid existing Draft, changed settings, stale scope, or failed permissions still block the review. No missing value is replaced by zero. Admin Final review accepts two independent Excel pastes (registration and explicit TH/IN credit). Exact school/class/student/subject scope, duplicate detection, registration equality, credit sum against persisted subject credit, and D/C eligibility are required before calculating an unapproved weighted candidate. Extra-credit students, missing/absent marks, unknown credits and unmatched registration are blocked. No authentication of NEB registration, official GPA, print, export, storage or publication. Pasted data clears when report scope changes.

## Grade 11/12 subject-specific private Draft route
Admin and assigned Teacher subject entry use explicit existing school-scoped studentId:subjectId assignment documents. In ready-mode only, the class manifest pins the full active roster; each exact assignment document (including missing documents) is re-read in the transaction before save and in postflight. A new assignment for a member therefore invalidates a stale selection. Existing full-class Drafts with different enrollment are retained rather than overwritten. No new rules or fields. Legacy-mode or zero assigned students are read-only; this does not certify NEB registration. Private review and the NEB report accept exact assignment-specific Drafts; historical full-class Drafts remain reviewable without rewrite. Official grading, publication, IEMIS transfers, and broader class reports remain unapproved. The 1,500 per-subject read bound is technical and not a curriculum constraint.

## Separate Grade XI/XII school report routes
Grade Ledger, Grade Sheet, Mark Ledger and Mark Entry Ledger use the same school-scoped NEB private Draft reader, with explicit student subject assignments. No IEMIS login or IEMIS transfer for Grade XI/XII. The existing Grade 1–10 V46/IEMIS behavior is preserved. Private XLSX exports carry an explicit non-official notice and require fresh role and report verification; missing and absent totals stay distinct from numeric zero. Official GPA, grade issuance and publication remain outside this private review. The readable 2083 directive copy, PDF pages 3 and 6, confirms the existing percentage bands and Grade XII theory D/internal C certificate thresholds; the official-host URL was unavailable on 2026-12-07. Grade XI school assessment must follow the directive without implying Grade XII board certificate authority. No data migration or permission changes.

## Assigned Teacher to Admin handoff
Grade 11/12 uses the same exact subject-specific roster in the Teacher Draft review reader, Excel export, create-only Admin Draft copy and matching immutable private review. Requires a ready manifest for copy; never replaces a pre-existing Admin Draft. Stale assignment/revision or mismatched roster blocks the transaction. Unit coverage for both upper-secondary classes and isolated Chromium handoff added. No publication, official grade or live data changes.

## Combined release candidate
Consolidates NEB private Teacher-to-Admin handoff, four report routes, private print and GPA component audit from separate reviewed branches. Official grade issuance, publication and production remain gated.
