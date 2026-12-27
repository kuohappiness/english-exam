/* 每週報告：先測內容計算，再用模擬資料庫和假的收信主機測寄信程式 */
import net from 'node:net'; import fs from 'node:fs'; import { spawn } from 'node:child_process'; import assert from 'node:assert/strict';
import { weekly, html, weekStart, range, WEEK } from '../site/report.js';
const H = 36e5, D = 24 * H, tags = JSON.parse(fs.readFileSync('../site/tags.json'));
// 週一零點（台灣）是界線
const mon = Date.parse('2026-12-21T00:00:00+08:00');
assert.equal(weekStart(mon), mon); assert.equal(weekStart(mon - 1), mon - WEEK); assert.equal(weekStart(mon + 7 * D - 1), mon); assert.equal(range(mon), '12/21 到 12/27');
const pet = { log: [{ id: 'p1@1', k: 'p1', at: mon + H, score: 2, total: 5 }], results: { p1: { score: 5, total: 5, at: mon + D }, '3-2|l1': { score: 3, total: 7, at: mon - H } },
  nb: { q: { '3-1|p1|0': { n: 1, m: false, at: mon + H }, '3-1|p1|1': { n: 1, m: false, at: mon - H } }, w: { shy: { zh: '害羞', known: false, at: mon + H } } } };
const fce = { log: [{ t: '1-1', p: 'p1', s: 3, m: 8, at: mon + 2 * D }], nb: { '1-1|p1|0': { at: mon + 2 * D, done: false } },
  wr: { '1-1|q1': { tries: [{ id: 't', at: mon + 3 * D, fb: { readable: true, scores: { content: 4, comm: 3, org: 3, lang: 2 }, next: '每段多一個理由。', fixes: [{ orig: '<b>I goed', fix: 'I went', why: '過去式', type: '時態' }] } }, { id: 'u', at: mon + 3 * D, fb: null }] } } };
const daily = { days: { w1d1: { done: { read: mon + D, new: mon + D, out: mon + D } }, w1d2: { done: { rev: mon + 2 * D } }, w1d3: { done: {}, light: true, day: '2026-12-27' } }, words: { honest: { last: 'ok', t: mon + D }, blame: { last: 'no', t: mon + D }, old: { last: 'no', t: mon - D } } };
const journey = { log: [{ id: 'a', k: 'gram', at: mon + D }] };
const r = weekly({ pet, fce, daily, journey }, mon, tags);
assert.deepEqual(r.days, [1, 3, 2, 2, 0, 0, 1]); assert.equal(r.total, 9); assert.equal(r.before, 1);
assert.deepEqual(r.scores.map(e => [e.app, e.s, e.m, e.n]), [['PET', 5, 5, 2], ['FCE', 3, 8, 1]]); assert.deepEqual(r.daily.map(e => e.note), ['完成', '做了一部分', '聽了短文']);
assert.deepEqual([r.known, r.forgot, r.petWords], [['honest'], ['blame'], [['shy', '害羞']]]); assert.equal(r.writing[0].s, 12);
assert.equal(r.weak.reduce((n, w) => n + w.n, 0), tags.pet['3-1|p1|0'].length + tags.fce['1-1|p1|0'].length);
const h = html(r, '<i>小明'); assert(h.includes('&lt;i&gt;小明') && h.includes('&lt;b&gt;I goed') && !h.includes('<b>I goed') && !/undefined|NaN/.test(h));
assert(html(weekly({ pet: null, fce: null, daily: null, journey: null }, mon, tags), 'x').includes('沒有練習紀錄')); weekly({ pet: {}, fce: {}, daily: {}, journey: {} }, mon, tags);
console.log('ok report content');
if (process.argv[2] === 'unit') process.exit();

const FS = 'http://127.0.0.1:8080/v1/projects/tomato-garden-study/databases/(default)/documents/', own = { authorization: 'Bearer owner', 'content-type': 'application/json' };
const set = (p, o) => fetch(FS + p, { method: 'PATCH', headers: own, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { stringValue: v }])) }) }).then(r => assert.equal(r.status, 200));
const mails = []; let refuse = true;
const smtp = net.createServer(s => { let data = false, buf = ''; s.on('error', () => {}); s.write('220 x\r\n'); s.on('data', d => { buf += d; for (;;) {
  if (data) { const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return; mails.push(buf.slice(0, i)); buf = buf.slice(i + 5); data = false; s.write('250 ok\r\n'); continue; }
  const i = buf.indexOf('\r\n'); if (i < 0) return; const l = buf.slice(0, i); buf = buf.slice(i + 2);
  if (/^EHLO/.test(l)) s.write('250-x\r\n250 AUTH PLAIN\r\n'); else if (/^AUTH/.test(l)) s.write(refuse ? '535 bad\r\n' : '235 ok\r\n'); else if (l === 'DATA') { data = true; s.write('354 go\r\n'); } else if (l === 'QUIT') { s.end('221 bye\r\n'); return; } else s.write('250 ok\r\n'); } }); }).listen(5603);
const last = weekStart(Date.now()) - WEEK, rec = at => JSON.stringify({ v: 1, log: [{ t: '1-1', p: 'p1', s: 6, m: 8, at }] });
await set('engRecords/rA', { name: '週報甲', email: 'ra@example.com' }); await set('engRecords/rA/apps/fce', { data: rec(last + H) });
await set('engRecords/rB', { name: '週報乙', email: 'rb@example.com' }); await set('engRecords/rB/apps/fce', { data: rec(last - H) });
await set('engRecords/rT', { name: '老師本人', email: 'Teacher@example.com' }); await set('engRecords/rT/apps/fce', { data: rec(last + H) });
const fn = spawn('npx', ['functions-framework', '--target=weeklyReport', '--port=5604'], { cwd: '../report', detached: true, env: { ...process.env, GCLOUD_PROJECT: 'tomato-garden-study', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080', ADMIN_EMAIL: 'teacher@example.com', SMTP_URL: 'smtp://u:p@127.0.0.1:5603' } }); let log = ''; fn.stdout.on('data', d => log += d); fn.stderr.on('data', d => log += d);
try {
  for (let i = 0; i < 60; i++) { if (await fetch('http://127.0.0.1:5604/favicon.ico').then(() => 1, () => 0)) break; await new Promise(r => setTimeout(r, 300)); }
  const call = async b => { const r = await fetch('http://127.0.0.1:5604', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return [r.status, await r.json()]; };
  assert.deepEqual(await call({ test: true }), [500, { ok: false, error: 'mail_login' }]); assert.equal((await call({}))[0], 500); refuse = false;
  assert.deepEqual(await call({}), [200, { ok: true, students: 1 }]); assert.equal(mails.length, 1);
  const [hd, body] = [mails[0].slice(0, mails[0].indexOf('\r\n\r\n')), mails[0].slice(mails[0].indexOf('\r\n\r\n'))];
  assert.match(hd, /^To: teacher@example.com/m); const txt = /base64/.test(hd) ? Buffer.from(body, 'base64').toString() : Buffer.from(body.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, x) => String.fromCharCode(parseInt(x, 16))), 'latin1').toString();
  assert(txt.includes('週報甲') && !txt.includes('週報乙') && !txt.includes('老師本人') && txt.includes('6 / 8')); fs.writeFileSync('mail.html', '<meta charset=utf-8>' + txt);
  assert.deepEqual((await call({}))[1], { ok: true, skipped: true }); assert.equal(mails.length, 1);
  assert.equal((await call({ test: true }))[0], 200); assert.equal(mails.length, 2); console.log('ok weekly mail');
} catch (e) { console.log('FAIL', e.stack, log.slice(-1500)); process.exitCode = 1; } finally { process.kill(-fn.pid); smtp.close(); }
