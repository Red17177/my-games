/* 会大笑的奶蛙 3D · 存档系统（localStorage）：笑点币 / 3D 皮肤解锁 / 战绩 / 每日逗蛙任务 */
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

  function ensureDaily() {
    var t = todayKey();
    if (!data.daily || data.daily.day !== t) {
      data.daily = { day: t, missions: pickMissions(t + '#ln3d'), stats: {} };
      save();
    }
  }

  function load() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(C.SAVE_KEY);
      if (raw) data = merge(defaults(), JSON.parse(raw));
    } catch (e) { data = defaults(); }
    data.coins = Math.max(0, Math.floor(Number(data.coins) || 0));
    if (!C.SKINS.some(function (s) { return s.id === data.skin && data.owned[s.id]; })) {
      data.skin = 'naiwa';
    }
    if (!C.SCENES.some(function (sc) { return sc.id === data.scene; })) {
      data.scene = 'studio';
    }
    ensureDaily();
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

  function addCoins(n) {
    var amt = Math.floor(Number(n) || 0);
    if (amt <= 0) return data.coins;
    data.coins += amt;
    save();
    return data.coins;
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
    if (!m || !m.done || m.claimed) return 0;
    m.claimed = true;
    data.coins += m.reward;
    save();
    return m.reward;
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
    onChange: function (fn) { listeners.push(fn); },
    addCoins: addCoins,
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
