(function (global) {
  'use strict';

  var DEG_TO_RAD = Math.PI / 180;
  var SAFE_LANDING_ANGLE_DEG = 46;
  var BACKFLIP_DEG_PER_SEC = 275;

  /**
   * 奶蛙大滑坡全局数值配置（挂载 window.SlopeConfig）
   * 涵盖画布参数、克制化物理常量、有限耐久坐骑属性、3 大森林生态区间与泥石流追击数值。
   */
  var SlopeConfig = {
    GAME_ID: 'naiwa-slope',
    GAME_TITLE: '奶蛙大滑坡',

    // 画布逻辑尺寸与帧率/DPR 规范
    CANVAS: {
      logicalWidth: 960,
      logicalHeight: 540,
      targetFps: 60,
      maxDt: 0.05,
      maxDprDesktop: 2,
      maxDprMobile: 1.5,
      pixelsPerMeter: 18
    },

    // 本地存档键
    STORAGE: {
      recordsKey: 'naiwa_slope_records_v1',
      muteKey: 'naiwa_slope_muted_v1'
    },

    // 核心物理常量（对标经典《滑雪大冒险》黄金节奏）
    PHYSICS: {
      gravity: 1320,                         // 基础重力 (px/s^2)
      baseSpeed: 355,                        // 起步基础滑行速度 (px/s)
      minSpeed: 210,                         // 最低滑行速度 (px/s)
      maxBaseSpeed: 460,                     // 随距离递增的基础速度上限 (px/s)
      maxSpeed: 460,                         // 常规无火焰滑行速度上限 (px/s)
      maxBoostSpeed: 660,                    // 最高火焰加速上限 (px/s)
      baseSpeedRampPer1000m: 36,             // 每前进 1000m 基础滑速增量 (px/s，上限 460)
      slopeGravityAccel: 340,                // 沿下坡切线的重力加速度系数
      uphillDrag: 240,                       // 上坡阻力
      groundDrag: 42,                        // 地面常规阻尼 (px/s^2)
      airDrag: 12,                           // 空中微弱阻力 (px/s^2)

      // 跳跃与手感缓冲
      jumpVelocity: 565,                     // 起跳初速度 (px/s)
      jumpHoldGravityScale: 0.86,            // 长按时轻度浮空重力系数
      coyoteTime: 0.12,                      // 离崖土狼起跳宽容时间 (s)
      jumpBufferTime: 0.12,                  // 跳跃预输入缓冲 (s)

      // 后空翻与着陆判定（短跳不够翻一圈，大坡/断崖/跳台才可翻 1~2 圈）
      backflipDegPerSec: BACKFLIP_DEG_PER_SEC,                      // 后空翻角速度 (°/s)
      backflipAngularSpeed: BACKFLIP_DEG_PER_SEC * DEG_TO_RAD,      // 后空翻角速度 (rad/s, ~4.80)
      backflipCompleteDeg: 330,                                     // 视为完成一圈后空翻的角度阈值 (°)
      safeLandingAngleDeg: SAFE_LANDING_ANGLE_DEG,                  // 着陆宽容角度 ±46°
      safeLandingAngleRad: SAFE_LANDING_ANGLE_DEG * DEG_TO_RAD,     // 着陆宽容弧度

      // 相机防眩晕旋转角限制
      cameraMinAngleDeg: -8,                 // 相机最小仰角 (°)
      cameraMaxAngleDeg: 10,                 // 相机最大俯角 (°)

      // 落地加速与摔倒爬起保护机制
      landingBoostSpeed: 115,                // 稳落后空翻瞬时加速增量 (px/s)
      landingBoostDuration: 1.5,             // 落地加速维持时长 (s)
      tumbleFriction: 270,                   // 摔倒滑滚减速 (px/s^2)
      tumbleRecoverTaps: 4,                  // 摔倒后快速连点爬起所需次数（~0.45s 爬起）
      tumbleTapProgress: 0.28,               // 每次狂点增加的起身进度 (0~1)
      tumbleAutoRecoverSec: 2.2,             // 不点击时的自动起身兜底时长 (s)
      recoverInvulnSec: 0.8,                 // 起身瞬间免再绊倒保护时长 (s)
      recoverBoostSpeed: 60                  // 起身瞬间加速推力增量 (+60 px/s 回到安全巡航速)
    },

    // 连击倍率（x1~x8）、得分与火焰狂飙
    COMBO: {
      minMultiplier: 1,
      maxMultiplier: 8,
      speedBonusPerTier: 0.032,              // 每提升 1x 倍率增加 3.2% 基础滑速
      flameTriggerMultiplier: 6,             // 达到 x6 或单次多圈后空翻触发「火焰狂飙!」
      flameDuration: 4.6,                    // 火焰狂飙持续时长 (s)
      flameSpeedMult: 1.26,                  // 火焰狂飙速度倍率（受 660 px/s 硬上限约束）
      comboDecaySec: 7.5,                    // 无得分动作后倍率回落间隔 (s)
      scorePerMeter: 2,
      scoreBeanBase: 25,
      scoreBackflipBase: 200,
      scoreCabinSmashBase: 360,
      scoreMountPickup: 150
    },

    // 泥石流分段追击系统（0~350m 0.90x 热身 -> 350~1200m 1.00x 标准 -> 1200m+ 1.03x 冲刺）
    MUDSLIDE: {
      startOffsetPx: -460,                   // 开局泥石流初始落后距离 460px
      warmupEndM: 350,                       // 新手热身段终点 (m)
      standardEndM: 1200,                    // 标准竞速段终点 (m)
      sprintRampSpanM: 800,                  // 1200m 后平滑拉满至 1.03x 的过渡区间 (m)
      warmupSpeedRatio: 0.90,                // 0 ~ 350m 常驻移速 = 基础滑速 * 0.90
      standardSpeedRatio: 1.00,              // 350 ~ 1200m 平滑过渡到 基础滑速 * 1.00
      sprintSpeedRatio: 1.03,                // 1200m+ 平滑升至 基础滑速 * 1.03
      speedRatio: 0.90,                      // 起步默认倍率
      baseSpeed: 319.5,                      // 初始泥石流推进速度 (355 * 0.90 px/s)
      speedRampPer1000m: 36,                 // 随基础滑速同步递增参考
      maxSpeed: 473.8,                       // 泥石流高压段基础速度上限参考 (460 * 1.03 px/s)
      maxLagDistPx: 680,                     // 橡皮筋最大拉开上限 680px
      warningDistPx: 420,                    // 警示条开始升高的距离阈值 (px)
      dangerDistPx: 220,                     // 进入红色危急警示的距离阈值 (px)
      catchMarginPx: 22                      // 吞噬判定距离 (px)
    },

    // 徒步（无坐骑）基准参数
    BASE_RIDER: {
      id: 'none',
      name: '徒步滑雪',
      icon: '🏂',
      speedMult: 1.0,
      shields: 0,
      maxHits: 0,
      stamina: 0,
      maxPassengers: 0,
      gravityScale: 1.0,
      glideFactor: 0.0,
      jumpMult: 1.0,
      flipSpeedMult: 1.0,
      canSmashRocks: false,
      canSmashCabins: false
    },

    // 4 种坐骑属性表（克制化速度倍率 + 有限体力/受击次数，不再永久无敌）
    MOUNT_ORDER: ['milk_fish', 'long_naiwa', 'archaeopteryx', 'yellow_atv'],
    MOUNTS: {
      milk_fish: {
        id: 'milk_fish',
        name: '奶鱼',
        icon: '🐟',
        color: '#6ec8ff',
        accent: '#fff6d6',
        speedMult: 1.18,                     // 克制速度倍率 1.18x
        shields: 1,                          // 有限耐久：1 次受击
        maxHits: 1,
        stamina: 1,
        maxPassengers: 0,                    // 最大载客数
        gravityScale: 0.94,                  // 重力系数
        glideFactor: 0.16,                   // 轻度空中滑翔系数
        jumpMult: 1.06,
        flipSpeedMult: 1.10,
        canSmashRocks: false,
        canSmashCabins: false,
        hasEngineAudio: false,
        minDistanceM: 70,
        spawnWeight: 36,
        desc: '贴地灵巧滑行（1.18×），拥有 1 次受击护盾'
      },
      long_naiwa: {
        id: 'long_naiwa',
        name: '长条奶蛙',
        icon: '🦒',
        color: '#ffd94a',
        accent: '#e89a1c',
        speedMult: 1.25,                     // 克制速度倍率 1.25x
        shields: 2,                          // 有限耐久：2 次受击
        maxHits: 2,
        stamina: 2,
        maxPassengers: 1,
        gravityScale: 1.04,
        glideFactor: 0.06,
        jumpMult: 1.02,
        flipSpeedMult: 0.92,
        canSmashRocks: false,                // 不再永久无敌，撞石/落崖消耗受击次数
        canSmashCabins: true,
        hasEngineAudio: false,
        minDistanceM: 220,
        spawnWeight: 28,
        desc: '双层体力（2 次受击），可载 1 位伙伴并冲破木屋'
      },
      archaeopteryx: {
        id: 'archaeopteryx',
        name: '始祖鸟',
        icon: '🦅',
        color: '#f49836',
        accent: '#5ec9a3',
        speedMult: 1.22,                     // 克制速度倍率 1.22x
        shields: 1,                          // 有限耐久：1 次受击
        maxHits: 1,
        stamina: 1,
        maxPassengers: 0,
        gravityScale: 0.50,
        glideFactor: 0.76,
        flapLift: 360,                       // 空中振翅升力 (px/s)
        jumpMult: 1.18,
        flipSpeedMult: 1.02,
        canSmashRocks: false,
        canSmashCabins: false,
        hasEngineAudio: false,
        minDistanceM: 420,
        spawnWeight: 22,
        desc: '低重力展翅飞越断崖（1.22×），拥有 1 次受击护盾'
      },
      yellow_atv: {
        id: 'yellow_atv',
        name: '奶黄越野车',
        icon: '🚜',
        color: '#ffc82c',
        accent: '#3e352b',
        speedMult: 1.38,                     // 克制速度倍率 1.38x
        shields: 3,                          // 有限耐久：3 次受击
        maxHits: 3,
        stamina: 3,
        maxPassengers: 2,
        gravityScale: 1.12,
        glideFactor: 0.04,
        jumpMult: 1.08,
        flipSpeedMult: 0.85,
        canSmashRocks: false,                // 有限 3 次防滚护盾，不再永久无敌
        canSmashCabins: true,
        hasEngineAudio: true,
        minDistanceM: 680,
        spawnWeight: 14,
        desc: '3 次防滚耐久满载 2 客（1.38×），强力冲刺但仍需避开深渊'
      }
    },

    // 3 大森林生态区间（0~1500m、1500~3500m、3500m+），主坡度控制在 14°~20°
    BIOMES: [
      {
        id: 'morning_pine',
        name: '晨光松林',
        icon: '🌲',
        startM: 0,
        endM: 1500,
        palette: {
          skyTop: '#6ec6e8',
          skyMid: '#b9e8dd',
          skyBottom: '#fff3cf',
          sunColor: '#fff6b3',
          sunGlow: 'rgba(255, 240, 166, 0.42)',
          mistColor: 'rgba(232, 248, 236, 0.5)',
          farMountain: '#6fa09c',
          midHill: '#4c8866',
          treeFar: '#2e6a4a',
          treeNear: '#215338',
          groundTop: '#78c264',
          groundEdge: '#5ca34d',
          groundSoil: '#6e4c30',
          groundDeep: '#4a311e',
          rockLight: '#9ca8a4',
          rockDark: '#5b6764',
          cabinWall: '#f4c542',
          cabinRoof: '#b85c28',
          particleColor: '#d9f7b5'
        },
        slope: {
          baseAngleDeg: 15.5,
          minAngleDeg: 14.0,
          maxAngleDeg: 18.5,
          waveAmplitude: 24,
          waveLength: 680,
          secondaryAmp: 10,
          secondaryLen: 310,
          roughness: 0.20,
          rampChance: 0.30,
          rockDensity: 0.32,
          cabinIntervalM: 320,
          speedScale: 1.0
        }
      },
      {
        id: 'autumn_maple',
        name: '秋叶红枫谷',
        icon: '🍁',
        startM: 1500,
        endM: 3500,
        palette: {
          skyTop: '#5d98c4',
          skyMid: '#f2c58a',
          skyBottom: '#ffe6b8',
          sunColor: '#ffe08a',
          sunGlow: 'rgba(255, 198, 102, 0.46)',
          mistColor: 'rgba(255, 224, 178, 0.44)',
          farMountain: '#9c7874',
          midHill: '#b8683c',
          treeFar: '#c74c2c',
          treeNear: '#8f2d1e',
          groundTop: '#e39a42',
          groundEdge: '#c26f27',
          groundSoil: '#754124',
          groundDeep: '#4c2614',
          rockLight: '#a68c7c',
          rockDark: '#634d42',
          cabinWall: '#f2ba3d',
          cabinRoof: '#8f321e',
          particleColor: '#ff7b3b'
        },
        slope: {
          baseAngleDeg: 17.0,
          minAngleDeg: 14.5,
          maxAngleDeg: 19.5,
          waveAmplitude: 30,
          waveLength: 620,
          secondaryAmp: 12,
          secondaryLen: 280,
          roughness: 0.34,
          rampChance: 0.38,
          rockDensity: 0.50,
          cabinIntervalM: 380,
          speedScale: 1.08
        }
      },
      {
        id: 'sunset_ancient',
        name: '夕阳古林',
        icon: '🌅',
        startM: 3500,
        endM: Infinity,
        palette: {
          skyTop: '#3c2e66',
          skyMid: '#c4565e',
          skyBottom: '#ffae57',
          sunColor: '#ffcf6b',
          sunGlow: 'rgba(255, 140, 74, 0.5)',
          mistColor: 'rgba(255, 168, 107, 0.34)',
          farMountain: '#573a5e',
          midHill: '#6c384a',
          treeFar: '#3d2a42',
          treeNear: '#261b2e',
          groundTop: '#9c6e46',
          groundEdge: '#734932',
          groundSoil: '#4a2b25',
          groundDeep: '#2b1718',
          rockLight: '#7b6878',
          rockDark: '#423545',
          cabinWall: '#e6a832',
          cabinRoof: '#6e2a2a',
          particleColor: '#ffd975'
        },
        slope: {
          baseAngleDeg: 18.2,
          minAngleDeg: 15.0,
          maxAngleDeg: 20.0,
          waveAmplitude: 34,
          waveLength: 560,
          secondaryAmp: 14,
          secondaryLen: 250,
          roughness: 0.46,
          rampChance: 0.44,
          rockDensity: 0.66,
          cabinIntervalM: 440,
          speedScale: 1.15
        }
      }
    ],

    // 实体生成与碰撞参考尺寸
    ENTITIES: {
      beanArcMinCount: 4,
      beanArcMaxCount: 9,
      beanSpacingPx: 46,
      friendlyZoneEndM: 220,
      friendlyObstacleGapMinPx: 520,
      friendlyObstacleGapMaxPx: 700,
      obstacleGapMinPx: 360,
      obstacleGapMaxPx: 560,
      rockMinGapPx: 360,
      mountGapMinPx: 950,
      mountGapMaxPx: 1500,
      maxActiveWildMounts: 1,
      earlyGuaranteeMinM: 180,
      earlyGuaranteeMaxM: 280,
      mountSpawnIntervalM: 70,
      cabinWidthPx: 148,
      cabinHeightPx: 108,
      cabinStartX: 280
    }
  };

  /**
   * 按 ID 获取坐骑配置；若为 'none' 或无效则返回 null。
   */
  SlopeConfig.getMount = function (mountId) {
    if (!mountId || mountId === 'none') return null;
    return SlopeConfig.MOUNTS[mountId] || null;
  };

  /**
   * 获取当前有效操控参数（有坐骑返回坐骑，否则返回徒步基准）。
   */
  SlopeConfig.getActiveRiderSpec = function (mountId) {
    return SlopeConfig.MOUNTS[mountId] || SlopeConfig.BASE_RIDER;
  };

  /**
   * 根据滑行距离（米）获取所在生态区间。
   */
  SlopeConfig.getBiomeByDistance = function (distanceM) {
    var d = Math.max(0, Number(distanceM) || 0);
    var biomes = SlopeConfig.BIOMES;
    for (var i = biomes.length - 1; i >= 0; i--) {
      if (d >= biomes[i].startM) {
        return biomes[i];
      }
    }
    return biomes[0];
  };

  /**
   * 获取当前生态区间及过渡进度（供渲染器在 1500m / 3500m 附近做平滑配色插值）。
   */
  SlopeConfig.getBiomeTransition = function (distanceM, blendWindowM) {
    var d = Math.max(0, Number(distanceM) || 0);
    var win = typeof blendWindowM === 'number' && blendWindowM > 0 ? blendWindowM : 160;
    var biomes = SlopeConfig.BIOMES;
    var idx = 0;
    for (var i = biomes.length - 1; i >= 0; i--) {
      if (d >= biomes[i].startM) {
        idx = i;
        break;
      }
    }
    var current = biomes[idx];
    var next = biomes[idx + 1] || null;
    var blend = 0;
    if (next && isFinite(current.endM)) {
      var remain = current.endM - d;
      if (remain < win) {
        blend = Math.max(0, Math.min(1, 1 - remain / win));
      }
    }
    return {
      index: idx,
      biome: current,
      nextBiome: next,
      blend: blend
    };
  };

  global.SlopeConfig = SlopeConfig;
})(typeof window !== 'undefined' ? window : globalThis);
