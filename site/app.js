import { merge3, same } from './merge.js';
import { weekly, html as reportHtml, weekStart, range, WEEK } from './report.js';

const V = '10.12.2', SDK = window.FIREBASE_SDK || `https://www.gstatic.com/firebasejs/${V}/`;
const [{ initializeApp }, A, F] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(SDK + f)))
  .catch(e => { document.getElementById('main').textContent = '登入服務載入失敗，請檢查網路後重新整理頁面。'; throw e; });
const fb = initializeApp(window.FIREBASE_CONFIG), auth = A.getAuth(fb), db = F.getFirestore(fb);
if (window.ENG_TEST) window.ENG_TEST({ A, F, auth, db });

const APPS = {
  pet: { name: 'PET 閱讀小冒險', short: 'PET', sub: 'B1 Preliminary：閱讀、聽力、寫作' },
  fce: { name: 'FCE 練習站', short: 'FCE', sub: 'B2 First：閱讀與 Use of English', group: 'fce' },
  daily: { name: '每日 20 分鐘英文', short: '每日英文', sub: '短文、朗讀、單字、寫作和口說', group: 'fce' },
  journey: { name: '貓街尋貓進度', short: '進度', sub: '看看完成了多少，找回幾隻貓', group: 'fce' },
};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = $('#main'), bar = $('#bar'), stage = $('#stage');
let me = null, admin = false, metas = {}, run = null, msg = '', group = '';

/* ---------- 本機 ---------- */
const lget = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lset = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const cache = new Promise(res => {
  try {
    const r = indexedDB.open('eng-packs', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('p');
    r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => res(null);
  } catch { res(null); }
});
const idb = async (mode, fn) => {
  const d = await cache; if (!d) return null;
  return new Promise(res => { try { const q = fn(d.transaction('p', mode).objectStore('p')); q.onsuccess = () => res(q.result ?? null); q.onerror = () => res(null); } catch { res(null); } });
};

/* ---------- 壓縮 ---------- */
const pipe = async (data, s) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(s)).arrayBuffer());
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
const unzip = async t => new TextDecoder().decode(await pipe(unb64(t), new DecompressionStream('gzip')));

/* ---------- 題目 ---------- */
async function loadPack(app) {
  const held = await idb('readonly', s => s.get(app));
  const m = metas[app];
  if (held && (!m || held.v === m.v)) return held.html;
  if (!m) throw new Error('題目還沒有放上來');
  const parts = await Promise.all(Array.from({ length: m.n }, (_, i) => F.getDoc(F.doc(db, 'engContent', `${app}_${m.v}_${i}`))));
  if (!parts.every(p => p.exists())) throw new Error('題目正在更新，請過一分鐘再試');
  const html = await unzip(parts.map(p => p.data().d).join(''));
  await idb('readwrite', s => s.put({ v: m.v, html }, app));
  return html;
}

// f：跟題目檔一起上傳的音檔；a：依試題分開上傳的音檔，例如 a['1-2']
const allFiles = m => Object.assign({}, m && m.f, ...Object.values((m && m.a) || {}));
// 題目檔附的音檔：要用到才下載，存在這台裝置，離線也能聽
async function loadFile(app, name) {
  const id = allFiles(metas[app])[name];
  if (!id) throw new Error('沒有這個檔案');
  let d = await idb('readonly', s => s.get('f:' + id));
  if (!d) {
    const s = await F.getDoc(F.doc(db, 'engContent', `${app}_f_${id}`));
    if (!s.exists()) throw new Error('沒有這個檔案');
    d = s.data().d;
    await idb('readwrite', s => s.put(d, 'f:' + id));
  }
  return new Blob([unb64(d)]);
}

/* ---------- 紀錄同步 ---------- */
const recRef = (uid, app) => F.doc(db, 'engRecords', uid, 'apps', app);
const parse = s => { try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : null; } catch { return null; } };
const curKey = (app, uid = me.uid) => `eng|${uid}|${app}`, baseKey = (app, uid = me.uid) => `eng|${uid}|${app}|base`;
function setSync(s, t) { const e = $('#sync'); if (e) { e.textContent = t; e.dataset.s = s; } }

// 把這台的紀錄和雲端合併後寫回雲端，回傳合併結果
async function push(app, uid, local) {
  let out, timer, late = false;
  const base = lget(baseKey(app, uid)) || {};
  const job = F.runTransaction(db, async tx => {
    const snap = await tx.get(recRef(uid, app)), cloud = snap.exists() ? parse(snap.data().data) : null;
    if (late) throw new Error('逾時');
    out = cloud ? merge3(base, local || {}, cloud) : local || {};
    if (!(cloud && same(out, cloud)) && Object.keys(out).length)
      tx.set(recRef(uid, app), { data: JSON.stringify(out), at: F.serverTimestamp() });
  });
  job.catch(() => {});
  // 網路半斷時交易會一直等，逾時就作廢這一次，下次再合併
  await Promise.race([job, new Promise((_, no) => { timer = setTimeout(() => { late = true; no(new Error('連線逾時')); }, 12000); })]).finally(() => clearTimeout(timer));
  return out;
}
async function sync(r) {
  if (!r || r.readonly) return;
  if (r.busy) { r.again = true; return; }
  r.busy = true; r.again = false; clearTimeout(r.timer);
  setSync('wait', '同步中…');
  const sent = r.data;
  try {
    const out = await push(r.app, r.uid, sent);
    let base = sent;
    if (same(out, sent)) base = out;
    else if (run === r && r.data === sent && r.host.apply && r.host.apply(structuredClone(out))) { r.data = out; lset(curKey(r.app, r.uid), out); base = out; }
    // 頁面還沒接上別台的紀錄時，base 只能記到送出的那一份，否則下次會誤以為是這台刪掉的
    lset(baseKey(r.app, r.uid), base);
    if (run === r) setSync('ok', '已存到雲端');
    r.wait = 4000;
  } catch (e) {
    const denied = e && e.code === 'permission-denied';
    if (run === r) setSync('err', denied ? '雲端不能寫入，先存在這台' : '連不上雲端，先存在這台');
    if (!denied) { r.wait = Math.min((r.wait || 4000) * 2, 60000); r.timer = setTimeout(() => sync(r), r.wait); }
  }
  r.busy = false;
  if (r.again) sync(r);
}

// 只讀另一份練習的紀錄（進度頁用）；自己的紀錄要算進這台還沒上傳的部分
async function peek(app, uid, readonly) {
  const local = readonly ? null : lget(curKey(app, uid));
  try {
    const s = await F.getDoc(recRef(uid, app)), cloud = s.exists() ? parse(s.data().data) : null;
    return local && cloud ? merge3(lget(baseKey(app, uid)) || {}, local, cloud) : local || cloud;
  } catch { return local; }
}

/* ---------- 打開練習 ---------- */
async function open(app, student) {
  const uid = student ? student.uid : me.uid, readonly = !!student;
  main.innerHTML = '<p class="card">正在打開練習…</p>';
  let html, data;
  try {
    html = await loadPack(app);
    if (readonly) { const s = await F.getDoc(recRef(uid, app)); data = s.exists() ? parse(s.data().data) || {} : {}; }
    else {
      data = lget(curKey(app)) || {};
      try { data = await push(app, uid, data); lset(curKey(app), data); lset(baseKey(app), data); } catch { /* 離線時先用這台的紀錄 */ }
    }
  } catch (e) { msg = '打不開：' + (e.message || '請再試一次'); return home(); }
  if (readonly && !Object.keys(data).length) { msg = `${student.name} 還沒有 ${APPS[app].name} 的紀錄。`; return home(); }

  const r = run = { app, uid, readonly, data, timer: null };
  const save = d => {
    if (readonly || run !== r) return;
    if (app === 'pet') petLog(d, r.data);
    r.data = d;
    if (!lset(curKey(app, uid), d)) setSync('err', '這台裝置空間不足');
    clearTimeout(r.timer); r.timer = setTimeout(() => sync(r), 2000);
  };
  const photo = id => F.doc(db, 'engRecords', uid, 'photos', id);
  r.host = window.ENG_HOST = {
    app,
    // 練習頁原本用 localStorage 存檔，改由這裡接手
    store: {
      getItem() {
        if (!Object.keys(r.data).length) return null;
        if (app !== 'pet') return JSON.stringify(r.data);
        const n = r.data.name || '同學';
        return JSON.stringify({ profiles: { [n]: { results: {}, ava: '🐼', ...r.data, name: n } }, current: n });
      },
      setItem(_, s) { const o = JSON.parse(s); if (app !== 'pet') save(o); else if (o.current && o.profiles[o.current]) save(o.profiles[o.current]); },
    },
    exit: home,
    file: name => loadFile(app, name),
    open: a => { if (run === r && metas[a]) { leave(); open(a, student); } },
    peek: a => peek(a, uid, readonly),
    photoPut(id, blob) { if (!readonly) savePhoto(photo(id), blob).catch(() => setSync('err', '照片沒有存到雲端，只在這台')); },
    async photoGet(id) { try { const s = await F.getDoc(photo(id)); return s.exists() ? new Blob([s.data().jpg.toUint8Array()], { type: 'image/jpeg' }) : null; } catch { return null; } },
    photoDel(ids) { if (!readonly) ids.forEach(id => F.deleteDoc(photo(id)).catch(() => {})); },
    ai: { limits: async () => ({ images: { maxCount: 2 } }), json: (prompt, o) => mark(prompt, o, readonly) },
  };
  main.hidden = true; bar.hidden = false; stage.hidden = false; document.body.classList.add('running');
  bar.innerHTML = `<button id="back">← 選單</button><span>${readonly ? '查看 ' + esc(student.name) + ' 的紀錄（不會存檔）' : esc(me.displayName || '')}</span><span id="sync" role="status"></span>`;
  $('#back').onclick = home;
  if (!readonly) setSync('ok', same(lget(baseKey(app)), data) ? '已存到雲端' : '先存在這台');
  const f = document.createElement('iframe');
  f.title = APPS[app].name; f.allow = 'camera; microphone; autoplay; clipboard-write'; f.srcdoc = html;
  stage.replaceChildren(f);
}
// PET 只留每一部分最後一次的成績，重做會蓋掉。每週報告要看得到每一次，所以另外記在 log。
// 以這裡的 log 為準，練習頁裡的那份可能是舊的
function petLog(d, before) {
  const res = d.results || {}, nb = d.nb || {}, wiped = ![res, nb.q, nb.w].some(o => o && Object.keys(o).length);
  const log = wiped ? [] : [...(before.log || [])], seen = new Set(log.map(e => e.id));
  for (const [k, x] of Object.entries(res)) if (x && typeof x.at === 'number' && !seen.has(k + '@' + x.at)) log.push({ id: k + '@' + x.at, k, at: x.at, score: x.score, total: x.total });
  if (log.length || before.log) d.log = log.slice(-400); else delete d.log;
}
async function savePhoto(ref, blob) {
  // Firestore 一筆最多 1 MB，太大的照片存縮小版；AI 批改仍用原本那張
  for (const [side, q] of [[1500, .75], [1200, .65], [900, .55]]) { if (blob.size <= 900000) break; blob = await shrink(blob, side, q); }
  await F.setDoc(ref, { jpg: F.Bytes.fromUint8Array(new Uint8Array(await blob.arrayBuffer())), at: F.serverTimestamp() });
}
async function shrink(blob, side, q) {
  const im = await createImageBitmap(blob), k = Math.min(1, side / Math.max(im.width, im.height)), c = document.createElement('canvas');
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('encode')), 'image/jpeg', q));
}

/* ---------- AI 批改 ---------- */
async function mark(prompt, { images = [], signal, onText } = {}, readonly) {
  const fail = code => Object.assign(new Error(code), { code });
  if (readonly) throw fail('readonly');
  if (!window.MARK_URL) throw fail('none');
  const imgs = await Promise.all(images.map(async b => b64(new Uint8Array(await b.arrayBuffer()))));
  let res;
  try {
    res = await fetch(window.MARK_URL, { method: 'POST', signal, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + await auth.currentUser.getIdToken() }, body: JSON.stringify({ prompt, images: imgs }) });
  } catch (e) { throw fail(signal && signal.aborted ? 'cancelled' : 'network'); }
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw fail(j.error || (res.status === 404 ? 'none' : 'network')); }
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = '', text = '', end = null;
  try {
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) { if (!l) continue; const o = JSON.parse(l); if (o.t) { text += o.t; onText && onText({ text }); } else end = o; }
    }
  } catch { throw fail(signal && signal.aborted ? 'cancelled' : 'network'); }
  if (!end) throw fail('network');
  if (end.error) throw fail(end.error);
  return end.result;
}

/* ---------- 每週報告 ---------- */
let tagsJob = null;
const tags = () => tagsJob ||= fetch('tags.json').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => { tagsJob = null; return {}; });
async function report(student) {
  leave();
  const u = me, uid = student ? student.uid : me.uid, name = student ? student.name : me.displayName || me.email;
  main.innerHTML = '<p class="card">正在整理報告…</p>'; scrollTo(0, 0);
  const keys = Object.keys(APPS), [map, ...got] = await Promise.all([tags(), ...keys.map(k => peek(k, uid, !!student))]);
  if (me !== u || run) return;
  const recs = Object.fromEntries(keys.map((k, i) => [k, got[i]])), now = weekStart(Date.now());
  const draw = start => {
    main.innerHTML = `<header><h1>每週報告</h1><button class="quiet" id="up">← 選單</button></header>
      <nav class="row weeks" aria-label="選擇哪一週"><button class="quiet" id="prev">← 前一週</button><span role="status">${start === now ? '這一週（到現在為止）' : range(start)}</span><button class="quiet" id="next" ${start === now ? 'disabled' : ''}>後一週 →</button></nav>
      <section class="card" id="report">${reportHtml(weekly(recs, start, map), name)}</section>`;
    $('#up').onclick = home; $('#prev').onclick = () => draw(start - WEEK); $('#next').onclick = () => draw(start + WEEK);
  };
  draw(now);
}

/* ---------- 選單 ---------- */
function leave() {
  const r = run; run = null;
  if (r && !r.readonly) { clearTimeout(r.timer); sync(r); }
}
const card = (k, name, sub, on) => `<button class="app ${k}" ${on}><b>${name}</b><span>${sub}</span></button>`;
const appCard = k => card(k, APPS[k].name, metas[k] ? APPS[k].sub : '還沒有放上題目', `data-open="${k}" ${metas[k] ? '' : 'disabled'}`);
function home() {
  leave();
  stage.replaceChildren(); stage.hidden = true; bar.hidden = true; main.hidden = false; document.body.classList.remove('running');
  if (!me) return;
  const note = msg; msg = '';
  if (group) {
    main.innerHTML = `<header><h1>FCE</h1><button class="quiet" id="up">← 選 PET 或 FCE</button></header>
      ${note ? `<p class="card note" role="status">${esc(note)}</p>` : ''}
      <div class="apps">${Object.keys(APPS).filter(k => APPS[k].group === group).map(appCard).join('')}</div>`;
    $('#up').onclick = () => { group = ''; home(); };
    main.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
    return;
  }
  main.innerHTML = `<header><div><h1>英檢練習</h1><p>${esc(me.displayName || me.email)}</p></div><button class="quiet" id="out">登出</button></header>
    ${note ? `<p class="card note" role="status">${esc(note)}</p>` : ''}
    <h2>今天要練哪一個？</h2>
    <div class="apps">${appCard('pet')}${card('fce', 'FCE', 'B2 First：練習、每日英文、進度', 'data-group="fce"')}${card('report', '每週報告', '這週練了什麼、常錯什麼、下一步做什麼', 'id="rep"')}</div>
    <details class="card"><summary>匯入舊網站的紀錄</summary><p>在舊的 PET 網站按「匯出紀錄」，複製後貼在這裡。現在的紀錄會保留，兩邊會合併。</p><textarea id="code" rows="4" aria-label="匯出的紀錄" autocomplete="off" spellcheck="false"></textarea><button id="imp">匯入</button><p id="impmsg" role="status"></p></details>
    <div id="admin"></div>`;
  $('#out').onclick = async () => { await A.signOut(auth); };
  main.querySelectorAll('[data-open]').forEach(b => b.onclick = () => open(b.dataset.open));
  main.querySelector('[data-group]').onclick = e => { group = e.currentTarget.dataset.group; home(); scrollTo(0, 0); };
  $('#rep').onclick = () => report();
  $('#imp').onclick = importOld;
  if (admin) drawAdmin();
}
async function importOld() {
  const out = $('#impmsg'), code = $('#code').value.replace(/\s+/g, '');
  $('#imp').disabled = true;
  try {
    const m = /^(PET|FCE)1:([A-Za-z0-9+/=]+)$/.exec(code);
    if (!m) throw new Error('這不是完整的匯出紀錄，請回舊網站再複製一次。');
    const app = m[1].toLowerCase();
    let old; try { old = JSON.parse(await unzip(m[2])); } catch { throw new Error('匯出的紀錄不完整，請回舊網站再複製一次。'); }
    if (!old || typeof old !== 'object' || Array.isArray(old)) throw new Error('匯出的紀錄不完整，請回舊網站再複製一次。');
    // 先和雲端合併，再加入舊紀錄；沒有共同的起點，所以兩邊都有的項目取比較新的
    const now = await push(app, me.uid, lget(curKey(app)) || {});
    lset(curKey(app), now); lset(baseKey(app), now);
    const next = Object.keys(now).length ? merge3({}, now, old) : old;
    lset(curKey(app), next);
    await push(app, me.uid, next);
    lset(baseKey(app), next);
    const n = Object.keys(next.results || next.r || {}).length, q = Object.keys((next.nb && next.nb.q) || next.nb || {}).length;
    $('#code').value = ''; out.textContent = `匯入完成：${n} 份成績、${q} 題錯題。打開 ${APPS[app].name} 就看得到。`;
  } catch (e) { out.textContent = e.code ? '連不上雲端，請檢查網路後再試一次。' : e.message; }
  $('#imp').disabled = false;
}

/* ---------- 老師 ---------- */
const isFiles = f => Object.values(f).every(x => x && /^[a-z0-9]+$/.test(x.id) && typeof x.d === 'string');
async function drawAdmin() {
  const box = $('#admin');
  const [acc, recs] = await Promise.all([F.getDoc(F.doc(db, 'engConfig', 'access')), F.getDocs(F.collection(db, 'engRecords'))]).catch(() => []);
  if (!acc || !box.isConnected) return;
  const emails = acc.exists() ? acc.data().emails : [], studs = recs.docs.map(d => ({ uid: d.id, ...d.data() })).filter(s => s.uid !== me.uid);
  box.innerHTML = `<section class="card"><h2>老師設定</h2>
    <h3>可以使用的學生</h3><p>一行一個 Google 帳號。不在名單上的人登入後看不到題目。</p><textarea id="emails" rows="4" aria-label="學生的 Google 帳號" autocapitalize="none" spellcheck="false">${esc(emails.join('\n'))}</textarea><button id="saveem">儲存名單</button><p id="emmsg" role="status"></p>
    <h3>學生紀錄</h3>${studs.length ? studs.map((s, i) => `<div class="row"><span>${esc(s.name)}<small>${esc(s.email)}</small></span><button data-rep="${i}">週報</button>${Object.keys(APPS).map(a => `<button class="quiet" data-see="${i}" data-app="${a}" ${metas[a] ? '' : 'disabled'}>${APPS[a].short}</button>`).join('')}</div>`).join('') : '<p>學生登入過後，會出現在這裡。</p>'}
    <h3>更新題目</h3><p>選擇 Claude 給你的題目檔（.engpack）。</p><input type="file" id="pack" multiple aria-label="題目檔"><p id="packmsg" role="status"></p></section>`;
  $('#saveem').onclick = async () => {
    const list = [...new Set($('#emails').value.toLowerCase().split(/[\s,，;；]+/).filter(Boolean))], bad = list.filter(e => !/^[^@]+@[^@]+\.[^@]+$/.test(e));
    if (bad.length) { $('#emmsg').textContent = '這些不是完整的帳號：' + bad.join('、'); return; }
    try { await F.setDoc(F.doc(db, 'engConfig', 'access'), { emails: list }); $('#emmsg').textContent = `已儲存，共 ${list.length} 位。`; } catch { $('#emmsg').textContent = '沒有存成功，請再試一次。'; }
  };
  box.querySelectorAll('[data-see]').forEach(b => b.onclick = () => open(b.dataset.app, studs[b.dataset.see]));
  box.querySelectorAll('[data-rep]').forEach(b => b.onclick = () => report(studs[b.dataset.rep]));
  $('#pack').onchange = async e => {
    const say = t => { $('#packmsg').textContent = t; };
    // 題目檔先傳，音檔才有地方放
    for (const f of [...e.target.files].sort((a, b) => a.name.includes('-audio-') - b.name.includes('-audio-'))) {
      try {
        const p = parse(await f.text());
        if (!p || !APPS[p.app] || !/^[a-z0-9]+$/.test(p.v) || !(p.set ? /^\d+-\d+$/.test(p.set) && p.files : Array.isArray(p.parts)) || (p.files && !isFiles(p.files))) throw new Error('這不是題目檔');
        const old = metas[p.app], name = APPS[p.app].name + (p.set ? ` ${p.set} 的音檔` : '');
        if (p.set && !old) throw new Error(`請先上傳 ${APPS[p.app].name} 的題目檔`);
        const ids = Object.fromEntries(Object.entries(p.files || {}).map(([n, x]) => [n, x.id])), had = Object.values(allFiles(old));
        let next;
        if (p.set) next = { ...old, a: { ...old.a, [p.set]: ids } };
        else {
          next = { v: p.v, n: p.parts.length, f: ids, a: { ...(old && old.a) } };
          // 以前和題目放在一起的音檔，改成依試題分開後要留著
          if (p.sets) for (const [n, id] of Object.entries((old && old.f) || {})) { const t = (/^(\d+-\d+)-/.exec(n) || [])[1]; if (t && !(old.a && old.a[t])) (next.a[t] = next.a[t] || {})[n] = id; }
        }
        if (old && same(old, next)) { say(`${name} 已經是這個版本。`); continue; }
        if (!p.set && !(old && old.v === p.v)) for (const [i, d] of p.parts.entries()) { say(`正在上傳 ${name}：${i + 1} / ${p.parts.length}`); await F.setDoc(F.doc(db, 'engContent', `${p.app}_${p.v}_${i}`), { d }); }
        const files = Object.values(p.files || {});
        for (const [i, x] of files.entries()) {
          if (had.includes(x.id)) continue; // 內容沒變的音檔不用重傳
          say(`正在上傳 ${name}${p.set ? '' : ' 的音檔'}：${i + 1} / ${files.length}`);
          await F.setDoc(F.doc(db, 'engContent', `${p.app}_f_${x.id}`), { d: x.d });
        }
        await F.setDoc(F.doc(db, 'engContent', p.app), next); // 全部上傳完才換版本
        metas[p.app] = next;
        const keep = Object.values(allFiles(next)), gone = had.filter(id => !keep.includes(id)).map(id => `${p.app}_f_${id}`);
        if (old && old.v !== next.v) for (let i = 0; i < old.n; i++) gone.push(`${p.app}_${old.v}_${i}`);
        await Promise.all(gone.map(id => F.deleteDoc(F.doc(db, 'engContent', id)))).catch(() => {});
        msg = `${name}${p.set ? '' : ' 的題目'}已更新。`;
      } catch (x) { say(`${f.name} 沒有上傳成功：${x.code || x.message}`); return; }
    }
    if (msg) home();
  };
}

/* ---------- 登入 ---------- */
function gate(text = '') {
  main.hidden = false;
  main.innerHTML = `<div class="gate card"><h1>英檢練習</h1><p>用 Google 帳號登入，換裝置也能接著練習。</p><button id="in">用 Google 登入</button><p role="status">${text}</p><p class="small">會用到你的名字和 Google 帳號。成績、錯題本和作文會存在你的帳號，老師也看得到，每週也會收到學習報告。</p></div>`;
  $('#in').onclick = async () => {
    const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { await A.signInWithPopup(auth, p); } catch (e) {
      const c = (e && e.code) || ''; if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return;
      gate(c === 'auth/popup-blocked' ? '登入視窗被擋住了，請允許彈出式視窗再試一次。' : c === 'auth/unauthorized-domain' ? '這個網址還沒加入 Firebase 的授權網域。' : `登入失敗（${esc(c || '請再試一次')}）。如果是從 LINE 開啟，請改用 Safari 或 Chrome。`);
    }
  };
}
async function enter(u) {
  main.innerHTML = '<p class="card">正在讀取你的紀錄…</p>';
  const seenKey = `eng|${u.uid}|metas`;
  try {
    const got = await Promise.all(Object.keys(APPS).map(k => F.getDoc(F.doc(db, 'engContent', k))));
    if (me !== u) return;
    metas = {}; Object.keys(APPS).forEach((k, i) => { if (got[i].exists()) metas[k] = got[i].data(); });
    lset(seenKey, metas);
    admin = await F.getDoc(F.doc(db, 'engConfig', 'access')).then(() => true, () => false);
    F.setDoc(F.doc(db, 'engRecords', u.uid), { name: (u.displayName || u.email).slice(0, 80), email: u.email, at: F.serverTimestamp() }).catch(() => {});
  } catch (e) {
    if (me !== u) return;
    if (e.code === 'permission-denied') {
      main.innerHTML = `<div class="gate card"><h1>還不能使用</h1><p>這個帳號不在老師的名單上。請把下面的帳號告訴老師：</p><p><b>${esc(u.email)}</b></p><button id="out">換帳號</button></div>`;
      $('#out').onclick = () => A.signOut(auth); return;
    }
    metas = lget(seenKey) || {}; admin = false; msg = '現在連不上雲端，紀錄會先存在這台。';
  }
  if (me === u) home();
}
A.onAuthStateChanged(auth, u => {
  const ok = u && u.providerData.some(p => p.providerId === 'google.com');
  if (run) { run.readonly = true; clearTimeout(run.timer); run = null; stage.replaceChildren(); stage.hidden = true; bar.hidden = true; document.body.classList.remove('running'); }
  me = ok ? u : null; group = ''; admin = false; metas = {}; msg = '';
  main.hidden = false;
  if (ok) enter(u); else gate();
});
document.addEventListener('visibilitychange', () => { if (run) sync(run); });
addEventListener('online', () => { if (run) sync(run); });
