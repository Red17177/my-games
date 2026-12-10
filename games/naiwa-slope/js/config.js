(function (global) {
  'use strict';

  var BASE_SLOPE = 0.305; // ~16.96 deg (global downhill reference incline)

  /**
   * 奶蛙大滑坡 v3 核心配置（挂载 window.NSConfig）
   * 对标 Pony-Wings + Alpine-Escape / Ski Safari 黄金手感契约
   */
  var NSConfig = {
    GAME_ID: 'naiwa-slope',
    GAME_TITLE: '奶蛙大滑坡',

    // 画布与单位换算
    LOGICAL_WIDTH: 960,
    LOGICAL_HEIGHT: 540,
    PIXELS_PER_METER: 18,
    MAX_DT: 0.05,

    // 核心物理常量（契约强约束）
    GRAVITY: 1520,                  // 重力加速度 (px/s^2)
    BASE_SPEED: 420,                // 基础下坡滑速 (px/s)
    MIN_SPEED: 210,                 // 最低前向滑速 (px/s)
    MAX_CRUISE_SPEED: 680,          // 非喷火常态高速上限 (px/s)
    MAX_BOOST_SPEED: 860,           // 喷火加速上限 (px/s)
    BASE_SLOPE: BASE_SLOPE,         // 全局下坡基准斜率 (~17°)
    BASE_ANGLE: Math.atan(BASE_SLOPE),

    // 起跳、宽容与后空翻手感
    JUMP_VELOCITY: 615,             // 起跳法向/垂向初速度 (px/s)
    COYOTE_TIME: 0.13,              // 离坡土狼起跳宽容 (s)
    JUMP_BUFFER_TIME: 0.14,         // 起跳预输入缓冲 (s)
    FLIP_ANG_SPEED: -9.6,           // 后空翻角速度 (rad/s，约 0.65s 一周)
    LANDING_TOLERANCE: 0.62,        // 落地容错夹角 (rad，约 35.5°)
    AUTO_LEVEL_SPEED: 3.9,          // 空中松手后自动对齐坡面的角速度 (rad/s)
    CREST_LAUNCH_FACTOR: 0.62,      // 凸坡顶自然腾空离心力阈值系数

    // 火焰加速与连击倍率
    MAX_COMBO: 8,
    COMBO_DECAY_SEC: 8.5,
    FLAME_DURATION: 2.4,            // 单周完美落地喷火护体时长 (s)
    FLAME_MULTI_BONUS_SEC: 0.6,     // 每额外多翻 1 周增加喷火时长 (s)
    FLAME_MAX_DURATION: 4.2,        // 喷火最长持续 (s)
    FLAME_SPEED_BURST: 190,         // 完美落地瞬时提速增量 (px/s)

    // 摔倒翻滚与狂点起身
    TUMBLE_DURATION: 1.85,          // 不操作自动起身时长 (s)
    TUMBLE_TAP_REDUCE: 0.48,        // 每次狂点削减的剩余起身时间 (s)，3~4 下约 0.45s 起身
    TUMBLE_RECOVER_INVULN: 0.9,     // 起身防二次绊倒保护时长 (s)
    TUMBLE_RECOVER_PUSH: 120,       // 起身瞬间小推力 (px/s)
    MOUNT_HIT_INVULN: 1.0,          // 坐骑弹飞/受击无敌保护时长 (s)

    // 泥石流追击张力参数
    AVALANCHE_START_LAG: 420,       // 初始落后玩家距离 (px)
    AVALANCHE_MAX_LAG: 780,         // 橡皮筋最远不超出玩家身后距离 (px)
    AVALANCHE_EARLY_DIST_M: 300,    // 前 300m 维持 0.88x 基础速
    AVALANCHE_RAMP_END_M: 2400,     // 2400m 平滑升至 1.02x 基础速
    AVALANCHE_MIN_RATIO: 0.88,      // 初始移速倍率
    AVALANCHE_MAX_RATIO: 1.02,      // 后期上限移速倍率
    AVALANCHE_TUMBLE_SURGE: 85,     // 玩家摔倒时泥石流额外扑近加速 (px/s)
    AVALANCHE_WARN_GAP: 460,        // 警报渐强距离 (px)
    AVALANCHE_DANGER_GAP: 240,      // 危急轰鸣距离 (px)
    AVALANCHE_CATCH_GAP: 24,        // 吞没判定距离 (px)

    // 地形生成参数（Pony-Wings C1 半余弦波浪坡）
    TERRAIN: {
      originY: 320,
      introLength: 450,             // 前 450px 开局平滑木屋出坡段
      introStartSlope: 0.08,        // 木屋门口平缓出坡 (~4.6°)
      segMinWidth: 520,             // 单段最小宽度 (px)
      segMaxWidth: 1150,            // 单段最大宽度 (px)
      ampMin: 45,                   // 最小起伏振幅 (px)
      ampMax: 175,                  // 最大起伏振幅 (px)
      steepDropMinInterval: 2200,   // 大落差陡谷最小间隔 (px)
      steepDropMaxInterval: 3400,   // 大落差陡谷最大间隔 (px)
      steepDropMinExtra: 185,       // 大落差陡谷额外下坠深度下限 (px)
      steepDropMaxExtra: 295        // 大落差陡谷额外下坠深度上限 (px)
    },

    // 坐骑配置表（契约 4 大坐骑：fish / longfrog / bird / jeep）
    MOUNT_ORDER: ['fish', 'longfrog', 'bird', 'jeep'],
    MOUNTS: {
      fish: {
        id: 'fish',
        name: '奶鱼',
        alias: '企鹅',
        speedBonus: 110,            // 提速 +110
        gravityScale: 0.86,         // 微滑翔（重力 0.86x）
        glideLift: 110,             // 空中长按轻微托举
        jumpBonus: 35,
        flipSpeedScale: 1.12,
        maxHits: 1,                 // 挡 1 次撞击
        shields: 1,
        maxPassengers: 0,
        allowedPassengers: [],
        canSmashRocks: false,
        canSmashCabins: false,
        color: '#6ec8ff',
        accent: '#fff6d6',
        desc: '提速 +110，微滑翔（0.86× 重力），挡 1 次撞击'
      },
      longfrog: {
        id: 'longfrog',
        name: '长条奶蛙',
        alias: '雪人',
        speedBonus: 150,            // 站姿提速 +150
        proneSpeedBonus: 120,       // 第 1 撞趴地狂飙形态提速 +120
        gravityScale: 0.98,
        glideLift: 0,
        jumpBonus: 20,
        flipSpeedScale: 0.96,
        maxHits: 2,                 // 2 段耐撞
        shields: 2,
        maxPassengers: 1,           // 可再背 1 只奶鱼或抓 1 只始祖鸟
        proneMaxPassengers: 1,      // 趴地形态依然可背 1 只奶鱼/抓始祖鸟
        allowedPassengers: ['fish', 'bird'],
        canSmashRocks: true,
        canSmashCabins: true,
        color: '#ffd94a',
        accent: '#e89a1c',
        desc: '提速 +150，2 段耐撞（首撞趴地 +120 仍可背奶鱼/始祖鸟），可撞碎石头'
      },
      bird: {
        id: 'bird',
        name: '始祖鸟',
        alias: '老鹰',
        speedBonus: 135,
        gravityScale: 0.42,         // 高空扑翼滑翔（重力 0.42x）
        glideLift: 470,             // 空中按住可微抬升与高空连翻
        maxClimbVy: -250,           // 抬升垂速上限（防飞出大气层）
        maxGlideFallVy: 260,        // 松手滑翔下落限速
        maxCruiseAltitude: 480,     // 高空柔和升限 (px)
        jumpBonus: 70,
        flipSpeedScale: 1.06,
        maxHits: 1,
        shields: 1,
        maxPassengers: 0,
        allowedPassengers: [],
        canSmashRocks: false,
        canSmashCabins: false,
        color: '#f49836',
        accent: '#5ec9a3',
        desc: '高空扑翼滑翔（0.42× 重力），空中按住微抬升兼连周后空翻'
      },
      jeep: {
        id: 'jeep',
        name: '奶黄越野车',
        alias: '雪地摩托',
        speedBonus: 210,            // 提速 +210
        gravityScale: 1.04,
        glideLift: 0,
        jumpBonus: 28,
        flipSpeedScale: 0.90,
        maxHits: 1,                 // 自身 1 层 + 最多 3 位叠罗汉伙伴护盾
        shields: 1,
        maxPassengers: 3,           // 满编叠罗汉：奶鱼 + 长条奶蛙 + 始祖鸟
        allowedPassengers: ['fish', 'longfrog', 'bird'],
        canSmashRocks: true,        // 撞石头直接粉碎
        canSmashCabins: true,
        color: '#ffc82c',
        accent: '#3e352b',
        desc: '提速 +210，满编叠罗汉多层护盾，撞石头直接粉碎'
      }
    },

    // 本地存储键
    STORAGE: {
      recordsKey: 'naiwa_slope_records_v1',
      muteKey: 'naiwa_slope_muted_v1'
    },

    // 生态配色（供渲染器/实体无缝调用）
    BIOMES: [
      {
        id: 'morning_pine',
        name: '晨光松林',
        startM: 0,
        endM: 1500,
        palette: {
          skyTop: '#6ec6e8',
          skyMid: '#b9e8dd',
          skyBottom: '#fff3cf',
          farMountain: '#6fa09c',
          midHill: '#4c8866',
          groundTop: '#78c264',
          groundEdge: '#5ca34d',
          groundSoil: '#6e4c30',
          groundDeep: '#4a311e'
        }
      },
      {
        id: 'autumn_maple',
        name: '秋叶红枫谷',
        startM: 1500,
        endM: 3500,
        palette: {
          skyTop: '#5d98c4',
          skyMid: '#f2c58a',
          skyBottom: '#ffe6b8',
          farMountain: '#9c7874',
          midHill: '#b8683c',
          groundTop: '#e39a42',
          groundEdge: '#c26f27',
          groundSoil: '#754124',
          groundDeep: '#4c2614'
        }
      },
      {
        id: 'sunset_ancient',
        name: '夕阳古林',
        startM: 3500,
        endM: Infinity,
        palette: {
          skyTop: '#3c2e66',
          skyMid: '#c4565e',
          skyBottom: '#ffae57',
          farMountain: '#573a5e',
          midHill: '#6c384a',
          groundTop: '#9c6e46',
          groundEdge: '#734932',
          groundSoil: '#4a2b25',
          groundDeep: '#2b1718'
        }
      }
    ]
  };

  /**
   * 规范化坐骑 ID（兼容新旧别名，统一映射到 fish / longfrog / bird / jeep）
   */
  NSConfig.normalizeMountId = function (mountId) {
    if (!mountId || mountId === 'none') return null;
    var s = String(mountId).toLowerCase();
    if (s === 'fish' || s === 'milk_fish' || s === 'milkfish' || s === 'penguin') return 'fish';
    if (s === 'longfrog' || s === 'long_frog' || s === 'long_naiwa' || s === 'yeti') return 'longfrog';
    if (s === 'bird' || s === 'archaeopteryx' || s === 'eagle') return 'bird';
    if (s === 'jeep' || s === 'yellow_atv' || s === 'atv' || s === 'snowmobile') return 'jeep';
    return null;
  };

  /**
   * 按坐骑 ID 读取配置
   */
  NSConfig.getMount = function (mountId) {
    var key = NSConfig.normalizeMountId(mountId);
    return key ? (NSConfig.MOUNTS[key] || null) : null;
  };

  /**
   * 按距离（米）获取所在生态
   */
  NSConfig.getBiomeByDistance = function (distanceM) {
    var d = Math.max(0, Number(distanceM) || 0);
    var list = NSConfig.BIOMES;
    for (var i = list.length - 1; i >= 0; i--) {
      if (d >= list[i].startM) return list[i];
    }
    return list[0];
  };

  global.NSConfig = NSConfig;
})(typeof window !== 'undefined' ? window : globalThis);
