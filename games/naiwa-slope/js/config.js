(function (global) {
  'use strict';

  var DEG_TO_RAD = Math.PI / 180;
  var BACKFLIP_DEG_PER_SEC = 478;
  var SAFE_LANDING_ANGLE_DEG = 56;

  /**
   * 奶蛙大滑坡全局数值配置（挂载 window.SlopeConfig）
   * 1:1 复刻经典《滑雪大冒险》黄金手感参数、连续波浪滑道生态、坐骑属性与泥石流阶梯升温配置。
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

    // 本地存档键（严格保留）
    STORAGE: {
      recordsKey: 'naiwa_slope_records_v1',
      muteKey: 'naiwa_slope_muted_v1'
    },

    // 核心物理常量（《滑雪大冒险》黄金手感标定）
    PHYSICS: {
      gravity: 1260,                                                // 基础重力 (px/s^2)
      jumpVelocity: 625,                                            // 起跳初速度 (px/s)
      jumpHoldGravityScale: 0.82,                                   // 长按微浮空重力缩放
      coyoteTime: 0.13,                                             // 离坡土狼起跳宽容时间 (s)
      jumpBufferTime: 0.14,                                         // 跳跃预输入缓冲时间 (s)

      // 后空翻与着陆判定（转完 360° 约 0.686s，305°+ 安全着陆计满一圈，±56° 宽容着陆）
      backflipDegPerSec: BACKFLIP_DEG_PER_SEC,                      // 后空翻角速度 (°/s)
      backflipAngularSpeed: BACKFLIP_DEG_PER_SEC * DEG_TO_RAD,      // 后空翻角速度 (rad/s)
      backflipCompleteDeg: 305,                                     // 计满一圈后空翻的角度阈值 (°)
      safeLandingAngleDeg: SAFE_LANDING_ANGLE_DEG,                  // 安全着陆夹角宽容 ±56°
      safeLandingAngleRad: SAFE_LANDING_ANGLE_DEG * DEG_TO_RAD,     // 安全着陆夹角宽容 (rad)

      // 速度与坡面动力学
      baseSpeed: 390,                                               // 起步基础滑行速度 (px/s)
      minSpeed: 230,                                                // 最低滑行速度 (px/s)
      maxBaseSpeed: 560,                                            // 随距离递增的基础滑速上限 (px/s)
      maxSpeed: 560,                                                // 兼容别名：常规无火焰上限 (px/s)
      maxBoostSpeed: 840,                                           // 最高火焰/俯冲速度上限 (px/s)
      baseSpeedRampPer1000m: 42,                                    // 每前进 1000m 基础滑速增量 (px/s)
      slopeGravityAccel: 520,                                       // 沿下坡切线的重力加速系数
      uphillDrag: 210,                                              // 轻微上坡阻力
      groundDrag: 38,                                               // 地面常规阻尼 (px/s^2)
      airDrag: 10,                                                  // 空中微弱阻力 (px/s^2)

      // 落地加速与摔倒狂点起身
      landingBoostSpeed: 145,                                       // 后空翻稳落瞬时冲刺增量 (px/s)
      landingBoostDuration: 1.8,                                    // 基础喷火加速维持时长 (s)
      tumbleFriction: 300,                                          // 摔倒滚地减速 (px/s^2)
      tumbleRecoverTaps: 4,                                         // 狂点 3~4 下闪电起身参考
      tumbleTapProgress: 0.30,                                      // 每次狂点增加 30% 起身进度
      tumbleAutoRecoverSec: 2.0,                                    // 不点击自动起身兜底时长 (s)
      recoverInvulnSec: 0.9,                                        // 起身免再绊倒保护时长 (s)
      recoverBoostSpeed: 95,                                        // 起身瞬间冲刺加速增量 (+95 px/s)

      // 相机彻底水平不旋转
      cameraMinAngleDeg: 0,
      cameraMaxAngleDeg: 0
    },

    // 连击倍率（x1~x8）、火焰狂飙与金币加速槽
    COMBO: {
      minMultiplier: 1,
      maxMultiplier: 8,
      speedBonusPerTier: 0.036,                                     // 每提升 1x 倍率增加 3.6% 基础滑速
      comboDecaySec: 8.5,                                           // 无得分动作后倍率回落间隔 (s)
      boostMeterMax: 100,                                           // 金币加速槽上限
      boostMeterPerBean: 8,                                         // 每颗奶豆充能
      boostMeterPerArc: 28,                                         // 整串奶豆弧全收额外充能
      boostMeterPerCabin: 35,                                       // 撞破木屋充能
      flameTriggerMultiplier: 6,                                    // 达到 x6 或 3 连后空翻触发红焰狂飙
      flameDuration: 4.2,                                           // 红焰持续时长 (s)
      flameSpeedMult: 1.34,                                         // 红焰速度倍率
      scorePerMeter: 2,
      scoreBeanBase: 25,
      scoreBackflipBase: 200,
      scoreCabinSmashBase: 360,
      scoreMountPickup: 150
    },

    // 泥石流阶梯升温追击系统（0m: 0.88x -> 1000m: 0.96x -> 2500m: 1.01x -> 5000m+: 1.05x）
    MUDSLIDE: {
      startOffsetPx: -420,                                          // 开局泥石流初始落后距离 420px
      maxLagDistPx: 760,                                            // 橡皮筋最大拉开上限 760px
      warningDistPx: 460,                                           // 警示条开始升高的距离阈值 (px)
      dangerDistPx: 240,                                            // 红色危急警示距离阈值 (px)
      catchMarginPx: 24,                                            // 吞噬判定距离 (px)
      speedSteps: [
        { distM: 0, ratio: 0.88 },
        { distM: 1000, ratio: 0.96 },
        { distM: 2500, ratio: 1.01 },
        { distM: 5000, ratio: 1.05 }
      ],
      // 兼容旧字段引用
      speedRatio: 0.88,
      baseSpeed: 390 * 0.88,
      speedRampPer1000m: 42,
      maxSpeed: 560 * 1.05
    },

    // 徒步（无坐骑）基准参数
    BASE_RIDER: {
      id: 'none',
      name: '徒步滑雪',
      icon: '🏂',
      speedMult: 1.0,
      proneSpeedMult: 1.0,
      shields: 0,
      maxHits: 0,
      stamina: 0,
      maxPassengers: 0,
      allowedPassengers: [],
      gravityScale: 1.0,
      glideFactor: 0.0,
      jumpMult: 1.0,
      flipSpeedMult: 1.0,
      canSmashRocks: false,
      canSmashCabins: false,
      hasEngineAudio: false
    },

    // 4 种标准坐骑属性表（保留 4 个标准 ID：milk_fish / long_naiwa / archaeopteryx / yellow_atv）
    MOUNT_ORDER: ['milk_fish', 'long_naiwa', 'archaeopteryx', 'yellow_atv'],
    MOUNTS: {
      milk_fish: {
        id: 'milk_fish',
        name: '奶鱼',
        icon: '🐟',
        color: '#6ec8ff',
        accent: '#fff6d6',
        speedMult: 1.18,
        glideFactor: 0.22,
        gravityScale: 0.90,
        jumpMult: 1.08,
        flipSpeedMult: 1.12,
        maxPassengers: 0,
        allowedPassengers: [],
        canSmashRocks: false,
        canSmashCabins: false,
        hasEngineAudio: false,
        shields: 1,
        maxHits: 1,
        stamina: 1,
        minDistanceM: 70,
        spawnWeight: 36,
        desc: '轻盈贴坡疾滑（1.18×），空翻敏捷且自带 1 次坐骑护盾'
      },
      long_naiwa: {
        id: 'long_naiwa',
        name: '长条奶蛙',
        icon: '🦒',
        color: '#ffd94a',
        accent: '#e89a1c',
        speedMult: 1.26,
        proneSpeedMult: 1.22,
        glideFactor: 0.06,
        gravityScale: 1.02,
        jumpMult: 1.05,
        flipSpeedMult: 0.96,
        maxPassengers: 1,
        allowedPassengers: ['milk_fish', 'archaeopteryx'],
        canSmashRocks: true,
        canSmashCabins: true,
        hasEngineAudio: false,
        shields: 2,
        maxHits: 2,
        stamina: 2,
        minDistanceM: 200,
        spawnWeight: 28,
        desc: '二段护盾（先趴姿 1.22× 冲刺再甩落），可载 1 客并撞碎石块木屋'
      },
      archaeopteryx: {
        id: 'archaeopteryx',
        name: '始祖鸟',
        icon: '🦅',
        color: '#f49836',
        accent: '#5ec9a3',
        speedMult: 1.24,
        glideFactor: 0.72,
        gravityScale: 0.56,
        flapLift: 340,
        jumpMult: 1.16,
        flipSpeedMult: 1.04,
        maxPassengers: 0,
        allowedPassengers: [],
        canSmashRocks: false,
        canSmashCabins: false,
        hasEngineAudio: false,
        shields: 1,
        maxHits: 1,
        stamina: 1,
        minDistanceM: 380,
        spawnWeight: 22,
        desc: '长按滑翔拉升兼大回环后空翻，松手俯冲攒高速'
      },
      yellow_atv: {
        id: 'yellow_atv',
        name: '奶黄越野车',
        icon: '🚜',
        color: '#ffc82c',
        accent: '#3e352b',
        speedMult: 1.38,
        glideFactor: 0.05,
        gravityScale: 1.08,
        jumpMult: 1.08,
        flipSpeedMult: 0.90,
        maxPassengers: 3,
        allowedPassengers: ['milk_fish', 'long_naiwa', 'archaeopteryx'],
        canSmashRocks: true,
        canSmashCabins: true,
        hasEngineAudio: true,
        shields: 1,
        maxHits: 1,
        stamina: 1,
        minDistanceM: 620,
        spawnWeight: 14,
        desc: '满载 3 位伙伴的多层护盾狂飙神车（1.38×），横扫障碍与木屋'
      }
    },

    // 3 大森林生态区间（0~1500m、1500~3500m、3500m+）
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
          baseAngleDeg: 17.0,
          minAngleDeg: -4.0,
          maxAngleDeg: 27.5,
          waveAmplitude: 28,
          waveLength: 640,
          secondaryAmp: 12,
          secondaryLen: 300,
          roughness: 0.22,
          rampChance: 0.34,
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
          baseAngleDeg: 18.8,
          minAngleDeg: -5.0,
          maxAngleDeg: 29.0,
          waveAmplitude: 34,
          waveLength: 590,
          secondaryAmp: 14,
          secondaryLen: 275,
          roughness: 0.36,
          rampChance: 0.42,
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
          baseAngleDeg: 20.2,
          minAngleDeg: -5.5,
          maxAngleDeg: 30.5,
          waveAmplitude: 38,
          waveLength: 550,
          secondaryAmp: 16,
          secondaryLen: 250,
          roughness: 0.48,
          rampChance: 0.48,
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
      mountGapMinPx: 900,
      mountGapMaxPx: 1450,
      maxActiveWildMounts: 2,
      earlyGuaranteeMinM: 160,
      earlyGuaranteeMaxM: 260,
      mountSpawnIntervalM: 65,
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
