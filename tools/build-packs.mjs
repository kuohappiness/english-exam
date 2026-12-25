/* 把 Claude 上的練習網頁做成題目檔（.engpack），由老師在網站上傳到資料庫。
   用法：node tools/build-packs.mjs <輸出資料夾> pet=<檔案> fce=<檔案>
   題目檔含劍橋真題，不要放進公開的 GitHub。 */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const [out, ...srcs] = process.argv.slice(2);
if (!srcs.length) { console.error('用法：node tools/build-packs.mjs <輸出資料夾> pet=<檔案> fce=<檔案>'); process.exit(1); }
const bridge = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../site/bridge.js'), 'utf8');
const NEED = { pet: ["const KEY='pet-reading-v1'", 'let WJOB=', 'const WERR=', 'async function photoPut(', 'async function photoGet(', 'async function photoDel(', "indexedDB.open('pet-writing',1)"], fce: ["const KEY='fce-v1'", 'let S=fresh()', 'let pen=null,dlg=null'] };
// 文字在新網站的說法不同；找不到只提醒，不影響功能
const TEXT = { pet: [
  ['<button class="quiet" data-act="export">匯出紀錄</button>', ''],
  ['試做版：名字和成績只會存在這台 iPad 的瀏覽器裡。', '名字和成績會存在你的 Google 帳號。'], ['換人登入', '回選單'],
  ['，並使用這台 iPad 登入的 Claude 帳號用量。照片只存在這台 iPad 上。', '。照片會存在你的帳號，老師也看得到。'],
  ['AI 初評，等老師複查', 'AI 老師已批改'], ["'等老師複查'", "'看回饋 →'"], ['只交給老師', '先存起來'],
  ['照片沒有存進 iPad，請不要關掉這一頁', '照片沒有存進這台裝置，請不要關掉這一頁'] ], fce: [] };
fs.mkdirSync(out, { recursive: true });
for (const s of srcs) {
  const i = s.indexOf('='), app = s.slice(0, i); let h = fs.readFileSync(s.slice(i + 1), 'utf8');
  for (const n of NEED[app]) if (h.split(n).length !== 2) throw new Error(`${app}：找不到（或不只一個）「${n}」，原始檔結構變了，要先改 bridge.js`);
  for (const [a, b] of TEXT[app]) { if (!h.includes(a)) console.warn(`${app}：沒有找到文字「${a}」`); h = h.replaceAll(a, b); }
  h = h.replaceAll('localStorage.', 'parent.ENG_HOST.store.');
  if (/\blocalStorage\b/.test(h)) throw new Error(`${app}：還有沒換掉的 localStorage`);
  const head = h.indexOf('<head>') + 6, end = h.lastIndexOf('</script>');
  if (head < 6 || end < 0) throw new Error(`${app}：不是完整的網頁`);
  h = h.slice(0, head) + `<script>window.claude={use:async n=>n==='sample'?parent.ENG_HOST.ai:null}</script>` + h.slice(head, end) + '\n' + bridge + h.slice(end);
  const v = crypto.createHash('sha256').update(h).digest('hex').slice(0, 12), b = zlib.gzipSync(h, { level: 9 }).toString('base64'), parts = b.match(/.{1,900000}/gs);
  fs.writeFileSync(path.join(out, app + '.engpack'), JSON.stringify({ app, v, parts }));
  console.log(app, v, parts.length + ' 份', Math.round(b.length / 1024) + ' KB');
}
