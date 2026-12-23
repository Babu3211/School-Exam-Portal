#!/usr/bin/env bash
# V47's own Rules tests, unchanged, on the new server's Rules engine.
set -u; bad=0
for t in v47/test-firestore-emulator.mjs v47/test-login-branding-rules-emulator.mjs v47/test-subject-manager-rules-emulator.mjs v47/test-student-delete-emulator.mjs v47/test-class-draft-service-emulator.mjs v47/test-firestore-isolation.mjs scripts/test-v47-rules-emulator.mjs scripts/test-v47-firestore-isolation.mjs scripts/test-v47-emulator-isolation.mjs scripts/test-v47-spark-platform-rules.mjs scripts/test-user-activity-rules.mjs scripts/test-viewer-permissions.mjs v47/result-candidate/test-result-isolation.mjs v47/diagnostics/read-budget-emulator.mjs v47/experiments/spark-proof/test.mjs v47/experiments/spark-reviewed-class-save/test.mjs v47/experiments/spark-reviewed-class-save/test-*-candidate.mjs; do
  if FIRESTORE_EMULATOR_HOST=127.0.0.1:8189 timeout 300 node --import ./hosting/test/hooks.mjs "$t" > /tmp/rules-test.txt 2>&1; then echo "PASS $t"; else echo "FAIL $t"; tail -12 /tmp/rules-test.txt; bad=1; fi
done
if [ -n "${WITH_ACCOUNTING:-}" ]; then for t in v47/accounting/finance-rules-emulator.mjs v47/accounting/finance-full-draft-release-emulator.mjs; do
  p=$(grep -oE "projectId ?= ?'[a-z0-9-]+'" "$t" | head -1 | cut -d"'" -f2)
  if GCLOUD_PROJECT=$p FIRESTORE_EMULATOR_HOST=127.0.0.1:8081 timeout 300 node --import ./hosting/test/hooks.mjs "$t" > /tmp/rules-test.txt 2>&1; then echo "PASS $t"; else echo "FAIL $t"; tail -12 /tmp/rules-test.txt; bad=1; fi
done; fi; exit $bad
