(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * 普通球员 2.5D 程序化建模规格与 4v4 阵型配置
   * 严格遵循 MASTER_PLAN.md 第 3 节黄金比例：
   * - 碰撞半径：16（肩宽/直径 32）
   * - 视觉站立身高：46
   * - 2.5D Z 轴投影系数：0.85
   */
  var DIMENSIONS = {
    RADIUS: 16,
    HEIGHT: 46,
    Z_SCALE: 0.85,
    HEAD_RADIUS: 7.2,
    TORSO_WIDTH: 19,
    TORSO_HEIGHT: 16,
    SHORTS_HEIGHT: 7,
    LEG_LENGTH: 13,
    ARM_LENGTH: 12
  };

  var TEAM_KITS = {
    blue: {
      outfield: {
        jerseyPrimary: '#2563eb',
        jerseySecondary: '#f8fafc',
        shortsColor: '#1e3a8a',
        socksColor: '#2563eb',
        socksTrim: '#f8fafc',
        bootsColor: '#0f172a',
        bootsAccent: '#38bdf8',
        numberColor: '#ffffff'
      },
      gk: {
        jerseyPrimary: '#eab308',
        jerseySecondary: '#1e293b',
        shortsColor: '#1e293b',
        socksColor: '#eab308',
        socksTrim: '#1e293b',
        bootsColor: '#0f172a',
        bootsAccent: '#fde047',
        glovesColor: '#f8fafc',
        glovesTrim: '#2563eb',
        numberColor: '#0f172a'
      }
    },
    red: {
      outfield: {
        jerseyPrimary: '#dc2626',
        jerseySecondary: '#fef2f2',
        shortsColor: '#7f1d1d',
        socksColor: '#dc2626',
        socksTrim: '#fef2f2',
        bootsColor: '#0f172a',
        bootsAccent: '#f87171',
        numberColor: '#ffffff'
      },
      gk: {
        jerseyPrimary: '#10b981',
        jerseySecondary: '#064e3b',
        shortsColor: '#064e3b',
        socksColor: '#10b981',
        socksTrim: '#ecfdf5',
        bootsColor: '#0f172a',
        bootsAccent: '#34d399',
        glovesColor: '#f8fafc',
        glovesTrim: '#dc2626',
        numberColor: '#ffffff'
      }
    }
  };

  var SKIN_TONES = [
    '#f4cfa4',
    '#e7b585',
    '#d29665',
    '#a66c44',
    '#7b4b2a',
    '#f1c28e'
  ];

  var HAIR_STYLES = ['short', 'parted', 'buzz', 'spiky', 'curly'];

  var HAIR_COLORS = [
    '#1f1a17',
    '#3b2718',
    '#27272a',
    '#5c3c24',
    '#785027'
  ];

  // 4v4 角色默认属性模板（普通球员基础水平，为后续全明星留出数值成长空间）
  var ROLE_STATS = {
    GK: { speed: 70, shoot: 60, pass: 76, dribble: 62, defense: 86, stamina: 88 },
    DF: { speed: 76, shoot: 68, pass: 78, dribble: 72, defense: 85, stamina: 86 },
    MF: { speed: 80, shoot: 78, pass: 86, dribble: 82, defense: 74, stamina: 90 },
    FW: { speed: 85, shoot: 86, pass: 76, dribble: 84, defense: 58, stamina: 82 }
  };

  var ROLE_SHORT_NAMES = {
    GK: '门将',
    DF: '后卫',
    MF: '中场',
    FW: '前锋'
  };

  function getRoleShortName(role) {
    return ROLE_SHORT_NAMES[role] || '球员';
  }

  // 4v4 双方镜像对称初始站位（归一化比例坐标，蓝队左半场朝右，红队右半场朝左）
  var FORMATION_4V4 = {
    blue: [
      { slot: 0, role: 'GK', number: 1, name: '门将', rx: 0.065, ry: 0.50, facing: 0 },
      { slot: 1, role: 'DF', number: 4, name: '后卫', rx: 0.24,  ry: 0.50, facing: 0 },
      { slot: 2, role: 'MF', number: 8, name: '中场', rx: 0.36,  ry: 0.34, facing: 0 },
      { slot: 3, role: 'FW', number: 10, name: '前锋', rx: 0.44, ry: 0.64, facing: 0 }
    ],
    red: [
      { slot: 0, role: 'GK', number: 1, name: '门将', rx: 0.935, ry: 0.50, facing: Math.PI },
      { slot: 1, role: 'DF', number: 4, name: '后卫', rx: 0.76,  ry: 0.50, facing: Math.PI },
      { slot: 2, role: 'MF', number: 8, name: '中场', rx: 0.64,  ry: 0.34, facing: Math.PI },
      { slot: 3, role: 'FW', number: 10, name: '前锋', rx: 0.56, ry: 0.64, facing: Math.PI }
    ]
  };

  // 角色外观预设（按槽位确定性分配，保证双端同步且每位球员有辨识度）
  var SLOT_LOOKS = {
    blue: [
      { skinIdx: 0, hairStyle: 'buzz',   hairColorIdx: 0 },
      { skinIdx: 2, hairStyle: 'short',  hairColorIdx: 1 },
      { skinIdx: 1, hairStyle: 'parted', hairColorIdx: 2 },
      { skinIdx: 3, hairStyle: 'spiky',  hairColorIdx: 0 }
    ],
    red: [
      { skinIdx: 1, hairStyle: 'short',  hairColorIdx: 2 },
      { skinIdx: 4, hairStyle: 'buzz',   hairColorIdx: 0 },
      { skinIdx: 0, hairStyle: 'parted', hairColorIdx: 3 },
      { skinIdx: 2, hairStyle: 'curly',  hairColorIdx: 1 }
    ]
  };

  function getKit(team, role) {
    var teamKey = team === 'red' ? 'red' : 'blue';
    var kitGroup = TEAM_KITS[teamKey];
    return role === 'GK' ? kitGroup.gk : kitGroup.outfield;
  }

  function createGenericVisual(team, role, slotIndex, number) {
    var teamKey = team === 'red' ? 'red' : 'blue';
    var kit = getKit(teamKey, role);
    var looks = SLOT_LOOKS[teamKey];
    var look = looks[(slotIndex || 0) % looks.length];

    return {
      skinColor: SKIN_TONES[look.skinIdx % SKIN_TONES.length],
      hairStyle: look.hairStyle,
      hairColor: HAIR_COLORS[look.hairColorIdx % HAIR_COLORS.length],
      jerseyPrimary: kit.jerseyPrimary,
      jerseySecondary: kit.jerseySecondary,
      shortsColor: kit.shortsColor,
      socksColor: kit.socksColor,
      socksTrim: kit.socksTrim,
      bootsColor: kit.bootsColor,
      bootsAccent: kit.bootsAccent,
      numberColor: kit.numberColor,
      glovesColor: kit.glovesColor || null,
      glovesTrim: kit.glovesTrim || null,
      number: number !== undefined ? number : 9,
      accessories: [],
      customDraw: null
    };
  }

  function getRoleStats(role) {
    var src = ROLE_STATS[role] || ROLE_STATS.MF;
    return {
      speed: src.speed,
      shoot: src.shoot,
      pass: src.pass,
      dribble: src.dribble,
      defense: src.defense,
      stamina: src.stamina
    };
  }

  function getFormationPositions(team, pitch) {
    var teamKey = team === 'red' ? 'red' : 'blue';
    var cfgPitch = (FAS.Config && FAS.Config.PITCH) || {};
    var p = pitch || cfgPitch;
    var w = p.width || p.WIDTH || 2600;
    var h = p.height || p.HEIGHT || 1600;

    var slots = FORMATION_4V4[teamKey];
    var result = [];
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i];
      result.push({
        slot: s.slot,
        role: s.role,
        number: s.number,
        name: s.name,
        x: Math.round(s.rx * w),
        y: Math.round(s.ry * h),
        facing: s.facing
      });
    }
    return result;
  }

  /**
   * 普通外场球员标准主动技「冲刺加速」
   * 有球/无球均可释放：总时长 1.35s，前 1.1s 速度倍率 1.42，最后 0.25s 平滑衰减回 1.0
   */
  function createGenericSprintSkill() {
    var ctrlCfg = (FAS.Config && FAS.Config.CONTROLS) || {};
    var maxCd = typeof ctrlCfg.burstCooldown === 'number' && ctrlCfg.burstCooldown > 0 ? ctrlCfg.burstCooldown : 5.5;
    var dur = typeof ctrlCfg.burstDuration === 'number' && ctrlCfg.burstDuration > 0 ? ctrlCfg.burstDuration : 1.35;
    var peakMult = typeof ctrlCfg.burstSpeedMult === 'number' && ctrlCfg.burstSpeedMult > 1 ? ctrlCfg.burstSpeedMult : 1.42;
    var decayTail = Math.min(0.25, dur);

    return {
      id: 'generic_sprint',
      name: '冲刺加速',
      label: '加速',
      maxCooldown: maxCd,
      cooldown: 0,
      duration: dur,
      trigger: function (world, player, ctx) {
        if (!player) return false;
        player._skillSpeedMult = peakMult;
        if (ctx && typeof ctx.pushEvent === 'function') {
          ctx.pushEvent({
            type: 'star_skill',
            mode: 'generic_sprint',
            x: typeof player.x === 'number' && Number.isFinite(player.x) ? player.x : 0,
            y: typeof player.y === 'number' && Number.isFinite(player.y) ? player.y : 0,
            z: 0,
            power: 0.75,
            team: player.team || null,
            playerId: player.id || null
          });
        }
        return true;
      },
      onTick: function (world, player) {
        if (!player) return;
        var rem = typeof player._starSkillActiveTimer === 'number' ? player._starSkillActiveTimer : 0;
        if (rem > decayTail) {
          player._skillSpeedMult = peakMult;
        } else if (decayTail > 0 && rem > 0) {
          var ratio = rem / decayTail;
          player._skillSpeedMult = 1.0 + (peakMult - 1.0) * ratio;
        } else {
          player._skillSpeedMult = 1.0;
        }
      },
      onEnd: function (world, player) {
        if (!player) return;
        player._skillSpeedMult = 1.0;
      },
      reset: function (player) {
        if (!player) return;
        player._skillSpeedMult = 1.0;
      }
    };
  }

  FAS.GenericRig = {
    DIMENSIONS: DIMENSIONS,
    RADIUS: DIMENSIONS.RADIUS,
    HEIGHT: DIMENSIONS.HEIGHT,
    TEAM_KITS: TEAM_KITS,
    SKIN_TONES: SKIN_TONES,
    HAIR_STYLES: HAIR_STYLES,
    HAIR_COLORS: HAIR_COLORS,
    ROLE_STATS: ROLE_STATS,
    ROLE_SHORT_NAMES: ROLE_SHORT_NAMES,
    FORMATION_4V4: FORMATION_4V4,
    getKit: getKit,
    getRoleStats: getRoleStats,
    getRoleShortName: getRoleShortName,
    createGenericVisual: createGenericVisual,
    createGenericSprintSkill: createGenericSprintSkill,
    getFormationPositions: getFormationPositions
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
