/* 奶蛙快跑 · 存档（localStorage）：皮肤 / 烤红薯 / 雪痕成就 / 每日任务 / 签到
 * 货币余额已全面迁移至全站统一【奶盖】钱包（PlayroomStore），本地仅留一次性旧币迁移兼容
 */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};
  var C = SR.CONFIG;
  var LEGACY_COIN_DIVISOR = 2.5;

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
      coins: 0,                  // 旧版雪地金币字段（已迁移清零，不再写入）
      naigaiMigrated: false,     // 旧余额 2.5:1 迁移标记
      potatoes: 1,               // 烤红薯（独立复活道具，原机制不变）
      owned: { naiwa: true },
      skin: 'naiwa',
      prints: { frog: true },
      print: 'frog',
      best: 0,
      bestDist: 0,
      stats: { runs: 0, distance: 0, footprints: 0, rages: 0, smashed: 0, coinsTotal: 0, playSec: 0, best: 0 },
      settings: { music: 0.6, sfx: 0.9, muted: false, quality: 'auto', shake: true, fps: false, tutorial: true },
      daily: { day: '', ver: 2, missions: [], stats: {} },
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
  var lastMigration = null;

  function getBalance() {
    if (global.PlayroomStore && typeof global.PlayroomStore.getBalance === 'function') {
      return Math.max(0, Math.floor(Number(global.PlayroomStore.getBalance()) || 0));
    }
    return 0;
  }

  function load() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(C.SAVE_KEY);
      if (raw) data = merge(defaults(), JSON.parse(raw));
    } catch (e) { data = defaults(); }
    // 兼容旧皮肤 ID 迁移（nainaiwa -> naimei，nailong -> naiyan）
    var skinAlias = { nainaiwa: 'naimei', nailong: 'naiyan' };
    var skinMigrated = false;
    Object.keys(skinAlias).forEach(function (oldId) {
      var newId = skinAlias[oldId];
      if (data.owned && data.owned[oldId]) {
        data.owned[newId] = true;
        delete data.owned[oldId];
        skinMigrated = true;
      }
      if (data.skin === oldId) {
        data.skin = newId;
        skinMigrated = true;
      }
    });
    if (!C.SKINS.some(function (s) { return s.id === data.skin && data.owned[s.id]; })) data.skin = 'naiwa';
    if (skinMigrated) save();
    var legacyCoins = Math.max(0, Math.floor(Number(data.coins) || 0));
    data.potatoes = Math.max(0, Math.floor(Number(data.potatoes) || 0));

    // 老玩家旧雪地金币按 2.5 : 1 一次性无损向上取整迁移至全站【奶盖】钱包，随后清零保存
    lastMigration = null;
    if (legacyCoins > 0) {
      if (!data.naigaiMigrated && global.PlayroomStore && typeof global.PlayroomStore.migrateLegacyCoins === 'function') {
        var migRes = global.PlayroomStore.migrateLegacyCoins(C.GAME_ID, legacyCoins, LEGACY_COIN_DIVISOR);
        lastMigration = {
          legacy: legacyCoins,
          added: migRes ? (migRes.added || 0) : 0,
          migrated: !!(migRes && migRes.migrated)
        };
        data.coins = 0;
        data.naigaiMigrated = true;
        save();
      } else if (data.naigaiMigrated) {
        data.coins = 0;
        save();
      }
    }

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
      out.push({
        id: m.id,
        stat: m.stat,
        n: m.n[tier],
        reward: m.reward[tier],
        potatoes: m.potatoes ? m.potatoes[tier] : 1,
        text: m.text.replace('{n}', m.n[tier]),
        done: false,
        claimed: false,
        progress: 0
      });
    }
    return out;
  }

  function upgradeLegacyDailyMissions() {
    var missions = Array.isArray(data.daily.missions) ? data.daily.missions : [];
    var poolById = {};
    C.MISSION_POOL.forEach(function (p) { poolById[p.id] = p; });
    missions.forEach(function (m) {
      var tpl = poolById[m.id];
      if (!tpl) {
        m.reward = Math.min(20, Math.max(10, Math.round((Number(m.reward) || 12) / LEGACY_COIN_DIVISOR)));
        m.potatoes = m.potatoes || 1;
        return;
      }
      var tier = tpl.n.indexOf(m.n);
      if (tier < 0) tier = 1;
      m.reward = tpl.reward[tier];
      m.potatoes = tpl.potatoes ? tpl.potatoes[tier] : 1;
      m.text = tpl.text.replace('{n}', m.n);
    });
    data.daily.ver = 2;
  }

  function ensureDaily() {
    var t = todayKey();
    if (data.daily.day !== t) {
      data.daily = { day: t, ver: 2, missions: pickMissions(t + '#naiwa'), stats: {} };
      save();
    } else if (data.daily.ver !== 2) {
      upgradeLegacyDailyMissions();
      save();
    }
  }

  // ---------------- 签到（以烤红薯为主 + 受控奶盖福利） ----------------
  function getLoginEntry(idx) {
    var raw = C.DAILY_LOGIN[Math.max(0, idx) % C.DAILY_LOGIN.length];
    if (typeof raw === 'number') return { coins: Math.min(35, Math.max(10, raw)), potatoes: idx === 6 ? 2 : 1 };
    return { coins: raw.coins || 0, potatoes: raw.potatoes || 0 };
  }

  function loginStatus() {
    var t = todayKey();
    var claimedToday = data.login.claimedDay === t;
    var streak = data.login.streak || 0;
    if (!claimedToday) {
      if (!data.login.last || daysBetween(data.login.last, t) > 1) streak = 0;
    }
    var idx = claimedToday ? (streak - 1) % 7 : streak % 7;
    var entry = getLoginEntry(Math.max(0, idx));
    return {
      claimedToday: claimedToday,
      streak: streak,
      nextIdx: idx,
      reward: entry.coins,
      potatoes: entry.potatoes,
      entry: entry
    };
  }

  function claimLogin() {
    var st = loginStatus();
    if (st.claimedToday) return null;
    var t = todayKey();
    var dayIdx = st.streak % 7;
    var entry = getLoginEntry(dayIdx);
    data.login.streak = st.streak + 1;
    data.login.last = t;
    data.login.claimedDay = t;

    var potGain = entry.potatoes || 0;
    if (potGain > 0) data.potatoes += potGain;

    var bonusRes = { granted: 0, capped: false };
    if (entry.coins > 0 && global.PlayroomStore && typeof global.PlayroomStore.grantBonusCoins === 'function') {
      bonusRes = global.PlayroomStore.grantBonusCoins(C.GAME_ID, entry.coins, 'daily_login_day_' + (dayIdx + 1));
    }

    save();
    return {
      coinsRequested: entry.coins,
      coinsGranted: bonusRes ? (bonusRes.granted || 0) : 0,
      capped: !!(bonusRes && bonusRes.capped),
      potatoes: potGain
    };
  }

  // ---------------- 结算（不再直接写钱包，奶盖由 PlayroomStore.submitScore 统一发放） ----------------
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
    if (!m || !m.done || m.claimed) return null;
    m.claimed = true;

    var potGain = Math.max(0, Math.floor(Number(m.potatoes) || 1));
    // 三个任务全部领取：额外 1 个烤红薯
    var allDoneBonus = data.daily.missions.every(function (x) { return x.claimed; }) ? 1 : 0;
    data.potatoes += potGain + allDoneBonus;

    var bonusRes = { granted: 0, capped: false };
    var reqCoins = Math.max(0, Math.floor(Number(m.reward) || 0));
    if (reqCoins > 0 && global.PlayroomStore && typeof global.PlayroomStore.grantBonusCoins === 'function') {
      bonusRes = global.PlayroomStore.grantBonusCoins(C.GAME_ID, reqCoins, 'daily_mission_' + m.id);
    }

    save();
    return {
      coinsRequested: reqCoins,
      coinsGranted: bonusRes ? (bonusRes.granted || 0) : 0,
      capped: !!(bonusRes && bonusRes.capped),
      potatoes: potGain,
      allDoneBonus: allDoneBonus
    };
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
    if (sk.price > 0) {
      if (!global.PlayroomStore || typeof global.PlayroomStore.spendCoins !== 'function') return false;
      var sp = global.PlayroomStore.spendCoins(sk.price, 'naiwa-run-3d:skin:' + id);
      if (!sp || !sp.ok) return false;
    }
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
    getBalance: getBalance,
    getMigrationNotice: function () { return lastMigration; },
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
