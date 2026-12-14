# Private Spark capacity preflight — offline, not activation

The production monitoring GET returned HTTP 403. Never interpret that as zero usage. An authorized operator can instead review the Firebase console for the exact V47 project and prepare a private JSON file outside the repository. Do not upload that file, screenshots with account identifiers, credentials or finance records to GitHub.

Required top-level keys: `usage`, `academicReserve`, `workloads`. Usage requires projectId (smss-exam-portal-v47), edition (standard), plan (spark), observedAt (UTC ISO timestamp), sourceReference (private evidence reference), and counts. Counts and academicReserve each contain integer reads, writes, deletes and storageBytes. Record the current Pacific-day operations, storage and observation time; unknown values must remain unavailable, not assumed zero. Workloads must contain measured schoolId, operationId, count, maxAttempts, unitCost (same four integer fields) and measurementReference. See existing finance-spark-capacity.mjs for bounds. Include expected academic activity and all planned retries. No default figures are supplied.

Run on an authorized private machine from the repository root, never in a public workflow:

    node v47/accounting/finance-private-capacity-preflight.mjs < /private/path/capacity-evidence.json

Output contains aggregate counts only; no source references, individual school IDs or workload identifiers. Exit 0 means within the existing 70% planning ceiling; exit 2 means over it; exit 1 means invalid/unavailable evidence. Evidence older than 30 minutes or from a different Pacific day is rejected. The command does not independently verify observations, reserve quota, establish billing eligibility or authorize posting. It makes no network call and no database write. The actual private production operator, official forms, backup/restore and owner acceptance remain separate release gates. This module is not a hosted browser asset. No V46, live rules or billing changes.

## Initial 15-school payroll pilot
The same optional offline preflight now supports `--payroll-pilot` using fresh observed usage, academic reserve and one `monthly-payroll` workload per school. The caller supplies measured/conservative unit costs and maxAttempts; no automatic estimates from school names or enrollment. The default cohort is 15, adjustable with the optional `pilotSchoolLimit` field (1–30 per planning run). Input order is priority. Output contains input row numbers and staff counts, with partial/deferred batches explicit; no school IDs or private references. Exit 0 means all requested work fits the conservative plan; 2 means any work was deferred or baseline exceeds the ceiling; 1 means invalid evidence. Never interpret these outputs as a quota reservation or automatic activation. Re-observe actual usage before processing each batch. No actual school enablement, posting or payment.

    node v47/accounting/finance-private-capacity-preflight.mjs --payroll-pilot < /private/path/pilot-evidence.json


### Full demo payroll capacity scenario
For the existing private `--payroll-pilot` review, `operationId: monthly-payroll-full-demo` selects the provisional 600-read/43-write planning floor per staff-period, per attempt (10 monthly/review/bank writes + 28 fund evidence/review writes + 5 multi-component atomic demo writes). The earlier `monthly-payroll` floor remains valid only for its narrower scope. These are engineering estimates, not observed usage or proof the multi-component rules pass. Actual measured conservative costs and realistic storage/index estimates must be supplied; use higher costs when warranted. Initial salary settings, corrections, fund settlement posting and ordinary accounting are excluded and need separate budget. No automatic activation or posting.

### Settlement-inclusive capacity planning
`monthly-payroll-settlement-demo` uses a provisional 1,400-read/113-write floor (43 earlier writes plus fourteen possible five-write settlement batches), per staff-period per attempt. EPF atomic settlement CI 47246708707 passed; other funds have evidence/review tests but their combined settlement paths are not yet individually certified. The read floor is an engineering estimate, not observed billing; measure actual usage and include all other operation costs. Earlier modes are narrower and must not be used to budget this larger workflow. No school activation, quota reservation or real posting.
