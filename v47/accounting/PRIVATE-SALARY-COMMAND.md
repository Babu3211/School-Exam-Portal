# Private salary operation command — release disabled

A private local stdin command now connects both production-targeted draft Save and independent review adapters to the same production Auth verifier and an immutable source-level release gate. Both adapters remain hard-disabled; no environment variable can unlock them. The operator accepts only save-draft or review-draft, never salary activation, remittance or ledger posting. The trusted transaction implementations are shared with the previously tested candidate workflows. No public endpoint, public CI write or browser grant is provided.

Private local command (currently refuses before reading input):
    V47_FIREBASE_PROJECT_ID=smss-exam-portal-v47 node v47-runtime/finance-salary-command.mjs < /private/path/command.json

Input keys are action, idToken and request. Never transmit real input, passwords or tokens through public GitHub, chat, screenshots or logs. The appropriate individual supplies their own short-lived token. Before any release, independently review actual private host, ADC and access, control and grant provisioning, exact live quota, current applicable policy, actual backup and owner acceptance. No automatic retry after ambiguous failure; privately inspect the stored receipt first. This is not a live release or payment authorization.
