# Private Spark capacity preflight — offline, not activation

The production monitoring GET returned HTTP 403. Never interpret that as zero usage. An authorized operator can instead review the Firebase console for the exact V47 project and prepare a private JSON file outside the repository. Do not upload that file, screenshots with account identifiers, credentials or finance records to GitHub.

Required top-level keys: `usage`, `academicReserve`, `workloads`. Usage requires projectId (smss-exam-portal-v47), edition (standard), plan (spark), observedAt (UTC ISO timestamp), sourceReference (private evidence reference), and counts. Counts and academicReserve each contain integer reads, writes, deletes and storageBytes. Record the current Pacific-day operations, storage and observation time; unknown values must remain unavailable, not assumed zero. Workloads must contain measured schoolId, operationId, count, maxAttempts, unitCost (same four integer fields) and measurementReference. See existing finance-spark-capacity.mjs for bounds. Include expected academic activity and all planned retries. No default figures are supplied.

Run on an authorized private machine from the repository root, never in a public workflow:

    node v47/accounting/finance-private-capacity-preflight.mjs < /private/path/capacity-evidence.json

Output contains aggregate counts only; no source references, individual school IDs or workload identifiers. Exit 0 means within the existing 70% planning ceiling; exit 2 means over it; exit 1 means invalid/unavailable evidence. Evidence older than 30 minutes or from a different Pacific day is rejected. The command does not independently verify observations, reserve quota, establish billing eligibility or authorize posting. It makes no network call and no database write. The actual private production operator, official forms, backup/restore and owner acceptance remain separate release gates. This module is not a hosted browser asset. No V46, live rules or billing changes.
