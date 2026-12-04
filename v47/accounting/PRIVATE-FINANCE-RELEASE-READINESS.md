# Combined private finance release preflight

Run the existing private bootstrap and Spark capacity checks together with one bounded stdin input on an authorized private V47 computer. It validates the capacity evidence before reading the six bootstrap documents and requires the selected school's workload to be included. No production writes or grants are installed.

Input is a private JSON object with exactly two keys: identity (the existing schoolId, fiscalYear, makerToken, approverToken object documented in PRIVATE-BOOTSTRAP-READINESS.md) and capacity (usage, academicReserve, workloads documented in PRIVATE-SPARK-PREFLIGHT.md). Keep both tokens and all evidence off GitHub and out of chat. Use independently authenticated existing school members and properly scoped ADC.

    V47_FIREBASE_PROJECT_ID=smss-exam-portal-v47 node v47-runtime/finance-release-readiness.mjs < /private/path/finance-release-preflight.json

Exit 0 means the included bootstrap and capacity planning checks passed; exit 2 means a grant, draft control or planning ceiling blocker; exit 1 means invalid/unavailable evidence or refused identity. Output is aggregate only. Capacity evidence is operator-supplied and not independently verified. The result never authorizes production, provisioning, payment or posting. The approved private runtime, independent backup/restore, policy evidence, actual usage verification and explicit release approval remain mandatory. Synthetic tests only; no real invocation is claimed. No V46, Firebase Rules, billing or live data changes.
