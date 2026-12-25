#!/usr/bin/env bash
# 部署 AI 批改。在 Google Cloud Shell（https://shell.cloud.google.com）執行：bash deploy.sh
# 專案要先改成 Blaze 用量計費方案。重複執行也可以，會更新成最新版本。
set -euo pipefail
cd "$(dirname "$0")"
PROJECT=tomato-garden-study REGION=asia-east1 SECRET=english-anthropic-key
gcloud config set project "$PROJECT" --quiet
NUM=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
SA="english-mark@$PROJECT.iam.gserviceaccount.com"
echo '1/4 開啟需要的服務'
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com firestore.googleapis.com --quiet
echo '2/4 API 金鑰'
if ! gcloud secrets describe "$SECRET" >/dev/null 2>&1; then
  gcloud secrets create "$SECRET" --replication-policy=automatic --quiet
fi
if [ -z "$(gcloud secrets versions list "$SECRET" --filter=state=ENABLED --format='value(name)' --limit=1)" ] || [ "${1:-}" = "--new-key" ]; then
  read -rsp '貼上 Claude API 金鑰（畫面不會顯示），再按 Enter：' KEY; echo
  case "$KEY" in sk-ant-*) ;; *) echo '這不是 Claude API 金鑰，請重新執行。'; exit 1;; esac
  printf %s "$KEY" | gcloud secrets versions add "$SECRET" --data-file=- --quiet; unset KEY
fi
read -rp '老師的 Google 帳號（要和資料庫規則裡的一樣）：' ADMIN
[[ "$ADMIN" == *@*.* ]] || { echo '帳號不完整，請重新執行。'; exit 1; }
echo '3/4 設定權限'
# 專用的執行身分，只能讀寫 Firestore 和讀這一把金鑰
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || { gcloud iam service-accounts create english-mark --display-name='English marking' --quiet; sleep 10; }
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$SA" --role=roles/datastore.user --condition=None --quiet >/dev/null
gcloud secrets add-iam-policy-binding "$SECRET" --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$NUM-compute@developer.gserviceaccount.com" --role=roles/cloudbuild.builds.builder --condition=None --quiet >/dev/null
echo '4/4 部署，大約要幾分鐘'
gcloud functions deploy markWriting --gen2 --runtime=nodejs22 --region="$REGION" --source=functions --entry-point=markWriting \
  --trigger-http --allow-unauthenticated --service-account="$SA" --set-secrets="ANTHROPIC_API_KEY=$SECRET:latest" \
  --set-env-vars="ADMIN_EMAIL=$ADMIN,DAILY_PER_STUDENT=5,DAILY_TOTAL=20" --memory=512Mi --timeout=300s --max-instances=2 --quiet
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "https://$REGION-$PROJECT.cloudfunctions.net/markWriting")
[ "$CODE" = 401 ] && echo '完成。可以回網站測試 AI 批改了。' || echo "部署了，但檢查結果是 $CODE（應該是 401）。請把上面的畫面傳給 Claude。"
