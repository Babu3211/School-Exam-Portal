# V47 free HTTPS runtime candidate

## Purpose and boundary

This optional Render Web Service is a **free preview/rehearsal host**, not a production SLA or a replacement for Firebase Spark Hosting. It builds and serves the V47 UI and its same-origin Node API together, so the existing Delete review and execute paths do not require a browser CORS exception.

- Firebase project is pinned to smss-exam-portal-v47; the runtime's existing project guard continues to reject V46.
- Render terminates HTTPS. The Node process accepts non-loopback binding only when the explicit Render proxy flag is present and Render advertises an HTTPS external URL. Delete review/execute requests without x-forwarded-proto: https are rejected.
- Both Delete review and Delete execution remain disabled by default. Review reads private school inventory, so enable it only after explicitly approving this external host and its V47-only credentials. **Delete execution remains disabled** in the Blueprint. It must not be enabled until the separately reviewed school write-freeze Rules are deployed and verified, the runtime credentials and backup key are secured, and the complete release gate passes.
- No Firebase billing change, V46 deployment, Rules deployment, real-school deletion, or marks publication is performed by this configuration.

## One-time Render setup

1. In Render, create a Blueprint from this repository and select render.yaml. Keep the service on the **Free** plan. Do not upgrade compute.
2. In the service's Environment → Secret Files, add v47-service-account.json containing a service-account key from **only** the V47 Firebase project. Grant only the Firestore permissions required by this isolated V47 service; never use V46 credentials. The application uses GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/v47-service-account.json.
3. Deploy the Blueprint manually. Automatic deploy is off. Wait for /api/v47/runtime-status to return JSON with version: V47 and productionReady: false.
4. Add the assigned *.onrender.com hostname to Firebase Authentication → Authorized domains for the V47 project. Test login and school isolation. Only after approving Render to process V47 school data, set V47_DELETE_REVIEW_ENABLED=true and test impact review against synthetic/staging records only.
5. Keep V47_DELETE_EXECUTION_ENABLED=false and V47_DELETE_RULES_FREEZE_VERIFIED=false. A successful runtime health check is not authorization to delete real school data.

## What remains before real Delete can be enabled

- Independently review and deploy the exact temporary academic write-freeze Rules candidate through its protected Rules workflow; do not substitute a client-side flag.
- Confirm every privileged academic writer and external job honors the same school freeze.
- Verify a fresh complete inventory, cascade preservation, backup recovery custody, Spark quota headroom and the current Admin's authority.
- Only then configure the separately stored 64-character hexadecimal V47_DELETE_BACKUP_KEY and the two explicit execution/freeze flags in the secured runtime environment. Never put the key or service-account JSON in Git or the browser bundle.

## Free-plan limitations

Render Free web services sleep after 15 minutes without inbound traffic, can take about one minute to wake, have ephemeral local storage, may restart, and are explicitly not recommended by Render for production applications. This candidate stores encrypted Delete backups in the V47 Firestore project, not on the ephemeral filesystem, but service availability is still unsuitable as a guaranteed school production backend. Use it only to prove the integration path; production Delete needs a continuously available, independently secured HTTPS Node host that remains within the owner's no-billing constraint.

References:
- https://render.com/docs/free
- https://render.com/docs/configure-environment-variables
- https://render.com/docs/environment-variables
