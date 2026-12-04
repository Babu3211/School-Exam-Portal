# Private finance bootstrap readiness (read-only)

Unlike the identity preflight, this tool reports missing finance grants and the salary control as well as existing matches. Initial conservative review policy: maker must already be an active teacher or school administrator member, and independent approver must be an active school administrator member. This is a setup review restriction, not an automatic grant policy; other appointment cases require separate review. Neither academic membership nor the result grants finance rights.

Run only on an authorized private V47 computer with properly scoped ADC and the V47 Admin SDK installed. Both individuals independently provide their own short-lived ID tokens; do not send tokens or passwords to chat, public GitHub or a third party. Same private stdin input format as PRIVATE-IDENTITY-PREFLIGHT.md.

    V47_FIREBASE_PROJECT_ID=smss-exam-portal-v47 node v47-runtime/finance-bootstrap-readiness.mjs < /private/path/identity-input.json

The command checks six documents in one read-only transaction and prints aggregate flags only. Missing, conflicting or closed records are reported, never changed. This is not a live production readiness determination, a grant installation, an actual school acceptance or a permission to post. No public CI invocation with real credentials. The authorized school administrator and independent owner must review any later provisioning separately.
