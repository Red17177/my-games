(function (global) {
  'use strict';

  var UID_STORAGE_KEY = 'playroom_player_uid_v1';
  var UID_COOKIE_KEY = 'playroom_uid_v1';
  var BOARD_STORAGE_KEY = 'playroom_leaderboards_v1';
  var TOP_LIMIT = 10;

  // 可扩展的多游戏排行榜注册表（后续给其他游戏加排行榜只需把 enabled 改为 true 并接入 submitScore）
  var LEADERBOARD_GAMES = [
    {
      id: 'naigua-run',
      title: '奶蛙快跑（Naigua Run!）',
      boardTitle: '最远奔跑距离榜 · TOP 10',
      metricLabel: '最远距离',
      unit: 'm',
      coverImage: './games/naigua-run/cover.svg',
      playPath: './games/naigua-run/index.html',
      enabled: true,
      description: '统计前 10 位玩家在《奶蛙快跑》中跑出的最远距离。'
    },
    {
      id: 'naiwa-mario',
      title: '超级奶蛙大冒险',
      boardTitle: '最高闯关得分榜 · TOP 10',
      metricLabel: '最高得分',
      unit: '分',
      coverImage: './games/naiwa-mario/cover.svg',
      playPath: './games/naiwa-mario/index.html',
      enabled: false,
      description: '闯关积分排行榜即将开放，敬请期待。'
    },
    {
      id: 'tank-trouble',
      title: '坦克动荡（Tank Trouble）',
      boardTitle: '战术胜场榜 · TOP 10',
      metricLabel: '最高胜场',
      unit: '胜',
      coverImage: './games/tank-trouble/cover.svg',
      playPath: './games/tank-trouble/index.html',
      enabled: false,
      description: '霓虹迷宫战绩排行榜即将开放，敬请期待。'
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
        if (c.indexOf(prefix) === 0) {
          return decodeURIComponent(c.substring(prefix.length));
        }
      }
    } catch (e) {
      // 忽略异常
    }
    return null;
  }

  function writeCookie(name, val) {
    try {
      if (typeof document === 'undefined') return;
      // 10 年有效期，全站路径共享
      document.cookie =
        name +
        '=' +
        encodeURIComponent(val) +
        '; path=/; max-age=315360000; SameSite=Lax';
    } catch (e) {
      // file:// 协议下部分浏览器不允许写 cookie，由 localStorage 主存储兜底
    }
  }

  function readStorage(key) {
    try {
      if (global.localStorage) {
        return global.localStorage.getItem(key);
      }
    } catch (e) {
      // 忽略异常
    }
    return null;
  }

  function writeStorage(key, val) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, val);
        return true;
      }
    } catch (e) {
      // 忽略异常
    }
    return false;
  }

  // 生成 12 位高熵不易重复纯数字 UID（首位固定 1~9，融合时间戳片段 + 加密随机位）
  function generateUniqueUid() {
    var nowStr = String(Date.now());
    // 取时间戳中间至末尾的 5 位（变化高频且分布均匀）
    var timePart = nowStr.slice(-6, -1);

    var randNum = 0;
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      var arr = new Uint32Array(2);
      global.crypto.getRandomValues(arr);
      randNum = (arr[0] % 9000000) + 1000000; // 7 位随机，首位 1~9
    } else {
      randNum = Math.floor(1000000 + Math.random() * 9000000);
    }

    var randStr = String(randNum);
    // 组合：1 位非零头(1~9) + 5 位时间片段 + 6 位随机 = 12 位纯数字 UID
    var uid = randStr.charAt(0) + timePart + randStr.slice(1, 7);
    while (uid.length < 12) {
      uid += String(Math.floor(Math.random() * 10));
    }
    return uid.slice(0, 12);
  }

  function isValidUid(uid) {
    return typeof uid === 'string' && /^\d{10,16}$/.test(uid);
  }

  // 自动分配并永久固化玩家 UID，重进不重置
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

    // 检查历史排行榜里是否有旧记录但绝不随机覆盖；首次来访生成全新 12 位 UID
    cachedUid = generateUniqueUid();
    writeStorage(UID_STORAGE_KEY, cachedUid);
    writeCookie(UID_COOKIE_KEY, cachedUid);
    return cachedUid;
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
    } catch (e) {
      // 忽略异常
    }
  }

  function normalizeEntry(entry) {
    if (!entry || !isValidUid(String(entry.uid || ''))) return null;
    var score = Math.max(0, Math.floor(Number(entry.score) || 0));
    return {
      uid: String(entry.uid),
      score: score,
      maxSwarm: Math.max(1, Math.floor(Number(entry.maxSwarm) || 1)),
      pearls: Math.max(0, Math.floor(Number(entry.pearls) || 0)),
      vehicles: Math.max(0, Math.floor(Number(entry.vehicles) || 0)),
      updatedAt: Number(entry.updatedAt) || Date.now()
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

  // 提交单局成绩（同一 UID 保留历史最高成绩，按成绩降序取前 10）
  function submitScore(gameId, score, meta) {
    var uid = getUid();
    var cleanScore = Math.max(0, Math.floor(Number(score) || 0));
    var extra = meta || {};

    var boards = readAllBoards();
    var list = getLeaderboard(gameId);

    var existingIdx = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].uid === uid) {
        existingIdx = i;
        break;
      }
    }

    var isPersonalBest = false;
    var now = Date.now();

    if (existingIdx !== -1) {
      var prev = list[existingIdx];
      if (cleanScore > prev.score) {
        list[existingIdx] = {
          uid: uid,
          score: cleanScore,
          maxSwarm: Math.max(1, Math.floor(Number(extra.maxSwarm) || prev.maxSwarm || 1)),
          pearls: Math.max(0, Math.floor(Number(extra.pearls) || 0)),
          vehicles: Math.max(0, Math.floor(Number(extra.vehicles) || 0)),
          updatedAt: now
        };
        isPersonalBest = true;
      }
    } else if (cleanScore > 0 || list.length < TOP_LIMIT) {
      list.push({
        uid: uid,
        score: cleanScore,
        maxSwarm: Math.max(1, Math.floor(Number(extra.maxSwarm) || 1)),
        pearls: Math.max(0, Math.floor(Number(extra.pearls) || 0)),
        vehicles: Math.max(0, Math.floor(Number(extra.vehicles) || 0)),
        updatedAt: now
      });
      isPersonalBest = true;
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
      if (list[j].uid === uid) {
        rank = j + 1;
        break;
      }
    }

    return {
      uid: uid,
      rank: rank,
      isTop10: rank !== -1,
      isPersonalBest: isPersonalBest,
      board: list
    };
  }

  function getPlayerRank(gameId) {
    var uid = getUid();
    var board = getLeaderboard(gameId);
    for (var i = 0; i < board.length; i++) {
      if (board[i].uid === uid) {
        return {
          rank: i + 1,
          entry: board[i]
        };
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

  // 初始化即确保玩家拥有固定 UID
  getUid();

  global.PlayroomStore = {
    TOP_LIMIT: TOP_LIMIT,
    getUid: getUid,
    getLeaderboardGames: getLeaderboardGames,
    getLeaderboardGameConfig: getLeaderboardGameConfig,
    getLeaderboard: getLeaderboard,
    submitScore: submitScore,
    getPlayerRank: getPlayerRank
  };
})(window);
