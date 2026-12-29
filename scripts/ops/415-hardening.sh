#!/usr/bin/env bash
# #415 — dedicated runtime service accounts and Secret Manager for Cloud Run.
#
# RUN BY A PROJECT OWNER (it changes IAM and creates secrets; an Editor cannot).
# Nothing here deletes anything or changes a running service: the services move
# to the new accounts and secrets only when the pipeline next deploys them
# (merge to main → QA; release tag → production).
#
#   scripts/ops/415-hardening.sh qa           # step 1 — before the PR is merged
#   scripts/ops/415-hardening.sh production   # step 4 — after QA is verified, before the release tag
#   scripts/ops/415-hardening.sh verify       # read-only checks, any time
#
# Order of operations (also in the PR and in architecture.md, "Runtime service
# accounts and Secret Manager (#415)"):
#   1. Owner: `qa`            2. merge the PR → deploy-qa.yml deploys QA on the new accounts
#   3. check QA (below)       4. Owner: `production`     5. release tag → approval → production
#   6. after production is verified: the CLEANUP section at the end, by hand.
#
# Safe to run again: every step checks first or is a no-op when already done.
# Secret VALUES are read from the service's current Cloud Run configuration into
# a shell variable and piped to Secret Manager. They are never printed, never put
# on a command line, never written to disk.
set -euo pipefail

PROJECT=legal-terminus-web
REGION=asia-south2
# The pipeline's deploy login (workload identity). github-actions-deploy has no
# workload-identity binding and no Cloud Run role, so it cannot deploy; it is not
# granted anything here.
DEPLOY_SA=github-actions-qa@$PROJECT.iam.gserviceaccount.com

MODE=${1:-}
case "$MODE" in qa|production|verify) ;; *)
  echo "usage: $0 qa | production | verify" >&2; exit 2 ;;
esac

say()  { printf '%s\n' "$*"; }
step() { printf '\n▶ %s\n' "$*"; }

# ── Environment definitions ──────────────────────────────────────────────────
# Each environment: API service, portal service, their runtime accounts, its
# Firestore database, its bucket, and "ENV_VAR=secret-name" pairs to move.
set_env() {
  case "$1" in
    qa)
      API_SVC=legal-terminus-api-qa
      PORTAL_SVC=legal-terminus-portal-qa
      API_SA_ID=lt-api-qa-run
      PORTAL_SA_ID=lt-portal-qa-run
      DATABASE='qa-data'
      BUCKET=legal-terminus-web-qa
      # QA sends no email (EMAIL_DISABLED=true), so it has no GMAIL_APP_PASSWORD.
      SECRETS=(
        "RAZORPAY_KEY_SECRET=lt-qa-razorpay-key-secret"
        "RAZORPAY_WEBHOOK_SECRET=lt-qa-razorpay-webhook-secret"
      )
      ;;
    production)
      API_SVC=legal-terminus-api
      PORTAL_SVC=legal-terminal-portal        # sic: the live service's name
      API_SA_ID=lt-api-run
      PORTAL_SA_ID=lt-portal-run
      DATABASE='(default)'
      BUCKET=legal-terminus-web.firebasestorage.app
      SECRETS=(
        "RAZORPAY_KEY_SECRET=lt-razorpay-key-secret"
        "RAZORPAY_WEBHOOK_SECRET=lt-razorpay-webhook-secret"
        "GMAIL_APP_PASSWORD=lt-gmail-app-password"
      )
      ;;
  esac
  API_SA=$API_SA_ID@$PROJECT.iam.gserviceaccount.com
  PORTAL_SA=$PORTAL_SA_ID@$PROJECT.iam.gserviceaccount.com
}

# ── Helpers (each idempotent) ────────────────────────────────────────────────
ensure_sa() { # id display-name
  local email=$1@$PROJECT.iam.gserviceaccount.com
  if gcloud iam service-accounts describe "$email" --project="$PROJECT" >/dev/null 2>&1; then
    say "  = $email exists"
  else
    gcloud iam service-accounts create "$1" --project="$PROJECT" \
      --display-name="$2" --description="#415 Cloud Run runtime identity" --quiet
    say "  + $email created"
  fi
}

project_role() { # member role [condition-expression condition-title]
  if [ $# -ge 4 ]; then
    gcloud projects add-iam-policy-binding "$PROJECT" --member="$1" --role="$2" \
      --condition="expression=$3,title=$4" --quiet >/dev/null
  else
    # The project policy already has a conditional binding, so an unconditional
    # one must say so explicitly.
    gcloud projects add-iam-policy-binding "$PROJECT" --member="$1" --role="$2" \
      --condition=None --quiet >/dev/null
  fi
  say "  ✓ project: $2 → $1${4:+ (only: $4)}"
}

bucket_role() { # bucket member role
  gcloud storage buckets add-iam-policy-binding "gs://$1" --project="$PROJECT" \
    --member="$2" --role="$3" --quiet >/dev/null
  say "  ✓ gs://$1: $3 → $2"
}

sa_role() { # target-sa member role
  gcloud iam service-accounts add-iam-policy-binding "$1" --project="$PROJECT" \
    --member="$2" --role="$3" --quiet >/dev/null
  say "  ✓ on $1: $3 → $2"
}

# Prints the plain value of one env var of a service's current configuration.
# Exit 3: not set or empty. Exit 4: already a Secret Manager reference.
read_env_value() { # service var
  gcloud run services describe "$1" --project="$PROJECT" --region="$REGION" --format=json \
  | python3 -c '
import json, sys
var = sys.argv[1]
spec = json.load(sys.stdin)["spec"]["template"]["spec"]
for c in spec["containers"]:
    for e in c.get("env", []):
        if e["name"] == var:
            if "valueFrom" in e:
                sys.exit(4)
            v = e.get("value", "")
            if not v:
                sys.exit(3)
            sys.stdout.write(v)
            sys.exit(0)
sys.exit(3)
' "$2"
}

ensure_secret() { # service var secret accessor-sa
  local svc=$1 var=$2 secret=$3 sa=$4 val rc
  if gcloud secrets describe "$secret" --project="$PROJECT" >/dev/null 2>&1; then
    say "  = secret $secret exists"
  else
    gcloud secrets create "$secret" --project="$PROJECT" \
      --replication-policy=automatic --labels=app=legal-terminus,issue=415 --quiet >/dev/null
    say "  + secret $secret created"
  fi

  if [ -n "$(gcloud secrets versions list "$secret" --project="$PROJECT" \
              --filter='state=ENABLED' --limit=1 --format='value(name)')" ]; then
    say "  = $secret already has a value — left as it is"
  else
    val=$(read_env_value "$svc" "$var") && rc=0 || rc=$?
    if [ "$rc" -ne 0 ]; then
      unset val
      if [ -t 0 ]; then
        say "  ! $svc has no plain $var (exit $rc). Paste the value (input hidden), or Ctrl-C:"
        IFS= read -rs val; echo
        [ -n "$val" ] || { say "  ✗ empty — stopping"; exit 1; }
      else
        say "  ✗ $svc has no plain $var and there is no terminal to ask — stopping"; exit 1
      fi
    fi
    # printf is a shell builtin: the value is not on any process command line.
    printf '%s' "$val" | gcloud secrets versions add "$secret" --project="$PROJECT" \
      --data-file=- --quiet >/dev/null
    unset val
    say "  + $secret ← $svc's current $var (value not shown)"
  fi

  gcloud secrets add-iam-policy-binding "$secret" --project="$PROJECT" \
    --member="serviceAccount:$sa" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
  say "  ✓ $secret: secretAccessor → $sa only"
}

# ── The work for one environment ─────────────────────────────────────────────
harden() {
  set_env "$1"
  say ""
  say "════ $1: $API_SVC, $PORTAL_SVC  (project $PROJECT) ════"

  step "(a) runtime service accounts"
  ensure_sa "$API_SA_ID"    "Cloud Run runtime: $API_SVC"
  ensure_sa "$PORTAL_SA_ID" "Cloud Run runtime: $PORTAL_SVC"
  # A new account can take a few seconds to be usable in IAM policies.
  sleep 10

  step "(b) minimal roles for $API_SA  (the portal account gets none: it only serves files)"
  # Firestore: read/write documents, in THIS environment's database only.
  project_role "serviceAccount:$API_SA" roles/datastore.user \
    "resource.name==\"projects/$PROJECT/databases/$DATABASE\"" "Firestore database $DATABASE only"
  # Firebase Auth admin: verify sign-in tokens, create/delete users, custom claims,
  # password-reset and sign-in links. Project-wide by nature (QA shares the
  # project's sign-in accounts).
  project_role "serviceAccount:$API_SA" roles/firebaseauth.admin
  # Cloud Storage: documents, invoices, comment images, the storage report — in
  # THIS environment's bucket only.
  bucket_role "$BUCKET" "serviceAccount:$API_SA" roles/storage.objectAdmin
  # Signed upload URLs (documents, invoices) are signed through the IAM
  # Credentials API (signBlob) now that there is no private key: the account may
  # sign as ITSELF only.
  sa_role "$API_SA" "serviceAccount:$API_SA" roles/iam.serviceAccountTokenCreator

  step "(c) Secret Manager — values copied from $API_SVC's current configuration"
  local pair
  for pair in "${SECRETS[@]}"; do
    ensure_secret "$API_SVC" "${pair%%=*}" "${pair#*=}" "$API_SA"
  done

  step "(d) the deploy login may deploy services as these accounts"
  sa_role "$API_SA"    "serviceAccount:$DEPLOY_SA" roles/iam.serviceAccountUser
  sa_role "$PORTAL_SA" "serviceAccount:$DEPLOY_SA" roles/iam.serviceAccountUser

  say ""
  say "✅ $1 prepared. Nothing is running on the new accounts yet — the next pipeline deploy moves it."
}

# ── (e) Verification (read-only) ─────────────────────────────────────────────
verify_env() {
  set_env "$1"
  say ""
  say "════ verify $1 ════"
  local s
  for s in "$API_SVC" "$PORTAL_SVC"; do
    printf '  %-28s runs as  ' "$s"
    gcloud run services describe "$s" --project="$PROJECT" --region="$REGION" \
      --format='value(spec.template.spec.serviceAccountName)'
  done
  say "  project roles of $API_SA:"
  gcloud projects get-iam-policy "$PROJECT" --flatten='bindings[].members' \
    --filter="bindings.members:serviceAccount:$API_SA" \
    --format='table[no-heading](bindings.role,bindings.condition.title)' | sed 's/^/    /'
  say "  project roles of $PORTAL_SA (expected: none):"
  gcloud projects get-iam-policy "$PROJECT" --flatten='bindings[].members' \
    --filter="bindings.members:serviceAccount:$PORTAL_SA" \
    --format='table[no-heading](bindings.role)' | sed 's/^/    /'
  say "  gs://$BUCKET roles of $API_SA:"
  gcloud storage buckets get-iam-policy "gs://$BUCKET" --project="$PROJECT" --format=json \
  | python3 -c '
import json, sys
m = "serviceAccount:" + sys.argv[1]
for b in json.load(sys.stdin).get("bindings", []):
    if m in b.get("members", []):
        print("    ", b["role"])
' "$API_SA"
  local pair
  for pair in "${SECRETS[@]}"; do
    printf '  %-32s versions=%s  accessors=' "${pair#*=}" \
      "$(gcloud secrets versions list "${pair#*=}" --project="$PROJECT" --filter='state=ENABLED' --format='value(name)' 2>/dev/null | wc -l | tr -d ' ')"
    gcloud secrets get-iam-policy "${pair#*=}" --project="$PROJECT" \
      --flatten='bindings[].members' --filter='bindings.role:roles/secretmanager.secretAccessor' \
      --format='value(bindings.members)' 2>/dev/null | tr '\n' ' ' || true; echo
  done
  say "  env vars on $API_SVC that are still plain (after the deploy, none of these should be listed):"
  gcloud run services describe "$API_SVC" --project="$PROJECT" --region="$REGION" --format=json \
  | python3 -c '
import json, sys
watch = {"FIREBASE_PRIVATE_KEY", "FIREBASE_PRIVATE_KEY_ID", "FIREBASE_CLIENT_EMAIL",
         "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "GMAIL_APP_PASSWORD"}
spec = json.load(sys.stdin)["spec"]["template"]["spec"]
for c in spec["containers"]:
    for e in c.get("env", []):
        if e["name"] in watch:
            print("    ", e["name"], "→ Secret Manager" if "valueFrom" in e else "→ PLAIN")
'
}

after_deploy_checks() {
  cat <<EOF

After the pipeline has deployed $1 on the new accounts, check (an admin login on that environment):
  • /health is 200 (the pipeline checks this itself).
  • Logs show the Admin SDK on Application Default Credentials, not a key:
      gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="$API_SVC" AND jsonPayload.credential="adc"' --project=$PROJECT --limit=1 --freshness=1h
  • No permission errors since the deploy:
      gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="$API_SVC" AND severity>=ERROR AND ("PERMISSION_DENIED" OR "signBlob" OR "secretmanager")' --project=$PROJECT --freshness=1h --limit=20
  • Sign in; open a matter; upload a document and an invoice PDF (signed upload URL → signBlob); download it;
    Reports → Storage (bucket list); create and delete a test user (Auth admin); request a password-reset link.
  • Production only: GET /api/health/email as admin is 200 (GMAIL_APP_PASSWORD from Secret Manager);
    a Razorpay test or live payment and its webhook succeed (RAZORPAY_* from Secret Manager).
EOF
}

case "$MODE" in
  qa)
    harden qa
    verify_env qa
    after_deploy_checks qa
    ;;
  production)
    say "This prepares PRODUCTION (legal-terminus-api, legal-terminal-portal)."
    say "Run it only after QA has been deployed on its new accounts and checked."
    read -r -p "Type PRODUCTION to continue: " answer
    [ "$answer" = "PRODUCTION" ] || { say "Stopped."; exit 1; }
    harden production
    verify_env production
    after_deploy_checks production
    ;;
  verify)
    verify_env qa
    verify_env production
    ;;
esac

exit 0

# ═════════════════════════════════════════════════════════════════════════════
# ROLLBACK — by hand, nothing below runs. Commands for QA; for production swap
# the names (legal-terminus-api / legal-terminal-portal, lt-api-run / lt-portal-run).
# ═════════════════════════════════════════════════════════════════════════════
#
# 1. A deploy on the new accounts misbehaves → send traffic back to the previous
#    revision. It still has the key env vars and runs as the default compute
#    account, which keeps Editor until CLEANUP. Seconds, no rebuild:
#      gcloud run revisions list --service=legal-terminus-api-qa --region=asia-south2 --project=legal-terminus-web --limit=5
#      gcloud run services update-traffic legal-terminus-api-qa --to-revisions=<previous-revision>=100 \
#        --region=asia-south2 --project=legal-terminus-web
#    (same for legal-terminus-portal-qa). Then revert the PR, so the next deploy
#    goes back to the key and plain env vars from the GitHub secrets, which are
#    kept until CLEANUP; once that revert has deployed, restore traffic to latest:
#      gcloud run services update-traffic legal-terminus-api-qa --to-latest --region=asia-south2 --project=legal-terminus-web
#
# 2. Undo what this script added (only once nothing runs on these accounts):
#      P=legal-terminus-web; SA=lt-api-qa-run@$P.iam.gserviceaccount.com
#      gcloud projects remove-iam-policy-binding $P --member=serviceAccount:$SA --role=roles/datastore.user --all --quiet
#      gcloud projects remove-iam-policy-binding $P --member=serviceAccount:$SA --role=roles/firebaseauth.admin --condition=None --quiet
#      gcloud storage buckets remove-iam-policy-binding gs://legal-terminus-web-qa --member=serviceAccount:$SA --role=roles/storage.objectAdmin --project=$P
#      gcloud secrets delete lt-qa-razorpay-key-secret --project=$P --quiet
#      gcloud secrets delete lt-qa-razorpay-webhook-secret --project=$P --quiet
#      gcloud iam service-accounts delete $SA --project=$P --quiet
#      gcloud iam service-accounts delete lt-portal-qa-run@$P.iam.gserviceaccount.com --project=$P --quiet
#    (Deleting an account also removes the bindings ON it: tokenCreator, serviceAccountUser.)
#
# ═════════════════════════════════════════════════════════════════════════════
# CLEANUP — only AFTER production runs on the new accounts and has been checked
# (a few days of normal use is better). By hand; each step is separate. Until
# then the rollback in step 1 depends on all of these still being in place.
# ═════════════════════════════════════════════════════════════════════════════
#
# C1. Retire the service-account key the API used. It belongs to
#     firebase-adminsdk-fbsvc (which holds Editor). FIRST make sure nothing else
#     uses it — developers' backend/.env files and backend/scripts/* may hold the
#     same key; give them a separate, local-only key or ADC first.
#       gcloud iam service-accounts keys list --iam-account=firebase-adminsdk-fbsvc@legal-terminus-web.iam.gserviceaccount.com \
#         --managed-by=user --project=legal-terminus-web
#       gcloud iam service-accounts keys disable <KEY_ID> --iam-account=firebase-adminsdk-fbsvc@legal-terminus-web.iam.gserviceaccount.com --project=legal-terminus-web
#       # a week later, nothing broke:
#       gcloud iam service-accounts keys delete  <KEY_ID> --iam-account=firebase-adminsdk-fbsvc@legal-terminus-web.iam.gserviceaccount.com --project=legal-terminus-web
#
# C2. Remove the GitHub secrets the pipeline no longer reads (repository and
#     environment level): BACKEND_FIREBASE_PRIVATE_KEY, BACKEND_FIREBASE_PRIVATE_KEY_ID,
#     BACKEND_FIREBASE_CLIENT_EMAIL, BACKEND_FIREBASE_CLIENT_ID, BACKEND_FIREBASE_CLIENT_CERT_URL,
#     RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET, BACKEND_GMAIL_APP_PASSWORD,
#     QA_RAZORPAY_KEY_SECRET, QA_RAZORPAY_WEBHOOK_SECRET.
#       gh secret delete <NAME> -R Legal-Terminus/legalterminus [--env production|qa]
#     Keep RAZORPAY_KEY_ID / QA_RAZORPAY_KEY_ID / BACKEND_FIREBASE_PROJECT_ID / BACKEND_GMAIL_USER: still read.
#
# C3. Take Editor off the default compute account. Check first that nothing else
#     runs as it: Cloud Build has used it (last build 2026-05-30, scripts/deploy-qa.sh
#     → `gcloud builds submit`), and any new Cloud Run service defaults to it.
#       gcloud run services list --project=legal-terminus-web --format='table(metadata.name,spec.template.spec.serviceAccountName)'
#       gcloud projects remove-iam-policy-binding legal-terminus-web \
#         --member=serviceAccount:576889424515-compute@developer.gserviceaccount.com --role=roles/editor --condition=None --quiet
#
# C4. Optional, the deploy login: github-actions-qa holds iam.serviceAccountUser on
#     the WHOLE project (it may act as any account, Editor ones included). With (d)
#     above it needs it only on the four runtime accounts:
#       gcloud projects remove-iam-policy-binding legal-terminus-web \
#         --member=serviceAccount:github-actions-qa@legal-terminus-web.iam.gserviceaccount.com \
#         --role=roles/iam.serviceAccountUser --condition=None --quiet
#     Then run one QA and one production deploy to prove it.
