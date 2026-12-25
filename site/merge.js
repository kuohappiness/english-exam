/* 三方合併：base 是這台裝置上次同步的內容，a 是這台現在的內容，b 是雲端的內容。
   只有一邊改過就用那一邊（包含刪除）；兩邊都改過才合併，分不出新舊時以這台為準。 */
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
export const same = (x, y) => {
  if (x === y) return true;
  if (Array.isArray(x)) return Array.isArray(y) && x.length === y.length && x.every((v, i) => same(v, y[i]));
  if (!isObj(x) || !isObj(y)) return false;
  const k = Object.keys(x).filter(n => x[n] !== undefined), m = Object.keys(y).filter(n => y[n] !== undefined);
  return k.length === m.length && k.every(n => n in y && same(x[n], y[n]));
};
// 一次作答、一個錯題或一次模擬考是一個整體，兩邊時間不同時取新的，不能把兩次的答案混在一起
const stamp = o => [o.at, o.start, o.end].find(v => typeof v === 'number');
const idOf = v => isObj(v) ? (v.id != null ? 'id:' + v.id : v.t != null && v.orig != null ? 'fx:' + v.t + '|' + v.orig : JSON.stringify(v)) : JSON.stringify(v);

// 每日英文解到一半的謎題（play）也是一個整體，取整份紀錄比較晚存的那一邊
const later = (a, b) => typeof b.saved === 'number' && !(a.saved >= b.saved);
export function merge3(base, a, b, cloudNewer) {
  if (same(a, b)) return a;
  if (same(a, base)) return b;
  if (same(b, base)) return a;
  if (Array.isArray(a) && Array.isArray(b)) return mergeList(Array.isArray(base) ? base : [], a, b);
  if (cloudNewer === undefined && isObj(a) && isObj(b)) cloudNewer = later(a, b);
  if (isObj(a) && isObj(b)) {
    const x = stamp(a), y = stamp(b);
    if (x !== undefined && y !== undefined && x !== y) return x > y ? a : b;
    const o = isObj(base) ? base : {}, out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const both = k === 'play' && a[k] !== undefined && b[k] !== undefined && !same(a[k], o[k]) && !same(b[k], o[k]);
      const v = both ? (cloudNewer ? b : a)[k] : merge3(o[k], a[k], b[k], cloudNewer);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (a === undefined) return b; // 一邊刪掉、另一邊又改過：留下改過的
  return a;
}
function mergeList(base, a, b) {
  const map = l => new Map(l.map(v => [idOf(v), v])), B = map(base), Y = map(b), seen = new Set(), out = [];
  for (const v of a) {
    const k = idOf(v);
    if (seen.has(k)) continue;
    seen.add(k);
    if (Y.has(k)) out.push(merge3(B.get(k), v, Y.get(k)));
    else if (!B.has(k) || !same(B.get(k), v)) out.push(v);
  }
  const extra = b.filter(v => { const k = idOf(v); if (seen.has(k)) return false; seen.add(k); return !B.has(k) || !same(B.get(k), v); });
  const all = [...out, ...extra];
  if (all.length && all.every(v => isObj(v) && typeof v.at === 'number')) all.sort((x, y) => x.at - y.at);
  return all;
}
