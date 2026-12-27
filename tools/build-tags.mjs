/* 從練習網頁取出「題號 → 觀念」，給每週報告用。只有觀念名稱，沒有題目。加新試題後重跑一次。
   用法（在 test 資料夾裡，因為要用那邊的 puppeteer）：node ../tools/build-tags.mjs <pet-reading-site.html> <fce-site.html> */
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const puppeteer = createRequire(path.resolve('package.json'))('puppeteer-core');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'], headless: true }), p = await b.newPage(), out = {};
await p.goto('file://' + path.resolve(process.argv[2]), { waitUntil: 'domcontentloaded' });
out.pet = await p.evaluate(() => { const o = {}; for (const t of Object.keys(TESTS)) for (const [q, n] of Object.entries(PART_COUNT)) for (let k = 0; k < n; k++) { try { const x = qItem([t, q, k].join('|')).tags; if (x && x.length) o[[t, q, k].join('|')] = x; } catch { /* 這份沒有這一部分 */ } } return o; });
await p.goto('file://' + path.resolve(process.argv[3]), { waitUntil: 'domcontentloaded' });
out.fce = await p.evaluate(() => { const o = {}; for (const [t, x] of Object.entries(TESTS)) for (const [q, y] of Object.entries(x)) if (y && Array.isArray(y.q)) y.q.forEach((z, i) => { if (z.e && TAGS[z.e[0]]) o[[t, q, i].join('|')] = [TAGS[z.e[0]][0]]; }); return o; });
await b.close();
for (const k of ['pet', 'fce']) { const n = Object.keys(out[k]).length; console.log(k, n + ' 題'); if (!n) throw new Error(k + ' 沒有取到觀念'); }
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../site/tags.json'), JSON.stringify(out));
