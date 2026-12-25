/* 接在每份練習的程式後面執行（在練習頁的 iframe 裡）。HOST 由 app.js 提供。 */
(() => {
  const H = parent.ENG_HOST;
  if (H.app === 'pet') {
    // 讓雲端的紀錄接回正在執行的頁面；正在作答或批改時先不動，下次再合併
    H.apply = d => {
      if (!user || view.name !== 'home' || view.reset || WJOB) return false;
      const keep = { test: user.test, sec: user.sec };
      Object.keys(user).forEach(k => delete user[k]);
      Object.assign(user, d, keep);
      render();
      return true;
    };
    ACT.logout = () => H.exit();
    const put = photoPut, get = photoGet, del = photoDel;
    photoPut = async (id, blob) => { H.photoPut(id, blob); return put(id, blob); };
    photoGet = async id => {
      const here = await get(id);
      if (here) return here;
      const b = await H.photoGet(id);
      if (b) await put(id, b);
      return b;
    };
    photoDel = async ids => { H.photoDel(ids); return del(ids); };
    Object.assign(WERR, {
      none: 'AI 批改還沒有設定好，照片已經存好了。', session_expired: '登入過期了，請回選單登出，再登入一次。',
      sampling_disabled: '這個帳號不能使用 AI 批改，請告訴老師。', not_granted: '這個帳號不能使用 AI 批改，請告訴老師。',
      day_limit: '今天的批改次數用完了，明天再試。照片已經存好了。', readonly: '現在是查看模式，不能批改。'
    });
  } else if (H.app === 'fce') {
    H.apply = d => {
      if (S.view.n !== 'home' || dlg) return false;
      S = Object.assign(fresh(), d, { view: S.view, t: S.t });
      render();
      return true;
    };
  } else if (H.app === 'daily') {
    // 這一頁的程式包在區塊裡，由 build-packs 留下 DAILY_SET 這個入口
    H.apply = d => window.DAILY_SET(d);
  } else if (H.app === 'journey') {
    H.apply = d => { window.PROGRESS_SET({ mine: d }); return true; };
    window.PROGRESS_OPEN = a => H.open(a);
    const read = () => Promise.all([H.peek('fce'), H.peek('daily')]).then(([fce, daily]) => window.PROGRESS_SET({ fce, daily }));
    read();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) read(); });
  }
})();
