/* 每週一早上把上一週的學習報告寄給老師。由 Cloud Scheduler 呼叫，外面的人不能呼叫（部署時不開放）。
   report.js 和 tags.json 由 deploy-report.sh 從 site/ 複製過來。
   {"test":true} 會寄這一週到現在為止的報告，不影響正式的那一封。 */
import fs from 'node:fs';
import { http } from '@google-cloud/functions-framework';
import nodemailer from 'nodemailer';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { weekly, html, weekStart, range, WEEK } from './report.js';

initializeApp();
const db = getFirestore(), TO = (process.env.ADMIN_EMAIL || '').toLowerCase(), SITE = 'https://kuohappiness.github.io/english-exam/';
const tags = JSON.parse(fs.readFileSync(new URL('./tags.json', import.meta.url), 'utf8'));
const mail = nodemailer.createTransport({ ...(process.env.SMTP_URL ? { url: process.env.SMTP_URL } : { host: 'smtp.gmail.com', port: 465, secure: true, auth: { user: TO, pass: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s/g, '') } }) });
const parse = s => { try { const o = JSON.parse(s); return o && typeof o === 'object' ? o : null; } catch { return null; } };

async function reports(start) {
  const out = [];
  for (const s of (await db.collection('engRecords').get()).docs) {
    const { name, email } = s.data();
    if (String(email).toLowerCase() === TO) continue; // 老師自己試做的不寄
    const recs = Object.fromEntries((await s.ref.collection('apps').get()).docs.map(d => [d.id, parse(d.data().data)]));
    const r = weekly(recs, start, tags);
    if (r.used) out.push({ name: name || email, r });
  }
  return out;
}

const mark = db.doc('engUsage/_report');
http('weeklyReport', async (req, res) => {
  const test = !!(req.body && req.body.test), start = weekStart(Date.now()) - (test ? 0 : WEEK), key = String(start);
  // 排程偶爾會重複呼叫，同一週只寄一次
  if (!test && !await db.runTransaction(async tx => {
    const s = await tx.get(mark), d = s.exists ? s.data() : {};
    if (d.week === key && (d.sent || Date.now() - d.at < 6e5)) return false;
    tx.set(mark, { week: key, at: Date.now(), sent: false });
    return true;
  })) return res.json({ ok: true, skipped: true });
  try {
    const list = await reports(start);
    if (list.length || test) await mail.sendMail({
      from: { name: '英檢練習', address: TO }, to: TO,
      subject: `${test ? '（測試）' : ''}英檢學習週報 ${range(start)}${list.length ? '：' + list.map(x => x.name).join('、') : ''}`.replace(/[\r\n]+/g, ' '),
      html: `<div style="max-width:640px;margin:auto;padding:16px;font-family:'PingFang TC','Noto Sans TC','Microsoft JhengHei',sans-serif">${test ? '<p>這是設定完成的測試信，內容是這一週到現在為止的紀錄。正式的週報每週一早上 7 點寄出，內容是前一週。</p>' : ''}${list.map(x => html(x.r, x.name)).join('<hr style="border:0;border-top:3px solid #CBE0F1;margin:32px 0">') || '<p>這一週還沒有學生的練習紀錄。</p>'}<p style="margin-top:32px"><a href="${SITE}">到網站看更多</a></p></div>`,
    });
    if (!test) await mark.set({ week: key, at: Date.now(), sent: true });
    console.log(JSON.stringify({ test, students: list.length }));
    res.json({ ok: true, students: list.length });
  } catch (e) {
    console.error('report', e.code || '', e.message);
    if (!test) await mark.set({ week: key, at: 0, sent: false }).catch(() => {}); // 讓排程可以再試
    res.status(500).json({ ok: false, error: e.code === 'EAUTH' ? 'mail_login' : 'failed' });
  }
});
