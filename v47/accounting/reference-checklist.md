# V47 विद्यालय लेखा — स्रोत र प्रमाणीकरण सूची

Primary source: [विद्यालय लेखाङ्कन दिग्दर्शन, २०७६, CEHRD](https://old.cehrd.gov.np/file_data/mediacenter_files/media_file-25-1724363115.pdf)

## Text-verified references
- §6.1.2.6 / Form 15: monthly outstanding advance statement, derived from the advance subsidiary register.
- §6.1.2.9 / Form 18: separate subsidiary register per person or organization; record both advance issue and settlement, referencing the voucher.
- §6.1.2.8 / Form 17: trial balance before financial reports.

The PDF screenshot request timed out. Exact print geometry, full Form 15/18 fields, official voucher format, economic classification codes and current applicable municipal requirements are NOT certified. Never guess official numeric codes or label sample categories official.

## Implementation boundaries
- Current-year advance projection supports issue, partial settlement with bill reference, return of surplus cash and remaining balance; prior-year carryforward, extra reimbursement, official budget recognition and approved posting remain unsupported.
- Advance projections are independent of the income/expense report engine, which does not yet accept advance journal drafts. Do not combine reports or count advances twice. A common verified journal must be implemented first.
- Dates are syntax and fiscal-month checked only, not verified against the BS calendar.
- No official posting, Firebase writes, authentication changes, deployment, or academic-module edits.
- Before live: verify source forms and codes; configure school-specific fiscal-year account and funding-source catalog (including earmarked grants); confirm approvals, document retention, monthly cutoff, prior-year balances, audit trail and server-enforced school isolation; run regression and emulator tests.
- Proposed staff labels: पेश्की दिनुहोस् / पेश्की फर्छ्योट गर्नुहोस् / बाँकी पेश्की हेर्नुहोस्. All amounts internally integer paisa.


## Payroll ledger bridge — source review, not current code approval
- [Government municipal copy of the 2076 manual](https://mahalaxmimunlalitpur.gov.np/sites/mahalaxmimunlalitpur.gov.np/files/School_Accounting_Manual_2076_.pdf), sections 6.1.2.1–6.1.2.8, links expense vouchers (Form 9), monthly and annual expense accounts (10/11), bank cash book (12), budget account (13), expenditure statement (14), bank reconciliation (16) and trial balance (17).
- Printed example around pp. 107–109 uses 21111 for basic/secondary salary and 21112 for inflation allowance. These are historical example codes, NOT an approved 2083/84 school chart. The extracted example has inconsistent numerical text; do not use its amounts as test fixtures.
- The salary payment voucher records cost, withholding liabilities and bank payment; a subsequent fund remittance clears the withholding rather than recording another expense. Cashbook draft separately projects expense debit, withholding credit, withholding debit and bank credit; transaction dates can fall in a different month from payroll.
- Form 12 source fields include cash/bank debit-credit, transaction reference, balances, expense codes and amounts, current/prior-year advances and miscellaneous debit-credit. The payroll-only projection is NOT the complete Form 12 and has no opening balance or other cashbook entries.
- The existing bounded ordinary ledger rejects liability movements by design. Do not route payroll through ordinary expense vouchers or bypass that guard. Actual integration requires explicit current account/funding mapping, distinct liability movements, cross-month reporting by transaction date, unique evidence references, atomic approval and aggregate updates, and full bank reconciliation.
- Source visual screenshot still timed out. No official print fidelity, statutory rates or current municipal account mapping certified.

## Full form-index coverage checkpoint
Municipal government copy: https://mahalaxmimun.gov.np/sites/mahalaxmimunlalitpur.gov.np/files/School_Accounting_Manual_2076_.pdf . Chapter 10 printed pages 31–33 index lists forms 1–40; chapter 11 requires distinct budget subheading records and yearly reports, including audit-observation settlement progress. `manual-2076-coverage.mjs` tracks all 40 form numbers with implementation gaps, never claims certification. Official PDF image fetch timed out; exact geometry, complete columns, codes, current tax rules and current municipal requirements must be checked separately. Do not apply 2076 historical tax rates as 2083/84 defaults. No release gate bypass.

## Individual income and expense voucher forms
CEHRD manual PDF printed p.52 Form 5 and p.57 Form 9 (PDF pages 57 and 62). Text checked headers, receipt/payment subtable, and prepared/submitted/approved signatures. Municipal PDF screenshot attempts timed out, so visual fidelity not certified. Individual sample vouchers use the same validated ledger, six/eleven main columns, numeric debit/credit reconciliation, blank unverified official number/code/source/payment/evidence fields, and typed XLSX. Original general voucher list and separate advance/deposit treatment retained. No real or sequential official voucher allocation, legal certification, or posting.

## 2083 current economic classification source check (2026-12-03)
- FCGO published the sixth revision of the integrated economic codes/classification on 2083 Shrawan 25: https://fcgo.gov.np/content/406/updated-information/ . The public notice was accessible but did not expose the full classification document to the retrieval tool. The older school manual examples cannot certify current school-specific codes. CEHRD PDF direct retrieval also failed. Do not seed or automatically post against guessed codes. The existing historical source checklist remains applicable for form coverage only.
- Direct Spark bank evidence SDK now derives the amount from an approved immutable monthly proposal, binds the corrected revision, reconciles exact retries, and verifies an independent receipt. This is demo-only, no external bank verification, no posting, no real data, and requires new CI. Current authorized school-specific expense and liability account mapping and actual bank evidence remain release gates.
