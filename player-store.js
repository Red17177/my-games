(function (global) {
  'use strict';

  var CURRENT_SYNC_EPOCH = '202612_v5';
  var UID_STORAGE_KEY = 'playroom_player_uid_v1';
  var UID_COOKIE_KEY = 'playroom_uid_v1';
  var NICK_STORAGE_KEY = 'playroom_player_nick_v1';
  // 升级为 v2 新赛季存储键：自动隔离旧版低难度本地高分，仅记录新赛季成绩（玩家 UID 与昵称保留）
  var BOARD_STORAGE_KEY = 'playroom_leaderboards_v2';
  var TOP_LIMIT = 10;

  // -------------------- Supabase 云端排行榜配置 --------------------
  var SUPABASE_REST_URL = 'https://gippgiqmwrhoeizcloow.supabase.co/rest/v1/leaderboard';
  var SUPABASE_KEY = 'sb_publishable_gmZq4XOMTVtM2QhmC54wDQ_jq0rZjDs';
  var CLOUD_TIMEOUT_MS = 4500;
  var CLOUD_BOARDS_STORAGE_KEY = 'playroom_cloud_boards_v2';
  var CLOUD_MY_IDS_STORAGE_KEY = 'playroom_cloud_my_ids_v2';
  var CLOUD_SYNCED_RUNS_KEY = 'playroom_cloud_synced_runs_v2';
  var PENDING_UPLOADS_KEY = 'playroom_pending_uploads_v2';

  var cloudStatus = {
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    syncing: false,
    lastSyncAt: 0
  };
  var boardListeners = [];
  var isFlushingQueue = false;
  var modalCurrentGameId = null;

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

  function renderCloudColumn(e, colIdx, gameId) {
    var raw = safeStr(e && (e.badge || (e.meta && e.meta.badge)), '');
    if (!raw || raw === '--') {
      return '--';
    }
    var pipeIdx = raw.indexOf('|');
    if (pipeIdx !== -1) {
      var left = raw.slice(0, pipeIdx).trim();
      var right = raw.slice(pipeIdx + 1).trim();
      return colIdx === 0 ? (left || '--') : (right || '--');
    }
    var gid = gameId || (e && (e.gameId || e.game_id || (e.meta && e.meta.gameId))) || '';
    if (gid === 'naigua-run' || gid === 'laughing-naiwa') {
      var legacyParts = raw.split(' · ');
      if (legacyParts.length >= 2) {
        return colIdx === 0
          ? (legacyParts[0].trim() || '--')
          : (legacyParts.slice(1).join(' · ').trim() || '--');
      }
    }
    return colIdx === 0 ? raw : '--';
  }

  var LEADERBOARD_GAMES = [
    {
      id: 'naiwa-jump',
      title: '奶蛙跳一跳（Naiwa Jump）',
      boardTitle: '软陶跳一跳精准连击榜 · TOP 10',
      metricLabel: '跳一跳总分',
      unit: '分',
      coverImage: './games/naiwa-jump/cover.svg',
      playPath: './games/naiwa-jump/index.html',
      enabled: true,
      description: '统计跳一跳最高总分、累计跳跃步数与最高中心靶心连击数。',
      columns: [
        { label: '跳跃步数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-jump');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.jumps, 0))) + ' 步';
        } },
        { label: '最高中心连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-jump');
          var c = Math.max(0, Math.floor(safeNum(e.meta && e.meta.maxCenterCombo, 0)));
          return c > 0 ? (c + ' 连击') : '0 连击';
        } }
      ]
    },
    {
      id: 'naiwa-defense',
      title: '保卫奶蛙（Naiwa Defense）',
      boardTitle: '黄金圣殿塔防守卫榜 · TOP 10',
      metricLabel: '守卫积分',
      unit: '分',
      coverImage: './games/naiwa-defense/cover.svg',
      playPath: './games/naiwa-defense/index.html',
      enabled: true,
      description: '统计保卫奶蛙塔防守卫积分、章节星级评级与击破敌军总数。',
      columns: [
        { label: '章节/星级', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-defense');
          var meta = e.meta || {};
          var st = safeStr(meta.stage, '第一宫');
          var stars = Math.max(0, Math.min(3, Math.floor(safeNum(meta.stars, 0))));
          var waves = Math.max(0, Math.floor(safeNum(meta.wavesCleared, 0)));
          if (stars > 0) return st + ' · ' + stars + '★';
          if (waves > 0) return st + ' · ' + waves + '波';
          return st;
        } },
        { label: '击破敌数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-defense');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.kills, 0))) + ' 击破';
        } }
      ]
    },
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
        { label: '模式/连胜', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'tank-trouble');
          return safeStr(e.meta && e.meta.modeLabel, '经典竞技');
        } },
        { label: '输出/用时', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'tank-trouble');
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
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-trial');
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
        { label: '击杀数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-trial');
          return Math.max(0, Math.floor(safeNum((e.meta && e.meta.kills) || e.kills, 0))) + ' 只';
        } }
      ]
    },
    {
      id: 'naiwa-trial-nightmare',
      title: '奶蛙的试炼：噩梦难度',
      boardTitle: '噩梦试炼榜 · TOP 10',
      metricLabel: '试炼积分',
      unit: '分',
      coverImage: './games/naiwa-trial-nightmare/cover.svg',
      playPath: './games/naiwa-trial-nightmare/index.html',
      enabled: true,
      description: '记录噩梦试炼积分、存活时间、结局与击杀数。',
      columns: [
        { label: '存活 / 结局', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-trial-nightmare');
          var meta = e.meta || {};
          var time = safeNum(meta.timeSec || e.timeSec, 0);
          var badge = meta.naichongDefeated ? '🌌噩梦弑神' : (meta.trueEnding ? '🔥噩梦三兄弟' : '');
          return (badge ? badge + ' · ' : '') + (time > 0 ? formatDuration(time) : '--');
        } },
        { label: '击杀数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-trial-nightmare');
          return Math.max(0, Math.floor(safeNum((e.meta && e.meta.kills) || e.kills, 0))) + ' 只';
        } }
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
        { label: '通关进度', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-mario');
          return safeStr(e.meta && e.meta.stage, '1-1 阳光草地');
        } },
        { label: '挑战用时', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-mario');
          return formatDuration(e.meta && e.meta.clearTime);
        } }
      ]
    },
    {
      id: 'naigua-run',
      title: '奔跑吧，奶蛙！（Naigua Run!）',
      boardTitle: '最远奔跑距离榜 · TOP 10',
      metricLabel: '最远距离',
      unit: 'm',
      coverImage: './games/naigua-run/cover.svg',
      playPath: './games/naigua-run/index.html',
      enabled: true,
      description: '统计前 10 次最远奔跑纪录，附最高奶蛙阵容数与珍珠收集数。',
      columns: [
        { label: '最高奶蛙数', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naigua-run');
          return Math.max(1, Math.floor(safeNum(e.maxSwarm || (e.meta && e.meta.maxSwarm), 1))) + ' 只';
        } },
        { label: '收集珍珠', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naigua-run');
          return Math.max(0, Math.floor(safeNum(e.pearls || (e.meta && e.meta.pearls), 0))) + ' 颗';
        } }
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
        { label: '最高分贝', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'laughing-naiwa');
          var d = safeNum(e.meta && e.meta.maxDb, 0);
          return d > 0 ? (d + ' dB') : '--';
        } },
        { label: '狂笑时长', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'laughing-naiwa');
          var t = safeNum(e.meta && e.meta.laughSec, 0);
          return t > 0 ? (t.toFixed(1) + 's') : '--';
        } }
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
        { label: '模式', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-snake');
          return safeStr(e.meta && e.meta.mode, '3分钟争霸');
        } },
        { label: '长度 / 击杀', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-snake');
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
        { label: '关卡/波次', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-shooter');
          return safeStr(e.meta && e.meta.stage, '1关');
        } },
        { label: '击落敌机', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-shooter');
          return Math.max(0, Math.floor(safeNum(e.meta && e.meta.kills, 0))) + ' 架';
        } }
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
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-war');
          var st = safeStr(e.meta && e.meta.stage, '战役');
          var stars = Math.max(0, Math.floor(safeNum(e.meta && e.meta.stars, 0)));
          var streak = Math.max(0, Math.floor(safeNum(e.meta && e.meta.streak, 0)));
          return st + (stars > 0 ? (' · ' + stars + '★') : '') + (streak > 0 ? (' · ' + streak + '连胜') : '');
        } },
        { label: '通关用时', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-war');
          return formatDuration(e.meta && e.meta.clearTime);
        } }
      ]
    },
    {
      id: 'naiwa-quest',
      title: '闯关吧奶蛙',
      boardTitle: '甜品街机大乱斗榜 · TOP 10',
      metricLabel: '巅峰评分',
      unit: '分',
      coverImage: './games/naiwa-quest/cover.svg',
      playPath: './games/naiwa-quest/index.html',
      enabled: true,
      description: '统计最高通关关卡、评级、最高连击数与总战力。',
      columns: [
        { label: '关卡 & 评级', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-quest');
          var st = safeStr(e.meta && e.meta.stage, '1关');
          var gr = safeStr(e.meta && e.meta.grade, 'A');
          return st + ' (' + gr + '级)';
        } },
        { label: '连击 / 战力', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-quest');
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
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-crisis');
          var meta = e.meta || {};
          if (meta.cleared) return '👑10/10 全通关';
          var w = Math.max(1, Math.min(10, Math.floor(safeNum(meta.wave, 1))));
          return '第 ' + w + ' / 10 轮';
        } },
        { label: '等级 / 击杀', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-crisis');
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
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-puzzle');
          var meta = e.meta || {};
          var cl = Math.max(0, Math.floor(safeNum(meta.clearedLevels || meta.level, 0)));
          var stars = Math.max(0, Math.floor(safeNum(meta.totalStars, 0)));
          var prefix = meta.allCleared || cl >= 7 ? '👑7/7全通' : (cl + ' / 7 关');
          return stars > 0 ? (prefix + ' · ' + stars + '★') : prefix;
        } },
        { label: '总用时 / 连击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-puzzle');
          var meta = e.meta || {};
          var t = safeNum(meta.totalTimeSec || meta.clearTimeSec, 0);
          var c = Math.max(0, Math.floor(safeNum(meta.maxCombo, 0)));
          var tStr = t > 0 ? (t >= 60 ? formatDuration(t) : (t.toFixed(1) + 's')) : '--';
          return c > 0 ? (tStr + ' · ×' + c) : tStr;
        } }
      ]
    },
    {
      id: 'naiwa-slope',
      title: '奶蛙大滑坡',
      boardTitle: '森林泥石流大逃亡榜 · TOP 10',
      metricLabel: '综合总分',
      unit: '分',
      coverImage: './games/naiwa-slope/cover.svg',
      playPath: './games/naiwa-slope/index.html',
      enabled: true,
      description: '统计森林斜坡逃亡最高总分、最远距离、最高连击倍率与生态进度。',
      columns: [
        { label: '最远距离', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'naiwa-slope');
          var meta = e.meta || {};
          var d = Math.max(0, Math.floor(safeNum(meta.distanceM || meta.distance || e.distanceM, 0)));
          var mult = Math.max(1, Math.floor(safeNum(meta.maxMultiplier || e.maxMultiplier, 1)));
          return d > 0 ? (d + 'm · x' + mult) : '--';
        } },
        { label: '生态 / 空翻', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'naiwa-slope');
          var meta = e.meta || {};
          var bio = safeStr(meta.biome, '晨光松林');
          var fl = Math.max(0, Math.floor(safeNum(meta.flips || e.flips, 0)));
          return bio + (fl > 0 ? (' · ' + fl + '翻') : '');
        } }
      ]
    },
    {
      id: 'thunder-crash',
      title: '雷霆摔车王',
      boardTitle: '工业受难与连锁惨案榜 · TOP 10',
      metricLabel: '受难总分',
      unit: '分',
      coverImage: './games/thunder-crash/cover.svg',
      playPath: './games/thunder-crash/index.html',
      enabled: true,
      description: '统计双键弹射物理喜剧最高受难总分、事故地图、称号与连击撞击战绩。',
      columns: [
        { label: '地图 / 称号', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 0, 'thunder-crash');
          var meta = e.meta || {};
          var mapName = safeStr(meta.mapName || meta.mapId, '高楼工地天台');
          var title = safeStr(meta.title, '');
          return title ? (mapName + ' · ' + title) : mapName;
        } },
        { label: '最高连击 / 撞击', render: function (e) {
          if (e && e.isCloud) return renderCloudColumn(e, 1, 'thunder-crash');
          var meta = e.meta || {};
          var combo = Math.max(1, Math.floor(safeNum(meta.maxCombo, 1)));
          var hits = Math.max(0, Math.floor(safeNum(meta.hitCount, 0)));
          return 'x' + combo + ' · ' + hits + ' 次';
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

  function readJsonStorage(key, fallback) {
    try {
      var raw = readStorage(key);
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      return parsed !== null && parsed !== undefined ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJsonStorage(key, val) {
    try {
      writeStorage(key, JSON.stringify(val));
    } catch (e) {}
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

  // -------------------- Supabase REST API 请求与数据同步 --------------------
  function buildSupabaseHeaders(extra) {
    var h = {
      'apikey': SUPABASE_KEY,
      'Content-Type': 'application/json'
    };
    if (SUPABASE_KEY.indexOf('eyJ') === 0) {
      h['Authorization'] = 'Bearer ' + SUPABASE_KEY;
    }
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) {
          h[k] = extra[k];
        }
      }
    }
    return h;
  }

  function fetchWithTimeout(url, options) {
    if (typeof fetch !== 'function') {
      return Promise.reject(new Error('fetch unavailable'));
    }
    var opts = options || {};
    if (typeof AbortController === 'function') {
      var controller = new AbortController();
      var timer = setTimeout(function () {
        try { controller.abort(); } catch (e) {}
      }, CLOUD_TIMEOUT_MS);
      opts.signal = controller.signal;
      return fetch(url, opts).finally(function () {
        clearTimeout(timer);
      });
    }
    return fetch(url, opts);
  }

  function sliceSafe(str, maxLen) {
    var s = String(str == null ? '' : str);
    if (maxLen <= 0) return '';
    if (s.length <= maxLen) return s;
    var out = s.slice(0, maxLen);
    var lastCode = out.charCodeAt(out.length - 1);
    if (lastCode >= 0xD800 && lastCode <= 0xDBFF) {
      out = out.slice(0, -1);
    }
    return out.trim();
  }

  function packCloudBadge(col0, col1, maxLen) {
    var limit = maxLen || 20;
    var budget = Math.max(2, limit - 1);
    var c0 = String(col0 == null ? '' : col0).replace(/\|/g, '/').trim() || '--';
    var c1 = String(col1 == null ? '' : col1).replace(/\|/g, '/').trim() || '--';
    if (c0.length + c1.length <= budget) {
      return c0 + '|' + c1;
    }
    var half = Math.floor(budget / 2);
    if (c1.length <= half) {
      c0 = sliceSafe(c0, budget - c1.length) || '--';
    } else if (c0.length <= half) {
      c1 = sliceSafe(c1, budget - c0.length) || '--';
    } else {
      var b0 = Math.ceil(budget / 2);
      var b1 = budget - b0;
      c0 = sliceSafe(c0, b0) || '--';
      c1 = sliceSafe(c1, b1) || '--';
    }
    if (c0.length + c1.length > budget) {
      c0 = sliceSafe(c0, Math.max(1, budget - c1.length)) || '-';
    }
    return c0 + '|' + c1;
  }

  function shortenSlopeBiome(name) {
    var raw = safeStr(name, '');
    if (!raw || raw === '--') return '松林';
    if (raw.indexOf('松林') !== -1) return '松林';
    if (raw.indexOf('红枫') !== -1) return '红枫谷';
    if (raw.indexOf('古林') !== -1) return '古林';
    return sliceSafe(raw, 3) || '松林';
  }

  function shortenCrashMap(mapName, mapId) {
    var raw = safeStr(mapName || mapId, '');
    if (!raw || raw === '--') return '工地天台';
    if (raw.indexOf('天台') !== -1 || raw.indexOf('工地') !== -1 || raw === 'rooftop') return '工地天台';
    if (raw.indexOf('采石') !== -1 || raw === 'quarry') return '采石深谷';
    if (raw.indexOf('货场') !== -1 || raw === 'freight') return '立体货场';
    if (raw.indexOf('弹射') !== -1 || raw.indexOf('测试') !== -1 || raw === 'catapult') return '弹射测试场';
    if (raw.indexOf('巨石') !== -1 || raw.indexOf('碾压') !== -1 || raw === 'boulder') return '巨石峡谷';
    return sliceSafe(raw, 5) || '工地天台';
  }

  function shortenDefenseStage(name) {
    var raw = safeStr(name, '');
    if (!raw || raw === '--') return '第一宫';
    var dotIdx = raw.indexOf('·');
    if (dotIdx !== -1) {
      var prefix = raw.slice(0, dotIdx).trim();
      if (prefix) return sliceSafe(prefix, 6) || '第一宫';
    }
    return sliceSafe(raw, 6) || '第一宫';
  }

  function buildCloudBadge(gameId, meta) {
    var m = meta || {};
    var col0 = '';
    var col1 = '';

    if (gameId === 'naiwa-jump') {
      var njJumps = Math.max(0, Math.floor(safeNum(m.jumps, 0)));
      var njCombo = Math.max(0, Math.floor(safeNum(m.maxCenterCombo, 0)));
      col0 = njJumps + '步';
      col1 = njCombo + '连击';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-defense') {
      var ndStage = shortenDefenseStage(m.stage);
      var ndStars = Math.max(0, Math.min(3, Math.floor(safeNum(m.stars, 0))));
      var ndWaves = Math.max(0, Math.floor(safeNum(m.wavesCleared, 0)));
      var ndKills = Math.max(0, Math.floor(safeNum(m.kills, 0)));
      if (ndStars > 0) {
        col0 = ndStage + ' ' + ndStars + '★';
      } else if (ndWaves > 0) {
        col0 = ndStage + ' ' + ndWaves + '波';
      } else {
        col0 = ndStage;
      }
      col1 = ndKills + '击破';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'tank-trouble') {
      col0 = safeStr(m.modeLabel, '经典竞技');
      var dmg = Math.max(0, Math.floor(safeNum(m.damage, 0)));
      var tt = safeNum(m.clearTime, 0);
      var wins = Math.max(0, Math.floor(safeNum(m.wins, 0)));
      if (dmg > 0) {
        col1 = dmg + 'DMG';
      } else if (tt > 0) {
        col1 = formatDuration(tt);
      } else {
        col1 = (wins > 0 ? wins : 1) + '胜';
      }
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-trial') {
      var t1 = safeNum(m.timeSec, 0);
      var tStr1 = t1 > 0 ? formatDuration(t1) : '--';
      if (m.naichongDefeated || (m.badge && String(m.badge).indexOf('弑神') !== -1)) {
        col0 = '🐛弑神';
      } else if (m.trueEnding || (m.badge && String(m.badge).indexOf('真结局') !== -1)) {
        col0 = '👑真结局';
      } else {
        col0 = tStr1;
      }
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-trial-nightmare') {
      var t2 = safeNum(m.timeSec, 0);
      var tStr2 = t2 > 0 ? formatDuration(t2) : '--';
      if (m.naichongDefeated || (m.badge && String(m.badge).indexOf('弑神') !== -1)) {
        col0 = '🌌弑神';
      } else if (m.trueEnding || (m.badge && String(m.badge).indexOf('三兄弟') !== -1)) {
        col0 = '🔥三兄弟';
      } else {
        col0 = tStr2;
      }
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-mario') {
      col0 = safeStr(m.stage, '1-1');
      col1 = formatDuration(m.clearTime);
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naigua-run') {
      var sw = Math.max(1, Math.floor(safeNum(m.maxSwarm, 1)));
      var pe = Math.max(0, Math.floor(safeNum(m.pearls, 0)));
      return packCloudBadge(sw + '只', pe + '珠', 20);
    }

    if (gameId === 'laughing-naiwa') {
      var db = Math.round(safeNum(m.maxDb, 0));
      var ls = safeNum(m.laughSec, 0);
      col0 = db > 0 ? (db + 'dB') : '--';
      col1 = ls > 0 ? (ls.toFixed(1) + 's') : '--';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-snake') {
      var len = Math.max(0, Math.floor(safeNum(m.maxLength, 0)));
      var kl = Math.max(0, Math.floor(safeNum(m.kills, 0)));
      col0 = safeStr(m.mode, '3分钟争霸');
      col1 = len + '节·' + kl + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-shooter') {
      col0 = safeStr(m.stage, '1关');
      col1 = Math.max(0, Math.floor(safeNum(m.kills, 0))) + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-war') {
      var wst = safeStr(m.stage, '战役');
      var wStars = Math.max(0, Math.floor(safeNum(m.stars, 0)));
      col0 = wStars > 0 ? (wst + ' ' + wStars + '★') : wst;
      col1 = formatDuration(m.clearTime);
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-quest') {
      var qst = safeStr(m.stage, '1关');
      var qgr = safeStr(m.grade, '');
      col0 = (qgr && qgr !== '--') ? (qst + '(' + qgr + ')') : qst;
      col1 = Math.max(0, Math.floor(safeNum(m.maxCombo, 0))) + '连';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-crisis') {
      if (m.cleared) {
        col0 = '10/10全通';
      } else {
        var cw = Math.max(1, Math.min(10, Math.floor(safeNum(m.wave, 1))));
        col0 = '第' + cw + '/10轮';
      }
      var clv = Math.max(1, Math.floor(safeNum(m.level, 1)));
      var ck = Math.max(0, Math.floor(safeNum(m.kills, 0)));
      col1 = 'LV.' + clv + '·' + ck + '杀';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-puzzle') {
      var cl = Math.max(0, Math.floor(safeNum(m.clearedLevels || m.level, 0)));
      col0 = (m.allCleared || cl >= 7) ? '7/7全通' : (cl + '/7关');
      var pt = safeNum(m.totalTimeSec || m.clearTimeSec, 0);
      var pc = Math.max(0, Math.floor(safeNum(m.maxCombo, 0)));
      if (pt > 0) {
        col1 = pt >= 60 ? formatDuration(pt) : (pt.toFixed(1) + 's');
      } else if (pc > 0) {
        col1 = pc + '连';
      } else {
        col1 = '--';
      }
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'naiwa-slope') {
      var sDist = Math.max(0, Math.floor(safeNum(m.distanceM || m.distance, 0)));
      var sMult = Math.max(1, Math.floor(safeNum(m.maxMultiplier, 1)));
      var sBio = shortenSlopeBiome(m.biome);
      var sFlips = Math.max(0, Math.floor(safeNum(m.flips, 0)));
      col0 = sDist + 'm x' + sMult;
      col1 = sBio + '·' + sFlips + '翻';
      return packCloudBadge(col0, col1, 20);
    }

    if (gameId === 'thunder-crash') {
      var tcMap = shortenCrashMap(m.mapName, m.mapId);
      var tcCombo = Math.max(1, Math.floor(safeNum(m.maxCombo, 1)));
      var tcHits = Math.max(0, Math.floor(safeNum(m.hitCount, 0)));
      col0 = tcMap;
      col1 = tcCombo + '连·' + tcHits + '撞';
      return packCloudBadge(col0, col1, 20);
    }

    var fallback = safeStr(m.badge, '');
    if (fallback === '--') fallback = '';
    if (fallback.indexOf('|') !== -1) {
      var idx = fallback.indexOf('|');
      return packCloudBadge(fallback.slice(0, idx), fallback.slice(idx + 1), 20);
    }
    return sliceSafe(fallback, 20);
  }

  function getMyCloudIdSet() {
    var arr = readJsonStorage(CLOUD_MY_IDS_STORAGE_KEY, []);
    var map = {};
    if (Array.isArray(arr)) {
      for (var i = 0; i < arr.length; i++) {
        map[String(arr[i])] = true;
      }
    }
    return map;
  }

  function recordMyCloudId(cloudId) {
    if (cloudId === null || cloudId === undefined) return;
    var idStr = String(cloudId);
    var arr = readJsonStorage(CLOUD_MY_IDS_STORAGE_KEY, []);
    if (!Array.isArray(arr)) arr = [];
    if (arr.indexOf(idStr) === -1) {
      arr.push(idStr);
      if (arr.length > 300) arr = arr.slice(-300);
      writeJsonStorage(CLOUD_MY_IDS_STORAGE_KEY, arr);
    }
  }

  function getSyncedRunSet() {
    var arr = readJsonStorage(CLOUD_SYNCED_RUNS_KEY, []);
    var map = {};
    if (Array.isArray(arr)) {
      for (var i = 0; i < arr.length; i++) {
        map[String(arr[i])] = true;
      }
    }
    return map;
  }

  function recordSyncedRunId(runId) {
    if (!runId) return;
    var rStr = String(runId);
    var arr = readJsonStorage(CLOUD_SYNCED_RUNS_KEY, []);
    if (!Array.isArray(arr)) arr = [];
    if (arr.indexOf(rStr) === -1) {
      arr.push(rStr);
      if (arr.length > 300) arr = arr.slice(-300);
      writeJsonStorage(CLOUD_SYNCED_RUNS_KEY, arr);
    }
  }

  function normalizeCloudRow(row, myCloudIds, myUid, fallbackGameId) {
    if (!row || typeof row !== 'object') return null;
    var cid = row.id !== undefined && row.id !== null ? String(row.id) : '';
    var score = Math.max(0, Math.floor(safeNum(row.score, 0)));
    if (score <= 0) return null;
    var isMine = !!(cid && myCloudIds[cid]);
    var badgeStr = safeStr(row.badge, '');
    if (badgeStr === '--') badgeStr = '';
    var gid = safeStr(row.game_id || fallbackGameId, '');
    if (gid === '--') gid = '';
    var ts = row.created_at ? new Date(row.created_at).getTime() : Date.now();
    if (!isFinite(ts) || isNaN(ts)) ts = Date.now();
    return {
      runId: cid ? ('cloud_' + cid) : ('cloud_' + score + '_' + ts),
      cloudId: cid,
      gameId: gid,
      uid: isMine ? myUid : (cid ? ('cloud_' + cid) : 'cloud_guest'),
      nickname: safeStr(row.nickname, '奶蛙玩家').slice(0, 16),
      score: score,
      badge: badgeStr,
      isCloud: true,
      isMe: isMine,
      meta: { badge: badgeStr, gameId: gid },
      updatedAt: ts
    };
  }

  function readCloudBoards() {
    var parsed = readJsonStorage(CLOUD_BOARDS_STORAGE_KEY, {});
    return parsed && typeof parsed === 'object' ? parsed : {};
  }

  function saveCloudBoards(boards) {
    writeJsonStorage(CLOUD_BOARDS_STORAGE_KEY, boards || {});
  }

  function notifyBoardListeners(gameId) {
    for (var i = 0; i < boardListeners.length; i++) {
      try {
        boardListeners[i](gameId, cloudStatus);
      } catch (e) {}
    }
    if (typeof document !== 'undefined' && modalCurrentGameId && (!gameId || gameId === modalCurrentGameId)) {
      var overlay = document.getElementById('playroomLbModalOverlay');
      if (overlay) {
        refreshOpenModal(modalCurrentGameId);
      }
    }
  }

  function allowsCloudScore(gameId) {
    // 拼图提交的是存档累计最高分。大笑奶蛙的打开榜单和结算共用同一提交入口。
    return gameId !== 'naiwa-puzzle' && gameId !== 'laughing-naiwa';
  }

  function isCurrentUpload(item) {
    if (!item || typeof item !== 'object') return false;
    var patchTag = item.clientPatch || item.syncEpoch;
    if (patchTag !== CURRENT_SYNC_EPOCH) return false;
    var body = item.body;
    return !!body && typeof body === 'object' && !Array.isArray(body) &&
      Object.keys(body).length === 4 &&
      typeof body.game_id === 'string' && !!body.game_id.trim() && body.game_id.length <= 40 &&
      allowsCloudScore(body.game_id) &&
      typeof body.nickname === 'string' && !!body.nickname && body.nickname.length <= 16 &&
      Number.isInteger(body.score) && body.score > 0 && body.score <= 99999999 &&
      typeof body.badge === 'string' && body.badge.length <= 20;
  }

  function readCurrentPendingUploads() {
    var raw = readStorage(PENDING_UPLOADS_KEY);
    if (raw === null) return [];
    var queue;
    try { queue = JSON.parse(raw); } catch (e) {}
    var currentQueue = Array.isArray(queue) ? queue.filter(isCurrentUpload) : [];
    if (!Array.isArray(queue) || currentQueue.length !== queue.length) {
      writeJsonStorage(PENDING_UPLOADS_KEY, currentQueue);
    }
    return currentQueue;
  }

  function enqueuePendingUpload(item) {
    var queue = readCurrentPendingUploads();
    queue.push(item);
    if (queue.length > 30) queue = queue.slice(-30);
    writeJsonStorage(PENDING_UPLOADS_KEY, queue);
  }

  function uploadPayloadToSupabase(item) {
    if (!isCurrentUpload(item)) return Promise.resolve(false);
    var gameId = item.body.game_id;

    return fetchWithTimeout(SUPABASE_REST_URL, {
      method: 'POST',
      headers: buildSupabaseHeaders({ 'Prefer': 'return=representation' }),
      body: JSON.stringify(item.body)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      cloudStatus.online = true;
      return res.json().catch(function () { return []; });
    }).then(function (rows) {
      if (Array.isArray(rows) && rows.length > 0 && rows[0].id !== undefined) {
        recordMyCloudId(rows[0].id);
        if (item.localRunId) recordSyncedRunId(item.localRunId);
        var boards = readCloudBoards();
        var cur = Array.isArray(boards[gameId]) ? boards[gameId] : [];
        cur.push(rows[0]);
        cur.sort(function (a, b) {
          var ds = safeNum(b.score, 0) - safeNum(a.score, 0);
          if (ds !== 0) return ds;
          return new Date(a.created_at || 0).getTime() - new Date(b.created_at || 0).getTime();
        });
        boards[gameId] = cur.slice(0, TOP_LIMIT);
        saveCloudBoards(boards);
      } else if (item.localRunId) {
        recordSyncedRunId(item.localRunId);
      }
      syncLeaderboard(gameId);
      return true;
    });
  }

  function flushPendingUploads() {
    var queue = readCurrentPendingUploads();
    if (isFlushingQueue || queue.length === 0) return Promise.resolve();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve();

    isFlushingQueue = true;
    writeJsonStorage(PENDING_UPLOADS_KEY, []);

    var remaining = [];
    var idx = 0;

    function next() {
      if (idx >= queue.length) {
        if (remaining.length > 0) {
          var merged = remaining.concat(readCurrentPendingUploads());
          writeJsonStorage(PENDING_UPLOADS_KEY, merged.slice(-30));
        }
        isFlushingQueue = false;
        return Promise.resolve();
      }
      var current = queue[idx++];
      return uploadPayloadToSupabase(current).catch(function () {
        cloudStatus.online = false;
        remaining.push(current);
      }).then(next);
    }

    return next();
  }

  function syncLeaderboard(gameId) {
    if (!gameId) return Promise.resolve(getLeaderboard(gameId));
    cloudStatus.syncing = true;
    var query = '?game_id=eq.' + encodeURIComponent(gameId) +
      '&select=id,game_id,nickname,score,badge,created_at' +
      '&order=score.desc,created_at.asc&limit=' + TOP_LIMIT;

    return fetchWithTimeout(SUPABASE_REST_URL + query, {
      method: 'GET',
      headers: buildSupabaseHeaders()
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (rows) {
      cloudStatus.online = true;
      cloudStatus.syncing = false;
      cloudStatus.lastSyncAt = Date.now();
      var boards = readCloudBoards();
      boards[gameId] = Array.isArray(rows) ? rows.slice(0, TOP_LIMIT) : [];
      saveCloudBoards(boards);
      notifyBoardListeners(gameId);
      return getLeaderboard(gameId);
    }).catch(function () {
      cloudStatus.online = false;
      cloudStatus.syncing = false;
      notifyBoardListeners(gameId);
      return getLeaderboard(gameId);
    });
  }

  function syncAllLeaderboards() {
    cloudStatus.syncing = true;
    var existingBoards = readCloudBoards();
    var grouped = {};
    var targetGames = [];
    for (var g = 0; g < LEADERBOARD_GAMES.length; g++) {
      var cfg = LEADERBOARD_GAMES[g];
      grouped[cfg.id] = Array.isArray(existingBoards[cfg.id]) ? existingBoards[cfg.id].slice(0, TOP_LIMIT) : [];
      if (cfg.enabled !== false && allowsCloudScore(cfg.id)) {
        targetGames.push(cfg.id);
      }
    }

    if (targetGames.length === 0) {
      cloudStatus.syncing = false;
      notifyBoardListeners(null);
      return Promise.resolve(grouped);
    }

    var successCount = 0;
    var tasks = targetGames.map(function (gameId) {
      var query = '?game_id=eq.' + encodeURIComponent(gameId) +
        '&select=id,game_id,nickname,score,badge,created_at' +
        '&order=score.desc,created_at.asc&limit=' + TOP_LIMIT;

      return fetchWithTimeout(SUPABASE_REST_URL + query, {
        method: 'GET',
        headers: buildSupabaseHeaders()
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      }).then(function (rows) {
        successCount += 1;
        grouped[gameId] = Array.isArray(rows) ? rows.slice(0, TOP_LIMIT) : [];
      }).catch(function () {
        // 单款游戏请求失败不影响其他游戏同步，保留该游戏已有缓存
      });
    });

    return Promise.all(tasks).then(function () {
      cloudStatus.syncing = false;
      if (successCount > 0) {
        cloudStatus.online = true;
        cloudStatus.lastSyncAt = Date.now();
        saveCloudBoards(grouped);
      } else {
        cloudStatus.online = false;
      }
      notifyBoardListeners(null);
      return grouped;
    });
  }

  // -------------------- 多游戏 Top 10 排行榜本地 + 云端融合存取 --------------------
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

  function getLocalLeaderboard(gameId) {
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

  function getLeaderboard(gameId) {
    var myUid = getUid();
    var myCloudIds = getMyCloudIdSet();
    var syncedRuns = getSyncedRunSet();

    var cloudBoards = readCloudBoards();
    var rawCloudList = Array.isArray(cloudBoards[gameId]) ? cloudBoards[gameId] : [];
    var merged = [];
    var seenCloudIds = {};

    for (var i = 0; i < rawCloudList.length; i++) {
      var cItem = normalizeCloudRow(rawCloudList[i], myCloudIds, myUid, gameId);
      if (cItem) {
        if (cItem.cloudId) {
          if (seenCloudIds[cItem.cloudId]) continue;
          seenCloudIds[cItem.cloudId] = true;
        }
        merged.push(cItem);
      }
    }

    var localList = getLocalLeaderboard(gameId);
    for (var j = 0; j < localList.length; j++) {
      var lItem = localList[j];
      if (syncedRuns[lItem.runId]) continue;
      merged.push(lItem);
    }

    merged.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });
    return merged.slice(0, TOP_LIMIT);
  }

  // 提交单局成绩（仅记录本版本上线后的新对局成绩）
  function submitScore(gameId, score, meta) {
    var uid = getUid();
    var nickname = getNickname();
    var cleanScore = Math.max(0, Math.floor(safeNum(score, 0)));
    var cleanMeta = sanitizeMeta(meta);
    var now = Date.now();

    var boards = readAllBoards();
    var list = getLocalLeaderboard(gameId);

    var prevBestScore = -1;
    var mergedBefore = getLeaderboard(gameId);
    for (var i = 0; i < mergedBefore.length; i++) {
      if (mergedBefore[i].uid === uid && mergedBefore[i].score > prevBestScore) {
        prevBestScore = mergedBefore[i].score;
      }
    }

    var isPersonalBest = cleanScore > prevBestScore;
    var runId = uid + '_' + now + '_' + Math.floor(Math.random() * 1000);
    var currentRunRecord = normalizeEntry({
      runId: runId,
      uid: uid,
      nickname: nickname,
      score: cleanScore,
      maxSwarm: cleanMeta.maxSwarm,
      pearls: cleanMeta.pearls,
      vehicles: cleanMeta.vehicles,
      meta: cleanMeta,
      updatedAt: now
    });

    if (currentRunRecord && (cleanScore > 0 || list.length < TOP_LIMIT)) {
      list.push(currentRunRecord);
    }

    list.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.updatedAt - b.updatedAt;
    });
    list = list.slice(0, TOP_LIMIT);

    boards[gameId] = list;
    saveAllBoards(boards);

    var cloudGameId = String(gameId || '').trim().slice(0, 40);
    if (currentRunRecord && currentRunRecord.score > 0 && cloudGameId && allowsCloudScore(cloudGameId)) {
      var uploadItem = {
        clientPatch: CURRENT_SYNC_EPOCH,
        syncEpoch: CURRENT_SYNC_EPOCH,
        body: {
          game_id: cloudGameId,
          nickname: currentRunRecord.nickname.trim().slice(0, 16) || '奶蛙玩家',
          score: Math.min(99999999, currentRunRecord.score),
          badge: buildCloudBadge(gameId, currentRunRecord.meta)
        },
        localRunId: currentRunRecord.runId
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        cloudStatus.online = false;
        enqueuePendingUpload(uploadItem);
      } else {
        uploadPayloadToSupabase(uploadItem).catch(function () {
          cloudStatus.online = false;
          enqueuePendingUpload(uploadItem);
        });
      }
    }

    var combined = getLeaderboard(gameId);
    var rank = -1;
    for (var j = 0; j < combined.length; j++) {
      if (currentRunRecord && combined[j].runId === currentRunRecord.runId) {
        rank = j + 1;
        break;
      }
    }
    var runRank = rank;
    if (rank === -1) {
      for (var k = 0; k < combined.length; k++) {
        if (combined[k].uid === uid) { rank = k + 1; break; }
      }
    }

    return {
      uid: uid,
      nickname: nickname,
      rank: rank,
      runRank: runRank,
      isTop10: rank !== -1,
      isPersonalBest: isPersonalBest,
      board: combined
    };
  }

  function getPlayerBest(gameId) {
    var uid = getUid();
    var board = getLeaderboard(gameId);
    for (var i = 0; i < board.length; i++) {
      if (board[i].uid === uid || board[i].isMe) {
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

  function getCloudStatus() {
    return {
      online: cloudStatus.online,
      syncing: cloudStatus.syncing,
      lastSyncAt: cloudStatus.lastSyncAt
    };
  }

  function onLeaderboardUpdate(listener) {
    if (typeof listener === 'function') {
      boardListeners.push(listener);
    }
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
      '.pr-lb-sub{margin:3px 0 0;font-size:12px;color:#94a3b8;display:flex;flex-wrap:wrap;align-items:center;gap:8px;}' +
      '.pr-lb-cloud-tag{display:inline-flex;align-items:center;gap:4px;padding:1px 7px;border-radius:999px;font-size:11px;background:rgba(199,250,104,0.12);border:1px solid rgba(199,250,104,0.34);color:#c7fa68;}' +
      '.pr-lb-cloud-tag.is-offline{background:rgba(148,163,184,0.12);border-color:rgba(148,163,184,0.3);color:#94a3b8;}' +
      '.pr-lb-head-actions{display:flex;align-items:center;gap:6px;}' +
      '.pr-lb-close{background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);color:#f1f5f9;border-radius:8px;padding:4px 10px;font-size:13px;cursor:pointer;}' +
      '.pr-lb-close:hover{background:rgba(255,255,255,0.16);}' +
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
    modalCurrentGameId = null;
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

  function renderModalContent(card, cfg) {
    var board = getLeaderboard(cfg.id);
    var myUid = getUid();
    var myNick = getNickname();
    var best = getPlayerBest(cfg.id);
    var cols = cfg.columns || [];

    card.innerHTML = '';

    var head = document.createElement('div');
    head.className = 'pr-lb-head';
    var titleWrap = document.createElement('div');
    var h3 = document.createElement('h3');
    h3.textContent = '🏆 ' + cfg.title;
    var sub = document.createElement('p');
    sub.className = 'pr-lb-sub';

    var subText = document.createElement('span');
    subText.textContent = cfg.boardTitle;
    sub.appendChild(subText);

    var statusTag = document.createElement('span');
    statusTag.id = 'pr-lb-sync-tag';
    if (cloudStatus.syncing) {
      statusTag.className = 'pr-lb-cloud-tag';
      statusTag.textContent = '🌐 同步全服榜中...';
    } else if (cloudStatus.online) {
      statusTag.className = 'pr-lb-cloud-tag';
      statusTag.textContent = '🌐 全服实时榜';
    } else {
      statusTag.className = 'pr-lb-cloud-tag is-offline';
      statusTag.textContent = '📴 离线缓存榜';
    }
    sub.appendChild(statusTag);

    titleWrap.appendChild(h3);
    titleWrap.appendChild(sub);

    var headActions = document.createElement('div');
    headActions.className = 'pr-lb-head-actions';

    var refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'pr-lb-close';
    refreshBtn.title = '刷新全服最新排行';
    refreshBtn.textContent = '↻';
    refreshBtn.addEventListener('click', function () {
      var tag = document.getElementById('pr-lb-sync-tag');
      if (tag) {
        tag.className = 'pr-lb-cloud-tag';
        tag.textContent = '🌐 同步全服榜中...';
      }
      syncLeaderboard(cfg.id);
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pr-lb-close';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', closeModal);

    headActions.appendChild(refreshBtn);
    headActions.appendChild(closeBtn);
    head.appendChild(titleWrap);
    head.appendChild(headActions);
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
        var entryBadge = safeStr((entry.meta && entry.meta.badge) || entry.badge, '');
        if (cfg.id === 'naiwa-trial') {
          var isGodSlayer = !!(entry.meta && entry.meta.naichongDefeated) || entryBadge.indexOf('🐛弑神') !== -1;
          var isTrueEnd = !!(entry.meta && entry.meta.trueEnding) || entryBadge.indexOf('👑真结局') !== -1;
          if (isGodSlayer) {
            var gsBadge = document.createElement('span');
            gsBadge.className = 'pr-lb-badge pr-lb-badge-godslayer';
            gsBadge.textContent = '🐛弑神';
            tdName.appendChild(gsBadge);
          } else if (isTrueEnd) {
            var teBadge = document.createElement('span');
            teBadge.className = 'pr-lb-badge pr-lb-badge-true';
            teBadge.textContent = '👑真结局';
            tdName.appendChild(teBadge);
          }
        } else if (cfg.id === 'naiwa-trial-nightmare') {
          var isNmGodSlayer = !!(entry.meta && entry.meta.naichongDefeated) ||
            entryBadge.indexOf('🌌噩梦弑神') !== -1 ||
            entryBadge.indexOf('🌌弑神') !== -1;
          var isNmTrueEnd = !!(entry.meta && entry.meta.trueEnding) ||
            entryBadge.indexOf('🔥噩梦三兄弟') !== -1 ||
            entryBadge.indexOf('🔥三兄弟') !== -1;
          if (isNmGodSlayer) {
            var nmGsBadge = document.createElement('span');
            nmGsBadge.className = 'pr-lb-badge pr-lb-badge-godslayer';
            nmGsBadge.textContent = '🌌噩梦弑神';
            tdName.appendChild(nmGsBadge);
          } else if (isNmTrueEnd) {
            var nmTeBadge = document.createElement('span');
            nmTeBadge.className = 'pr-lb-badge pr-lb-badge-true';
            nmTeBadge.textContent = '🔥噩梦三兄弟';
            tdName.appendChild(nmTeBadge);
          }
        }
        if (entry.uid === myUid || entry.isMe) {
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
  }

  function refreshOpenModal(gameId) {
    if (typeof document === 'undefined') return;
    var overlay = document.getElementById('playroomLbModalOverlay');
    if (!overlay) return;
    var card = overlay.querySelector('.pr-lb-card');
    if (!card) return;
    var cfg = getLeaderboardGameConfig(gameId) || LEADERBOARD_GAMES[0];
    renderModalContent(card, cfg);
  }

  function openModal(gameId) {
    if (typeof document === 'undefined') return null;
    closeModal();
    ensureModalStyle();

    var cfg = getLeaderboardGameConfig(gameId) || LEADERBOARD_GAMES[0];
    modalCurrentGameId = cfg.id;
    cloudStatus.syncing = true;

    var overlay = document.createElement('div');
    overlay.id = 'playroomLbModalOverlay';
    overlay.className = 'pr-lb-overlay';
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeModal();
    });

    var card = document.createElement('div');
    card.className = 'pr-lb-card';
    renderModalContent(card, cfg);

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    syncLeaderboard(cfg.id);
    return overlay;
  }

  // 初始化时立即清理旧队列，断网时也进行清理。
  getUid();
  readCurrentPendingUploads();
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('online', function () {
      cloudStatus.online = true;
      flushPendingUploads();
    });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        flushPendingUploads();
      }
    });
  }
  setTimeout(function () {
    flushPendingUploads();
  }, 400);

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
    syncLeaderboard: syncLeaderboard,
    syncAllLeaderboards: syncAllLeaderboards,
    flushPendingUploads: flushPendingUploads,
    getCloudStatus: getCloudStatus,
    onLeaderboardUpdate: onLeaderboardUpdate,
    openModal: openModal,
    closeModal: closeModal
  };
})(window);