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
      key: 'free_4v4',
      title: '自由全明星 4v4',
      sub: '蓝红双方 3 外场 + 1 门将自由混搭',
      engineMode: '1P_VS_AI'
    },
    {
      key: 'dream_vs',
      title: '足坛 vs 热梗梦幻对决',
      sub: '梅西/C罗/哈兰德 vs 做题王/大肥鱼/奶蛙',
      engineMode: '1P_VS_AI'
    },
    {
      key: 'local_2p',
      title: '2P 本地双人对打',
      sub: '同屏双人对抗 · P1 蓝队 vs P2 红队',
      engineMode: '2P_VS_2P'
    }
  ];

  var DIFF_OPTIONS = [
    { key: 'easy',   label: '简单', desc: '新手练球', color: '#4ade80' },
    { key: 'normal', label: '标准', desc: '常规对抗', color: '#38bdf8' },
    { key: 'legend', label: '传奇', desc: '高燃竞技 · AI 积极放技能', color: '#f97316' }
  ];

  var DURATION_OPTIONS = [
    { sec: 120, label: '2 分钟' },
    { sec: 180, label: '3 分钟' },
    { sec: 300, label: '5 分钟' }
  ];

  var DREAM_FOOTBALL = ['haaland', 'messi', 'ronaldo']; // DF/MF/FW 位置展示时覆盖梅西+C罗+哈兰德
  var DREAM_MEME = ['exam_king', 'big_fat_fish', 'naiwa']; // 做题王+大肥鱼+奶蛙

  var ROLE_LABELS = ['DF', 'MF', 'FW'];

  var _state = {
    initialized: false,
    isOpen: false,
    hasStartedOnce: false,
    presetKey: 'free_4v4',
    dreamFlipped: false,
    difficulty: 'normal',
    durationSec: 180,
    blueStars: ['messi', 'exam_king', 'naiwa'],
    redStars: ['ronaldo', 'haaland', 'stinky_penguin'],
    activeSlot: { team: 'blue', index: 2 }, // 默认选中蓝队 FW 槽位
    toastTimer: null,
    styleEl: null,
    backdropEl: null,
    panelEl: null,
    presetBarEl: null,
    keybindBarEl: null,
    settingsBarEl: null,
    lineupBarEl: null,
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
    if (!id) return null;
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
    return '自由全明星 4v4';
  }

  /**
   * 将槽位数组按已注册列表做安全兜底（避免某个全明星尚未加载时出现空槽）
   */
  function normalizeStarTriple(preferredIds, fallbackOffset) {
    var all = getRegisteredStars();
    var out = [];
    for (var i = 0; i < 3; i++) {
      var pid = preferredIds && preferredIds[i];
      if (pid && getStarById(pid)) {
        out.push(pid);
      } else if (all.length > 0) {
        out.push(all[(i + (fallbackOffset || 0)) % all.length].id);
      } else {
        out.push(pid || null);
      }
    }
    return out;
  }

  /**
   * 从当前 world 同步已上场阵容、难度和模式
   */
  function syncFromWorld() {
    var world = getWorld();
    if (!world) {
      _state.blueStars = normalizeStarTriple(_state.blueStars, 0);
      _state.redStars = normalizeStarTriple(_state.redStars, 3);
      return;
    }

    if (world.aiDifficulty === 'easy' || world.aiDifficulty === 'normal' || world.aiDifficulty === 'legend') {
      _state.difficulty = world.aiDifficulty;
    }

    var is2P = world.mode === '2P_VS_2P' || world.mode === '2p' || world.mode === '2P' || world.twoPlayer === true;
    if (is2P) {
      _state.presetKey = 'local_2p';
    } else if (world.matchPreset === 'dream_vs' || world.matchPreset === 'free_4v4') {
      _state.presetKey = world.matchPreset;
    } else if (_state.presetKey === 'local_2p') {
      _state.presetKey = 'free_4v4';
    }

    if (world.match && typeof world.match.durationSec === 'number' && Number.isFinite(world.match.durationSec) && world.match.durationSec > 0) {
      _state.durationSec = Math.round(world.match.durationSec);
    }

    var blueIds = ['blue_1', 'blue_2', 'blue_3'];
    var redIds = ['red_1', 'red_2', 'red_3'];
    var bPicked = [];
    var rPicked = [];
    for (var i = 0; i < 3; i++) {
      var bp = findPlayerById(world, blueIds[i]);
      var rp = findPlayerById(world, redIds[i]);
      bPicked.push((bp && bp.starId) || _state.blueStars[i]);
      rPicked.push((rp && rp.starId) || _state.redStars[i]);
    }
    _state.blueStars = normalizeStarTriple(bPicked, 0);
    _state.redStars = normalizeStarTriple(rPicked, 3);
  }

  function applyStarToPlayerSafe(player, starId) {
    if (!player || !starId) return null;
    var spec = null;
    if (FAS.Roster && typeof FAS.Roster.applyStarToPlayer === 'function') {
      spec = FAS.Roster.applyStarToPlayer(player, starId);
    } else {
      spec = getStarById(starId);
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
    }
    if (spec) {
      player.heightCm = resolveStarHeightCm(spec);
      player.z = 0;
      player._stunTimer = 0;
    }
    return spec;
  }

  /**
   * 仅把当前配置的阵容/难度/模式实时应用到场上（不重开比分与时钟）
   */
  function applyLineupToCurrentMatch() {
    var world = getWorld();
    if (!world) return false;

    var engineMode = resolveEngineMode();
    if (FAS.Engine && typeof FAS.Engine.setMode === 'function') {
      FAS.Engine.setMode(engineMode);
    } else {
      world.mode = engineMode;
    }

    if (FAS.Engine && typeof FAS.Engine.setDifficulty === 'function') {
      FAS.Engine.setDifficulty(_state.difficulty);
    } else {
      world.aiDifficulty = _state.difficulty;
    }

    world.matchPreset = _state.presetKey;

    var blueSlotIds = ['blue_1', 'blue_2', 'blue_3'];
    var redSlotIds = ['red_1', 'red_2', 'red_3'];
    for (var i = 0; i < 3; i++) {
      var bp = findPlayerById(world, blueSlotIds[i]);
      var rp = findPlayerById(world, redSlotIds[i]);
      if (bp && _state.blueStars[i]) applyStarToPlayerSafe(bp, _state.blueStars[i]);
      if (rp && _state.redStars[i]) applyStarToPlayerSafe(rp, _state.redStars[i]);
    }

    showToast('已即时同步 4v4 阵容与赛制设置');
    close();
    return true;
  }

  /**
   * 点击“立即开赛”：优先调用 FAS.Engine.startCustomMatch，否则优雅兼容回退
   */
  function startMatch() {
    var engineMode = resolveEngineMode();
    var blueStars = normalizeStarTriple(_state.blueStars, 0);
    var redStars = normalizeStarTriple(_state.redStars, 3);

    var payload = {
      mode: engineMode,
      preset: _state.presetKey,
      difficulty: _state.difficulty,
      durationSec: _state.durationSec,
      blueStars: blueStars.slice(),
      redStars: redStars.slice()
    };

    var startedViaCustom = false;
    if (FAS.Engine && typeof FAS.Engine.startCustomMatch === 'function') {
      FAS.Engine.startCustomMatch(payload);
      startedViaCustom = true;
    } else {
      if (FAS.Engine && typeof FAS.Engine.setMode === 'function') {
        FAS.Engine.setMode(engineMode);
      }
      if (FAS.Engine && typeof FAS.Engine.setDifficulty === 'function') {
        FAS.Engine.setDifficulty(_state.difficulty);
      }
      if (FAS.Engine && typeof FAS.Engine.restartMatch === 'function') {
        FAS.Engine.restartMatch();
      }
    }

    // 兜底同步阵容、单局时长与玩法标识，确保立即生效
    var world = getWorld();
    if (world) {
      world.mode = engineMode;
      world.aiDifficulty = _state.difficulty;
      world.matchPreset = _state.presetKey;
      world.durationSec = _state.durationSec;

      if (!startedViaCustom) {
        var blueSlotIds = ['blue_1', 'blue_2', 'blue_3'];
        var redSlotIds = ['red_1', 'red_2', 'red_3'];
        for (var i = 0; i < 3; i++) {
          var bp = findPlayerById(world, blueSlotIds[i]);
          var rp = findPlayerById(world, redSlotIds[i]);
          if (bp && blueStars[i]) applyStarToPlayerSafe(bp, blueStars[i]);
          if (rp && redStars[i]) applyStarToPlayerSafe(rp, redStars[i]);
        }
        if (world.match) {
          world.match.durationSec = _state.durationSec;
          world.match.timeLeftSec = _state.durationSec;
          world.match.timeRemaining = _state.durationSec;
        }
        world.timeLeftSec = _state.durationSec;
        world.timeRemaining = _state.durationSec;
      }
    }

    _state.hasStartedOnce = true;
    close();
    showToast(resolvePresetTitle(_state.presetKey) + ' · 开赛！');
    return true;
  }

  function applyPreset(presetKey) {
    _state.presetKey = presetKey;
    if (presetKey === 'dream_vs') {
      _state.dreamFlipped = false;
      _state.blueStars = normalizeStarTriple(DREAM_FOOTBALL, 0);
      _state.redStars = normalizeStarTriple(DREAM_MEME, 3);
    } else if (presetKey === 'local_2p') {
      _state.blueStars = normalizeStarTriple(_state.blueStars, 0);
      _state.redStars = normalizeStarTriple(_state.redStars, 3);
    } else {
      _state.blueStars = normalizeStarTriple(_state.blueStars, 0);
      _state.redStars = normalizeStarTriple(_state.redStars, 3);
    }
    refresh();
  }

  function flipDreamSides() {
    var prevBlue = _state.blueStars.slice();
    _state.blueStars = _state.redStars.slice();
    _state.redStars = prevBlue;
    _state.dreamFlipped = !_state.dreamFlipped;
    showToast(_state.dreamFlipped ? '已换边：热梗天团（蓝）vs 足坛群星（红）' : '已换边：足坛群星（蓝）vs 热梗天团（红）');
    refresh();
  }

  function assignStarToActiveSlot(starId) {
    if (!starId || !getStarById(starId)) return;
    var slot = _state.activeSlot || { team: 'blue', index: 2 };
    var arr = slot.team === 'red' ? _state.redStars : _state.blueStars;
    arr[slot.index] = starId;

    var star = getStarById(starId);
    var teamLabel = slot.team === 'red' ? '红队' : '蓝队';
    var roleLabel = ROLE_LABELS[slot.index] || 'FW';
    showToast('已选 ' + teamLabel + ' ' + roleLabel + '：' + (star ? star.name : starId));

    // 自动步进到下一个空/后续槽位，方便连点快速组队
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
  // 注入大厅样式（深空竞技风 · 零重度模糊 · 高可读对比度）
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
      '  padding: 14px;',
      '  background: rgba(5, 10, 20, 0.80);',
      '  box-sizing: border-box;',
      '}',
      '#fas-ss-backdrop.fas-ss-open {',
      '  display: flex;',
      '}',
      '#fas-ss-panel {',
      '  width: min(1060px, 96vw);',
      '  max-height: min(92vh, 840px);',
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
      '  gap: 12px;',
      '  padding: 12px 18px;',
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
      '  font-size: 18px;',
      '  font-weight: 900;',
      '  color: #fde047;',
      '  letter-spacing: 0.6px;',
      '}',
      '.fas-ss-subtitle {',
      '  font-size: 12px;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-header-actions {',
      '  display: flex;',
      '  align-items: center;',
      '  gap: 8px;',
      '}',
      '.fas-ss-btn-ghost {',
      '  border: 1px solid rgba(148, 163, 184, 0.32);',
      '  background: rgba(30, 41, 59, 0.80);',
      '  color: #e2e8f0;',
      '  border-radius: 8px;',
      '  padding: 6px 12px;',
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
      '  grid-template-columns: repeat(3, minmax(0, 1fr));',
      '  gap: 8px;',
      '  padding: 10px 18px;',
      '  border-bottom: 1px solid rgba(148, 163, 184, 0.14);',
      '  background: rgba(15, 23, 42, 0.62);',
      '}',
      '.fas-ss-preset-tab {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 3px;',
      '  padding: 9px 12px;',
      '  border-radius: 10px;',
      '  border: 1px solid rgba(148, 163, 184, 0.24);',
      '  background: rgba(30, 41, 59, 0.56);',
      '  color: #cbd5e1;',
      '  text-align: left;',
      '  cursor: pointer;',
      '  transition: border-color 0.14s ease, background 0.14s ease, transform 0.1s ease;',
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
      '  font-size: 13.5px;',
      '  font-weight: 800;',
      '  color: #f8fafc;',
      '}',
      '.fas-ss-preset-tab.is-active .fas-ss-preset-title {',
      '  color: #fde047;',
      '}',
      '.fas-ss-preset-sub {',
      '  font-size: 11px;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-keybind-bar {',
      '  display: none;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 18px;',
      '  flex-wrap: wrap;',
      '  padding: 7px 18px;',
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
      '  gap: 12px;',
      '  flex-wrap: wrap;',
      '  padding: 9px 18px;',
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
      '  padding: 5px 10px;',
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
      '.fas-ss-pill-desc {',
      '  font-size: 10.5px;',
      '  font-weight: 500;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-pill.is-active .fas-ss-pill-desc {',
      '  color: #e2e8f0;',
      '}',
      '.fas-ss-lineups {',
      '  display: grid;',
      '  grid-template-columns: 1fr auto 1fr;',
      '  align-items: stretch;',
      '  gap: 10px;',
      '  padding: 10px 18px;',
      '  border-bottom: 1px solid rgba(148, 163, 184, 0.16);',
      '  background: rgba(15, 23, 42, 0.50);',
      '}',
      '.fas-ss-team-box {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 7px;',
      '  padding: 9px 10px;',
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
      '  font-size: 12px;',
      '  font-weight: 800;',
      '}',
      '.fas-ss-team-head.is-blue { color: #93c5fd; }',
      '.fas-ss-team-head.is-red { color: #fca5a5; }',
      '.fas-ss-slots {',
      '  display: grid;',
      '  grid-template-columns: repeat(4, minmax(0, 1fr));',
      '  gap: 6px;',
      '}',
      '.fas-ss-slot {',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 2px;',
      '  padding: 6px 7px;',
      '  border-radius: 8px;',
      '  border: 1px solid rgba(148, 163, 184, 0.24);',
      '  background: rgba(30, 41, 59, 0.68);',
      '  color: #f8fafc;',
      '  text-align: left;',
      '  cursor: pointer;',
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
      '  opacity: 0.72;',
      '  cursor: default;',
      '  background: rgba(15, 23, 42, 0.65);',
      '}',
      '.fas-ss-slot-role {',
      '  font-size: 10px;',
      '  font-weight: 800;',
      '  color: #94a3b8;',
      '}',
      '.fas-ss-slot-name {',
      '  font-size: 12px;',
      '  font-weight: 800;',
      '  white-space: nowrap;',
      '  overflow: hidden;',
      '  text-overflow: ellipsis;',
      '}',
      '.fas-ss-slot-cm {',
      '  font-size: 10.5px;',
      '  color: #fde68a;',
      '}',
      '.fas-ss-vs-col {',
      '  display: flex;',
      '  flex-direction: column;',
      '  align-items: center;',
      '  justify-content: center;',
      '  gap: 6px;',
      '  min-width: 66px;',
      '}',
      '.fas-ss-vs-badge {',
      '  font-size: 16px;',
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
      '  padding: 12px 18px 14px;',
      '  display: flex;',
      '  flex-direction: column;',
      '  gap: 14px;',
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
      '  grid-template-columns: repeat(auto-fill, minmax(176px, 1fr));',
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
      '  padding: 11px 18px;',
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
      '@media (max-width: 780px) {',
      '  .fas-ss-presets { grid-template-columns: 1fr; }',
      '  .fas-ss-lineups { grid-template-columns: 1fr; }',
      '  .fas-ss-vs-col { flex-direction: row; }',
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
    backdrop.setAttribute('aria-label', '足球全明星玩法选择与 4v4 阵容大厅');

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
          '<h2 class="fas-ss-title">《足球全明星》玩法与 4v4 阵容大厅</h2>' +
          '<span class="fas-ss-subtitle">开局自由定制 · 比赛中按 Tab 随时调整</span>' +
        '</div>' +
        '<div class="fas-ss-header-actions">' +
          '<button type="button" class="fas-ss-btn-ghost" id="fas-ss-close-btn">返回球场 [Tab]</button>' +
        '</div>' +
      '</div>' +
      '<div class="fas-ss-presets" id="fas-ss-presets"></div>' +
      '<div class="fas-ss-keybind-bar" id="fas-ss-keybind-bar">' +
        '<span><strong style="color:#93c5fd;">P1 蓝队：</strong><span class="fas-ss-kbd">W A S D</span> 移动 · <span class="fas-ss-kbd">J</span> 传/射/抢 · <span class="fas-ss-kbd">K</span> 专属技</span>' +
        '<span><strong style="color:#fca5a5;">P2 红队：</strong><span class="fas-ss-kbd">↑ ↓ ← →</span> 移动 · <span class="fas-ss-kbd">Enter</span> 传/射/抢 · <span class="fas-ss-kbd">Shift</span> 专属技</span>' +
      '</div>' +
      '<div class="fas-ss-settings" id="fas-ss-settings"></div>' +
      '<div class="fas-ss-lineups" id="fas-ss-lineups"></div>' +
      '<div class="fas-ss-body">' +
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
        '<div class="fas-ss-footer-tip">先点选上方蓝/红队位置槽（DF / MF / FW），再点下方全明星卡片即可替换</div>' +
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

    // AI 难度三档
    var diffGroup = doc.createElement('div');
    diffGroup.className = 'fas-ss-setting-group';
    var diffLabel = doc.createElement('span');
    diffLabel.className = 'fas-ss-setting-label';
    diffLabel.textContent = 'AI 难度：';
    diffGroup.appendChild(diffLabel);

    for (var i = 0; i < DIFF_OPTIONS.length; i++) {
      (function (opt) {
        var btn = doc.createElement('button');
        btn.type = 'button';
        var isActive = _state.difficulty === opt.key;
        btn.className = 'fas-ss-pill' + (isActive ? ' is-active' : '');
        if (isActive) {
          btn.style.borderColor = opt.color;
        }
        btn.innerHTML =
          '<span style="color:' + (isActive ? opt.color : '#e2e8f0') + ';">' + opt.label + '</span>' +
          '<span class="fas-ss-pill-desc">' + opt.desc + '</span>';
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          _state.difficulty = opt.key;
          refresh();
        });
        diffGroup.appendChild(btn);
      })(DIFF_OPTIONS[i]);
    }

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

    _state.settingsBarEl.appendChild(diffGroup);
    _state.settingsBarEl.appendChild(durGroup);
  }

  function buildTeamBox(doc, teamKey, title, starIds) {
    var box = doc.createElement('div');
    box.className = 'fas-ss-team-box ' + (teamKey === 'blue' ? 'is-blue' : 'is-red');

    var head = doc.createElement('div');
    head.className = 'fas-ss-team-head ' + (teamKey === 'blue' ? 'is-blue' : 'is-red');
    head.innerHTML = '<span>' + title + '</span><span style="font-size:10.5px;color:#94a3b8;">3 外场全明星 + 1 门将</span>';
    box.appendChild(head);

    var slotsWrap = doc.createElement('div');
    slotsWrap.className = 'fas-ss-slots';

    // 1. 门将固定槽
    var gkSlot = doc.createElement('div');
    gkSlot.className = 'fas-ss-slot is-gk';
    gkSlot.innerHTML =
      '<span class="fas-ss-slot-role">GK 门将</span>' +
      '<span class="fas-ss-slot-name">' + (teamKey === 'blue' ? '蓝队门将' : '红队门将') + '</span>' +
      '<span class="fas-ss-slot-cm">自动守门</span>';
    slotsWrap.appendChild(gkSlot);

    // 2. 3 个外场全明星槽（DF / MF / FW）
    for (var i = 0; i < 3; i++) {
      (function (idx) {
        var sid = starIds[idx];
        var star = getStarById(sid);
        var isSelected = _state.activeSlot && _state.activeSlot.team === teamKey && _state.activeSlot.index === idx;
        var slotBtn = doc.createElement('button');
        slotBtn.type = 'button';
        slotBtn.className = 'fas-ss-slot' + (isSelected ? (teamKey === 'blue' ? ' is-selected-blue' : ' is-selected-red') : '');
        slotBtn.innerHTML =
          '<span class="fas-ss-slot-role">' + ROLE_LABELS[idx] + (isSelected ? ' · 选人中' : '') + '</span>' +
          '<span class="fas-ss-slot-name">' + (star ? star.name : (sid || '未选')) + '</span>' +
          '<span class="fas-ss-slot-cm">' + (star ? (resolveStarHeightCm(star) + 'cm') : '--') + '</span>';
        slotBtn.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          _state.activeSlot = { team: teamKey, index: idx };
          refresh();
        });
        slotsWrap.appendChild(slotBtn);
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

    var blueBox = buildTeamBox(doc, 'blue', blueTitle, _state.blueStars);
    var redBox = buildTeamBox(doc, 'red', redTitle, _state.redStars);

    var vsCol = doc.createElement('div');
    vsCol.className = 'fas-ss-vs-col';
    vsCol.innerHTML = '<div class="fas-ss-vs-badge">VS</div>';

    var flipBtn = doc.createElement('button');
    flipBtn.type = 'button';
    flipBtn.className = 'fas-ss-flip-btn';
    flipBtn.textContent = '换边 ⇄';
    flipBtn.title = '交换蓝队与红队全明星阵容';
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
    for (var i = 0; i < 3; i++) {
      var bid = _state.blueStars[i];
      if (bid) {
        if (!map[bid]) map[bid] = { blue: [], red: [] };
        map[bid].blue.push('蓝' + ROLE_LABELS[i]);
      }
      var rid = _state.redStars[i];
      if (rid) {
        if (!map[rid]) map[rid] = { blue: [], red: [] };
        map[rid].red.push('红' + ROLE_LABELS[i]);
      }
    }
    return map;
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
      difficulty: _state.difficulty,
      durationSec: _state.durationSec,
      blueStars: _state.blueStars.slice(),
      redStars: _state.redStars.slice()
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

    // 开局自动弹出玩法与 4v4 阵容大厅（等待 Engine.init 完成后同步首发阵容）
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
    startMatch: startMatch,
    applyLineupToCurrentMatch: applyLineupToCurrentMatch
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
