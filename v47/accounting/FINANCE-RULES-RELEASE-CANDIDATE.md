# Finance proposal rules release candidate — offline only

The existing candidate fragment is now assembled deterministically with the exact academic rules and indexes without editing the active Firebase configuration. Run on a private local checkout:

    node v47/accounting/build-finance-rules-release-candidate.mjs /private/new-review-directory

The directory must not already exist. It contains separate review-only rules, indexes and a SHA-256 manifest. The combined candidate permits only scoped finance membership reads and immutable ordinary income/expense proposals and decisions as defined by the existing fragment; the financial ledger remains locked. The candidate must be reviewed against the exact deployed academic rules fingerprint, independently verified indexes, authorized finance grants and the current release commit before any activation. Do not rename or deploy the review files automatically. No salary persistence, production ledger or real approval activation is provided by this change. Actual school acceptance and private trusted posting remain separate.
