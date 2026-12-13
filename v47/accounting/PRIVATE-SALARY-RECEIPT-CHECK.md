# Private salary command receipt check (read-only)

After a connection failure, inspect the exact original save-draft or review-draft command with a freshly authorized token from the original actor. Run on an authorized private computer, with properly scoped ADC, never a public runner:

    V47_FIREBASE_PROJECT_ID=smss-exam-portal-v47 node v47-runtime/finance-salary-receipt-check.mjs < /private/path/command.json

The output is aggregate only: exact_match or not_found_at_snapshot. Existing conflicting content, changed permissions, closed control, unavailable source data or network failures cause refusal, not a missing-receipt claim. A missing snapshot does not prove that an in-flight operation cannot commit later and never authorizes automatic retry. The command performs five (save) or seven (review) document reads and no writes. It does not enable the write release gate, authorize activation, pay or post. Real school execution remains unverified. Keep private input out of public GitHub and chat.
