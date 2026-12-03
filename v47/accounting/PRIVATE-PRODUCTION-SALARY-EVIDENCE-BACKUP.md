# Activated production-format salary evidence backup subset

Offline reconciliation of a supplied Map containing the proposed production payroll year, configuration and the exact draft, decision and receipt for every activated profile, including historical profiles. Missing evidence, unexpected paths, duplicate receipt revisions, gaps, wrong schools and overlapping profiles are refused. The proposed revision contract currently permits only one increment per activation; any future revision writer needs its own audited backup schema. Closed years can be reviewed.

This is only the activated-configuration subset, not an actual database capture, encrypted archive, complete school backup, pending draft inventory or restore. No private records are logged or written. Policy and backup evidence references are not independently certified. Actual private capture, encryption, restore drill, pending evidence inventory and production acceptance are still required. All current tests use synthetic data.

## Encrypted synthetic recovery preview

Reuses the existing AES-256-GCM envelope with a separate format and scope-bound authenticated data. Only synthetic evidence rehearsals are supported. Requires an explicitly empty supplied target inventory and exact unique document paths; refuses tampering, wrong scope/key and missing linked evidence. The supplied target inventory is not an independently verified actual database. No live export, complete school backup or actual restoration is performed. Never submit real finance data or keys to public GitHub or CI.
