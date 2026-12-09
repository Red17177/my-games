(function (global) {
  'use strict';

  var UID_STORAGE_KEY = 'playroom_player_uid_v1';
  var UID_COOKIE_KEY = 'playroom_uid_v1';
  var NICK_STORAGE_KEY = 'playroom_player_nick_v1';
  var BOARD_STORAGE_KEY = 'playroom_leaderboards_v1';
  var TOP_LIMIT = 10;

  function safeStr(v, fallback) {
    if (v === null || v === undefined) return fallback || '--';
    var s = String(v).trim();
    if (!s || s === 'undefined' || s === 'null' || s === 'NaN') return fallback || '--';
    return s;
  }

  function safeNum(v, fallback) {
    var n = Number(v);
    if (!isFinite(n) || isNaN(n)) return fallback || 0;
    return n;
  }

  function formatDuration(sec) {
    var s = Math.max(0, Math.floor(safeNum(sec, 0)));
    if (s <= 0) return '--';
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m > 0 ? (m + '分' + (r < 10 ? '0' : '') + r + '秒') : (r + '秒');
  }

  var LEADERBOARD_GAMES = [
    {
      id: 'tank-trouble',
      title: '坦克动荡（Tank Trouble）',
      boardTitle: '迷宫战绩与 Boss 速通榜 · TOP 10',
      metricLabel: '战绩评分',
      unit: '分',
      coverImage: './games/tank-trouble/cover.svg',
      playPath: './games/tank-trouble/index.html',
      enabled: true,
      description: '统计经典模式胜场/连胜与合作打 Boss 通关用时、输出伤害。',
      columns: [
        { label: '模式/连胜', render: function (e) { return safeStr(e.meta && e.meta.modeLabel, '经典竞技'); } },
        { label: '输出/用时', render: function (e) {
          var dmg = safeNum(e.meta && e.meta.damage, 0);
          var t = safeNum(e.meta && e.meta.clearTime, 0);
          if (dmg > 0) return dmg + ' DMG' + (t > 0 ? (' / ' + formatDuration(t)) : '');
          return t > 0 ? formatDuration(t) : ((safeNum(e.meta && e.meta.wins, 0) || 1) + ' 胜');
        } }
      ]
    },
    {
      id: 'naiwa-trial',
      title: '奶蛙的试炼',
      boardTitle: '无尽割草试炼榜 · TOP 10',
      metricLabel: '试炼积分',
      unit: '分',
      coverImage: './games/naiwa-trial/cover.svg',
      playPath: './games/naiwa-trial/index.html',
      enabled: true,
      description: '记录割草试炼积分、存活/速通耗时与击杀数。',
      columns: [
        { label: '存活/速通', render: function (e) {
          var t = safeNum((e.meta && e.meta.timeSec) || e.timeSec, 0);
          var base = t > 0 ? formatDuration(t) : '--';
          if (e.meta && (e.meta.naichongDefeated || e.meta.badge === '🐛弑神')) {
            return '🐛弑神 · ' + base;
          }
          if (e.meta && e.meta.trueEnding) {
            return '👑真结局 · ' + base;
          }
          return base;
        } },
        { label: '击杀数', render: function (e) { return Math.max(0, Math.floor(safeNum((e.meta && e.meta.kills) || e.kills, 0))) + ' 只'; } }
      ]
    },
    {
      id: 'naiwa-trial-nightmare',
      title: '奶蛙的试炼：噩梦难度',
      boardTitle: '噩梦试炼榜 · TOP 10',
      metricLabel: '试炼积分',
      unit: '分',
      coverImage: './games/naiwa-trial-nightmare/assets/nightmare-poster.png',
      playPath: './games/naiwa-trial-nightmare/index.html',
      enabled: true,
      description: '记录噩梦试炼积分、存活时间、结局与击杀数。',
      columns: [
        { label: '存活 / 结局', render: function (e) {
          var meta = e.meta || {};
          var time = safeNum(meta.timeSec || e.timeSec, 0);
          var badge = meta.naichongDefeated ? '🌌噩梦弑神' : (meta.trueEnding ? '🔥噩梦三兄弟' : '');
          return (badge ? badge + ' · ' : '') + (time > 0 ? formatDuration(time) : '--');
        } },
        { label: '击杀数', render: function (e) { return Math.max(0, Math.floor(safeNum((e.meta && e.meta.kills) || e.kills, 0))) + ' 只'; } }
      ]
    },
    {
      id: 'naiwa-mario',
      title: '超级奶蛙大冒险',
      boardTitle: '闯关综合得分榜 · TOP 10',
      metricLabel: '总得分',
      unit: '分',
      coverImage: './games/naiwa-mario/cover.svg',
      playPath: './games/naiwa-mario/index.html',
      enabled: true,
      description: '统计 7 大主题关卡最高闯关总分、到达进度与用时。',
      columns: [
        { label: '通关进度', render: function (e) { return safeStr(e.meta && e.meta.stage, '1-1 阳光草地'); } },
        { label: '挑战用时', render: function (e) { return formatDuration(e.meta && e.meta.clearTime); } }
      ]
    },
    {
      id: 'naigua-run',
      title: '奶蛙快跑（Naigua Run!）',
      boardTitle: '最远奔跑距离榜 · TOP 10',
      metricLabel: '最远距离',
      unit: 'm',
      coverImage: './games/naigua-run/cover.svg',
      playPath: './games/naigua-run/index.html',
      enabled: true,
      description: '统计前 10 次最远奔跑纪录，附最高奶蛙阵容数与珍珠收集数。',
      columns: [
        { label: '最高奶蛙数', render: function (e) { return Math.max(1, Math.floor(safeNum(e.maxSwarm || (e.meta && e.meta.maxSwarm), 1))) + ' 只'; } },
        { label: '收集珍珠', render: function (e) { return Math.max(0, Math.floor(safeNum(e.pearls || (e.meta && e.meta.pearls), 0))) + ' 颗'; } }
      ]
    },
    {
      id: 'laughing-naiwa',
      title: '会大笑的奶蛙',
      boardTitle: '魔性爆笑综合榜 · TOP 10',
      metricLabel: '综合评分',
      unit: '分',
      coverImage: './games/laughing-naiwa/cover.svg',
      playPath: './games/laughing-naiwa/index.html',
      enabled: true,
      description: '记录互动爆笑最高分贝、持续狂笑时长与综合爆笑评分。',
      columns: [
        { label: '最高分贝', render: function (e) { var d = safeNum(e.meta && e.meta.maxDb, 0); return d > 0 ? (d + ' dB') : '--'; } },
        { label: '狂笑时长', render: function (e) { var t = safeNum(e.meta && e.meta.laughSec, 0); return t > 0 ? (t.toFixed(1) + 's') : '--'; } }
      ]
    },
    {
      id: 'naiwa-snake',
      title: '贪吃的奶蛙',
      boardTitle: '竞技场吞噬总榜 · TOP 10',
      metricLabel: '综合得分',
      unit: '分',
      coverImage: './games/naiwa-snake/cover.svg',
      playPath: './games/naiwa-snake/index.html',
      enabled: true,
      description: '统计 3 分钟争霸赛与无尽吞噬模式的最大长度、击杀数与总得分。',
      columns: [
        { label: '模式', render: function (e) { return safeStr(e.meta && e.meta.mode, '3分钟争霸'); } },
        { label: '长度 / 击杀', render: function (e) {
          var len = Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxLength, 0)));
          var k = Math.max(0, Math.floor(safeNum(e.meta && e.meta.kills, 0)));
          return len + ' 节 · ' + k + ' 杀';
        } }
      ]
    },
    {
      id: 'naiwa-shooter',
      title: '战斗的奶蛙',
      boardTitle: '雷霆空战王牌榜 · TOP 10',
      metricLabel: '最高得分',
      unit: '分',
      coverImage: './games/naiwa-shooter/cover.svg',
      playPath: './games/naiwa-shooter/index.html',
      enabled: true,
      description: '统计 4 大关卡及无尽周目的最高作战得分与击落数。',
      columns: [
        { label: '关卡/波次', render: function (e) { return safeStr(e.meta && e.meta.stage, '1关'); } },
        { label: '击落敌机', render: function (e) { return Math.max(0, Math.floor(safeNum(e.meta && e.meta.kills, 0))) + ' 架'; } }
      ]
    },
    {
      id: 'naiwa-war',
      title: '对战吧奶蛙',
      boardTitle: '大元帅战役榜 · TOP 10',
      metricLabel: '统帅评分',
      unit: '分',
      coverImage: './games/naiwa-war/cover.svg',
      playPath: './games/naiwa-war/index.html',
      enabled: true,
      description: '统计战役星级、最快通关耗时与自由对战连胜纪录。',
      columns: [
        { label: '关卡/星级', render: function (e) {
          var st = safeStr(e.meta && e.meta.stage, '战役');
          var stars = Math.max(0, Math.floor(safeNum(e.meta && e.meta.stars, 0)));
          var streak = Math.max(0, Math.floor(safeNum(e.meta && e.meta.streak, 0)));
          return st + (stars > 0 ? (' · ' + stars + '★') : '') + (streak > 0 ? (' · ' + streak + '连胜') : '');
        } },
        { label: '通关用时', render: function (e) { return formatDuration(e.meta && e.meta.clearTime); } }
      ]
    },
    {
      id: 'naiwa-quest',
      title: '闯关吧奶蛙',
      boardTitle: '凌霄西游战神榜 · TOP 10',
      metricLabel: '巅峰评分',
      unit: '分',
      coverImage: './games/naiwa-quest/cover.svg',
      playPath: './games/naiwa-quest/index.html',
      enabled: true,
      description: '统计最高通关关卡、评级、最高连击数与总战力。',
      columns: [
        { label: '关卡 & 评级', render: function (e) {
          var st = safeStr(e.meta && e.meta.stage, '1关');
          var gr = safeStr(e.meta && e.meta.grade, 'A');
          return st + ' (' + gr + '级)';
        } },
        { label: '连击 / 战力', render: function (e) {
          var c = Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxCombo, 0)));
          var p = Math.max(0, Math.floor(safeNum(e.meta && e.meta.power, 0)));
          return c + ' 连击 · 战力' + p;
        } }
      ]
    },
    {
      id: 'naiwa-crisis',
      title: '奶蛙危机（Naiwa Crisis）',
      boardTitle: '零食广场十轮守卫榜 · TOP 10',
      metricLabel: '守卫总分',
      unit: '分',
      coverImage: './games/naiwa-crisis/cover.svg',
      playPath: './games/naiwa-crisis/index.html',
      enabled: true,
      description: '统计 10 轮守卫战最高总分、通关轮数与击杀战绩。',
      columns: [
        { label: '通关轮数', render: function (e) {
          var meta = e.meta || {};
          if (meta.cleared) return '👑10/10 全通关';
          var w = Math.max(1, Math.min(10, Math.floor(safeNum(meta.wave, 1))));
          return '第 ' + w + ' / 10 轮';
        } },
        { label: '等级 / 击杀', render: function (e) {
          var meta = e.meta || {};
          var lv = Math.max(1, Math.floor(safeNum(meta.level, 1)));
          var k = Math.max(0, Math.floor(safeNum(meta.kills, 0)));
          return 'LV.' + lv + ' · ' + k + ' 杀';
        } }
      ]
    },
    {
      id: 'naiwa-puzzle',
      title: '奶蛙急急拼（Naiwa Drift Puzzle）',
      boardTitle: '狂风飘移拼图大师榜 · TOP 10',
      metricLabel: '综合总分',
      unit: '分',
      coverImage: './games/naiwa-puzzle/cover.svg',
      playPath: './games/naiwa-puzzle/index.html',
      enabled: true,
      description: '统计 7 大关卡累计通关关数、总用时、星级与最高连击。',
      columns: [
        { label: '通关关数', render: function (e) {
          var meta = e.meta || {};
          var cl = Math.max(0, Math.floor(safeNum(meta.clearedLevels || meta.level, 0)));
          var stars = Math.max(0, Math.floor(safeNum(meta.totalStars, 0)));
          var prefix = meta.allCleared || cl >= 7 ? '👑7/7全通' : (cl + ' / 7 关');
          return stars > 0 ? (prefix + ' · ' + stars + '★') : prefix;
        } },
        { label: '总用时 / 连击', render: function (e) {
          var meta = e.meta || {};
          var t = safeNum(meta.totalTimeSec || meta.clearTimeSec, 0);
          var c = Math.max(0, Math.floor(safeNum(meta.maxCombo, 0)));
          var tStr = t > 0 ? (t >= 60 ? formatDuration(t) : (t.toFixed(1) + 's')) : '--';
          return c > 0 ? (tStr + ' · ×' + c) : tStr;
        } }
      ]
    }
  ];

  // -------------------- 持久化 Cookie / Storage 读写兜底 --------------------
  function readCookie(name) {
    try {
      if (typeof document === 'undefined' || !document.cookie) return null;
      var prefix = name + '=';
      var parts = document.cookie.split(';');
      for (var i = 0; i < parts.length; i++) {
        var c = parts[i].trim();
        if (c.indexOf(prefix) === 0) return decodeURIComponent(c.substring(prefix.length));
      }
    } catch (e) {}
    return null;
  }

  function writeCookie(name, val) {
    try {
      if (typeof document === 'undefined') return;
      document.cookie = name + '=' + encodeURIComponent(val) + '; path=/; max-age=315360000; SameSite=Lax';
    } catch (e) {}
  }

  function readStorage(key) {
    try {
      if (global.localStorage) return global.localStorage.getItem(key);
    } catch (e) {}
    return null;
  }

  function writeStorage(key, val) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, val);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function generateUniqueUid() {
    var nowStr = String(Date.now());
    var timePart = nowStr.slice(-6, -1);
    var randNum = 0;
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      var arr = new Uint32Array(2);
      global.crypto.getRandomValues(arr);
      randNum = (arr[0] % 9000000) + 1000000;
    } else {
      randNum = Math.floor(1000000 + Math.random() * 9000000);
    }
    var randStr = String(randNum);
    var uid = randStr.charAt(0) + timePart + randStr.slice(1, 7);
    while (uid.length < 12) uid += String(Math.floor(Math.random() * 10));
    return uid.slice(0, 12);
  }

  function isValidUid(uid) {
    return typeof uid === 'string' && /^\d{10,16}$/.test(uid);
  }

  var cachedUid = null;

  function getUid() {
    if (isValidUid(cachedUid)) return cachedUid;
    var fromLs = readStorage(UID_STORAGE_KEY);
    if (isValidUid(fromLs)) {
      cachedUid = fromLs;
      writeCookie(UID_COOKIE_KEY, cachedUid);
      return cachedUid;
    }
    var fromCookie = readCookie(UID_COOKIE_KEY);
    if (isValidUid(fromCookie)) {
      cachedUid = fromCookie;
      writeStorage(UID_STORAGE_KEY, cachedUid);
      return cachedUid;
    }
    cachedUid = generateUniqueUid();
    writeStorage(UID_STORAGE_KEY, cachedUid);
    writeCookie(UID_COOKIE_KEY, cachedUid);
    return cachedUid;
  }

  function getNickname() {
    var saved = readStorage(NICK_STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim().slice(0, 14);
    return '奶蛙玩家#' + getUid().slice(-4);
  }

  function setNickname(name) {
    var clean = String(name || '').trim().slice(0, 14);
    if (!clean) clean = '奶蛙玩家#' + getUid().slice(-4);
    writeStorage(NICK_STORAGE_KEY, clean);
    return clean;
  }

  // -------------------- 多游戏 Top 10 排行榜存取 --------------------
  function readAllBoards() {
    try {
      var raw = readStorage(BOARD_STORAGE_KEY);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function saveAllBoards(boards) {
    try {
      writeStorage(BOARD_STORAGE_KEY, JSON.stringify(boards));
    } catch (e) {}
  }

  function sanitizeMeta(rawMeta) {
    var out = {};
    if (!rawMeta || typeof rawMeta !== 'object') return out;
    for (var k in rawMeta) {
      if (!Object.prototype.hasOwnProperty.call(rawMeta, k)) continue;
      var val = rawMeta[k];
      if (typeof val === 'number') {
        out[k] = isFinite(val) && !isNaN(val) ? val : 0;
      } else if (typeof val === 'boolean') {
        out[k] = val;
      } else if (typeof val === 'string') {
        var t = val.trim();
        if (t && t !== 'undefined' && t !== 'null' && t !== 'NaN') out[k] = t.slice(0, 40);
      }
    }
    return out;
  }

  function normalizeEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    var uid = String(entry.uid || '');
    if (!isValidUid(uid)) return null;
    var score = Math.max(0, Math.floor(safeNum(entry.score, 0)));
    var meta = sanitizeMeta(entry.meta);
    return {
      runId: safeStr(entry.runId, uid + '_' + safeNum(entry.updatedAt, 0)),
      uid: uid,
      nickname: safeStr(entry.nickname, '奶蛙玩家#' + uid.slice(-4)),
      score: score,
      maxSwarm: Math.max(1, Math.floor(safeNum(entry.maxSwarm || meta.maxSwarm, 1))),
      pearls: Math.max(0, Math.floor(safeNum(entry.pearls || meta.pearls, 0))),
      vehicles: Math.max(0, Math.floor(safeNum(entry.vehicles || meta.vehicles, 0))),
      meta: meta,
      updatedAt: safeNum(entry.updatedAt, Date.now())
    };
  }

  function getLeaderboard(gameId) {
    var boards = readAllBoards();
    var list = Array.isArray(boards[gameId]) ? boards[gameId] : [];
    var clean = [];
    for (var i = 0; i < list.length; i++) {
      var item = normalizeEntry(list[i]);
      if (item) clean.push(item);
    }
    clean.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });
    return clean.slice(0, TOP_LIMIT);
  }

  // 提交单局成绩（保留历史 Top 10 成绩，并标记是否刷新个人最佳）
  function submitScore(gameId, score, meta) {
    var uid = getUid();
    var nickname = getNickname();
    var cleanScore = Math.max(0, Math.floor(safeNum(score, 0)));
    var cleanMeta = sanitizeMeta(meta);
    var now = Date.now();

    var boards = readAllBoards();
    var list = getLeaderboard(gameId);

    var prevBestScore = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].uid === uid && list[i].score > prevBestScore) {
        prevBestScore = list[i].score;
      }
    }

    var isPersonalBest = cleanScore > prevBestScore;
    var entry = normalizeEntry({
      runId: uid + '_' + now + '_' + Math.floor(Math.random() * 1000),
      uid: uid,
      nickname: nickname,
      score: cleanScore,
      maxSwarm: cleanMeta.maxSwarm,
      pearls: cleanMeta.pearls,
      vehicles: cleanMeta.vehicles,
      meta: cleanMeta,
      updatedAt: now
    });

    if (entry && (cleanScore > 0 || list.length < TOP_LIMIT)) {
      list.push(entry);
    }

    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });
    list = list.slice(0, TOP_LIMIT);

    boards[gameId] = list;
    saveAllBoards(boards);

    var rank = -1;
    for (var j = 0; j < list.length; j++) {
      if (entry && list[j].runId === entry.runId) {
        rank = j + 1;
        break;
      }
    }
    var runRank = rank;
    if (rank === -1) {
      for (var k = 0; k < list.length; k++) {
        if (list[k].uid === uid) { rank = k + 1; break; }
      }
    }

    return {
      uid: uid,
      nickname: nickname,
      rank: rank,
      runRank: runRank,
      isTop10: rank !== -1,
      isPersonalBest: isPersonalBest,
      board: list
    };
  }

  function getPlayerBest(gameId) {
    var uid = getUid();
    var board = getLeaderboard(gameId);
    for (var i = 0; i < board.length; i++) {
      if (board[i].uid === uid) {
        return { rank: i + 1, entry: board[i] };
      }
    }
    return { rank: -1, entry: null };
  }

  function getLeaderboardGames() {
    return LEADERBOARD_GAMES.slice();
  }

  function getLeaderboardGameConfig(gameId) {
    for (var i = 0; i < LEADERBOARD_GAMES.length; i++) {
      if (LEADERBOARD_GAMES[i].id === gameId) return LEADERBOARD_GAMES[i];
    }
    return null;
  }

  // -------------------- 游戏内通用排行榜弹窗（自包含样式与 DOM） --------------------
  function ensureModalStyle() {
    if (typeof document === 'undefined' || document.getElementById('playroom-lb-modal-style')) return;
    var st = document.createElement('style');
    st.id = 'playroom-lb-modal-style';
    st.textContent =
      '.pr-lb-overlay{position:fixed;inset:0;z-index:9999;background:rgba(6,8,16,0.78);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;}' +
      '.pr-lb-card{width:min(620px,100%);max-height:88vh;overflow-y:auto;background:#11131e;border:1.5px solid rgba(199,250,104,0.4);border-radius:16px;padding:18px;color:#f1f5f9;box-shadow:0 20px 50px rgba(0,0,0,0.55);}' +
      '.pr-lb-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px;}' +
      '.pr-lb-head h3{margin:0;font-size:18px;color:#ffe045;}' +
      '.pr-lb-sub{margin:3px 0 0;font-size:12px;color:#94a3b8;}' +
      '.pr-lb-close{background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);color:#f1f5f9;border-radius:8px;padding:4px 10px;font-size:14px;cursor:pointer;}' +
      '.pr-lb-me{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding:8px 12px;border-radius:10px;background:rgba(199,250,104,0.08);border:1px solid rgba(199,250,104,0.28);font-size:12px;margin-bottom:12px;}' +
      '.pr-lb-me strong{color:#c7fa68;}' +
      '.pr-lb-table-wrap{overflow-x:auto;}' +
      '.pr-lb-table{width:100%;min-width:460px;border-collapse:collapse;font-size:12px;}' +
      '.pr-lb-table th,.pr-lb-table td{padding:8px 8px;text-align:left;border-bottom:1px solid rgba(255,255,255,0.08);}' +
      '.pr-lb-table th{color:#94a3b8;font-size:11px;}' +
      '.pr-lb-table tr.is-best{background:rgba(199,250,104,0.10);}' +
      '.pr-lb-table tr.is-empty td{color:#64748b;}' +
      '.pr-lb-badge{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:999px;background:#c7fa68;color:#090a10;font-size:10px;font-weight:800;}' +
      '.pr-lb-badge-godslayer{background:linear-gradient(135deg,#7c3aed 0%,#f59e0b 100%);color:#fffbeb;border:1px solid #fde047;box-shadow:0 0 8px rgba(245,158,11,0.45);}' +
      '.pr-lb-badge-true{background:linear-gradient(135deg,#b45309 0%,#facc15 100%);color:#1c1917;border:1px solid #fef08a;}' +
      '.pr-lb-foot{margin-top:14px;display:flex;justify-content:flex-end;gap:10px;}' +
      '.pr-lb-link{padding:7px 14px;border-radius:8px;background:rgba(199,250,104,0.15);border:1px solid rgba(199,250,104,0.4);color:#c7fa68;font-size:12px;font-weight:700;text-decoration:none;}';
    (document.head || document.body).appendChild(st);
  }

  function closeModal() {
    if (typeof document === 'undefined') return;
    var el = document.getElementById('playroomLbModalOverlay');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  function formatTs(ts) {
    if (!ts) return '--';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '--';
    var p = function (n) { return n < 10 ? '0' + n : String(n); };
    return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function openModal(gameId) {
    if (typeof document === 'undefined') return null;
    closeModal();
    ensureModalStyle();

    var cfg = getLeaderboardGameConfig(gameId) || LEADERBOARD_GAMES[0];
    var board = getLeaderboard(cfg.id);
    var myUid = getUid();
    var myNick = getNickname();
    var best = getPlayerBest(cfg.id);
    var cols = cfg.columns || [];

    var overlay = document.createElement('div');
    overlay.id = 'playroomLbModalOverlay';
    overlay.className = 'pr-lb-overlay';
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var card = document.createElement('div');
    card.className = 'pr-lb-card';

    var head = document.createElement('div');
    head.className = 'pr-lb-head';
    var titleWrap = document.createElement('div');
    var h3 = document.createElement('h3');
    h3.textContent = '🏆 ' + cfg.title;
    var sub = document.createElement('p');
    sub.className = 'pr-lb-sub';
    sub.textContent = cfg.boardTitle;
    titleWrap.appendChild(h3);
    titleWrap.appendChild(sub);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pr-lb-close';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeModal);
    head.appendChild(titleWrap);
    head.appendChild(closeBtn);
    card.appendChild(head);

    var meBar = document.createElement('div');
    meBar.className = 'pr-lb-me';
    var leftMe = document.createElement('span');
    leftMe.textContent = '当前玩家：' + myNick + ' (UID ' + myUid + ')';
    var rightMe = document.createElement('strong');
    rightMe.textContent = best.entry
      ? ('个人最佳：第 ' + best.rank + ' 名 · ' + best.entry.score + cfg.unit)
      : '暂无战绩，快来抢占榜首！';
    meBar.appendChild(leftMe);
    meBar.appendChild(rightMe);
    card.appendChild(meBar);

    var wrap = document.createElement('div');
    wrap.className = 'pr-lb-table-wrap';
    var table = document.createElement('table');
    table.className = 'pr-lb-table';

    var thead = document.createElement('thead');
    var htr = document.createElement('tr');
    var headers = ['排名', '玩家昵称', cfg.metricLabel];
    for (var ci = 0; ci < cols.length; ci++) headers.push(cols[ci].label);
    headers.push('时间');
    for (var hi = 0; hi < headers.length; hi++) {
      var th = document.createElement('th');
      th.textContent = headers[hi];
      htr.appendChild(th);
    }
    thead.appendChild(htr);
    table.appendChild(thead);

    var tbody = document.createElement('tbody');
    var medals = ['🥇', '🥈', '🥉'];
    for (var i = 0; i < TOP_LIMIT; i++) {
      var entry = board[i] || null;
      var tr = document.createElement('tr');
      var isBestRow = !!(entry && best.entry && entry.runId === best.entry.runId);
      if (isBestRow) tr.className = 'is-best';
      else if (!entry) tr.className = 'is-empty';

      var tdRank = document.createElement('td');
      tdRank.textContent = i < 3 ? (medals[i] + ' #' + (i + 1)) : ('#' + (i + 1));
      tr.appendChild(tdRank);

      var tdName = document.createElement('td');
      if (entry) {
        tdName.textContent = entry.nickname;
        if (cfg.id === 'naiwa-trial' && entry.meta) {
          var isGodSlayer = !!(entry.meta.naichongDefeated || entry.meta.badge === '🐛弑神');
          if (isGodSlayer) {
            var gsBadge = document.createElement('span');
            gsBadge.className = 'pr-lb-badge pr-lb-badge-godslayer';
            gsBadge.textContent = '🐛弑神';
            tdName.appendChild(gsBadge);
          } else if (entry.meta.trueEnding) {
            var teBadge = document.createElement('span');
            teBadge.className = 'pr-lb-badge pr-lb-badge-true';
            teBadge.textContent = '👑真结局';
            tdName.appendChild(teBadge);
          }
        }
        if (entry.uid === myUid) {
          var badge = document.createElement('span');
          badge.className = 'pr-lb-badge';
          badge.textContent = isBestRow ? '个人最佳' : '我';
          tdName.appendChild(badge);
        }
      } else {
        tdName.textContent = '虚位以待';
      }
      tr.appendChild(tdName);

      var tdScore = document.createElement('td');
      tdScore.textContent = entry ? (entry.score + cfg.unit) : '--';
      tr.appendChild(tdScore);

      for (var c2 = 0; c2 < cols.length; c2++) {
        var tdCol = document.createElement('td');
        tdCol.textContent = entry ? safeStr(cols[c2].render(entry), '--') : '--';
        tr.appendChild(tdCol);
      }

      var tdTime = document.createElement('td');
      tdTime.textContent = entry ? formatTs(entry.updatedAt) : '--';
      tr.appendChild(tdTime);

      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    wrap.appendChild(table);
    card.appendChild(wrap);

    var foot = document.createElement('div');
    foot.className = 'pr-lb-foot';
    var hallLink = document.createElement('a');
    hallLink.className = 'pr-lb-link';
    hallLink.href = '../../index.html#leaderboard';
    hallLink.textContent = '查看全站游戏总榜 ↗';
    foot.appendChild(hallLink);
    card.appendChild(foot);

    overlay.appendChild(card);
    document.body.appendChild(overlay);
    return overlay;
  }

  getUid();

  global.PlayroomStore = {
    TOP_LIMIT: TOP_LIMIT,
    getUid: getUid,
    getNickname: getNickname,
    setNickname: setNickname,
    getLeaderboardGames: getLeaderboardGames,
    getLeaderboardGameConfig: getLeaderboardGameConfig,
    getLeaderboard: getLeaderboard,
    submitScore: submitScore,
    getPlayerRank: getPlayerBest,
    getPlayerBest: getPlayerBest,
    openModal: openModal,
    closeModal: closeModal
  };
})(window);
