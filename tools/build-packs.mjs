/* 把 Claude 上的練習網頁做成題目檔（.engpack），由老師在網站上傳到資料庫。
   用法：node tools/build-packs.mjs <輸出資料夾> pet=<檔案> fce=<檔案> daily=<檔案> journey=<檔案>
   題目檔含劍橋真題，不要放進公開的 GitHub。 */
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const [out, ...srcs] = process.argv.slice(2);
if (!srcs.length) { console.error('用法：node tools/build-packs.mjs <輸出資料夾> pet=<檔案> fce=<檔案> daily=<檔案> journey=<檔案>'); process.exit(1); }
const bridge = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../site/bridge.js'), 'utf8');
const NEED = { pet: ["const KEY='pet-reading-v1'", 'let WJOB=', 'const WERR=', 'async function photoPut(', 'async function photoGet(', 'async function photoDel(', "indexedDB.open('pet-writing',1)"], fce: ["const KEY='fce-v1'", 'let S=fresh()', 'let pen=null,dlg=null'],
  daily: ['if(S.at&&find(S.at.id))open(S.at.id,S.at.st);else home();', "fetch('audio/'+n+'.mp3').then(r=>{if(!r.ok)throw 0;return r.blob()})", "const KEY='daily20-v1'", "let msg='',moving=false", "let accuse='',picking=false"],
  journey: ["KEY='journey-v1'", 'window.PROGRESS_SET=', 'const LIVE=true'] };
// 必要的程式修改（上面已經確認各出現一次）
const CODE = { daily: [
  ['if(S.at&&find(S.at.id))open(S.at.id,S.at.st);else home();', "window.DAILY_SET=d=>{if(S.at||moving||picking||!good(d))return false;S={...fresh(),...d,at:null};home();return true};\nif(S.at&&find(S.at.id))open(S.at.id,S.at.st);else home();"],
  ["fetch('audio/'+n+'.mp3').then(r=>{if(!r.ok)throw 0;return r.blob()})", 'parent.ENG_HOST.file(n)'] ] };
// 文字在新網站的說法不同；找不到只提醒，不影響功能
const TEXT = { pet: [
  ['<button class="quiet" data-act="export">匯出紀錄</button>', ''],
  ['試做版：名字和成績只會存在這台 iPad 的瀏覽器裡。', '名字和成績會存在你的 Google 帳號。'], ['換人登入', '回選單'],
  ['，並使用這台 iPad 登入的 Claude 帳號用量。照片只存在這台 iPad 上。', '。照片會存在你的帳號，老師也看得到。'],
  ['AI 初評，等老師複查', 'AI 老師已批改'], ["'等老師複查'", "'看回饋 →'"], ['只交給老師', '先存起來'],
  ['照片沒有存進 iPad，請不要關掉這一頁', '照片沒有存進這台裝置，請不要關掉這一頁'] ], fce: [], journey: [], daily: [
  ['紀錄存在這台裝置。換裝置前，先複製紀錄，再到新裝置貼上。', '紀錄會存在你的 Google 帳號，換裝置也會跟著你。舊網頁的紀錄，可以在那邊複製，再到這裡貼上。'],
  ['會取代這台裝置現有的紀錄', '會取代你帳號裡現有的紀錄'] ] };
fs.mkdirSync(out, { recursive: true });
for (const s of srcs) {
  const i = s.indexOf('='), app = s.slice(0, i); let h = fs.readFileSync(s.slice(i + 1), 'utf8');
  for (const n of NEED[app]) if (h.split(n).length !== 2) throw new Error(`${app}：找不到（或不只一個）「${n}」，原始檔結構變了，要先改 bridge.js`);
  for (const [a, b] of TEXT[app]) { if (!h.includes(a)) console.warn(`${app}：沒有找到文字「${a}」`); h = h.replaceAll(a, b); }
  for (const [a, b] of CODE[app] || []) h = h.replace(a, () => b);
  const dir = path.dirname(s.slice(i + 1)), files = {}, sets = {};
  h = h.replace(/<script src="([\w.-]+\.js)"><\/script>/g, (_, n) => '<script>\n' + fs.readFileSync(path.join(dir, n), 'utf8') + '</script>');
  // 原始檔旁邊有 audio 資料夾，就把裡面的 mp3 一起放進題目檔，練習頁用 parent.ENG_HOST.file(檔名) 讀
  const audio = path.join(dir, 'audio');
  if (fs.existsSync(audio)) for (const n of fs.readdirSync(audio).filter(n => n.endsWith('.mp3')).sort()) {
    const raw = fs.readFileSync(path.join(dir, 'audio', n)), d = raw.toString('base64');
    if (d.length > 1000000) throw new Error(`${n} 太大，資料庫一筆放不下，請先壓小`);
    // FCE 聽力依試題分開（檔名開頭是 1-2- 就放進 fce-audio-1-2.engpack），題目檔才不會太大
    const t = app === 'fce' && (/^(\d+-\d+)-/.exec(n) || [])[1];
    (t ? sets[t] = sets[t] || {} : files)[n.slice(0, -4)] = { id: crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12), d };
  }
  h = h.replaceAll('localStorage.', 'parent.ENG_HOST.store.');
  if (/\blocalStorage\s*[[,;)=]/.test(h)) throw new Error(`${app}：還有沒換掉的 localStorage`);
  const head = h.indexOf('<head>') + 6, end = h.lastIndexOf('</script>');
  if (head < 6 || end < 0) throw new Error(`${app}：不是完整的網頁`);
  h = h.slice(0, head) + `<script>window.claude={use:async n=>n==='sample'?parent.ENG_HOST.ai:null}</script>` + h.slice(head, end) + '\n' + bridge + h.slice(end);
  const v = crypto.createHash('sha256').update(h + Object.values(files).map(x => x.id)).digest('hex').slice(0, 12), b = zlib.gzipSync(h, { level: 9 }).toString('base64'), parts = b.match(/.{1,900000}/gs);
  fs.writeFileSync(path.join(out, app + '.engpack'), JSON.stringify({ app, v, parts, files, ...(app === 'fce' ? { sets: true } : {}) }));
  console.log(app, v, parts.length + ' 份', Math.round(b.length / 1024) + ' KB', Object.keys(files).length + ' 個音檔');
  for (const [t, f] of Object.entries(sets)) {
    const b = JSON.stringify({ app, set: t, v: crypto.createHash('sha256').update(JSON.stringify(Object.values(f).map(x => x.id))).digest('hex').slice(0, 12), files: f });
    fs.writeFileSync(path.join(out, `${app}-audio-${t}.engpack`), b);
    console.log(`${app} ${t} 的音檔`, Object.keys(f).length + ' 個', Math.round(b.length / 1024) + ' KB');
  }
}
