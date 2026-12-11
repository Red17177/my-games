/* =========================================================
   雷霆摔车王 (Thunder Crash) — 全局数值与 2 秒黄金蓄力配置
   挂载：window.TCConfig
   风格：极简工业风火柴人物理喜剧（黑/白/红/黄）
   ========================================================= */
(function (global) {
  'use strict';

  var GRAVITY = 1180;

  // 蓄力时间统一单一数据源（供 physics.js / renderer.js / audio.js / game.js 共同读取）
  var CHARGE_PERFECT_MIN = 1.50;
  var CHARGE_PERFECT_MAX = 2.00;
  var CHARGE_WARN_START = 2.00;
  var OVERLOAD_EJECT_TIME = 2.50;
  var CHARGE_TICK_INTERVAL = 0.105;

  var TCConfig = {
    GAME_ID: 'thunder-crash',
    GAME_TITLE: '雷霆摔车王',
    VERSION: '1.1.0',

    // 逻辑画布与性能护栏
    CANVAS: {
      WIDTH: 960,
      HEIGHT: 540,
      MAX_FPS: 60,
      FIXED_DT: 1 / 60,
      MAX_FRAME_DT: 0.05,
      MAX_DPR_MOBILE: 1.5,
      MAX_DPR_DESKTOP: 2
    },

    // 顶层单一数据源常量
    GRAVITY: GRAVITY,
    CHARGE_PERFECT_MIN: CHARGE_PERFECT_MIN,
    CHARGE_PERFECT_MAX: CHARGE_PERFECT_MAX,
    CHARGE_WARN_START: CHARGE_WARN_START,
    OVERLOAD_EJECT_TIME: OVERLOAD_EJECT_TIME,
    CHARGE_TICK_INTERVAL: CHARGE_TICK_INTERVAL,

    // 纯极简工业风配色表（黑白红黄）
    COLORS: {
      BG_SKY: '#eae8e0',
      BG_GRID: '#d8d5ca',
      BG_SILHOUETTE: '#cbc7ba',
      INK: '#111317',
      INK_SOFT: '#2b3038',
      WHITE: '#ffffff',
      PAPER: '#f4f3ee',
      YELLOW: '#f5c518',
      YELLOW_BRIGHT: '#ffd426',
      YELLOW_DARK: '#c99c00',
      RED: '#e53935',
      RED_BRIGHT: '#ff2a2a',
      RED_DARK: '#9e1c1a',
      STEEL: '#4c535f',
      STEEL_LIGHT: '#8d94a0',
      GLASS: 'rgba(255, 255, 255, 0.72)',
      GLASS_EDGE: '#111317',
      SMOKE: '#444850',
      FIRE_OUTER: '#e53935',
      FIRE_INNER: '#ffd426'
    },

    // 世界物理常数
    WORLD: {
      GRAVITY: GRAVITY,
      AIR_DRAG: 0.032,
      DEFAULT_RESTITUTION: 0.38,
      DEFAULT_FRICTION: 0.66,
      SUBSTEPS: 2,
      SOLVER_ITERATIONS: 8,
      CAMERA_LEAD_X: 165,
      CAMERA_SMOOTH: 6.5,
      HITSTOP_HEAVY: 0.048,
      HITSTOP_EXPLOSION: 0.075,
      SLOWMO_SCALE: 0.32,
      SLOWMO_DURATION: 0.28
    },

    // 摩托物理与耐久参数
    BIKE: {
      GRAVITY: GRAVITY,
      WHEELBASE: 78,
      CHASSIS_HEIGHT: 26,
      WHEEL_RADIUS: 17,
      CHASSIS_MASS: 3.4,
      WHEEL_MASS: 0.85,

      // 动力与抬头（下调纯油门抬头扭矩约 50%，增强俯仰角阻尼防前半段暴起）
      REAR_DRIVE_FORCE: 1620,
      MAX_DRIVE_FORCE: 1620,
      MAX_SPEED: 890,
      COAST_DRAG: 0.985,
      ENGINE_BRAKE: 210,
      WHEEL_GRIP: 0.92,
      WHEELIE_TORQUE: 3.4,
      AIR_PITCH_TORQUE: 1.7,
      WHEELIE_MAX_ANGLE: -0.78,
      ANGULAR_DAMPING: 0.86,
      IDLE_RPM: 0.14,
      MAX_RPM: 1.0,

      // 前后避震刚度与阻尼
      FRONT_SUSPENSION_STIFFNESS: 420,
      FRONT_SUSPENSION_DAMPING: 28,
      FRONT_SUSPENSION_REST: 28,
      FRONT_SUSPENSION_MIN: 12,
      FRONT_SUSPENSION_MAX: 40,

      REAR_SUSPENSION_STIFFNESS: 460,
      REAR_SUSPENSION_DAMPING: 30,
      REAR_SUSPENSION_REST: 28,
      REAR_SUSPENSION_MIN: 12,
      REAR_SUSPENSION_MAX: 40,

      // 耐久度状态机（100 满，<55 冒烟，<25 着火，0 原地大爆炸）
      DURABILITY_MAX: 100,
      SMOKE_THRESHOLD: 55,
      FIRE_THRESHOLD: 25,
      EXPLODE_THRESHOLD: 0,
      IMPACT_DAMAGE_MIN_SPEED: 145,
      IMPACT_DAMAGE_FACTOR: 0.088,
      FIRE_BURN_DPS: 4.8,
      EXPLOSION_RADIUS: 420,
      EXPLOSION_IMPULSE: 1450,
      FOLLOWUP_HIT_RADIUS: 42,
      FOLLOWUP_MIN_REL_SPEED: 130,
      FOLLOWUP_COOLDOWN: 0.65,
      DETACHED_CHASSIS_FRICTION_MULT: 0.42,
      DETACHED_SLOPE_FRICTION_MULT: 0.28,
      DETACHED_CORNER_BOUNCE: 0.34,
      DETACHED_ROLL_DRAG: 0.28
    },

    // 爆炸远距轰飞参数（直接 Verlet 速度注入 + 向上掀飞 + 高速翻滚）
    EXPLOSION: {
      RADIUS: 420,
      RADIAL_MIN: 900,
      RADIAL_MAX: 1450,
      LIFT_MIN: 550,
      LIFT_MAX: 850,
      SPIN_MIN: 18,
      SPIN_MAX: 30
    },

    // 2 秒黄金蓄力与 2.50s 过载强弹参数（全部对齐顶层单一数据源）
    CHARGE: {
      CHARGE_PERFECT_MIN: CHARGE_PERFECT_MIN,
      CHARGE_PERFECT_MAX: CHARGE_PERFECT_MAX,
      CHARGE_WARN_START: CHARGE_WARN_START,
      OVERLOAD_EJECT_TIME: OVERLOAD_EJECT_TIME,

      // 语义别名，兼容不同模块习惯命名
      PERFECT_MIN: CHARGE_PERFECT_MIN,
      PERFECT_MAX: CHARGE_PERFECT_MAX,
      OPTIMAL_MIN: CHARGE_PERFECT_MIN,
      OPTIMAL_MAX: CHARGE_PERFECT_MAX,
      WARN_START: CHARGE_WARN_START,
      OVERLOAD_WARN_START: CHARGE_WARN_START,
      OVERLOAD_WARN_END: OVERLOAD_EJECT_TIME,
      MAX_TIME: OVERLOAD_EJECT_TIME,
      TICK_INTERVAL: CHARGE_TICK_INTERVAL,
      WARN_BEEP_INTERVAL: 0.075,

      // 弹射速度与力学表现
      MIN_LAUNCH_SPEED: 340,
      MAX_LAUNCH_SPEED: 800,
      PERFECT_LAUNCH_MULT: 1.18,
      OPTIMAL_LAUNCH_MULT: 1.18,
      OVERLOAD_LAUNCH_MULT: 0.70,
      OVERLOAD_TUMBLE_ANGULAR_VEL: 15.5,
      OVERLOAD_ANGLE_JITTER: 0.24,

      LAUNCH_ANGLE_DEG: -42,
      BIKE_INHERIT_VEL_RATIO: 0.86,
      BIKE_RECOIL_IMPULSE: 168,
      SUSPENSION_COMPRESS_MAX: 12
    },

    // 火柴人布娃娃物理参数（防压扁真实半径 + 夸张中高速弹跳 + 强撞击全身扩散）
    RAGDOLL: {
      TWITCH_IMPULSE: 310,
      TWITCH_SPIN: 11.5,
      TWITCH_COOLDOWN: 1.5,
      TWITCH_MAX_USES: 4,
      SETTLE_SPEED_THRESHOLD: 24,
      SETTLE_WAIT_TIME: 1.65,
      MAX_RAGDOLL_TIME: 18.0,
      HEAD_RADIUS: 11,
      NECK_RADIUS: 6,
      HIP_RADIUS: 6,
      TORSO_RADIUS: 6,
      JOINT_RADIUS: 5,
      SUBSTEPS: 2,
      CONSTRAINT_ITERATIONS: 8,
      BOUNCE: 0.62,
      BOUNCE_MIN: 0.58,
      BOUNCE_MAX: 0.68,
      LOW_SPEED_THRESHOLD: 45,
      FRICTION: 0.26,
      FRICTION_LOW_SPEED: 0.62,
      AIR_DAMPING: 0.9994,
      AIR_DAMPING_LOW_SPEED: 0.992,
      KNOCKBACK_MULT_MIN: 2.0,
      KNOCKBACK_MULT_MAX: 2.6,
      KNOCKBACK_SPREAD_RATIO: 0.65,
      KNOCKBACK_POP_MIN: 200,
      KNOCKBACK_POP_MAX: 380,
      KNOCKBACK_COOLDOWN: 0.14,
      LIMB_LOOSEN_HITS: 3,
      LIMB_LOOSEN_HEAVY_SPEED: 380,
      LIMB_LOOSE_STIFFNESS: 0.42,
      LIMB_STUCK_SEC: 0.35
    },

    // 计分与连击系统
    SCORING: {
      // 部位倍率：头/脊柱 2.0x、躯干 1.2x、四肢 0.8x
      BODY_MULTIPLIERS: {
        head: 2.0,
        spine: 2.0,
        neck: 2.0,
        torso: 1.2,
        chest: 1.2,
        pelvis: 1.2,
        limb: 0.8,
        arm: 0.8,
        leg: 0.8,
        elbow: 0.8,
        hand: 0.8,
        knee: 0.8,
        foot: 0.8
      },

      // 基础撞击换算（提高法向冲击速度阈值过滤平地微颤，部位独立冷却 0.25s）
      MIN_IMPACT_SPEED: 145,
      BASE_SPEED_FACTOR: 1.35,
      BONE_CRACK_SPEED: 315,
      HEAVY_IMPACT_SPEED: 380,
      LIMB_SLOWMO_SPEED: 580,       // 四肢 0.8x 部位仅超高速才允许慢镜
      HIT_COOLDOWN_PER_PART: 0.25,

      // 材质额外倍率
      MATERIAL_MULTIPLIERS: {
        concrete: 1.0,
        wood: 0.95,
        metal: 1.25,
        glass: 1.35,
        barrel: 1.3,
        sharp: 1.65,
        bike: 1.4,
        trampoline: 1.1,
        boulder: 1.25
      },

      // 专项事件加分
      BONUS: {
        SHARP_CRIT: 1800,           // 尖锐物暴击加分
        BIKE_FOLLOWUP: 3000,        // 爱车补刀 +3000
        CHAIN_OBJECT: 1200,         // 连锁物体撞击 +1200
        WOOD_SHATTER: 500,          // 撞碎木板/木箱
        GLASS_SHATTER: 1800,        // 撞碎玻璃幕墙
        GLASS_STREAK_WINDOW: 1.5,   // 连续破玻时间窗（秒）
        GLASS_STREAK_STEP: 900,     // 连续破玻步进加分
        BARREL_EXPLODE: 2800,       // 爆破油桶/气罐
        MUTUAL_EXPLOSION: 6000,     // 人车同归爆炸 +6000
        MULTI_BLAST_WINDOW: 2.5,    // 多重连环爆炸时间窗（秒）
        MULTI_BLAST_STEP_BONUS: 4000, // 多重连环爆炸步进加分
        MULTI_BLAST_MULTS: [1.0, 1.5, 2.0, 2.5] // 多重爆炸倍率表
      },

      // 连击倍率窗：1.3s，范围 x1 ~ x8
      COMBO: {
        WINDOW: 1.3,
        MIN_MULT: 1,
        MAX_MULT: 8,
        HITS_PER_STEP: 1
      }
    },

    // 名场面高光统一数据源（供 physics.js / game.js / renderer.js 读取；只增不削）
    HIGHLIGHTS: {
      MAX_GLOBAL_MULT: 2.60,
      TWITCH_LOCK_SEC: 1.40,

      // 全局倍率递增表（按单局同类型触发次数衰减）
      MULT_TABLE: {
        aerial_fireworks: [0.45, 0.18, 0.08],
        double_crush: [0.35, 0.14, 0.06],
        midair_reunion: [0.30, 0.12, 0.05],
        revive_ambush: [0.22, 0.10, 0.04],
        multi_spin_slam: [0.08],
        pinball_bounce: [0.08],
        glass_chain: [0.08]
      },

      // 7 类高光分级与中文展示名
      META: {
        aerial_fireworks: { tier: 'T0', name: '空中放烟花' },
        double_crush: { tier: 'T0', name: '双层夹击' },
        midair_reunion: { tier: 'T1', name: '天命重逢' },
        revive_ambush: { tier: 'T1', name: '诈尸补刀' },
        multi_spin_slam: { tier: 'T2', name: '人形电风扇' },
        pinball_bounce: { tier: 'T2', name: '滚筒洗衣机' },
        glass_chain: { tier: 'T2', name: '破窗速通' }
      },

      // 各名场面判定阈值与增益参数
      PARAMS: {
        // 空中放烟花 / 天命重逢
        MIDAIR_MIN_AIR_SEC: 0.16,
        MIDAIR_OBJ_MIN_SPEED: 160,
        MIDAIR_PALLET_MIN_SPEED: 260,
        MIDAIR_MIN_REL_SPEED: 240,
        MIDAIR_MIN_APPROACH_SPEED: 180,
        MIDAIR_COOLDOWN: 0.85,
        MIDAIR_CRIT_MAT_MULT: 1.85,
        FIREWORKS_CRIT_MAT_MULT: 2.20,

        // 双层夹击
        DOUBLE_CRUSH_WINDOW: 0.16,
        DOUBLE_CRUSH_MIN_SPEED: 210,
        DOUBLE_CRUSH_MAX_DOT: -0.55,
        DOUBLE_CRUSH_DYN_MIN_SPEED: 130,
        DOUBLE_CRUSH_COOLDOWN: 1.20,
        DOUBLE_CRUSH_MAX_MERGED_SPEED: 1800,

        // 诈尸补刀 / 安可返场
        REVIVE_STILL_SPEED: 32,
        REVIVE_STILL_SEC: 1.40,
        REVIVE_MIN_IMPACT_SPEED: 190,
        ENCORE_DURATION: 3.5,
        ENCORE_COMBO_RATIO: 0.65,
        ENCORE_LOCAL_MULT: 1.25,

        // 人形电风扇
        SPIN_MIN_TURNS: 2.0,
        SPIN_SLAM_MIN_SPEED: 280,
        SPIN_MULT_MAX: 2.60,

        // 滚筒洗衣机
        PINBALL_WINDOW: 0.75,
        PINBALL_MIN_SPEED: 185,
        PINBALL_MAX_DOT: -0.10,
        PINBALL_COOLDOWN: 0.65,
        PINBALL_ZONE_RADIUS: 160,
        PINBALL_ZONE_DECAY_SEC: 3.0,
        PINBALL_BONUSES: [600, 200],
        PINBALL_COMBO_STEPS: [2, 1],

        // 破窗速通 / 碎裂动量
        SHATTER_MOMENTUM_SEC: 1.6,
        SHATTER_MOMENTUM_BASE: 1.15,
        SHATTER_MOMENTUM_STEP: 0.10,
        SHATTER_MOMENTUM_MAX: 1.45,
        SHATTER_HARD_HIT_SPEED: 180
      }
    },

    // 5 张地图元数据
    MAPS: [
      {
        id: 'rooftop',
        code: 'SITE-01',
        name: '高楼工地天台',
        tag: '高空坠落',
        desc: '脚手架 · 塔吊重物 · 钢筋跳台',
        accent: '#f5c518'
      },
      {
        id: 'quarry',
        code: 'SITE-02',
        name: '废弃采石深谷',
        tag: '爆破连锁',
        desc: '陡坡滚石 · 炸药油桶 · 断崖飞跃',
        accent: '#e53935'
      },
      {
        id: 'freight',
        code: 'SITE-03',
        name: '高架立体货场',
        tag: '立体撞击',
        desc: '集装箱层叠 · 玻璃幕墙 · 钢梁夹击',
        accent: '#111317'
      },
      {
        id: 'trampoline',
        code: 'SITE-04',
        name: '弹射测试场',
        tag: '蹦床接力',
        desc: '工业蹦床 · 高空玻璃 · 弹簧反冲',
        accent: '#f5c518'
      },
      {
        id: 'boulder',
        code: 'SITE-05',
        name: '巨石碾压峡谷',
        tag: '巨球追击',
        desc: '超巨石球 · 木闸放石 · 陡道碾压',
        accent: '#e53935'
      }
    ],

    // 结算喜剧称号分级与特判
    TITLES: {
      SPECIAL: [
        { key: 'mutualExplosion', title: '人车合一爆破艺术家' },
        { key: 'bikeFollowups', min: 2, title: '爱车连环补刀受害者' },
        { key: 'bikeFollowups', min: 1, title: '坐骑背刺首席体验官' },
        { key: 'overloadEject', title: '蓄力过载反噬大师' },
        { key: 'sharpCrits', min: 2, title: '钢筋尖刺精准磁铁' },
        { key: 'chainHits', min: 4, title: '工业多米诺连锁灾难' }
      ],
      TIERS: [
        { minScore: 45000, title: '物理引擎崩溃制造机' },
        { minScore: 30000, title: '工地保险公司头号噩梦' },
        { minScore: 18000, title: '骨科主任年度荣誉会员' },
        { minScore: 10000, title: '立体脚手架亲吻专家' },
        { minScore: 4500, title: '合格的工业减速带' },
        { minScore: 0, title: '轻微擦伤安全标兵' }
      ]
    },

    // 工具方法：查询部位倍率
    getBodyMultiplier: function (partName) {
      if (!partName) return 1.0;
      var key = String(partName).toLowerCase();
      var map = TCConfig.SCORING.BODY_MULTIPLIERS;
      return typeof map[key] === 'number' ? map[key] : 1.0;
    },

    // 工具方法：按 2 秒黄金蓄力规范返回当前蓄力区间
    getChargeZone: function (chargeTime) {
      var t = Math.max(0, Number(chargeTime) || 0);
      if (t <= 0) return 'idle';
      if (t >= OVERLOAD_EJECT_TIME) return 'overload_eject';
      if (t > CHARGE_WARN_START) return 'overload_warn';
      if (t >= CHARGE_PERFECT_MIN) return 'perfect';
      return 'charging';
    },

    // 工具方法：返回蓄力进度归一化比率（0~1 对应 0~OVERLOAD_EJECT_TIME）
    getChargeProgress: function (chargeTime) {
      var t = Math.max(0, Number(chargeTime) || 0);
      var ratio = t / OVERLOAD_EJECT_TIME;
      return ratio > 1 ? 1 : ratio;
    },

    // 工具方法：计算弹射初速度、附加角速度与状态标记
    computeEjectParams: function (chargeTime, forcedOverload) {
      var c = TCConfig.CHARGE;
      var t = Math.max(0, Number(chargeTime) || 0);
      var isOverload = Boolean(forcedOverload) || t >= OVERLOAD_EJECT_TIME;
      var isPerfect = !isOverload && t >= CHARGE_PERFECT_MIN && t <= CHARGE_PERFECT_MAX;
      var isWarn = !isOverload && t > CHARGE_WARN_START;

      // 0 -> 1.50s 线性蓄能，1.50 -> 2.00s 保持满格并享受黄金倍率
      var norm = t < CHARGE_PERFECT_MIN ? (t / CHARGE_PERFECT_MIN) : 1.0;
      var baseSpeed = c.MIN_LAUNCH_SPEED + (c.MAX_LAUNCH_SPEED - c.MIN_LAUNCH_SPEED) * norm;
      var launchSpeed = baseSpeed;
      var extraSpin = 2.4;
      var angleOffsetRad = 0;

      if (isPerfect) {
        launchSpeed = baseSpeed * c.PERFECT_LAUNCH_MULT;
        extraSpin = 4.2;
      } else if (isOverload) {
        // 按满 2.50s 强制自动弹飞：力度略减 + 笨拙高速翻滚 + 偏移角度
        launchSpeed = c.MAX_LAUNCH_SPEED * c.OVERLOAD_LAUNCH_MULT;
        extraSpin = c.OVERLOAD_TUMBLE_ANGULAR_VEL;
        angleOffsetRad = c.OVERLOAD_ANGLE_JITTER;
      } else if (isWarn) {
        // 2.00s ~ 2.50s 过载预警期松手：力度开始下滑、失控发飘
        var warnSpan = Math.max(0.01, OVERLOAD_EJECT_TIME - CHARGE_WARN_START);
        var warnRatio = (t - CHARGE_WARN_START) / warnSpan;
        launchSpeed = baseSpeed * (1.0 - 0.22 * warnRatio);
        extraSpin = 6.8 + 6.0 * warnRatio;
      }

      return {
        zone: isOverload ? 'overload_eject' : (isWarn ? 'overload_warn' : (isPerfect ? 'perfect' : 'charging')),
        isPerfect: isPerfect,
        isOptimal: isPerfect,
        isOverload: isOverload,
        isWarn: isWarn,
        progress: TCConfig.getChargeProgress(t),
        launchSpeed: launchSpeed,
        angularVelocity: extraSpin,
        angleRad: (c.LAUNCH_ANGLE_DEG * Math.PI) / 180 + angleOffsetRad
      };
    },

    // 工具方法：按地图 ID 查询元数据
    getMapMeta: function (mapId) {
      var list = TCConfig.MAPS;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === mapId) return list[i];
      }
      return list[0];
    },

    // 工具方法：根据局内统计生成结算喜剧称号
    getComedicTitle: function (stats) {
      var s = stats || {};
      var score = Number(s.totalScore) || 0;
      var specials = TCConfig.TITLES.SPECIAL;

      for (var i = 0; i < specials.length; i++) {
        var rule = specials[i];
        var val = s[rule.key];
        if (typeof rule.min === 'number') {
          if ((Number(val) || 0) >= rule.min) return rule.title;
        } else if (val) {
          return rule.title;
        }
      }

      var tiers = TCConfig.TITLES.TIERS;
      for (var j = 0; j < tiers.length; j++) {
        if (score >= tiers[j].minScore) return tiers[j].title;
      }
      return '轻微擦伤安全标兵';
    }
  };

  global.TCConfig = TCConfig;
})(window);
