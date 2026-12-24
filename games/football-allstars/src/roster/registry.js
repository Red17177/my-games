(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  var _starsById = Object.create(null);
  var _starOrder = [];

  var DEFAULT_VISUAL_HEIGHT = 46;
  var DEFAULT_WIDTH_SCALE = 1.0;
  var DEFAULT_RADIUS = 16;

  // 默认双方外场首发：1 门将 + 2 普通外场 + 1 球星（null / '' / 'generic' 严格生成普通球员）
  var DEFAULT_BLUE_PREFERRED = [null, null, 'messi'];
  var DEFAULT_RED_PREFERRED = [null, null, 'ronaldo'];

  var VALID_AI_LEVELS = {
    rookie: true,
    amateur: true,
    pro: true,
    master: true
  };

  function normalizeAiLevel(level) {
    if (typeof level === 'string') {
      var key = level.trim().toLowerCase();
      if (VALID_AI_LEVELS[key]) return key;
    }
    return 'amateur';
  }

  function isGenericSlotValue(val) {
    return val === null || val === undefined || val === '' || val === 'generic';
  }

  function attachGenericOutfieldSkill(player) {
    if (!player) return;
    if (player.role !== 'GK' && FAS.GenericRig && typeof FAS.GenericRig.createGenericSprintSkill === 'function') {
      player.starSkill = FAS.GenericRig.createGenericSprintSkill();
    } else {
      player.starSkill = null;
    }
  }

  function cloneStats(stats, fallbackRole) {
    var base = (FAS.GenericRig && FAS.GenericRig.getRoleStats)
      ? FAS.GenericRig.getRoleStats(fallbackRole || 'MF')
      : { speed: 80, shoot: 78, pass: 80, dribble: 78, defense: 74, stamina: 85 };

    if (!stats) return base;
    return {
      speed: typeof stats.speed === 'number' ? stats.speed : base.speed,
      shoot: typeof stats.shoot === 'number' ? stats.shoot : base.shoot,
      pass: typeof stats.pass === 'number' ? stats.pass : base.pass,
      dribble: typeof stats.dribble === 'number' ? stats.dribble : base.dribble,
      defense: typeof stats.defense === 'number' ? stats.defense : base.defense,
      stamina: typeof stats.stamina === 'number' ? stats.stamina : base.stamina
    };
  }

  function cloneVisual(visual, fallbackVisual) {
    var base = fallbackVisual || {};
    var v = visual || {};
    var merged = {
      skinColor: v.skinColor || base.skinColor || '#f1c27d',
      hairStyle: v.hairStyle || base.hairStyle || 'short',
      hairColor: v.hairColor || base.hairColor || '#1f1a17',
      jerseyPrimary: v.jerseyPrimary || base.jerseyPrimary || '#2563eb',
      jerseySecondary: v.jerseySecondary || base.jerseySecondary || '#f8fafc',
      shortsColor: v.shortsColor || base.shortsColor || '#1e3a8a',
      socksColor: v.socksColor || base.socksColor || v.jerseyPrimary || base.jerseyPrimary || '#2563eb',
      socksTrim: v.socksTrim || base.socksTrim || v.jerseySecondary || base.jerseySecondary || '#f8fafc',
      bootsColor: v.bootsColor || base.bootsColor || '#0f172a',
      bootsAccent: v.bootsAccent || base.bootsAccent || '#38bdf8',
      numberColor: v.numberColor || base.numberColor || '#ffffff',
      glovesColor: v.glovesColor !== undefined ? v.glovesColor : (base.glovesColor || null),
      glovesTrim: v.glovesTrim !== undefined ? v.glovesTrim : (base.glovesTrim || null),
      number: v.number !== undefined ? v.number : (base.number !== undefined ? base.number : 10),
      accessories: Array.isArray(v.accessories)
        ? v.accessories.slice()
        : (Array.isArray(base.accessories) ? base.accessories.slice() : []),
      customDraw: typeof v.customDraw === 'function'
        ? v.customDraw
        : (typeof base.customDraw === 'function' ? base.customDraw : null)
    };
    // 保留全明星自定义扩展视觉字段（如主题色、配饰配置等）
    for (var key in v) {
      if (Object.prototype.hasOwnProperty.call(v, key) && merged[key] === undefined) {
        merged[key] = v[key];
      }
    }
    return merged;
  }

  function cloneStarSkill(skill) {
    if (!skill || typeof skill !== 'object') return null;
    var copy = {};
    for (var key in skill) {
      if (Object.prototype.hasOwnProperty.call(skill, key)) {
        copy[key] = skill[key];
      }
    }
    return copy;
  }

  function resolveNumber(spec) {
    if (spec && typeof spec.number === 'number' && Number.isFinite(spec.number)) {
      return spec.number;
    }
    if (spec && spec.visual && typeof spec.visual.number === 'number' && Number.isFinite(spec.visual.number)) {
      return spec.visual.number;
    }
    return 10;
  }

  function resolveVisualHeight(spec) {
    if (spec && typeof spec.visualHeight === 'number' && Number.isFinite(spec.visualHeight) && spec.visualHeight > 0) {
      return spec.visualHeight;
    }
    if (spec && spec.visual && typeof spec.visual.visualHeight === 'number' && Number.isFinite(spec.visual.visualHeight) && spec.visual.visualHeight > 0) {
      return spec.visual.visualHeight;
    }
    return DEFAULT_VISUAL_HEIGHT;
  }

  function resolveWidthScale(spec) {
    if (spec && typeof spec.widthScale === 'number' && Number.isFinite(spec.widthScale) && spec.widthScale > 0) {
      return spec.widthScale;
    }
    if (spec && spec.visual && typeof spec.visual.widthScale === 'number' && Number.isFinite(spec.visual.widthScale) && spec.visual.widthScale > 0) {
      return spec.visual.widthScale;
    }
    return DEFAULT_WIDTH_SCALE;
  }

  function resolveRadius(spec) {
    var rigRadius = (FAS.GenericRig && FAS.GenericRig.RADIUS) || DEFAULT_RADIUS;
    if (spec && typeof spec.radius === 'number' && Number.isFinite(spec.radius) && spec.radius > 0) {
      return spec.radius;
    }
    return rigRadius;
  }

  /**
   * 注册全明星插件（遵循 STYLE_BIBLE.md 与 MASTER_PLAN.md 契约）
   */
  function registerStar(spec) {
    if (!spec || typeof spec.id !== 'string' || !spec.id.trim()) {
      throw new Error('FAS.Roster.registerStar: spec.id is required');
    }

    var id = spec.id.trim();
    var role = spec.role || 'FW';
    var number = resolveNumber(spec);
    var visualHeight = resolveVisualHeight(spec);
    var widthScale = resolveWidthScale(spec);
    var radius = resolveRadius(spec);
    var visual = cloneVisual(spec.visual, null);
    visual.number = number;

    var normalized = {
      id: id,
      name: spec.name || id,
      role: role,
      number: number,
      visualHeight: visualHeight,
      widthScale: widthScale,
      radius: radius,
      camp: spec.camp || null,
      tagline: spec.tagline || '',
      stats: cloneStats(spec.stats, role),
      visual: visual,
      starSkill: cloneStarSkill(spec.starSkill),
      skills: spec.skills
        ? {
            skill1: spec.skills.skill1 || null,
            skill2: spec.skills.skill2 || null,
            ult: spec.skills.ult || null
          }
        : { skill1: null, skill2: null, ult: null }
    };

    if (!_starsById[id]) {
      _starOrder.push(id);
    }
    _starsById[id] = normalized;
    return normalized;
  }

  /**
   * 按 ID 获取已注册全明星配置
   */
  function getStar(id) {
    if (!id || !_starsById[id]) return null;
    return _starsById[id];
  }

  /**
   * 列出所有已注册全明星配置
   */
  function listStars() {
    var list = [];
    for (var i = 0; i < _starOrder.length; i++) {
      var item = _starsById[_starOrder[i]];
      if (item) list.push(item);
    }
    return list;
  }

  /**
   * 将指定全明星的完整属性、身高体型、外观与专属技能赋给球员
   * @param {Object} player
   * @param {string|null} starId
   * @returns {Object|null} 返回生效的 starSpec（还原普通球员时返回 null）
   */
  function applyStarToPlayer(player, starId) {
    if (!player) return null;

    var rig = FAS.GenericRig;
    var teamKey = player.team === 'red' ? 'red' : 'blue';
    var slotIndex = 0;
    if (typeof player.id === 'string') {
      var parts = player.id.split('_');
      var parsed = parseInt(parts[parts.length - 1], 10);
      if (Number.isFinite(parsed) && parsed >= 0) slotIndex = parsed;
    }

    var fallbackNumber = typeof player.number === 'number' ? player.number : 10;
    var baseVisual = (rig && rig.createGenericVisual)
      ? rig.createGenericVisual(teamKey, player.role || 'FW', slotIndex, fallbackNumber)
      : cloneVisual({ number: fallbackNumber }, null);

    // 传入 null / '' / 'generic' 时还原为普通球员
    if (isGenericSlotValue(starId)) {
      player.starId = null;
      if (rig && typeof rig.getRoleShortName === 'function') {
        player.name = rig.getRoleShortName(player.role || 'FW');
      }
      player.visualHeight = DEFAULT_VISUAL_HEIGHT;
      player.widthScale = DEFAULT_WIDTH_SCALE;
      player.radius = (rig && rig.RADIUS) || DEFAULT_RADIUS;
      player.stats = cloneStats(null, player.role || 'FW');
      baseVisual.customDraw = null;
      player.visual = baseVisual;
      attachGenericOutfieldSkill(player);
      player.skills = null;
      if (FAS.SkillSystem && typeof FAS.SkillSystem.resetPlayerSkill === 'function') {
        FAS.SkillSystem.resetPlayerSkill(player);
      } else {
        player._starSkillCooldown = 0;
        player._starSkillMaxCooldown = player.starSkill ? (player.starSkill.maxCooldown || 5.5) : 0;
        player._starSkillActiveTimer = 0;
        player._starSkillDuration = player.starSkill ? (player.starSkill.duration || 1.35) : 0;
        player._starSkillActive = false;
      }
      return null;
    }

    var spec = getStar(starId);
    if (!spec) return null;

    var mergedVisual = cloneVisual(spec.visual, baseVisual);
    mergedVisual.number = spec.number;

    player.starId = spec.id;
    player.name = spec.name;
    player.number = spec.number;
    player.visualHeight = spec.visualHeight;
    player.widthScale = spec.widthScale;
    player.radius = spec.radius;
    player.stats = cloneStats(spec.stats, player.role || spec.role);
    player.visual = mergedVisual;
    player.starSkill = cloneStarSkill(spec.starSkill);
    player.skills = spec.skills
      ? {
          skill1: spec.skills.skill1 || null,
          skill2: spec.skills.skill2 || null,
          ult: spec.skills.ult || null
        }
      : null;

    if (FAS.SkillSystem && typeof FAS.SkillSystem.resetPlayerSkill === 'function') {
      FAS.SkillSystem.resetPlayerSkill(player);
    } else {
      player._starSkillCooldown = 0;
      player._starSkillMaxCooldown = 0;
      player._starSkillActiveTimer = 0;
      player._starSkillDuration = 0;
      player._starSkillActive = false;
    }

    return spec;
  }

  /**
   * 为指定阵营解析外场默认槽位（null / '' / 'generic' 严格保留为普通外场球员，不强行塞入其他全明星）
   */
  function resolveDefaultOutfieldStars(teamKey, count) {
    var result = [];
    var preferred = teamKey === 'red' ? DEFAULT_RED_PREFERRED : DEFAULT_BLUE_PREFERRED;
    var otherPreferred = teamKey === 'red' ? DEFAULT_BLUE_PREFERRED : DEFAULT_RED_PREFERRED;
    var used = Object.create(null);

    for (var i = 0; i < count; i++) {
      var pid = i < preferred.length ? preferred[i] : null;
      if (isGenericSlotValue(pid)) {
        result.push(null);
        continue;
      }
      if (_starsById[pid] && !used[pid]) {
        result.push(pid);
        used[pid] = true;
        continue;
      }
      // 仅当显式配置的球星 ID 尚未注册时，才尝试从已注册全明星中安全兜底
      var fallback = null;
      for (var j = 0; j < _starOrder.length; j++) {
        var sid = _starOrder[j];
        if (used[sid]) continue;
        if (otherPreferred.indexOf(sid) !== -1 && _starOrder.length >= 2) continue;
        fallback = sid;
        break;
      }
      if (!fallback && _starOrder.length > 0) {
        fallback = _starOrder[0];
      }
      if (fallback) { used[fallback] = true; }
      result.push(fallback);
    }

    return result;
  }

  function resolveSlotAiLevel(aiLevels, slotIndex, role) {
    if (!aiLevels) return 'amateur';
    if (typeof aiLevels === 'string') return normalizeAiLevel(aiLevels);
    if (Array.isArray(aiLevels)) {
      return normalizeAiLevel(aiLevels[slotIndex]);
    }
    if (typeof aiLevels === 'object') {
      if (Object.prototype.hasOwnProperty.call(aiLevels, slotIndex)) {
        return normalizeAiLevel(aiLevels[slotIndex]);
      }
      if (Object.prototype.hasOwnProperty.call(aiLevels, role)) {
        return normalizeAiLevel(aiLevels[role]);
      }
    }
    return 'amateur';
  }

  /**
   * 创建单支球队的 4v4 球员状态对象数组
   * @param {'blue'|'red'} team
   * @param {Object} [pitch] 球场配置（默认读取 FAS.Config.PITCH）
   * @param {Object|Array} [customSlots] 可选槽位配置，支持对象 { FW: 'messi' } / { 3: 'messi' } 或数组 [null, null, 'messi'] / [null, null, null, 'messi']
   * @param {Array|Object|string} [aiLevels] 可选 AI 难度配置（索引 0=GK, 1=DF, 2=MF, 3=FW，合法值 rookie|amateur|pro|master，默认 amateur）
   */
  function createTeamPlayers(team, pitch, customSlots, aiLevels) {
    var teamKey = team === 'red' ? 'red' : 'blue';
    var rig = FAS.GenericRig;
    var radius = (rig && rig.RADIUS) || DEFAULT_RADIUS;

    var formation = (rig && rig.getFormationPositions)
      ? rig.getFormationPositions(teamKey, pitch)
      : [
          { slot: 0, role: 'GK', number: 1, name: '门将', x: teamKey === 'blue' ? 169 : 2431, y: 800, facing: teamKey === 'blue' ? 0 : Math.PI },
          { slot: 1, role: 'DF', number: 4, name: '后卫', x: teamKey === 'blue' ? 624 : 1976, y: 800, facing: teamKey === 'blue' ? 0 : Math.PI },
          { slot: 2, role: 'MF', number: 8, name: '中场', x: teamKey === 'blue' ? 936 : 1664, y: 544, facing: teamKey === 'blue' ? 0 : Math.PI },
          { slot: 3, role: 'FW', number: 10, name: '前锋', x: teamKey === 'blue' ? 1144 : 1456, y: 1024, facing: teamKey === 'blue' ? 0 : Math.PI }
        ];

    var outfieldCount = Math.max(0, formation.length - 1);
    var outfieldDefaults = resolveDefaultOutfieldStars(teamKey, outfieldCount);
    var outfieldCursor = 0;
    var players = [];

    for (var i = 0; i < formation.length; i++) {
      var slot = formation[i];
      var baseVisual = (rig && rig.createGenericVisual)
        ? rig.createGenericVisual(teamKey, slot.role, i, slot.number)
        : cloneVisual({ number: slot.number }, null);
      baseVisual.customDraw = null;

      var player = {
        id: teamKey + '_' + i,
        team: teamKey,
        role: slot.role,
        number: slot.number,
        name: slot.name,
        starId: null,
        aiLevel: resolveSlotAiLevel(aiLevels, i, slot.role),
        x: slot.x,
        y: slot.y,
        z: 0,
        vx: 0,
        vy: 0,
        facing: slot.facing,
        radius: radius,
        visualHeight: DEFAULT_VISUAL_HEIGHT,
        widthScale: DEFAULT_WIDTH_SCALE,
        stamina: 100,
        maxStamina: 100,
        animState: 'idle',
        animTime: 0,
        actionTimer: 0,
        stats: cloneStats(null, slot.role),
        visual: baseVisual,
        starSkill: null,
        skills: null
      };

      var overrideId = null;
      var hasExplicitOverride = false;
      if (Array.isArray(customSlots)) {
        if (customSlots.length >= formation.length) {
          overrideId = customSlots[i];
          hasExplicitOverride = true;
        } else if (slot.role !== 'GK' && outfieldCursor < customSlots.length) {
          overrideId = customSlots[outfieldCursor];
          hasExplicitOverride = true;
        }
      } else if (customSlots && typeof customSlots === 'object') {
        if (Object.prototype.hasOwnProperty.call(customSlots, slot.role)) {
          overrideId = customSlots[slot.role];
          hasExplicitOverride = true;
        } else if (Object.prototype.hasOwnProperty.call(customSlots, i)) {
          overrideId = customSlots[i];
          hasExplicitOverride = true;
        }
      }

      var targetStarId = null;
      if (hasExplicitOverride) {
        targetStarId = overrideId;
        if (slot.role !== 'GK') outfieldCursor++;
      } else if (slot.role !== 'GK') {
        targetStarId = outfieldDefaults[outfieldCursor] || null;
        outfieldCursor++;
      }

      if (!isGenericSlotValue(targetStarId)) {
        applyStarToPlayer(player, targetStarId);
      } else {
        attachGenericOutfieldSkill(player);
        if (FAS.SkillSystem && typeof FAS.SkillSystem.resetPlayerSkill === 'function') {
          FAS.SkillSystem.resetPlayerSkill(player);
        }
      }

      players.push(player);
    }

    return players;
  }

  /**
   * 轮换指定球员装备的全明星（供选人面板或快捷键切换）
   * @param {Object} world
   * @param {string} [playerId] 默认取 world.controlledPlayerId
   * @returns {Object|null} 切换后的 starSpec
   */
  function cyclePlayerStar(world, playerId) {
    if (!world || !Array.isArray(world.players) || _starOrder.length === 0) return null;
    var targetId = playerId || world.controlledPlayerId;
    var player = null;
    for (var i = 0; i < world.players.length; i++) {
      if (world.players[i] && world.players[i].id === targetId) {
        player = world.players[i];
        break;
      }
    }
    if (!player) return null;

    var curIdx = player.starId ? _starOrder.indexOf(player.starId) : -1;
    var nextIdx = (curIdx + 1) % _starOrder.length;
    var nextStarId = _starOrder[nextIdx];
    return applyStarToPlayer(player, nextStarId);
  }

  FAS.Roster = {
    DEFAULT_BLUE_PREFERRED: DEFAULT_BLUE_PREFERRED,
    DEFAULT_RED_PREFERRED: DEFAULT_RED_PREFERRED,
    normalizeAiLevel: normalizeAiLevel,
    registerStar: registerStar,
    getStar: getStar,
    listStars: listStars,
    applyStarToPlayer: applyStarToPlayer,
    createTeamPlayers: createTeamPlayers,
    cyclePlayerStar: cyclePlayerStar
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
