#!/usr/bin/env bash
# 部署每週報告（每週一早上 7 點寄給老師）。在 Google Cloud Shell 執行：bash deploy-report.sh
# 要先有 Gmail 應用程式密碼：https://myaccount.google.com/apppasswords 。重複執行也可以；換密碼時加 --new-password。
set -euo pipefail
cd "$(dirname "$0")"
PROJECT=tomato-garden-study REGION=asia-east1 SECRET=english-gmail-password NAME=english-weekly-report
gcloud config set project "$PROJECT" --quiet
NUM=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
SA="english-report@$PROJECT.iam.gserviceaccount.com"
read -rp '老師的 Gmail 帳號（報告從這裡寄出，也寄到這裡）：' ADMIN
[[ "$ADMIN" == *@*.* ]] || { echo '帳號不完整，請重新執行。'; exit 1; }
echo '1/4 開啟需要的服務'
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com firestore.googleapis.com cloudscheduler.googleapis.com --quiet
echo '2/4 Gmail 應用程式密碼'
gcloud secrets describe "$SECRET" >/dev/null 2>&1 || gcloud secrets create "$SECRET" --replication-policy=automatic --quiet
if [ -z "$(gcloud secrets versions list "$SECRET" --filter=state=ENABLED --format='value(name)' --limit=1)" ] || [ "${1:-}" = "--new-password" ]; then
  read -rsp '貼上 16 個字母的應用程式密碼（畫面不會顯示），再按 Enter：' PASS; echo
  PASS=${PASS//[[:space:]]/}
  [[ "$PASS" =~ ^[a-z]{16}$ ]] || { echo '應用程式密碼是 16 個小寫字母，請重新執行。'; exit 1; }
  printf %s "$PASS" | gcloud secrets versions add "$SECRET" --data-file=- --quiet; unset PASS
fi
echo '3/4 設定權限'
# 專用的執行身分，只能讀寫 Firestore、讀這一個密碼、呼叫這一支程式
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || { gcloud iam service-accounts create english-report --display-name='English weekly report' --quiet; sleep 10; }
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/datastore.user --condition=None --quiet >/dev/null
gcloud secrets add-iam-policy-binding "$SECRET" --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$NUM-compute@developer.gserviceaccount.com" --role=roles/cloudbuild.builds.builder --condition=None --quiet >/dev/null
echo '4/4 部署，大約要幾分鐘'
cp site/report.js site/tags.json report/
gcloud functions deploy weeklyReport --gen2 --runtime=nodejs22 --region="$REGION" --source=report --entry-point=weeklyReport \
  --trigger-http --no-allow-unauthenticated --service-account="$SA" --set-secrets="GMAIL_APP_PASSWORD=$SECRET:latest" \
  --set-env-vars="ADMIN_EMAIL=$ADMIN" --memory=512Mi --timeout=120s --max-instances=1 --quiet
URL=$(gcloud functions describe weeklyReport --gen2 --region="$REGION" --format='value(serviceConfig.uri)')
for WHO in "serviceAccount:$SA" "user:$(gcloud config get-value account 2>/dev/null)"; do
  gcloud run services add-iam-policy-binding weeklyreport --region="$REGION" --member="$WHO" --role=roles/run.invoker --quiet >/dev/null
done
JOB=create; gcloud scheduler jobs describe "$NAME" --location="$REGION" >/dev/null 2>&1 && JOB=update
HEAD=--headers; [ "$JOB" = update ] && HEAD=--update-headers
gcloud scheduler jobs "$JOB" http "$NAME" --location="$REGION" --schedule='0 7 * * 1' --time-zone=Asia/Taipei --uri="$URL" --http-method=POST \
  "$HEAD=Content-Type=application/json" --message-body='{}' --oidc-service-account-email="$SA" --oidc-token-audience="$URL" \
  --attempt-deadline=180s --max-retry-attempts=2 --min-backoff=660s --quiet >/dev/null
echo '寄一封測試信…'
sleep 15
OUT=$(curl -s -X POST "$URL" -H "Authorization: Bearer $(gcloud auth print-identity-token)" -H 'content-type: application/json' -d '{"test":true}')
case "$OUT" in
  *'"ok":true'*) echo "完成。測試信已寄到 $ADMIN，以後每週一早上 7 點寄出前一週的報告。";;
  *mail_login*) echo 'Gmail 不接受這組密碼。請重新產生應用程式密碼，再執行：bash deploy-report.sh --new-password';;
  *) echo "部署了，但測試信沒有寄成功：${OUT:0:300} 請把這個畫面傳給 Claude。";;
esac
