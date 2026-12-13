/* 会大笑的奶蛙 3D · 存档系统（localStorage）：全站奶盖钱包接入 / 旧币无损迁移 / 3D 皮肤解锁 / 战绩 / 每日逗蛙任务 */
(function (global) {
  'use strict';
  var LN = global.LN = global.LN || {};
  var C = LN.CONFIG;

  function todayKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function defaults() {
    return {
      v: 1,
      coins: 0,
      naigaiMigrated: false,
      owned: { naiwa: true },
      skin: 'naiwa',
      scene: 'studio',
      muted: false,
      stats: {
        finales: 0,
        peakDb: 0,
        totalLaughSec: 0,
        bestLaughSec: 0,
        bestScore: 0,
        mimics: 0,
        challengesWon: 0
      },
      daily: { day: '', missions: [], stats: {} }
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

  function pickMissions(seedStr) {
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
        text: m.text.replace('{n}', m.n[tier]),
        progress: 0,
        done: false,
        claimed: false
      });
    }
    return out;
  }

  function normalizeMissionRewards() {
    if (!data.daily || !Array.isArray(data.daily.missions)) return false;
    var changed = false;
    data.daily.missions.forEach(function (m) {
      var tpl = C.MISSION_POOL.find(function (p) { return p.id === m.id; });
      if (tpl) {
        var tierIdx = tpl.n.indexOf(m.n);
        if (tierIdx === -1) tierIdx = 0;
        var expectedReward = tpl.reward[tierIdx];
        if (m.reward !== expectedReward) {
          m.reward = expectedReward;
          changed = true;
        }
      } else if (m.reward < 8 || m.reward > 15) {
        m.reward = Math.max(8, Math.min(15, Math.round((Number(m.reward) || 10) / 5)));
        changed = true;
      }
    });
    return changed;
  }

  function ensureDaily() {
    var t = todayKey();
    if (!data.daily || data.daily.day !== t) {
      data.daily = { day: t, missions: pickMissions(t + '#ln3d'), stats: {} };
      save();
      return;
    }
    if (normalizeMissionRewards()) {
      save();
    }
  }

  function getBalance() {
    if (global.PlayroomStore && typeof global.PlayroomStore.getBalance === 'function') {
      return Math.max(0, Math.floor(Number(global.PlayroomStore.getBalance()) || 0));
    }
    return 0;
  }

  function load() {
    lastMigration = null;
    try {
      var raw = global.localStorage && global.localStorage.getItem(C.SAVE_KEY);
      if (raw) data = merge(defaults(), JSON.parse(raw));
    } catch (e) { data = defaults(); }

    if (!data.owned || typeof data.owned !== 'object') {
      data.owned = { naiwa: true };
    } else {
      data.owned.naiwa = true;
    }

    var needSave = false;

    // 兼容旧皮肤 ID 无损迁移（nainaiwa -> naimei，nailong -> naiyan）
    var skinAlias = { nainaiwa: 'naimei', nailong: 'naiyan' };
    Object.keys(skinAlias).forEach(function (oldId) {
      var newId = skinAlias[oldId];
      if (data.owned && data.owned[oldId]) {
        data.owned[newId] = true;
        delete data.owned[oldId];
        needSave = true;
      }
      if (data.skin === oldId) {
        data.skin = newId;
        needSave = true;
      }
    });

    var legacyCoins = Math.max(0, Math.floor(Number(data.coins) || 0));
    if (legacyCoins > 0 && !data.naigaiMigrated) {
      if (global.PlayroomStore && typeof global.PlayroomStore.migrateLegacyCoins === 'function') {
        var div = Number(C.LEGACY_COIN_DIVISOR) || 7.5;
        var migRes = global.PlayroomStore.migrateLegacyCoins(C.GAME_ID, legacyCoins, div);
        data.coins = 0;
        data.naigaiMigrated = true;
        lastMigration = {
          legacyCoins: legacyCoins,
          added: migRes ? (migRes.added || 0) : 0,
          migrated: !!(migRes && migRes.migrated),
          balance: migRes ? (migRes.balance || 0) : getBalance()
        };
        needSave = true;
      }
    } else if (legacyCoins > 0 && data.naigaiMigrated) {
      data.coins = 0;
      needSave = true;
    }

    if (!C.SKINS.some(function (s) { return s.id === data.skin && data.owned[s.id]; })) {
      data.skin = 'naiwa';
    }
    if (!C.SCENES.some(function (sc) { return sc.id === data.scene; })) {
      data.scene = 'studio';
    }
    ensureDaily();
    if (needSave) save();
    return data;
  }

  var saveTimer = null;
  function save() {
    try {
      if (global.localStorage) global.localStorage.setItem(C.SAVE_KEY, JSON.stringify(data));
    } catch (e) {}
    listeners.forEach(function (fn) { try { fn(data); } catch (e) {} });
  }
  function saveSoon() {
    if (saveTimer) return;
    saveTimer = setTimeout(function () { saveTimer = null; save(); }, 250);
  }

  function buySkin(id) {
    var sk = C.SKINS.find(function (s) { return s.id === id; });
    if (!sk || data.owned[id]) return { ok: false, reason: 'already_owned', balance: getBalance() };
    if (sk.price > 0) {
      if (!global.PlayroomStore || typeof global.PlayroomStore.spendCoins !== 'function') {
        return { ok: false, reason: 'store_unavailable', balance: getBalance() };
      }
      var res = global.PlayroomStore.spendCoins(sk.price, C.GAME_ID + ':skin:' + id);
      if (!res || !res.ok) {
        return { ok: false, reason: (res && res.reason) || 'insufficient_balance', balance: res ? res.balance : getBalance() };
      }
    }
    data.owned[id] = true;
    data.skin = id;
    save();
    return { ok: true, skin: sk, balance: getBalance() };
  }

  function equipSkin(id) {
    if (!data.owned[id]) return false;
    data.skin = id;
    save();
    return true;
  }

  function equipScene(id) {
    if (!C.SCENES.some(function (s) { return s.id === id; })) return false;
    data.scene = id;
    save();
    return true;
  }

  function bumpDaily(stat, val) {
    ensureDaily();
    var ds = data.daily.stats;
    ds[stat] = (ds[stat] || 0) + (val || 1);
    var newlyDone = [];
    data.daily.missions.forEach(function (m) {
      if (m.stat === stat) {
        m.progress = Math.min(m.n, Math.floor(ds[stat]));
        if (!m.done && m.progress >= m.n) {
          m.done = true;
          newlyDone.push(m);
        }
      }
    });
    saveSoon();
    return newlyDone;
  }

  function claimDaily(idx) {
    var m = data.daily.missions[idx];
    if (!m || !m.done || m.claimed) {
      return { ok: false, granted: 0, capped: false, balance: getBalance() };
    }
    if (!global.PlayroomStore || typeof global.PlayroomStore.grantBonusCoins !== 'function') {
      return { ok: false, granted: 0, capped: false, balance: getBalance() };
    }
    var reqAmt = Math.max(8, Math.min(15, Math.floor(Number(m.reward) || 10)));
    var res = global.PlayroomStore.grantBonusCoins(C.GAME_ID, reqAmt, 'daily_mission:' + m.id);
    var granted = res ? (res.granted || 0) : 0;
    var capped = !!(res && res.capped);
    if (granted > 0 || capped) {
      m.claimed = true;
      save();
    }
    return {
      ok: granted > 0,
      granted: granted,
      capped: capped,
      balance: res ? (res.balance || 0) : getBalance()
    };
  }

  function recordFinale(peakDb, laughSec, score) {
    var s = data.stats;
    s.finales++;
    s.totalLaughSec += laughSec;
    if (peakDb > s.peakDb) s.peakDb = Math.round(peakDb);
    if (laughSec > s.bestLaughSec) s.bestLaughSec = Math.round(laughSec * 10) / 10;
    if (score > s.bestScore) s.bestScore = Math.round(score);
    bumpDaily('finales', 1);
    save();
  }

  function recordChallengeWin(score) {
    data.stats.challengesWon++;
    if (score > data.stats.bestScore) data.stats.bestScore = Math.round(score);
    bumpDaily('challenges', 1);
    save();
  }

  function setMuted(b) {
    data.muted = !!b;
    save();
    return data.muted;
  }

  LN.Save = {
    load: load,
    save: save,
    saveSoon: saveSoon,
    get data() { return data; },
    getBalance: getBalance,
    getLastMigration: function () { return lastMigration; },
    onChange: function (fn) { listeners.push(fn); },
    buySkin: buySkin,
    equipSkin: equipSkin,
    equipScene: equipScene,
    bumpDaily: bumpDaily,
    claimDaily: claimDaily,
    recordFinale: recordFinale,
    recordChallengeWin: recordChallengeWin,
    setMuted: setMuted,
    reset: function () { data = defaults(); ensureDaily(); save(); }
  };
})(window);
