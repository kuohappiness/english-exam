/* 每週學習報告：把一位學生的四份紀錄整理成一週的報告。網站（app.js）和寄信程式（report/index.js）共用這一份。
   一週是台灣時間的星期一到星期日。只讀紀錄，不改動它們。
   weekly() 算內容，html() 排版；樣式寫在標籤上，因為信箱不吃 <style>。 */
const DAY = 864e5, TW = 8 * 36e5;
export const WEEK = 7 * DAY;
export const weekStart = t => { const d = Math.floor((t + TW) / DAY); return (d - (d + 3) % 7) * DAY - TW; };
const md = t => { const d = new Date(t + TW); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
export const range = start => `${md(start)} 到 ${md(start + WEEK - DAY)}`;

const PET = { p1: '短文理解', p2: '人物配對', p3: '閱讀測驗', p4: '句子歸位', p5: '克漏字選擇', p6: '克漏字填寫', l1: '看圖選答案', l2: '短對話理解', l3: '聽寫填空', l4: '訪問長篇' };
const FCE = { p1: '選擇克漏字', p2: '填空克漏字', p3: '字形變化', p4: '關鍵字改寫', p5: '長篇閱讀', p6: '句子歸位', p7: '多篇配對', l1: '短對話', l2: '聽寫填空', l3: '說話者配對', l4: '訪談' };
const MINE = { write: '寫作', gram: '文法', listen: '聽英文', speak: '說英文', daily: '每日英文', fce: 'FCE 練習' };
const CRIT = { content: '內容', comm: '語氣和格式', org: '文章安排', lang: '單字和文法' };
const part = (names, p) => `${p[0] === 'l' ? '聽力 ' : ''}Part ${p.slice(1)} ${names[p] || ''}`.trim();
const vals = o => Object.values(o || {}), ents = o => Object.entries(o || {});

// 正式成績以外，寫作四項各 5 分，共 20 分
const scoreOf = t => (t.rev && t.rev.scores) || (t.fb && t.fb.readable !== false && t.fb.scores) || null;
const sum = s => Object.keys(CRIT).reduce((n, k) => n + (s[k] || 0), 0);

function events({ pet, fce, daily, journey }) {
  const out = [], seen = new Set();
  // PET 的 results 只留最後一次，log 由網站另外記；兩邊都有的只算一次
  const petScore = (k, r) => {
    if (!r || typeof r.at !== 'number' || seen.has(k + r.at)) return;
    seen.add(k + r.at);
    const [t, p] = k.includes('|') ? k.split('|') : ['3-1', k];
    if (PET[p]) out.push({ at: r.at, app: 'PET', t, name: part(PET, p), s: r.score, m: r.total });
  };
  for (const e of (pet && pet.log) || []) petScore(e.k, e);
  for (const [k, r] of ents(pet && pet.results)) petScore(k, r);
  for (const e of (fce && fce.log) || []) if (FCE[e.p]) out.push({ at: e.at, app: 'FCE', t: e.t, name: part(FCE, e.p), s: e.s, m: e.m });
  for (const [app, rec] of [['PET', pet], ['FCE', fce]]) for (const [k, w] of ents(rec && rec.wr)) for (const t of (w && w.tries) || []) {
    const sc = scoreOf(t);
    out.push({ at: t.at, app, t: k.split('|')[0], name: '寫作', write: true, fb: t.fb, sc, ...(sc ? { s: sum(sc), m: 20 } : {}) });
  }
  for (const [id, r] of ents(daily && daily.days)) {
    const d = (r && r.done) || {}, ts = vals(d).filter(t => typeof t === 'number' && t > 1e12);
    const full = !!(d.read && d.out && (d.quiz || (d.new && (d.rev || id === 'w1d1')))), n = /^w(\d+)d(\d+)$/.exec(id);
    const at = ts.length ? Math.max(...ts) : r && r.light && r.day ? Date.parse(r.day + 'T12:00:00+08:00') : 0;
    if (at) out.push({ at, app: 'daily', full, name: n ? `第 ${n[1]} 週第 ${n[2]} 天` : id, note: full ? '完成' : r.light ? '聽了短文' : '做了一部分' });
  }
  for (const e of (journey && journey.log) || []) if (MINE[e.k]) out.push({ at: e.at, app: 'mine', name: MINE[e.k] });
  return out;
}

/* recs：{pet,fce,daily,journey}，沒有的可以是 null。tags：tags.json，題號對觀念 */
export function weekly(recs, start, tags = {}) {
  const inWeek = t => typeof t === 'number' && t >= start && t < start + WEEK;
  const all = events(recs).sort((a, b) => a.at - b.at), ev = all.filter(e => inWeek(e.at));
  const days = Array.from({ length: 7 }, (_, i) => ev.filter(e => Math.floor((e.at - start) / DAY) === i).length);
  // 同一份的同一部分做了幾次，留最後一次的分數
  const by = new Map();
  for (const e of ev.filter(e => e.m && !e.write)) { const k = [e.app, e.t, e.name].join('|'); by.set(k, { ...e, n: ((by.get(k) || {}).n || 0) + 1 }); }
  const scores = [...by.values()];
  const wrong = new Map(), addWrong = (app, nb) => { for (const [id, o] of ents(nb)) if (o && inWeek(o.at)) for (const t of (tags[app] || {})[id] || []) { const k = app + '|' + t; wrong.set(k, (wrong.get(k) || 0) + 1); } };
  addWrong('pet', recs.pet && recs.pet.nb && recs.pet.nb.q); addWrong('fce', recs.fce && recs.fce.nb);
  const weak = [...wrong].map(([k, n]) => ({ app: k.split('|')[0].toUpperCase(), tag: k.split('|')[1], n })).sort((a, b) => b.n - a.n).slice(0, 5);
  const dw = ents(recs.daily && recs.daily.words).filter(([, w]) => inWeek(w.t));
  const known = dw.filter(([, w]) => w.last === 'ok').map(([w]) => w), forgot = dw.filter(([, w]) => w.last === 'no').map(([w]) => w);
  const petWords = ents(recs.pet && recs.pet.nb && recs.pet.nb.w).filter(([, w]) => !w.known && inWeek(w.at)).map(([en, w]) => [en, w.zh]);
  const r = {
    start, used: ev.length > 0, total: ev.length, days, active: days.filter(Boolean).length, before: all.filter(e => e.at >= start - WEEK && e.at < start).length,
    scores, writing: ev.filter(e => e.write), daily: ev.filter(e => e.app === 'daily'), mine: ev.filter(e => e.app === 'mine'), weak, known, forgot, petWords,
  };
  r.good = scores.filter(e => e.s / e.m >= .8).sort((a, b) => b.s / b.m - a.s / a.m).slice(0, 3);
  r.next = advice(r);
  return r;
}
function advice(r) {
  const out = [], w = r.weak[0], low = r.scores.filter(e => e.s / e.m < .6).sort((a, b) => a.s / a.m - b.s / b.m)[0];
  if (w) out.push(`打開 ${w.app} 的錯題本，先重做「${w.tag}」的題目。`);
  if (low) out.push(`${low.app} ${low.t} 的 ${low.name} 這次得 ${low.s} / ${low.m}，看完詳解後再做一次。`);
  if (r.forgot.length || r.petWords.length) out.push('把下面還不熟的單字再看一次。');
  const nx = r.writing.map(e => e.fb && e.fb.next).filter(Boolean).pop();
  if (nx) out.push('寫作：' + nx);
  return out.length ? out : ['照現在的方式繼續練習就好。'];
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const INK = '#1E3352', SOFT = '#56698A', LINE = '#CBE0F1', SKY = '#1A73AE';
const h = t => `<h3 style="margin:26px 0 8px;font-size:19px;color:${INK}">${t}</h3>`;
const table = rows => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:16px">${rows.join('')}</table>`;
const td = (x, more = '') => `<td style="padding:8px 8px 8px 0;border-bottom:1px solid ${LINE};vertical-align:top;${more}">${x}</td>`;
const bar = (s, m) => { const p = Math.round(100 * s / m); return `<div style="background:#DDF0FD;border-radius:5px;height:10px;width:100%;min-width:70px;margin-top:8px"><div style="background:${SKY};border-radius:5px;height:10px;width:${p}%"></div></div>`; };
const ul = l => `<ul style="margin:0;padding-left:22px">${l.map(x => `<li style="margin:4px 0">${x}</li>`).join('')}</ul>`;
const soft = t => `<span style="color:${SOFT};font-size:15px">${t}</span>`;

export function html(r, name) {
  const head = `<h2 style="margin:0;font-size:24px;color:${INK}">${esc(name)} 的學習週報</h2><p style="margin:4px 0 0">${soft(range(r.start))}</p>`;
  if (!r.used) return `<div style="color:${INK};line-height:1.6">${head}<p style="margin:16px 0 0">這一週沒有練習紀錄。</p></div>`;
  const dayRow = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;table-layout:fixed"><tr>${r.days.map((n, i) => `<td style="text-align:center;padding:2px"><div style="border-radius:10px;padding:6px 0;background:${n ? SKY : '#EEF4F9'};color:${n ? '#fff' : SOFT}"><span style="font-size:14px">${'一二三四五六日'[i]}</span><br><b style="font-size:18px">${n || '–'}</b></div></td>`).join('')}</tr></table>`;
  const out = [head, `<p style="margin:16px 0 0;font-size:18px">這週練習了 <b>${r.active} 天</b>，共 <b>${r.total} 項</b>。${r.before ? soft(`前一週 ${r.before} 項。`) : ''}</p>`, dayRow];
  out.push(h('下一步'), ul(r.next.map(esc)));
  if (r.scores.length) out.push(h('練習成績'), table(r.scores.map(e => `<tr>${td(`${e.app} ${esc(e.t)}<br>${esc(e.name)}${e.n > 1 ? soft(`　做了 ${e.n} 次，這是最後一次`) : ''}`)}${td(bar(e.s, e.m), 'width:30%')}${td(`<b>${e.s} / ${e.m}</b>`, 'text-align:right;white-space:nowrap')}</tr>`)));
  if (r.good.length) out.push(h('做得好的地方'), ul(r.good.map(e => `${e.app} ${esc(e.t)} ${esc(e.name)}：${e.s === e.m ? '全對' : `答對 ${Math.round(100 * e.s / e.m)}%`}`)));
  if (r.weak.length) out.push(h('這週常錯的觀念'), ul(r.weak.map(w => `${esc(w.tag)}　${soft(`${w.app}，${w.n} 題`)}`)));
  for (const e of r.writing) {
    const f = ((e.fb && e.fb.fixes) || []).slice(0, 3);
    out.push(h(`${e.app} ${esc(e.t)} 寫作${e.sc ? `　${e.s} / 20` : ''}`), e.sc ? `<p style="margin:0">${Object.keys(CRIT).map(k => `${CRIT[k]} ${e.sc[k] || 0}/5`).join('　')}</p>${f.length ? ul(f.map(x => `<s style="color:${SOFT}">${esc(x.orig)}</s> → <b>${esc(x.fix)}</b>　${soft(esc(x.why))}`)) : ''}` : `<p style="margin:0">${soft('照片已經交了，還沒有批改結果。')}</p>`);
  }
  if (r.daily.length) out.push(h('每日英文'), ul(r.daily.map(e => `${esc(e.name)}　${soft(e.note)}`)));
  if (r.known.length || r.forgot.length || r.petWords.length) out.push(h('單字'), ul([
    r.known.length ? `每日英文記得的字：${r.known.length} 個` : '',
    r.forgot.length ? `每日英文還不熟：${esc(r.forgot.join('、'))}` : '',
    r.petWords.length ? `PET 錯題裡的新字：${r.petWords.slice(0, 15).map(([en, zh]) => `${esc(en)} ${soft(esc(zh))}`).join('、')}${r.petWords.length > 15 ? `，共 ${r.petWords.length} 個` : ''}` : '',
  ].filter(Boolean)));
  if (r.mine.length) { const c = {}; r.mine.forEach(e => c[e.name] = (c[e.name] || 0) + 1); out.push(h('自己記的練習'), `<p style="margin:0">${ents(c).map(([k, n]) => `${k} ${n} 次`).join('、')}</p>`); }
  return `<div style="color:${INK};line-height:1.6">${out.join('')}</div>`;
}
