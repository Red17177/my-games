/* 奶蛙快跑 · 存档（localStorage）：金币 / 皮肤 / 成就 / 每日任务 / 签到 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var C = SR.CONFIG;

  function todayKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function daysBetween(a, b) {
    var pa = a.split('-'), pb = b.split('-');
    var da = new Date(+pa[0], +pa[1] - 1, +pa[2]), db = new Date(+pb[0], +pb[1] - 1, +pb[2]);
    return Math.round((db - da) / 86400000);
  }

  function defaults() {
    return {
      v: 1,
      coins: 0,
      potatoes: 1,               // 烤红薯（复活道具）
      owned: { naiwa: true },
      skin: 'naiwa',
      prints: { frog: true },
      print: 'frog',
      best: 0,
      bestDist: 0,
      stats: { runs: 0, distance: 0, footprints: 0, rages: 0, smashed: 0, coinsTotal: 0, playSec: 0, best: 0 },
      settings: { music: 0.6, sfx: 0.9, muted: false, quality: 'auto', shake: true, fps: false, tutorial: true },
      daily: { day: '', missions: [], stats: {} },
      login: { last: '', streak: 0, claimedDay: '' }
    };
  }

  function merge(dst, src) {
    if (!src || typeof src !== 'object') return dst;
    Object.keys(src).forEach(function (k) {
      var v = src[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && dst[k] && typeof dst[k] === 'object' && !Array.isArray(dst[k])) {
        merge(dst[k], v);
      } else if (v !== undefined) {
        dst[k] = v;
      }
    });
    return dst;
  }

  var data = defaults();
  var listeners = [];

  function load() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(C.SAVE_KEY);
      if (raw) data = merge(defaults(), JSON.parse(raw));
    } catch (e) { data = defaults(); }
    if (!C.SKINS.some(function (s) { return s.id === data.skin && data.owned[s.id]; })) data.skin = 'naiwa';
    data.coins = Math.max(0, Math.floor(Number(data.coins) || 0));
    data.potatoes = Math.max(0, Math.floor(Number(data.potatoes) || 0));
    ensureDaily();
    return data;
  }

  var saveTimer = null;
  function save() {
    try {
      if (global.localStorage) global.localStorage.setItem(C.SAVE_KEY, JSON.stringify(data));
    } catch (e) { /* 隐私模式等写入失败，忽略 */ }
    listeners.forEach(function (fn) { try { fn(data); } catch (e) {} });
  }
  function saveSoon() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () { saveTimer = null; save(); }, 300);
  }

  // ---------------- 每日任务 ----------------
  function pickMissions(seedStr) {
    // 用日期做种子，保证同一天刷新出的任务固定
    var h = 2166136261;
    for (var i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
    function rnd() { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }
    var pool = C.MISSION_POOL.slice();
    var out = [];
    for (var k = 0; k < 3 && pool.length; k++) {
      var idx = Math.floor(rnd() * pool.length);
      var m = pool.splice(idx, 1)[0];
      var tier = Math.min(2, Math.floor(rnd() * 3));
      out.push({ id: m.id, stat: m.stat, n: m.n[tier], reward: m.reward[tier], text: m.text.replace('{n}', m.n[tier]), done: false, claimed: false, progress: 0 });
    }
    return out;
  }
  function ensureDaily() {
    var t = todayKey();
    if (data.daily.day !== t) {
      data.daily = { day: t, missions: pickMissions(t + '#naiwa'), stats: {} };
      save();
    }
  }

  // ---------------- 签到 ----------------
  function loginStatus() {
    var t = todayKey();
    var claimedToday = data.login.claimedDay === t;
    var streak = data.login.streak || 0;
    if (!claimedToday) {
      if (!data.login.last || daysBetween(data.login.last, t) > 1) streak = 0;
    }
    var idx = claimedToday ? (streak - 1) % 7 : streak % 7;
    return { claimedToday: claimedToday, streak: streak, nextIdx: idx, reward: C.DAILY_LOGIN[Math.max(0, idx) % 7] };
  }
  function claimLogin() {
    var st = loginStatus();
    if (st.claimedToday) return 0;
    var t = todayKey();
    data.login.streak = st.streak + 1;
    data.login.last = t;
    data.login.claimedDay = t;
    var reward = C.DAILY_LOGIN[st.streak % 7];
    data.coins += reward;
    if ((st.streak % 7) === 6) data.potatoes += 2; // 第七天额外 2 个烤红薯
    save();
    return reward;
  }

  // ---------------- 结算 ----------------
  function applyRun(run) {
    ensureDaily();
    var s = data.stats;
    s.runs++;
    s.distance += run.distance;
    s.footprints += run.footprints;
    s.rages += run.rages;
    s.smashed += run.smashed;
    s.coinsTotal += run.coins;
    s.playSec += run.time;
    var newBest = run.score > data.best;
    if (newBest) data.best = run.score;
    if (run.distance > data.bestDist) data.bestDist = run.distance;
    s.best = data.best;
    data.coins += run.coins + run.bonus;
    data.potatoes += run.potatoes || 0;

    var ds = data.daily.stats;
    function add(k, v) { ds[k] = (ds[k] || 0) + v; }
    function max(k, v) { ds[k] = Math.max(ds[k] || 0, v); }
    max('runDeep', run.deep); max('runIce', run.ice); max('runDist', run.distance); max('runScore', run.score);
    add('dayRages', run.rages); add('daySmash', run.smashed); add('daySlides', run.slides);
    add('dayCoins', run.coins); add('dayNear', run.near); add('dayPrints', run.footprints);
    var completed = [];
    data.daily.missions.forEach(function (m) {
      m.progress = Math.min(m.n, Math.floor(ds[m.stat] || 0));
      if (!m.done && m.progress >= m.n) { m.done = true; completed.push(m); }
    });
    var unlocked = checkPrints();
    save();
    return { newBest: newBest, completed: completed, unlockedPrints: unlocked };
  }

  function claimMission(i) {
    var m = data.daily.missions[i];
    if (!m || !m.done || m.claimed) return 0;
    m.claimed = true;
    data.coins += m.reward;
    // 三个任务全部领取：额外 1 个烤红薯
    if (data.daily.missions.every(function (x) { return x.claimed; })) data.potatoes += 1;
    save();
    return m.reward;
  }

  function printProgress(p) {
    if (!p.req) return { have: 1, need: 1 };
    var v = data.stats[p.req.stat] || 0;
    return { have: Math.min(v, p.req.n), need: p.req.n };
  }
  function checkPrints() {
    var out = [];
    C.PRINTS.forEach(function (p) {
      if (data.prints[p.id]) return;
      var pr = printProgress(p);
      if (pr.have >= pr.need) { data.prints[p.id] = true; out.push(p); }
    });
    return out;
  }

  function buySkin(id) {
    var sk = C.SKINS.find(function (s) { return s.id === id; });
    if (!sk || data.owned[id]) return false;
    if (data.coins < sk.price) return false;
    data.coins -= sk.price;
    data.owned[id] = true;
    data.skin = id;
    save();
    return true;
  }
  function equipSkin(id) { if (data.owned[id]) { data.skin = id; save(); return true; } return false; }
  function equipPrint(id) { if (data.prints[id]) { data.print = id; save(); return true; } return false; }

  function usePotatoes(cost) {
    var n = Math.max(1, Math.floor(Number(cost) || 1));
    if (data.potatoes < n) return false;
    data.potatoes -= n;
    save();
    return true;
  }

  function setMuted(b) {
    data.settings.muted = !!b;
    save();
    return data.settings.muted;
  }

  SR.Save = {
    load: load,
    save: save,
    saveSoon: saveSoon,
    get data() { return data; },
    onChange: function (fn) { listeners.push(fn); },
    ensureDaily: ensureDaily,
    loginStatus: loginStatus,
    claimLogin: claimLogin,
    applyRun: applyRun,
    claimMission: claimMission,
    buySkin: buySkin,
    equipSkin: equipSkin,
    equipPrint: equipPrint,
    usePotatoes: usePotatoes,
    setMuted: setMuted,
    printProgress: printProgress,
    todayKey: todayKey,
    reset: function () { data = defaults(); ensureDaily(); save(); }
  };
})(window);
