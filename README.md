# 英檢練習

PET、FCE、每日英文和進度頁的外殼：Google 登入、跨裝置同步、老師名單、寫作 AI 批改。
**這裡不放任何試題。** 試題是劍橋的，做成 `.engpack` 由老師上傳到 Firestore，只有名單上的帳號讀得到。

| 位置 | 用途 |
|---|---|
| `site/` | 網站本體，由 GitHub Pages 提供 |
| `site/bridge.js` | 接在每份練習後面，讓練習頁的紀錄改存到帳號（改了要重新產生題目檔） |
| `site/merge.js` | 兩台裝置都改過時的合併規則 |
| `functions/`、`deploy.sh` | 寫作 AI 批改（Google Cloud Functions），金鑰存在 Secret Manager |
| `firestore-english.rules` | 要加進 Firestore 的一段規則。專案和番茄園、公民、地理、歷史共用，只能加這一段，不要整份覆蓋 |
| `tools/build-packs.mjs` | 把 Claude 上的練習網頁做成題目檔 |
| `test/` | 用 Firebase 模擬器測試 |

## 更新題目
`node tools/build-packs.mjs <輸出資料夾> pet=<pet-reading-site.html> fce=<fce-site.html> daily=<每日英文的 index.html> journey=<progress-site.html>`，再到網站的「老師設定」上傳。FCE 聽力的音檔會依試題分成 `fce-audio-1-2.engpack` 這樣的檔案，題目或音檔有改的那幾個才要重新上傳。題目檔和音檔都不要放進這個專案。

## 新增一種練習
在 `site/app.js` 的 `APPS`、`site/bridge.js`、`tools/build-packs.mjs` 的 `NEED` 和 `TEXT` 各加一項。也要在 `firestore-english.rules` 的名稱清單加一項。登入後先選 PET 或 FCE，`group: 'fce'` 的練習都在 FCE 裡。進度頁（`journey`）唯讀 FCE 和每日英文的紀錄。

## 測試
`cd test && npm i && npm test`（需要 Java 11 以上和 Chrome；要先在 `functions/` 執行 `npm i`，並把題目檔放在 `packs/`）。
