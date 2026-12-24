(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  // =========================================================================
  // 14 位全明星标准阵营与现实身高表（对齐 STYLE_BIBLE.md）
  // =========================================================================
  var CAMP_A_IDS = [
    'haaland',
    'kane',
    'ronaldo',
    'bellingham',
    'yamal',
    'mbappe',
    'vinicius',
    'neymar',
    'messi'
  ];

  var CAMP_B_IDS = [
    'exam_king',
    'stinky_penguin',
    'big_fat_fish',
    'naiwa',
    'hajimi_cat'
  ];

  var CANONICAL_HEIGHT_CM = {
    haaland: 195,
    kane: 188,
    ronaldo: 187,
    bellingham: 186,
    yamal: 180,
    mbappe: 178,
    exam_king: 177,
    vinicius: 176,
    neymar: 175,
    stinky_penguin: 171,
    messi: 170,
    big_fat_fish: 163,
    naiwa: 158,
    hajimi_cat: 145
  };

  var MODE_PRESETS = [
    {
      key: 'classic_1star',
      title: '1星带队（推荐）',
      sub: '门将 + 2 普通外场 + 1 球星',
      engineMode: '1P_VS_AI'
    },
    {
      key: 'pure_generic',
      title: '纯普通对抗',
      sub: '全普通球员 · 基础足球与冲刺加速',
      engineMode: '1P_VS_AI'
    },
    {
      key: 'free_4v4',
      title: '自由全明星 4v4',
      sub: '3 外场自由混搭 · 专属技对抗',
      engineMode: '1P_VS_AI'
    },
    {
      key: 'dream_vs',
      title: '足坛 vs 热梗',
      sub: '梅西/C罗/哈兰德 vs 做题王/大肥鱼/奶蛙',
      engineMode: '1P_VS_AI'
    },
    {
      key: 'local_2p',
      title: '2P 本地双人',
      sub: '同屏双人对抗 · P1 蓝队 vs P2 红队',
      engineMode: '2P_VS_2P'
    }
  ];

  var AI_LEVELS = [
    { key: 'rookie',  label: '新手', color: '#4ade80', bg: 'rgba(74, 222, 128, 0.16)', border: 'rgba(74, 222, 128, 0.65)' },
    { key: 'amateur', label: '业余', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)', border: 'rgba(56, 189, 248, 0.65)' },
    { key: 'pro',     label: '职业', color: '#fb923c', bg: 'rgba(251, 146, 60, 0.16)', border: 'rgba(251, 146, 60, 0.65)' },
    { key: 'master',  label: '大师', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.18)',  border: 'rgba(244, 63, 94, 0.72)' }
  ];

  var AI_LEVEL_ALIAS = {
    rookie: 'rookie',
    amateur: 'amateur',
    pro: 'pro',
    master: 'master',
    easy: 'rookie',
    normal: 'amateur',
    hard: 'pro',
    legend: 'master'
  };

  var DURATION_OPTIONS = [
    { sec: 120, label: '2 分钟' },
    { sec: 180, label: '3 分钟' },
    { sec: 300, label: '5 分钟' }
  ];

  var CLASSIC_BLUE = [null, null, 'messi'];
  var CLASSIC_RED = [null, null, 'ronaldo'];
  var FREE_DEFAULT_BLUE = ['messi', 'exam_king', 'naiwa'];
  var FREE_DEFAULT_RED = ['ronaldo', 'haaland', 'stinky_penguin'];
  var DREAM_FOOTBALL = ['haaland', 'messi', 'ronaldo'];
  var DREAM_MEME = ['exam_king', 'big_fat_fish', 'naiwa'];

  var OUTFIELD_ROLES = [
    { short: 'DF', full: 'DF 后卫' },
    { short: 'MF', full: 'MF 中场' },
    { short: 'FW', full: 'FW 前锋' }
  ];

  var ALL_ROLE_LABELS = ['GK 门将', 'DF 后卫', 'MF 中场', 'FW 前锋'];

  var _state = {
    initialized: false,
    isOpen: false,
    hasStartedOnce: false,
    presetKey: 'classic_1star',
    dreamFlipped: false,
    durationSec: 180,
    blueStars: CLASSIC_BLUE.slice(),
    redStars: CLASSIC_RED.slice(),
    blueAiLevels: ['amateur', 'amateur', 'amateur', 'amateur'],
    redAiLevels: ['amateur', 'amateur', 'amateur', 'amateur'],
    activeSlot: { team: 'blue', index: 2 }, // 默认选中蓝队 FW 槽位
    toastTimer: null,
    styleEl: null,
    backdropEl: null,
    panelEl: null,
    presetBarEl: null,
    keybindBarEl: null,
    settingsBarEl: null,
    lineupBarEl: null,
    genericWrapEl: null,
    gridAEl: null,
    gridBEl: null,
    countAEl: null,
    countBEl: null,
    startBtnEl: null,
    applyLiveBtnEl: null,
    closeBtnEl: null,
    toastEl: null
  };

  function getDoc() {
    return typeof document !== 'undefined' ? document : null;
  }

  function getWorld() {
    if (FAS.Engine && typeof FAS.Engine.getWorld === 'function') {
      return FAS.Engine.getWorld();
    }
    return null;
  }

  function getRegisteredStars() {
    if (FAS.Roster && typeof FAS.Roster.listStars === 'function') {
      return FAS.Roster.listStars() || [];
    }
    return [];
  }

  function getStarById(id) {
    if (!id || id === 'generic') return null;
    if (FAS.Roster && typeof FAS.Roster.getStar === 'function') {
      return FAS.Roster.getStar(id);
    }
    var list = getRegisteredStars();
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].id === id) return list[i];
    }
    return null;
  }

  function findPlayerById(world, id) {
    if (!world || !Array.isArray(world.players) || !id) return null;
    for (var i = 0; i < world.players.length; i++) {
      if (world.players[i] && world.players[i].id === id) {
        return world.players[i];
      }
    }
    return null;
  }

  function normalizeAiLevel(level) {
    if (typeof level === 'string') {
      var k = level.trim().toLowerCase();
      if (AI_LEVEL_ALIAS[k]) return AI_LEVEL_ALIAS[k];
    }
    return 'amateur';
  }

  function getAiLevelInfo(level) {
    var key = normalizeAiLevel(level);
    for (var i = 0; i < AI_LEVELS.length; i++) {
      if (AI_LEVELS[i].key === key) return AI_LEVELS[i];
    }
    return AI_LEVELS[1];
  }

  function getNextAiLevel(level) {
    var key = normalizeAiLevel(level);
    for (var i = 0; i < AI_LEVELS.length; i++) {
      if (AI_LEVELS[i].key === key) {
        return AI_LEVELS[(i + 1) % AI_LEVELS.length].key;
      }
    }
    return 'amateur';
  }

  function normalizeAiQuad(arr, fallback) {
    var def = normalizeAiLevel(fallback || 'amateur');
    var out = [];
    for (var i = 0; i < 4; i++) {
      out.push(arr && arr[i] !== undefined && arr[i] !== null ? normalizeAiLevel(arr[i]) : def);
    }
    return out;
  }

  function resolveStarCamp(star) {
    if (!star) return 'A';
    var raw = star.camp || star.faction || (star.visual && (star.visual.camp || star.visual.faction));
    if (raw === 'A' || raw === 'a') return 'A';
    if (raw === 'B' || raw === 'b') return 'B';
    if (CAMP_B_IDS.indexOf(star.id) !== -1) return 'B';
    return 'A';
  }

  function resolveStarHeightCm(star) {
    if (!star) return 175;
    if (typeof star.heightCm === 'number' && Number.isFinite(star.heightCm) && star.heightCm > 0) {
      return Math.round(star.heightCm);
    }
    if (star.visual && typeof star.visual.heightCm === 'number' && Number.isFinite(star.visual.heightCm) && star.visual.heightCm > 0) {
      return Math.round(star.visual.heightCm);
    }
    if (Object.prototype.hasOwnProperty.call(CANONICAL_HEIGHT_CM, star.id)) {
      return CANONICAL_HEIGHT_CM[star.id];
    }
    var vh = typeof star.visualHeight === 'number' && Number.isFinite(star.visualHeight) ? star.visualHeight : 46;
    return Math.round(175 + (vh - 46) * 3.8);
  }

  function resolveStarSkillInfo(star) {
    var fallback = { name: '专属技', cooldownSec: 6.0 };
    if (!star) return fallback;
    var sk = star.starSkill || (star.skills && star.skills.skill2);
    if (!sk) return fallback;
    var name = (typeof sk.name === 'string' && sk.name.trim())
      ? sk.name.trim()
      : ((typeof sk.label === 'string' && sk.label.trim()) ? sk.label.trim() : '专属技');
    var cd = 6.0;
    if (typeof sk.maxCooldown === 'number' && Number.isFinite(sk.maxCooldown) && sk.maxCooldown > 0) {
      cd = sk.maxCooldown;
    } else if (typeof sk.cooldown === 'number' && Number.isFinite(sk.cooldown) && sk.cooldown > 0) {
      cd = sk.cooldown;
    } else if (typeof sk.cooldownSec === 'number' && Number.isFinite(sk.cooldownSec) && sk.cooldownSec > 0) {
      cd = sk.cooldownSec;
    }
    return { name: name, cooldownSec: cd };
  }

  function resolveStarRole(star) {
    if (!star) return 'FW';
    if (star.visual && typeof star.visual.position === 'string' && star.visual.position.trim()) {
      return star.visual.position.trim();
    }
    return star.role || 'FW';
  }

  function resolveEngineMode() {
    for (var i = 0; i < MODE_PRESETS.length; i++) {
      if (MODE_PRESETS[i].key === _state.presetKey) {
        return MODE_PRESETS[i].engineMode;
      }
    }
    return '1P_VS_AI';
  }

  function resolvePresetTitle(key) {
    for (var i = 0; i < MODE_PRESETS.length; i++) {
      if (MODE_PRESETS[i].key === key) return MODE_PRESETS[i].title;
    }
    return '1星带队（推荐）';
  }

  /**
   * 规范化 3 外场槽位数组：
   * - 显式支持 null（代表普通球员，拥有冲刺加速技能）
   * - 仅在 allowNull === false 时才用已注册球星兜底
   */
  function normalizeStarTriple(preferredIds, fallbackOffset, allowNull) {
    var all = getRegisteredStars();
    var keepNull = allowNull !== false;
    var out = [];
    for (var i = 0; i < 3; i++) {
      var pid = preferredIds ? preferredIds[i] : null;
      if (pid === null || pid === undefined || pid === '' || pid === 'generic') {
        if (keepNull) {
          out.push(null);
        } else if (all.length > 0) {
          out.push(all[(i + (fallbackOffset || 0)) % all.length].id);
        } else {
          out.push(null);
        }
      } else if (getStarById(pid)) {
        out.push(pid);
      } else if (!keepNull && all.length > 0) {
        out.push(all[(i + (fallbackOffset || 0)) % all.length].id);
      } else {
        out.push(null);
      }
    }
    return out;
  }

  /**
   * 从当前 world 同步已上场阵容、逐球员 AI 水平、模式与时长
   * （仅在开赛后再次打开面板时同步，首次开局保留默认「1星带队（推荐）」草案）
   */
  function syncFromWorld() {
    var world = getWorld();
    if (!world || !_state.hasStartedOnce) {
      _state.blueStars = normalizeStarTriple(_state.blueStars, 0, true);
      _state.redStars = normalizeStarTriple(_state.redStars, 3, true);
      _state.blueAiLevels = normalizeAiQuad(_state.blueAiLevels, 'amateur');
      _state.redAiLevels = normalizeAiQuad(_state.redAiLevels, 'amateur');
      return;
    }

    var is2P = world.mode === '2P_VS_2P' || world.mode === '2p' || world.mode === '2P' || world.twoPlayer === true;
    if (is2P) {
      _state.presetKey = 'local_2p';
    } else if (
      world.matchPreset === 'classic_1star' ||
      world.matchPreset === 'pure_generic' ||
      world.matchPreset === 'free_4v4' ||
      world.matchPreset === 'dream_vs'
    ) {
      _state.presetKey = world.matchPreset;
    } else if (_state.presetKey === 'local_2p') {
      _state.presetKey = 'classic_1star';
    }

    var matchDur = (world.match && (world.match.totalDurationSec || world.match.durationSec)) || world.durationSec;
    if (typeof matchDur === 'number' && Number.isFinite(matchDur) && matchDur > 0) {
      _state.durationSec = Math.round(matchDur);
    }

    var fallbackDiff = normalizeAiLevel(world.aiDifficulty || 'amateur');
    var blueSlotIds = ['blue_0', 'blue_1', 'blue_2', 'blue_3'];
    var redSlotIds = ['red_0', 'red_1', 'red_2', 'red_3'];
    var bStars = [];
    var rStars = [];
    var bAi = [];
    var rAi = [];

    for (var i = 0; i < 4; i++) {
      var bp = findPlayerById(world, blueSlotIds[i]);
      var rp = findPlayerById(world, redSlotIds[i]);
      bAi.push(bp && bp.aiLevel ? normalizeAiLevel(bp.aiLevel) : (_state.blueAiLevels[i] || fallbackDiff));
      rAi.push(rp && rp.aiLevel ? normalizeAiLevel(rp.aiLevel) : (_state.redAiLevels[i] || fallbackDiff));
      if (i > 0) {
        bStars.push(bp ? (bp.starId || null) : _state.blueStars[i - 1]);
        rStars.push(rp ? (rp.starId || null) : _state.redStars[i - 1]);
      }
    }

    _state.blueStars = normalizeStarTriple(bStars, 0, true);
    _state.redStars = normalizeStarTriple(rStars, 3, true);
    _state.blueAiLevels = normalizeAiQuad(bAi, fallbackDiff);
    _state.redAiLevels = normalizeAiQuad(rAi, fallbackDiff);
  }

  function applyStarToPlayerSafe(player, starId) {
    if (!player) return null;
    var targetId = (starId === null || starId === undefined || starId === '' || starId === 'generic') ? null : starId;
    var spec = null;
    if (FAS.Roster && typeof FAS.Roster.applyStarToPlayer === 'function') {
      spec = FAS.Roster.applyStarToPlayer(player, targetId);
    } else if (targetId) {
      spec = getStarById(targetId);
      if (spec) {
        player.starId = spec.id;
        player.name = spec.name || spec.id;
        if (typeof spec.number === 'number') player.number = spec.number;
        if (typeof spec.visualHeight === 'number') player.visualHeight = spec.visualHeight;
        if (typeof spec.widthScale === 'number') player.widthScale = spec.widthScale;
        if (spec.stats) player.stats = Object.assign({}, spec.stats);
        if (spec.visual) player.visual = Object.assign({}, spec.visual);
        if (spec.starSkill) player.starSkill = Object.assign({}, spec.starSkill);
        player._starSkillCooldown = 0;
        player._starSkillActiveTimer = 0;
        player._starSkillActive = false;
      }
    } else {
      player.starId = null;
      player.starSkill = null;
      player.skills = null;
      player._starSkillCooldown = 0;
      player._starSkillActiveTimer = 0;
      player._starSkillActive = false;
    }
    if (spec) {
      player.heightCm = resolveStarHeightCm(spec);
    }
    player.z = 0;
    player._stunTimer = 0;
    return spec;
  }

  function buildMatchPayload() {
    var engineMode = resolveEngineMode();
    var blueStars = normalizeStarTriple(_state.blueStars, 0, true);
    var redStars = normalizeStarTriple(_state.redStars, 3, true);
    var blueAiLevels = normalizeAiQuad(_state.blueAiLevels, 'amateur');
    var redAiLevels = normalizeAiQuad(_state.redAiLevels, 'amateur');
    return {
      mode: engineMode,
      preset: _state.presetKey,
      difficulty: redAiLevels[3] || 'amateur',
      durationSec: _state.durationSec,
      blueStars: blueStars,
      redStars: redStars,
      blueAiLevels: blueAiLevels,
      redAiLevels: redAiLevels
    };
  }

  function applyFallbackToWorld(world, payload) {
    if (!world || !payload) return;
    world.mode = payload.mode;
    world.aiDifficulty = payload.difficulty;
    world.matchPreset = payload.preset;
    world.durationSec = payload.durationSec;

    var blueSlotIds = ['blue_0', 'blue_1', 'blue_2', 'blue_3'];
    var redSlotIds = ['red_0', 'red_1', 'red_2', 'red_3'];
    for (var i = 0; i < 4; i++) {
      var bp = findPlayerById(world, blueSlotIds[i]);
      var rp = findPlayerById(world, redSlotIds[i]);
      if (bp) {
        if (i > 0) applyStarToPlayerSafe(bp, payload.blueStars[i - 1]);
        bp.aiLevel = payload.blueAiLevels[i];
      }
      if (rp) {
        if (i > 0) applyStarToPlayerSafe(rp, payload.redStars[i - 1]);
        rp.aiLevel = payload.redAiLevels[i];
      }
    }
  }

  /**
   * 点击「应用阵容继续」：调用 FAS.Engine.startCustomMatch 完整传入阵容与 4 档 AI 水平，
   * 若当前正在进行比赛则保留已有比分与剩余时间，无缝继续对战。
   */
  function applyLineupToCurrentMatch() {
    var prevWorld = getWorld();
    var keepScore = null;
    var keepTimeLeft = null;
    var keepOvertime = false;
    if (prevWorld && prevWorld.match) {
      var phase = prevWorld.match.phase || prevWorld.phase;
      if (phase === 'PLAYING' || phase === 'OVERTIME' || phase === 'SET_PIECE') {
        keepScore = prevWorld.score
          ? { blue: prevWorld.score.blue || 0, red: prevWorld.score.red || 0 }
          : null;
        if (typeof prevWorld.match.timeLeftSec === 'number' && Number.isFinite(prevWorld.match.timeLeftSec)) {
          keepTimeLeft = prevWorld.match.timeLeftSec;
        }
        keepOvertime = Boolean(prevWorld.match.isOvertime || phase === 'OVERTIME');
      }
    }

    var payload = buildMatchPayload();
    var usedCustom = false;
    if (FAS.Engine && typeof FAS.Engine.startCustomMatch === 'function') {
      FAS.Engine.startCustomMatch(payload);
      usedCustom = true;
    }

    var world = getWorld();
    if (world) {
      world.matchPreset = payload.preset;
      if (!usedCustom) {
        if (FAS.Engine && typeof FAS.Engine.setMode === 'function') {
          FAS.Engine.setMode(payload.mode);
        }
        applyFallbackToWorld(world, payload);
      }
      if (keepScore && world.score) {
        world.score.blue = keepScore.blue;
        world.score.red = keepScore.red;
      }
      if (keepTimeLeft !== null && world.match) {
        world.match.timeLeftSec = keepTimeLeft;
        if (keepOvertime) {
          world.match.isOvertime = true;
        }
      }
    }

    _state.hasStartedOnce = true;
    showToast('已同步阵容与逐球员 AI 水平');
    close();
    return true;
  }

  /**
   * 点击「立即开赛」：调用 FAS.Engine.startCustomMatch(options) 完整传入阵容与逐球员 AI 水平
   */
  function startMatch() {
    var payload = buildMatchPayload();
    var startedViaCustom = false;
    if (FAS.Engine && typeof FAS.Engine.startCustomMatch === 'function') {
      FAS.Engine.startCustomMatch(payload);
      startedViaCustom = true;
    } else {
      if (FAS.Engine && typeof FAS.Engine.setMode === 'function') {
        FAS.Engine.setMode(payload.mode);
      }
      if (FAS.Engine && typeof FAS.Engine.restartMatch === 'function') {
        FAS.Engine.restartMatch();
      }
    }

    var world = getWorld();
    if (world) {
      world.matchPreset = payload.preset;
      if (!startedViaCustom) {
        applyFallbackToWorld(world, payload);
        if (world.match) {
          world.match.totalDurationSec = payload.durationSec;
          world.match.durationSec = payload.durationSec;
          world.match.timeLeftSec = payload.durationSec;
          world.match.timeRemaining = payload.durationSec;
        }
        world.timeLeftSec = payload.durationSec;
        world.timeRemaining = payload.durationSec;
      }
    }

    _state.hasStartedOnce = true;
    close();
    showToast(resolvePresetTitle(_state.presetKey) + ' · 开赛！');
    return true;
  }

  function applyPreset(presetKey) {
    _state.presetKey = presetKey;
    if (presetKey === 'classic_1star') {
      _state.blueStars = normalizeStarTriple(CLASSIC_BLUE, 0, true);
      _state.redStars = normalizeStarTriple(CLASSIC_RED, 3, true);
    } else if (presetKey === 'pure_generic') {
      _state.blueStars = [null, null, null];
      _state.redStars = [null, null, null];
    } else if (presetKey === 'free_4v4') {
      _state.blueStars = normalizeStarTriple(FREE_DEFAULT_BLUE, 0, false);
      _state.redStars = normalizeStarTriple(FREE_DEFAULT_RED, 3, false);
    } else if (presetKey === 'dream_vs') {
      _state.dreamFlipped = false;
      _state.blueStars = normalizeStarTriple(DREAM_FOOTBALL, 0, false);
      _state.redStars = normalizeStarTriple(DREAM_MEME, 3, false);
    } else if (presetKey === 'local_2p') {
      _state.blueStars = normalizeStarTriple(_state.blueStars, 0, true);
      _state.redStars = normalizeStarTriple(_state.redStars, 3, true);
    }
    refresh();
  }

  function flipDreamSides() {
    var prevBlue = _state.blueStars.slice();
    _state.blueStars = _state.redStars.slice();
    _state.redStars = prevBlue;

    var prevBlueAi = _state.blueAiLevels.slice();
    _state.blueAiLevels = _state.redAiLevels.slice();
    _state.redAiLevels = prevBlueAi;

    _state.dreamFlipped = !_state.dreamFlipped;
    showToast('已互换蓝红双方阵容与 AI 水平');
    refresh();
  }

  function setTeamAiLevel(teamKey, levelKey) {
    var lv = normalizeAiLevel(levelKey);
    var arr = teamKey === 'red' ? _state.redAiLevels : _state.blueAiLevels;
    for (var i = 0; i < 4; i++) {
      arr[i] = lv;
    }
    var info = getAiLevelInfo(lv);
    showToast((teamKey === 'red' ? '红队' : '蓝队') + '全队已设为：' + info.label);
    refresh();
  }

  function cyclePlayerAiLevel(teamKey, slotIndex4) {
    var arr = teamKey === 'red' ? _state.redAiLevels : _state.blueAiLevels;
    var next = getNextAiLevel(arr[slotIndex4]);
    arr[slotIndex4] = next;
    var info = getAiLevelInfo(next);
    var roleText = ALL_ROLE_LABELS[slotIndex4] || '球员';
    showToast((teamKey === 'red' ? '红队 ' : '蓝队 ') + roleText + ' AI → ' + info.label);
    refresh();
  }

  function assignStarToActiveSlot(starId) {
    var targetId = (starId === null || starId === undefined || starId === '' || starId === 'generic') ? null : starId;
    if (targetId && !getStarById(targetId)) return;

    var slot = _state.activeSlot || { team: 'blue', index: 2 };
    var arr = slot.team === 'red' ? _state.redStars : _state.blueStars;
    arr[slot.index] = targetId;

    var teamLabel = slot.team === 'red' ? '红队' : '蓝队';
    var roleInfo = OUTFIELD_ROLES[slot.index] || OUTFIELD_ROLES[2];
    if (targetId) {
      var star = getStarById(targetId);
      showToast('已选 ' + teamLabel + ' ' + roleInfo.short + '：' + (star ? star.name : targetId));
    } else {
      showToast('已设 ' + teamLabel + ' ' + roleInfo.short + '：普通球员（冲刺加速）');
    }

    // 自动步进到下一个外场槽位，方便连点组队
    if (slot.index < 2) {
      _state.activeSlot = { team: slot.team, index: slot.index + 1 };
    } else if (slot.team === 'blue') {
      _state.activeSlot = { team: 'red', index: 0 };
    }
    refresh();
  }

  function showToast(message) {
    if (!_state.toastEl) return;
    _state.toastEl.textContent = message;
    _state.toastEl.classList.add('fas-ss-toast-show');
    if (_state.toastTimer) {
      clearTimeout(_state.toastTimer);
    }
    _state.toastTimer = setTimeout(function () {
      if (_state.toastEl) {
        _state.toastEl.classList.remove('fas-ss-toast-show');
      }
    }, 2200);
  }

  // =========================================================================
  // 注入大厅样式（深空竞技风 · 零重度模糊 · 高可读对比度 · 手机/PC双端顺手）
  // =========================================================================
  function injectStyles(doc) {
    var old = doc.getElementById('fas-star-select-style');
    if (old && old.parentNode) {
      old.parentNode.removeChild(old);
    }

    var css = [
      '#fas-ss-backdrop {',
      '  position: fixed;',
      '  inset: 0;',
      '  z-index: 960;',
      '  display: none;',
      '  align-items: center;',
      '  justify-content: center;',
      '  padding: 12px;',
      '  background: rgba(5, 10, 20, 0.80);',
      '  box-sizing: border-box;',
      '}',
      '#fas-ss-backdrop.fas-ss-open {',
      '  display: flex;',
      '}',
      '#fas-ss-panel {',
      '  width: min(1100px, 96vw);',
      '  max-height: min(93vh, 860px);',
      '  display: flex;',
      '  flex-direction: column;',
      '  border-radius: 16px;',
      '  border: 1px solid rgba(148, 163, 184, 0.30);',
      '  background: linear-gradient(180deg, rgba(13, 21, 38, 0.98) 0%, rgba(9, 14, 26, 0.98) 100%);',
      '  color: #f1f5f9;',
      '  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;',
      '  overflow: hidden;',
      '  box-sizing: border-box;',
      '}',
      '.fas-ss-header {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 10px;',
      '  padding: 11px 16px;',
      '  border-bottom: 1px solid rgba(148, 163, 184, 0.18);',
      '  background: rgba(15, 23, 42, 0.92);',
      '}',
      '.fas-ss-brand {',
      '  display: flex;',
      '  align-items: baseline;',
      '  gap: 10px;',
      '  flex-wrap: wrap;',
      '}',
      '.fas-ss-title {',
      '  margin: 0;',
      '  font-size: 17px;',
      '  font-weight: 900;',
      '  color: #fde047;',
      '  letter-spacing: 0.5px;',
      '}',
      '.fas-ss-subtitle {',
      '  font-size: 12px;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-header-actions {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 8px;',
      '  flex-shrink: 0;',
      '}',
      '.fas-ss-btn-ghost {',
      '  border: 1px solid rgba(148, 163, 184, 0.32);',
      '  background: rgba(30, 41, 59, 0.80);',
      '  color: #e2e8f0;',
      '  border-radius: 8px;',
      '  padding: 6px 11px;',
      '  font-size: 12px;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '}',
      '.fas-ss-btn-ghost:hover {',
      '  border-color: rgba(250, 204, 21, 0.7);',
      '  background: rgba(51, 65, 85, 0.92);',
      '}',
      '.fas-ss-presets {',
      '  display: grid;',
      '  grid-template-columns: repeat(5, minmax(0, 1fr));',
      '  gap: 7px;',
      '  padding: 9px 16px;',
      '  border-bottom: 1px solid rgba(148, 163, 184, 0.14);',
      '  background: rgba(15, 23, 42, 0.62);',
      '}',
      '.fas-ss-preset-tab {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 3px;',
      '  padding: 8px 10px;',
      '  border-radius: 10px;',
      '  border: 1px solid rgba(148, 163, 184, 0.24);',
      '  background: rgba(30, 41, 59, 0.56);',
      '  color: #cbd5e1;',
      '  text-align: left;',
      '  cursor: pointer;',
      '  transition: border-color 0.14s ease, background 0.14s ease;',
      '}',
      '.fas-ss-preset-tab:hover {',
      '  border-color: rgba(250, 204, 21, 0.55);',
      '  background: rgba(38, 52, 74, 0.82);',
      '}',
      '.fas-ss-preset-tab.is-active {',
      '  border-color: #facc15;',
      '  background: linear-gradient(135deg, rgba(37, 99, 235, 0.34), rgba(245, 158, 11, 0.22));',
      '  color: #ffffff;',
      '}',
      '.fas-ss-preset-title {',
      '  font-size: 13px;',
      '  font-weight: 800;',
      '  color: #f8fafc;',
      '  line-height: 1.25;',
      '}',
      '.fas-ss-preset-tab.is-active .fas-ss-preset-title {',
      '  color: #fde047;',
      '}',
      '.fas-ss-preset-sub {',
      '  font-size: 10.5px;',
      '  color: #94a3b8;',
      '  line-height: 1.3;',
      '}',
      '.fas-ss-keybind-bar {',
      '  display: none;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 16px;',
      '  flex-wrap: wrap;',
      '  padding: 7px 16px;',
      '  background: rgba(88, 28, 135, 0.28);',
      '  border-bottom: 1px solid rgba(192, 132, 252, 0.32);',
      '  font-size: 12px;',
      '  color: #f3e8ff;',
      '}',
      '.fas-ss-keybind-bar.is-show {',
      '  display: flex;',
      '}',
      '.fas-ss-kbd {',
      '  display: inline-block;',
      '  padding: 1px 6px;',
      '  margin: 0 2px;',
      '  border-radius: 4px;',
      '  border: 1px solid rgba(226, 232, 240, 0.35);',
      '  background: rgba(15, 23, 42, 0.85);',
      '  color: #fde047;',
      '  font: 700 11px/1.3 "Consolas", monospace;',
      '}',
      '.fas-ss-settings {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 10px;',
      '  flex-wrap: wrap;',
      '  padding: 8px 16px;',
      '  border-bottom: 1px solid rgba(148, 163, 184, 0.14);',
      '  background: rgba(11, 18, 32, 0.72);',
      '}',
      '.fas-ss-setting-group {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 6px;',
      '  flex-wrap: wrap;',
      '}',
      '.fas-ss-setting-label {',
      '  font-size: 12px;',
      '  font-weight: 700;',
      '  color: #94a3b8;',
      '  margin-right: 2px;',
      '}',
      '.fas-ss-pill {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 5px;',
      '  padding: 4px 10px;',
      '  border-radius: 8px;',
      '  border: 1px solid rgba(148, 163, 184, 0.24);',
      '  background: rgba(30, 41, 59, 0.62);',
      '  color: #cbd5e1;',
      '  font-size: 12px;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '}',
      '.fas-ss-pill:hover {',
      '  border-color: rgba(148, 163, 184, 0.6);',
      '  color: #ffffff;',
      '}',
      '.fas-ss-pill.is-active {',
      '  background: rgba(30, 58, 138, 0.45);',
      '  border-color: #38bdf8;',
      '  color: #ffffff;',
      '}',
      '.fas-ss-legend {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 6px;',
      '  flex-wrap: wrap;',
      '  font-size: 11px;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-legend-chip {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 4px;',
      '  padding: 2px 7px;',
      '  border-radius: 999px;',
      '  font-size: 11px;',
      '  font-weight: 800;',
      '}',
      '.fas-ss-lineups {',
      '  display: grid;',
      '  grid-template-columns: 1fr auto 1fr;',
      '  align-items: stretch;',
      '  gap: 9px;',
      '  padding: 9px 16px;',
      '  border-bottom: 1px solid rgba(148, 163, 184, 0.16);',
      '  background: rgba(15, 23, 42, 0.50);',
      '}',
      '.fas-ss-team-box {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 7px;',
      '  padding: 8px 10px;',
      '  border-radius: 10px;',
      '  border: 1px solid rgba(148, 163, 184, 0.18);',
      '  background: rgba(15, 23, 42, 0.72);',
      '}',
      '.fas-ss-team-box.is-blue { border-color: rgba(59, 130, 246, 0.45); }',
      '.fas-ss-team-box.is-red { border-color: rgba(239, 68, 68, 0.45); }',
      '.fas-ss-team-head {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 6px;',
      '  flex-wrap: wrap;',
      '  font-size: 12px;',
      '  font-weight: 800;',
      '}',
      '.fas-ss-team-head.is-blue { color: #93c5fd; }',
      '.fas-ss-team-head.is-red { color: #fca5a5; }',
      '.fas-ss-team-ai-bar {',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 4px;',
      '  flex-wrap: wrap;',
      '}',
      '.fas-ss-team-ai-label {',
      '  font-size: 10.5px;',
      '  font-weight: 600;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-team-ai-btn {',
      '  padding: 2px 7px;',
      '  border-radius: 6px;',
      '  border: 1px solid rgba(148, 163, 184, 0.28);',
      '  background: rgba(30, 41, 59, 0.72);',
      '  color: #cbd5e1;',
      '  font-size: 10.5px;',
      '  font-weight: 800;',
      '  cursor: pointer;',
      '  line-height: 1.35;',
      '}',
      '.fas-ss-team-ai-btn:hover {',
      '  filter: brightness(1.14);',
      '}',
      '.fas-ss-slots {',
      '  display: grid;',
      '  grid-template-columns: repeat(4, minmax(0, 1fr));',
      '  gap: 6px;',
      '}',
      '.fas-ss-slot {',
      '  display: flex;',
      '  flex-direction: column;',
      '  justify-content: space-between;',
      '  gap: 4px;',
      '  padding: 6px 7px;',
      '  border-radius: 8px;',
      '  border: 1px solid rgba(148, 163, 184, 0.24);',
      '  background: rgba(30, 41, 59, 0.68);',
      '  color: #f8fafc;',
      '  text-align: left;',
      '  cursor: pointer;',
      '  user-select: none;',
      '}',
      '.fas-ss-slot:hover {',
      '  border-color: rgba(250, 204, 21, 0.72);',
      '}',
      '.fas-ss-slot.is-selected-blue {',
      '  border-color: #60a5fa;',
      '  background: rgba(37, 99, 235, 0.36);',
      '}',
      '.fas-ss-slot.is-selected-red {',
      '  border-color: #f87171;',
      '  background: rgba(220, 38, 38, 0.34);',
      '}',
      '.fas-ss-slot.is-gk {',
      '  cursor: default;',
      '  background: rgba(15, 23, 42, 0.74);',
      '  border-style: dashed;',
      '}',
      '.fas-ss-slot.is-gk:hover {',
      '  border-color: rgba(148, 163, 184, 0.42);',
      '}',
      '.fas-ss-slot-info {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 2px;',
      '  min-width: 0;',
      '}',
      '.fas-ss-slot-role {',
      '  font-size: 10px;',
      '  font-weight: 800;',
      '  color: #94a3b8;',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '.fas-ss-slot-name {',
      '  font-size: 12px;',
      '  font-weight: 800;',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '.fas-ss-slot-name.is-generic {',
      '  color: #7dd3fc;',
      '}',
      '.fas-ss-slot-cm {',
      '  font-size: 10px;',
      '  color: #fde68a;',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '.fas-ss-ai-btn {',
      '  width: 100%;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 3px;',
      '  padding: 3px 5px;',
      '  margin-top: 2px;',
      '  border-radius: 6px;',
      '  border: 1px solid rgba(56, 189, 248, 0.6);',
      '  background: rgba(56, 189, 248, 0.16);',
      '  color: #38bdf8;',
      '  font-size: 11px;',
      '  font-weight: 800;',
      '  cursor: pointer;',
      '  line-height: 1.25;',
      '}',
      '.fas-ss-ai-btn:hover {',
      '  filter: brightness(1.15);',
      '}',
      '.fas-ss-vs-col {',
      '  display: flex;',
      '  flex-direction: column;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 6px;',
      '  min-width: 62px;',
      '}',
      '.fas-ss-vs-badge {',
      '  font-size: 15px;',
      '  font-weight: 900;',
      '  color: #fde047;',
      '  letter-spacing: 1px;',
      '}',
      '.fas-ss-flip-btn {',
      '  padding: 4px 8px;',
      '  border-radius: 6px;',
      '  border: 1px solid rgba(250, 204, 21, 0.55);',
      '  background: rgba(120, 53, 15, 0.45);',
      '  color: #fef08a;',
      '  font-size: 11px;',
      '  font-weight: 700;',
      '  cursor: pointer;',
      '}',
      '.fas-ss-flip-btn:hover {',
      '  background: rgba(180, 83, 9, 0.65);',
      '}',
      '.fas-ss-body {',
      '  flex: 1;',
      '  overflow-y: auto;',
      '  touch-action: pan-y;',
      '  -webkit-overflow-scrolling: touch;',
      '  padding: 11px 16px 14px;',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 13px;',
      '}',
      '.fas-ss-generic-card {',
      '  width: 100%;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 12px;',
      '  flex-wrap: wrap;',
      '  padding: 10px 14px;',
      '  border-radius: 11px;',
      '  border: 1.5px solid rgba(56, 189, 248, 0.62);',
      '  background: linear-gradient(135deg, rgba(14, 116, 144, 0.30) 0%, rgba(30, 41, 59, 0.78) 100%);',
      '  color: #f8fafc;',
      '  text-align: left;',
      '  cursor: pointer;',
      '  transition: border-color 0.14s ease, background 0.14s ease, transform 0.1s ease;',
      '}',
      '.fas-ss-generic-card:hover {',
      '  transform: translateY(-1px);',
      '  border-color: #fde047;',
      '  background: linear-gradient(135deg, rgba(14, 116, 144, 0.44) 0%, rgba(38, 52, 74, 0.92) 100%);',
      '}',
      '.fas-ss-generic-card.is-current {',
      '  border-color: #fde047;',
      '  box-shadow: inset 0 0 0 1px rgba(250, 204, 21, 0.35);',
      '}',
      '.fas-ss-generic-main {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 3px;',
      '}',
      '.fas-ss-generic-title {',
      '  font-size: 14px;',
      '  font-weight: 900;',
      '  color: #e0f2fe;',
      '}',
      '.fas-ss-generic-sub {',
      '  font-size: 11.5px;',
      '  color: #bae6fd;',
      '}',
      '.fas-ss-generic-right {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 8px;',
      '  flex-wrap: wrap;',
      '}',
      '.fas-ss-generic-cta {',
      '  padding: 4px 10px;',
      '  border-radius: 7px;',
      '  border: 1px solid rgba(125, 211, 252, 0.55);',
      '  background: rgba(15, 23, 42, 0.72);',
      '  color: #7dd3fc;',
      '  font-size: 11.5px;',
      '  font-weight: 800;',
      '}',
      '.fas-ss-section-head {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  margin-bottom: 8px;',
      '}',
      '.fas-ss-section-title {',
      '  font-size: 13px;',
      '  font-weight: 800;',
      '  display: inline-flex;',
      '  align-items: center;',
      '  gap: 7px;',
      '}',
      '.fas-ss-camp-tag {',
      '  padding: 2px 7px;',
      '  border-radius: 5px;',
      '  font-size: 11px;',
      '  font-weight: 800;',
      '}',
      '.fas-ss-camp-a { background: rgba(59, 130, 246, 0.28); color: #93c5fd; border: 1px solid rgba(96, 165, 250, 0.45); }',
      '.fas-ss-camp-b { background: rgba(245, 158, 11, 0.26); color: #fde047; border: 1px solid rgba(251, 191, 36, 0.48); }',
      '.fas-ss-count {',
      '  font-size: 11.5px;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-grid {',
      '  display: grid;',
      '  grid-template-columns: repeat(auto-fill, minmax(174px, 1fr));',
      '  gap: 8px;',
      '}',
      '.fas-ss-card {',
      '  position: relative;',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 5px;',
      '  padding: 9px 10px;',
      '  border-radius: 10px;',
      '  border: 1px solid rgba(148, 163, 184, 0.22);',
      '  background: rgba(30, 41, 59, 0.62);',
      '  color: #f8fafc;',
      '  text-align: left;',
      '  cursor: pointer;',
      '  transition: transform 0.1s ease, border-color 0.14s ease, background 0.14s ease;',
      '}',
      '.fas-ss-card:hover {',
      '  transform: translateY(-1px);',
      '  border-color: rgba(250, 204, 21, 0.80);',
      '  background: rgba(38, 52, 74, 0.90);',
      '}',
      '.fas-ss-card.is-picked-blue {',
      '  border-color: rgba(96, 165, 250, 0.85);',
      '  background: rgba(30, 58, 138, 0.32);',
      '}',
      '.fas-ss-card.is-picked-red {',
      '  border-color: rgba(248, 113, 113, 0.85);',
      '  background: rgba(127, 29, 29, 0.30);',
      '}',
      '.fas-ss-card.is-picked-both {',
      '  border-color: #facc15;',
      '  background: rgba(113, 63, 18, 0.34);',
      '}',
      '.fas-ss-card-top {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 6px;',
      '}',
      '.fas-ss-name-wrap {',
      '  display: inline-flex;',
      '  align-items: baseline;',
      '  gap: 5px;',
      '  min-width: 0;',
      '}',
      '.fas-ss-name {',
      '  font-size: 13.5px;',
      '  font-weight: 800;',
      '  color: #f8fafc;',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '.fas-ss-cm {',
      '  font-size: 11px;',
      '  font-weight: 700;',
      '  color: #7dd3fc;',
      '  flex-shrink: 0;',
      '}',
      '.fas-ss-role {',
      '  padding: 1px 5px;',
      '  border-radius: 4px;',
      '  background: rgba(15, 23, 42, 0.78);',
      '  border: 1px solid rgba(148, 163, 184, 0.28);',
      '  font-size: 10px;',
      '  font-weight: 700;',
      '  color: #cbd5e1;',
      '  flex-shrink: 0;',
      '}',
      '.fas-ss-skill-row {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 6px;',
      '  font-size: 11px;',
      '  color: #fde68a;',
      '}',
      '.fas-ss-skill-name {',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '.fas-ss-skill-cd {',
      '  font: 700 10.5px/1 "Consolas", monospace;',
      '  color: #cbd5e1;',
      '  flex-shrink: 0;',
      '}',
      '.fas-ss-stats {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 3px;',
      '  margin-top: 2px;',
      '}',
      '.fas-ss-stat-row {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 5px;',
      '  font-size: 10px;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-stat-k { width: 14px; flex-shrink: 0; }',
      '.fas-ss-stat-bar {',
      '  flex: 1;',
      '  height: 4px;',
      '  border-radius: 999px;',
      '  background: rgba(15, 23, 42, 0.80);',
      '  overflow: hidden;',
      '}',
      '.fas-ss-stat-fill {',
      '  height: 100%;',
      '  border-radius: 999px;',
      '}',
      '.fas-ss-stat-v {',
      '  width: 18px;',
      '  text-align: right;',
      '  font: 700 10px/1 "Consolas", monospace;',
      '  color: #e2e8f0;',
      '}',
      '.fas-ss-pick-tags {',
      '  display: flex;',
      '  gap: 4px;',
      '  flex-wrap: wrap;',
      '  margin-top: 2px;',
      '}',
      '.fas-ss-pick-tag {',
      '  padding: 1px 5px;',
      '  border-radius: 4px;',
      '  font-size: 9.5px;',
      '  font-weight: 800;',
      '}',
      '.fas-ss-pick-tag.is-blue { background: rgba(37, 99, 235, 0.45); color: #bfdbfe; }',
      '.fas-ss-pick-tag.is-red { background: rgba(220, 38, 38, 0.45); color: #fecaca; }',
      '.fas-ss-footer {',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: space-between;',
      '  gap: 10px;',
      '  flex-wrap: wrap;',
      '  padding: 10px 16px;',
      '  border-top: 1px solid rgba(148, 163, 184, 0.18);',
      '  background: rgba(15, 23, 42, 0.94);',
      '}',
      '.fas-ss-footer-tip {',
      '  font-size: 11.5px;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-footer-btns {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 8px;',
      '}',
      '.fas-ss-btn-secondary {',
      '  padding: 8px 14px;',
      '  border-radius: 9px;',
      '  border: 1px solid rgba(56, 189, 248, 0.50);',
      '  background: rgba(14, 116, 144, 0.30);',
      '  color: #e0f2fe;',
      '  font-size: 13px;',
      '  font-weight: 800;',
      '  cursor: pointer;',
      '}',
      '.fas-ss-btn-secondary:hover {',
      '  background: rgba(14, 116, 144, 0.52);',
      '}',
      '.fas-ss-btn-primary {',
      '  padding: 9px 22px;',
      '  border-radius: 10px;',
      '  border: 1px solid #fde047;',
      '  background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);',
      '  color: #ffffff;',
      '  font-size: 14px;',
      '  font-weight: 900;',
      '  letter-spacing: 0.5px;',
      '  cursor: pointer;',
      '}',
      '.fas-ss-btn-primary:hover {',
      '  background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);',
      '}',
      '.fas-ss-empty {',
      '  padding: 10px;',
      '  border-radius: 8px;',
      '  background: rgba(15, 23, 42, 0.55);',
      '  color: #94a3b8;',
      '  font-size: 12px;',
      '}',
      '#fas-ss-toast {',
      '  position: fixed;',
      '  left: 50%;',
      '  bottom: 24px;',
      '  transform: translateX(-50%) translateY(10px);',
      '  z-index: 990;',
      '  padding: 7px 15px;',
      '  border-radius: 999px;',
      '  border: 1px solid rgba(250, 204, 21, 0.60);',
      '  background: rgba(10, 16, 28, 0.94);',
      '  color: #fef08a;',
      '  font: 700 12.5px/1.2 "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;',
      '  opacity: 0;',
      '  pointer-events: none;',
      '  transition: opacity 0.18s ease, transform 0.18s ease;',
      '}',
      '#fas-ss-toast.fas-ss-toast-show {',
      '  opacity: 1;',
      '  transform: translateX(-50%) translateY(0);',
      '}',
      '@media (max-width: 960px) {',
      '  .fas-ss-presets { grid-template-columns: repeat(3, minmax(0, 1fr)); }',
      '  .fas-ss-lineups { grid-template-columns: 1fr; }',
      '  .fas-ss-vs-col { flex-direction: row; }',
      '}',
      '@media (max-width: 560px) {',
      '  .fas-ss-presets { grid-template-columns: repeat(2, minmax(0, 1fr)); }',
      '  .fas-ss-slots { grid-template-columns: repeat(2, minmax(0, 1fr)); }',
      '}',
      '@media (max-width: 720px), (max-height: 560px) {',
      '  #fas-ss-backdrop { padding: 6px; touch-action: pan-y; }',
      '  #fas-ss-panel { max-height: 96vh; overflow-y: auto; touch-action: pan-y; -webkit-overflow-scrolling: touch; }',
      '  .fas-ss-body { flex: 0 0 auto; overflow-y: visible; touch-action: pan-y; -webkit-overflow-scrolling: touch; }',
      '  .fas-ss-footer { position: sticky; bottom: 0; flex-shrink: 0; z-index: 5; }',
      '}'
    ].join('\n');

    var styleEl = doc.createElement('style');
    styleEl.id = 'fas-star-select-style';
    styleEl.textContent = css;
    doc.head.appendChild(styleEl);
    _state.styleEl = styleEl;
  }

  function stopEvent(e) {
    if (!e) return;
    e.stopPropagation();
  }

  function buildDom(doc) {
    if (_state.backdropEl) return;

    var mountRoot = doc.getElementById('app') || doc.body;
    if (!mountRoot) return;

    var backdrop = doc.createElement('div');
    backdrop.id = 'fas-ss-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '足球全明星阵容与逐球员 AI 水平配置大厅');

    backdrop.addEventListener('pointerdown', function (e) {
      e.stopPropagation();
      if (e.target === backdrop && _state.hasStartedOnce) {
        close();
      }
    });
    backdrop.addEventListener('mousedown', stopEvent);
    backdrop.addEventListener('click', stopEvent);
    backdrop.addEventListener('wheel', stopEvent, { passive: true });
    backdrop.addEventListener('touchstart', stopEvent, { passive: true });

    var panel = doc.createElement('div');
    panel.id = 'fas-ss-panel';

    panel.innerHTML =
      '<div class="fas-ss-header">' +
        '<div class="fas-ss-brand">' +
          '<h2 class="fas-ss-title">《足球全明星》阵容与 AI 水平大厅</h2>' +
          '<span class="fas-ss-subtitle">支持普通球员与球星混搭 · 逐球员 4 档 AI 独立微调</span>' +
        '</div>' +
        '<div class="fas-ss-header-actions">' +
          '<button type="button" class="fas-ss-btn-ghost" id="fas-ss-close-btn">返回球场 [Tab]</button>' +
        '</div>' +
      '</div>' +
      '<div class="fas-ss-presets" id="fas-ss-presets"></div>' +
      '<div class="fas-ss-keybind-bar" id="fas-ss-keybind-bar">' +
        '<span><strong style="color:#93c5fd;">P1 蓝队：</strong><span class="fas-ss-kbd">W A S D</span> 移动 · <span class="fas-ss-kbd">J</span> 传/射/抢 · <span class="fas-ss-kbd">K</span> 技能/加速</span>' +
        '<span><strong style="color:#fca5a5;">P2 红队：</strong><span class="fas-ss-kbd">↑ ↓ ← →</span> 移动 · <span class="fas-ss-kbd">Enter</span> 传/射/抢 · <span class="fas-ss-kbd">Shift</span> 技能/加速</span>' +
      '</div>' +
      '<div class="fas-ss-settings" id="fas-ss-settings"></div>' +
      '<div class="fas-ss-lineups" id="fas-ss-lineups"></div>' +
      '<div class="fas-ss-body">' +
        '<div id="fas-ss-generic-wrap"></div>' +
        '<div>' +
          '<div class="fas-ss-section-head">' +
            '<div class="fas-ss-section-title"><span class="fas-ss-camp-tag fas-ss-camp-a">A 阵营</span>足坛群星（9 人）</div>' +
            '<span class="fas-ss-count" id="fas-ss-count-a">0 / 9</span>' +
          '</div>' +
          '<div class="fas-ss-grid" id="fas-ss-grid-a"></div>' +
        '</div>' +
        '<div>' +
          '<div class="fas-ss-section-head">' +
            '<div class="fas-ss-section-title"><span class="fas-ss-camp-tag fas-ss-camp-b">B 阵营</span>热梗天团（5 人）</div>' +
            '<span class="fas-ss-count" id="fas-ss-count-b">0 / 5</span>' +
          '</div>' +
          '<div class="fas-ss-grid" id="fas-ss-grid-b"></div>' +
        '</div>' +
      '</div>' +
      '<div class="fas-ss-footer">' +
        '<div class="fas-ss-footer-tip">点选上方外场槽位后，点击下方「普通球员」或球星卡即可替换；点击槽位内色标可逐人调 AI 水平</div>' +
        '<div class="fas-ss-footer-btns">' +
          '<button type="button" class="fas-ss-btn-secondary" id="fas-ss-apply-live-btn">应用阵容继续</button>' +
          '<button type="button" class="fas-ss-btn-primary" id="fas-ss-start-btn">立即开赛</button>' +
        '</div>' +
      '</div>';

    backdrop.appendChild(panel);
    mountRoot.appendChild(backdrop);

    var toast = doc.createElement('div');
    toast.id = 'fas-ss-toast';
    mountRoot.appendChild(toast);

    _state.backdropEl = backdrop;
    _state.panelEl = panel;
    _state.presetBarEl = panel.querySelector('#fas-ss-presets');
    _state.keybindBarEl = panel.querySelector('#fas-ss-keybind-bar');
    _state.settingsBarEl = panel.querySelector('#fas-ss-settings');
    _state.lineupBarEl = panel.querySelector('#fas-ss-lineups');
    _state.genericWrapEl = panel.querySelector('#fas-ss-generic-wrap');
    _state.gridAEl = panel.querySelector('#fas-ss-grid-a');
    _state.gridBEl = panel.querySelector('#fas-ss-grid-b');
    _state.countAEl = panel.querySelector('#fas-ss-count-a');
    _state.countBEl = panel.querySelector('#fas-ss-count-b');
    _state.startBtnEl = panel.querySelector('#fas-ss-start-btn');
    _state.applyLiveBtnEl = panel.querySelector('#fas-ss-apply-live-btn');
    _state.closeBtnEl = panel.querySelector('#fas-ss-close-btn');
    _state.toastEl = toast;

    if (_state.closeBtnEl) {
      _state.closeBtnEl.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        close();
      });
    }
    if (_state.startBtnEl) {
      _state.startBtnEl.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        startMatch();
      });
    }
    if (_state.applyLiveBtnEl) {
      _state.applyLiveBtnEl.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        applyLineupToCurrentMatch();
      });
    }
  }

  function renderPresets(doc) {
    if (!_state.presetBarEl) return;
    _state.presetBarEl.innerHTML = '';

    for (var i = 0; i < MODE_PRESETS.length; i++) {
      (function (preset) {
        var tab = doc.createElement('button');
        tab.type = 'button';
        tab.className = 'fas-ss-preset-tab' + (_state.presetKey === preset.key ? ' is-active' : '');
        tab.innerHTML =
          '<span class="fas-ss-preset-title">' + preset.title + '</span>' +
          '<span class="fas-ss-preset-sub">' + preset.sub + '</span>';
        tab.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          applyPreset(preset.key);
        });
        _state.presetBarEl.appendChild(tab);
      })(MODE_PRESETS[i]);
    }

    if (_state.keybindBarEl) {
      if (_state.presetKey === 'local_2p') {
        _state.keybindBarEl.classList.add('is-show');
      } else {
        _state.keybindBarEl.classList.remove('is-show');
      }
    }
  }

  function renderSettings(doc) {
    if (!_state.settingsBarEl) return;
    _state.settingsBarEl.innerHTML = '';

    // 单局时长三档
    var durGroup = doc.createElement('div');
    durGroup.className = 'fas-ss-setting-group';
    var durLabel = doc.createElement('span');
    durLabel.className = 'fas-ss-setting-label';
    durLabel.textContent = '单局时长：';
    durGroup.appendChild(durLabel);

    for (var j = 0; j < DURATION_OPTIONS.length; j++) {
      (function (opt) {
        var btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = 'fas-ss-pill' + (_state.durationSec === opt.sec ? ' is-active' : '');
        btn.textContent = opt.label;
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          _state.durationSec = opt.sec;
          refresh();
        });
        durGroup.appendChild(btn);
      })(DURATION_OPTIONS[j]);
    }

    // 4 档逐球员 AI 水平色标说明
    var legendGroup = doc.createElement('div');
    legendGroup.className = 'fas-ss-legend';
    var legendTitle = doc.createElement('span');
    legendTitle.textContent = '逐球员 AI 水平：';
    legendGroup.appendChild(legendTitle);

    for (var k = 0; k < AI_LEVELS.length; k++) {
      var lv = AI_LEVELS[k];
      var chip = doc.createElement('span');
      chip.className = 'fas-ss-legend-chip';
      chip.style.color = lv.color;
      chip.style.background = lv.bg;
      chip.style.border = '1px solid ' + lv.border;
      chip.textContent = lv.label;
      legendGroup.appendChild(chip);
    }

    _state.settingsBarEl.appendChild(durGroup);
    _state.settingsBarEl.appendChild(legendGroup);
  }

  function createAiLevelButton(doc, teamKey, slotIndex4, levelKey) {
    var info = getAiLevelInfo(levelKey);
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'fas-ss-ai-btn';
    btn.style.color = info.color;
    btn.style.background = info.bg;
    btn.style.borderColor = info.border;
    btn.title = '点击切换该球员 AI 水平（新手 → 业余 → 职业 → 大师）';
    btn.textContent = 'AI ' + info.label + ' ↻';
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      cyclePlayerAiLevel(teamKey, slotIndex4);
    });
    return btn;
  }

  function buildTeamBox(doc, teamKey, title, starIds, aiLevels) {
    var box = doc.createElement('div');
    box.className = 'fas-ss-team-box ' + (teamKey === 'blue' ? 'is-blue' : 'is-red');

    // 队名 + 右侧全队一键 4 档 AI 快捷按钮
    var head = doc.createElement('div');
    head.className = 'fas-ss-team-head ' + (teamKey === 'blue' ? 'is-blue' : 'is-red');

    var titleSpan = doc.createElement('span');
    titleSpan.textContent = title;
    head.appendChild(titleSpan);

    var quickBar = doc.createElement('div');
    quickBar.className = 'fas-ss-team-ai-bar';

    var quickLabel = doc.createElement('span');
    quickLabel.className = 'fas-ss-team-ai-label';
    quickLabel.textContent = '全队一键：';
    quickBar.appendChild(quickLabel);

    var unifiedLevel = (aiLevels[0] === aiLevels[1] && aiLevels[1] === aiLevels[2] && aiLevels[2] === aiLevels[3])
      ? aiLevels[0]
      : null;

    for (var q = 0; q < AI_LEVELS.length; q++) {
      (function (lv) {
        var qBtn = doc.createElement('button');
        qBtn.type = 'button';
        qBtn.className = 'fas-ss-team-ai-btn';
        var isUniform = unifiedLevel === lv.key;
        qBtn.style.color = lv.color;
        qBtn.style.borderColor = isUniform ? lv.color : 'rgba(148, 163, 184, 0.28)';
        qBtn.style.background = isUniform ? lv.bg : 'rgba(30, 41, 59, 0.72)';
        qBtn.textContent = lv.label;
        qBtn.title = '将该队含门将在内的全部 4 名球员设为 ' + lv.label;
        qBtn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          setTeamAiLevel(teamKey, lv.key);
        });
        quickBar.appendChild(qBtn);
      })(AI_LEVELS[q]);
    }

    head.appendChild(quickBar);
    box.appendChild(head);

    var slotsWrap = doc.createElement('div');
    slotsWrap.className = 'fas-ss-slots';

    // 1. GK 门将槽位（锁定不可换球星，但可独立调节 4 档 AI 水平）
    var gkSlot = doc.createElement('div');
    gkSlot.className = 'fas-ss-slot is-gk';
    gkSlot.innerHTML =
      '<div class="fas-ss-slot-info">' +
        '<span class="fas-ss-slot-role">GK 门将 · 锁定</span>' +
        '<span class="fas-ss-slot-name">' + (teamKey === 'blue' ? '蓝队门将' : '红队门将') + '</span>' +
        '<span class="fas-ss-slot-cm">自动守门</span>' +
      '</div>';
    gkSlot.appendChild(createAiLevelButton(doc, teamKey, 0, aiLevels[0]));
    slotsWrap.appendChild(gkSlot);

    // 2. 3 个外场槽位（DF 后卫 / MF 中场 / FW 前锋），支持普通球员(null)与球星自由切换 + 独立 AI 水平
    for (var i = 0; i < 3; i++) {
      (function (idx) {
        var sid = starIds[idx];
        var star = getStarById(sid);
        var isGeneric = !star;
        var isSelected = _state.activeSlot && _state.activeSlot.team === teamKey && _state.activeSlot.index === idx;
        var roleInfo = OUTFIELD_ROLES[idx];

        var slotCard = doc.createElement('div');
        slotCard.className = 'fas-ss-slot' + (isSelected ? (teamKey === 'blue' ? ' is-selected-blue' : ' is-selected-red') : '');
        slotCard.setAttribute('role', 'button');
        slotCard.setAttribute('tabindex', '0');

        slotCard.innerHTML =
          '<div class="fas-ss-slot-info">' +
            '<span class="fas-ss-slot-role">' + roleInfo.full + (isSelected ? ' · 选人中' : '') + '</span>' +
            '<span class="fas-ss-slot-name' + (isGeneric ? ' is-generic' : '') + '">' + (star ? star.name : '⚽ 普通球员') + '</span>' +
            '<span class="fas-ss-slot-cm">' + (star ? (resolveStarHeightCm(star) + 'cm') : '冲刺加速 5.5s') + '</span>' +
          '</div>';

        slotCard.appendChild(createAiLevelButton(doc, teamKey, idx + 1, aiLevels[idx + 1]));

        slotCard.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          _state.activeSlot = { team: teamKey, index: idx };
          refresh();
        });
        slotsWrap.appendChild(slotCard);
      })(i);
    }

    box.appendChild(slotsWrap);
    return box;
  }

  function renderLineups(doc) {
    if (!_state.lineupBarEl) return;
    _state.lineupBarEl.innerHTML = '';

    var blueTitle = _state.presetKey === 'local_2p' ? '蓝队（P1 玩家）' : '蓝队（我方主控）';
    var redTitle = _state.presetKey === 'local_2p' ? '红队（P2 玩家）' : '红队（AI 对手）';

    var blueBox = buildTeamBox(doc, 'blue', blueTitle, _state.blueStars, _state.blueAiLevels);
    var redBox = buildTeamBox(doc, 'red', redTitle, _state.redStars, _state.redAiLevels);

    var vsCol = doc.createElement('div');
    vsCol.className = 'fas-ss-vs-col';
    vsCol.innerHTML = '<div class="fas-ss-vs-badge">VS</div>';

    var flipBtn = doc.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'fas-ss-flip-btn';
    flipBtn.textContent = '换边 ⇄';
    flipBtn.title = '交换蓝队与红队阵容及 AI 水平';
    flipBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      flipDreamSides();
    });
    vsCol.appendChild(flipBtn);

    _state.lineupBarEl.appendChild(blueBox);
    _state.lineupBarEl.appendChild(vsCol);
    _state.lineupBarEl.appendChild(redBox);
  }

  function collectPickBadges() {
    var map = Object.create(null);
    map.__generic__ = { blue: [], red: [] };
    for (var i = 0; i < 3; i++) {
      var bid = _state.blueStars[i];
      if (bid) {
        if (!map[bid]) map[bid] = { blue: [], red: [] };
        map[bid].blue.push('蓝' + OUTFIELD_ROLES[i].short);
      } else {
        map.__generic__.blue.push('蓝' + OUTFIELD_ROLES[i].short);
      }
      var rid = _state.redStars[i];
      if (rid) {
        if (!map[rid]) map[rid] = { blue: [], red: [] };
        map[rid].red.push('红' + OUTFIELD_ROLES[i].short);
      } else {
        map.__generic__.red.push('红' + OUTFIELD_ROLES[i].short);
      }
    }
    return map;
  }

  function renderGenericCard(doc, pickMap) {
    if (!_state.genericWrapEl) return;
    _state.genericWrapEl.innerHTML = '';

    var slot = _state.activeSlot || { team: 'blue', index: 2 };
    var currentArr = slot.team === 'red' ? _state.redStars : _state.blueStars;
    var activeIsGeneric = !currentArr[slot.index];
    var picks = (pickMap && pickMap.__generic__) || { blue: [], red: [] };

    var card = doc.createElement('button');
    card.type = 'button';
    card.className = 'fas-ss-generic-card' + (activeIsGeneric ? ' is-current' : '');

    var tagsHtml = '';
    if (picks.blue.length > 0 || picks.red.length > 0) {
      tagsHtml = '<div class="fas-ss-pick-tags">';
      for (var b = 0; b < picks.blue.length; b++) {
        tagsHtml += '<span class="fas-ss-pick-tag is-blue">' + picks.blue[b] + '</span>';
      }
      for (var r = 0; r < picks.red.length; r++) {
        tagsHtml += '<span class="fas-ss-pick-tag is-red">' + picks.red[r] + '</span>';
      }
      tagsHtml += '</div>';
    }

    var targetLabel = (slot.team === 'red' ? '红队 ' : '蓝队 ') + (OUTFIELD_ROLES[slot.index] ? OUTFIELD_ROLES[slot.index].short : 'FW');

    card.innerHTML =
      '<div class="fas-ss-generic-main">' +
        '<span class="fas-ss-generic-title">⚽ 普通球员（基础对抗 · 主动技：冲刺加速 CD 5.5s）</span>' +
        '<span class="fas-ss-generic-sub">均衡身材与基础传射抢断，自带无球/持球冲刺加速，适合搭配 1 星带队或纯基础对抗</span>' +
      '</div>' +
      '<div class="fas-ss-generic-right">' +
        tagsHtml +
        '<span class="fas-ss-generic-cta">点击切换 ' + targetLabel + ' 为普通球员</span>' +
      '</div>';

    card.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      assignStarToActiveSlot(null);
    });

    _state.genericWrapEl.appendChild(card);
  }

  function buildStatRowHtml(label, val, color) {
    var num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 75;
    var pct = Math.max(15, Math.min(100, num));
    return (
      '<div class="fas-ss-stat-row">' +
        '<span class="fas-ss-stat-k">' + label + '</span>' +
        '<span class="fas-ss-stat-bar"><span class="fas-ss-stat-fill" style="width:' + pct + '%;background:' + color + ';"></span></span>' +
        '<span class="fas-ss-stat-v">' + num + '</span>' +
      '</div>'
    );
  }

  function renderStarGrid(doc, containerEl, stars, pickMap) {
    if (!containerEl) return;
    containerEl.innerHTML = '';

    if (!stars || stars.length === 0) {
      var empty = doc.createElement('div');
      empty.className = 'fas-ss-empty';
      empty.textContent = '暂无已注册全明星';
      containerEl.appendChild(empty);
      return;
    }

    for (var i = 0; i < stars.length; i++) {
      (function (star) {
        var hCm = resolveStarHeightCm(star);
        var role = resolveStarRole(star);
        var skillInfo = resolveStarSkillInfo(star);
        var stats = star.stats || {};
        var picks = pickMap[star.id] || { blue: [], red: [] };
        var hasBlue = picks.blue.length > 0;
        var hasRed = picks.red.length > 0;

        var card = doc.createElement('button');
        card.type = 'button';
        card.className = 'fas-ss-card';
        if (hasBlue && hasRed) {
          card.className += ' is-picked-both';
        } else if (hasBlue) {
          card.className += ' is-picked-blue';
        } else if (hasRed) {
          card.className += ' is-picked-red';
        }
        card.setAttribute('data-star-id', star.id);

        var cdStr = (Math.round(skillInfo.cooldownSec * 10) / 10) + 's';
        var tagsHtml = '';
        if (hasBlue || hasRed) {
          tagsHtml = '<div class="fas-ss-pick-tags">';
          for (var b = 0; b < picks.blue.length; b++) {
            tagsHtml += '<span class="fas-ss-pick-tag is-blue">' + picks.blue[b] + '</span>';
          }
          for (var r = 0; r < picks.red.length; r++) {
            tagsHtml += '<span class="fas-ss-pick-tag is-red">' + picks.red[r] + '</span>';
          }
          tagsHtml += '</div>';
        }

        card.innerHTML =
          '<div class="fas-ss-card-top">' +
            '<span class="fas-ss-name-wrap">' +
              '<span class="fas-ss-name">' + star.name + '</span>' +
              '<span class="fas-ss-cm">' + hCm + 'cm</span>' +
            '</span>' +
            '<span class="fas-ss-role">' + role + '</span>' +
          '</div>' +
          '<div class="fas-ss-skill-row" title="' + skillInfo.name + '（冷却 ' + cdStr + '）">' +
            '<span class="fas-ss-skill-name">技：' + skillInfo.name + '</span>' +
            '<span class="fas-ss-skill-cd">CD ' + cdStr + '</span>' +
          '</div>' +
          '<div class="fas-ss-stats">' +
            buildStatRowHtml('速', stats.speed, '#38bdf8') +
            buildStatRowHtml('射', stats.shoot, '#f97316') +
            buildStatRowHtml('盘', stats.dribble, '#facc15') +
          '</div>' +
          tagsHtml;

        card.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          assignStarToActiveSlot(star.id);
        });

        containerEl.appendChild(card);
      })(stars[i]);
    }
  }

  function refresh() {
    var doc = getDoc();
    if (!doc || !_state.initialized || !_state.isOpen) return;

    renderPresets(doc);
    renderSettings(doc);
    renderLineups(doc);

    var allStars = getRegisteredStars();
    var campA = [];
    var campB = [];
    for (var i = 0; i < allStars.length; i++) {
      var s = allStars[i];
      if (!s) continue;
      if (resolveStarCamp(s) === 'B') {
        campB.push(s);
      } else {
        campA.push(s);
      }
    }

    var sortByHeightDesc = function (a, b) {
      return resolveStarHeightCm(b) - resolveStarHeightCm(a);
    };
    campA.sort(sortByHeightDesc);
    campB.sort(sortByHeightDesc);

    if (_state.countAEl) _state.countAEl.textContent = campA.length + ' / 9 已注册';
    if (_state.countBEl) _state.countBEl.textContent = campB.length + ' / 5 已注册';

    var pickMap = collectPickBadges();
    renderGenericCard(doc, pickMap);
    renderStarGrid(doc, _state.gridAEl, campA, pickMap);
    renderStarGrid(doc, _state.gridBEl, campB, pickMap);

    // 比赛中打开时展示“应用阵容继续”，开局大厅则主推“立即开赛”
    if (_state.applyLiveBtnEl) {
      _state.applyLiveBtnEl.style.display = _state.hasStartedOnce ? 'inline-block' : 'none';
    }
  }

  // =========================================================================
  // 开关与防误触控制
  // =========================================================================
  function open(opts) {
    if (!_state.initialized) init();
    if (_state.isOpen) return;

    if (!opts || !opts.keepDraft) {
      syncFromWorld();
    }

    _state.isOpen = true;
    if (FAS.Input && typeof FAS.Input.clearState === 'function') {
      FAS.Input.clearState();
    }
    if (_state.backdropEl) {
      _state.backdropEl.classList.add('fas-ss-open');
    }
    refresh();
  }

  function close() {
    if (!_state.isOpen) return;
    _state.isOpen = false;
    _state.hasStartedOnce = true;

    if (_state.backdropEl) {
      _state.backdropEl.classList.remove('fas-ss-open');
    }
    if (FAS.Input && typeof FAS.Input.clearState === 'function') {
      FAS.Input.clearState();
    }
  }

  function toggle() {
    if (_state.isOpen) {
      close();
    } else {
      open();
    }
  }

  function isOpen() {
    return _state.isOpen;
  }

  function getConfig() {
    return {
      presetKey: _state.presetKey,
      presetTitle: resolvePresetTitle(_state.presetKey),
      mode: resolveEngineMode(),
      durationSec: _state.durationSec,
      blueStars: _state.blueStars.slice(),
      redStars: _state.redStars.slice(),
      blueAiLevels: _state.blueAiLevels.slice(),
      redAiLevels: _state.redAiLevels.slice()
    };
  }

  function bindGlobalKeys() {
    if (typeof window === 'undefined' || !window.addEventListener) return;

    window.addEventListener('keydown', function (e) {
      var key = e.key || '';
      var code = e.code || '';

      if (key === 'Tab' || code === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        toggle();
        return;
      }

      if (_state.isOpen) {
        if (key === 'Escape' || code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          close();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    window.addEventListener('keyup', function (e) {
      if (_state.isOpen) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  }

  function init() {
    var doc = getDoc();
    if (!doc || _state.initialized) return;
    _state.initialized = true;

    injectStyles(doc);
    buildDom(doc);
    bindGlobalKeys();

    // 开局自动弹出阵容与 AI 水平大厅（默认选中「1星带队（推荐）」）
    setTimeout(function () {
      if (!_state.hasStartedOnce && !_state.isOpen) {
        open();
      }
    }, 60);
  }

  var doc = getDoc();
  if (doc) {
    if (doc.readyState === 'loading') {
      doc.addEventListener('DOMContentLoaded', init);
    } else {
      init();
    }
  }

  FAS.StarSelect = {
    init: init,
    open: open,
    close: close,
    toggle: toggle,
    isOpen: isOpen,
    refresh: refresh,
    getConfig: getConfig,
    applyPreset: applyPreset,
    setTeamAiLevel: setTeamAiLevel,
    cyclePlayerAiLevel: cyclePlayerAiLevel,
    startMatch: startMatch,
    applyLineupToCurrentMatch: applyLineupToCurrentMatch
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
