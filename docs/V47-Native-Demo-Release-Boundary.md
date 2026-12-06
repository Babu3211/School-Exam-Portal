# Native V47 demo — release boundary

The demo must use the existing V47 browser pages, not the separately designed static demo. The verified browser emulator rehearsal is the acceptance baseline.

Public account: IEMIS 999999999, demo@smssportal.com. This is a fictional school. No real pupil, staff, mark, financial or authentication record may be copied into it.

## Deployment design
- Use a dedicated Spark demo Firebase project, with the existing V47 rules and indexes after review. Never grant a public demo identity access to the real V47 Firebase project. A shared public School Admin account can consume the production quota and can alter its own Firebase Auth credentials; tenant rules alone do not prevent those problems.
- Compile the same reviewed V47 browser source for the demo, retaining the actual Login, Dashboard, navigation, and modules. Change the demo backend configuration only; never maintain a separate feature implementation. Any production login routing change is a separately reviewed release, not part of this branch.
- Use a dedicated least-privilege demo service account; reject production/V46 project IDs and credentials. Do not enable paid billing or Cloud Functions solely for reset.
- The scheduled reset runner must disable the demo school, confirm the immutable demo marker, remove only bounded descendants of schools/999999999, restore the reviewed baseline, and re-enable the school. If deletion or restore fails, the school stays disabled. Repeated invocations before the deadline are no-ops. Check account identity and restore fixed demo credentials, revoke existing refresh tokens. Never delete a non-demo account.
- Use an independently reviewed scheduled GitHub Actions workflow or another verified scheduler. GitHub schedule triggers run only on the default branch. Do not add the workflow to main or activate public access until authorized and tested. Scheduled jobs may run late, so require an expiry check in server-enforced demo access rules as well; do not claim exact 24-hour deletion solely from a cron schedule.
- Before release, verify from two browser sessions: real login and every intended menu, assigned teacher and viewer roles, reset after editing and deleting sample data, access denied during reset, old sessions/credentials, repeat reset, quota and public account abuse controls. Verify no production Firebase requests or real payment/result operations. Keep unsupported production-only operations disabled or clearly labeled.

## Verified evidence
- Run 47615278749: original V47 dashboard login, cross-tenant read/write denied, simulated 24-hour reset, same-account re-login.
- Run 47615882334: all 15 class baselines (45 students), nested and edited/deleted demo records restored, unrelated synthetic school unchanged.
- Run 47616315775: bounded, fail-closed deletion version passed.
- Run 47615845703: exact production identifiers were unused at the time of the read-only check. This is NOT authorization to put public credentials in production.
- No production account or scheduled reset has been activated. No main/shared branch, V46, or real school data changed by this feature branch.
