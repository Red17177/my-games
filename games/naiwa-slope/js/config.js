(function (global) {
  'use strict';

  var DEG_TO_RAD = Math.PI / 180;
  var SAFE_LANDING_ANGLE_DEG = 48;

  /**
   * 奶蛙大滑坡全局数值配置（挂载 window.SlopeConfig）
   * 涵盖画布参数、物理常量、4 种坐骑属性、3 大森林生态区间与连击/泥石流数值。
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

    // 核心物理常量
    PHYSICS: {
      gravity: 1180,                         // 基础重力 (px/s^2)
      baseSpeed: 320,                        // 起步/基础下滑速度 (px/s)
      minSpeed: 185,                         // 最低滑行速度 (px/s)
      maxSpeed: 840,                         // 常规加速上限 (px/s)
      maxBoostSpeed: 1080,                   // 最高加速（火焰狂飙/连翻叠速上限, px/s）
      slopeGravityAccel: 460,                // 沿下坡切线的重力加速度系数
      uphillDrag: 260,                       // 上坡阻力
      groundDrag: 26,                        // 地面常规阻尼 (px/s^2)
      airDrag: 10,                           // 空中微弱阻力 (px/s^2)

      // 跳跃与手感缓冲
      jumpVelocity: 515,                     // 起跳初速度 (px/s)
      jumpHoldGravityScale: 0.78,            // 长按时轻度浮空重力系数
      coyoteTime: 0.11,                      // 土狼时间 (s)
      jumpBufferTime: 0.12,                  // 跳跃预输入缓冲 (s)

      // 后空翻与着陆判定
      backflipAngularSpeed: 6.8,             // 后空翻角速度 (rad/s, 约 390°/s)
      backflipDegPerSec: 390,                // 后空翻角速度 (°/s)
      backflipCompleteDeg: 315,              // 视为完成一圈后空翻的角度阈值 (°)
      safeLandingAngleDeg: SAFE_LANDING_ANGLE_DEG,               // 着陆宽容角度 ±48°
      safeLandingAngleRad: SAFE_LANDING_ANGLE_DEG * DEG_TO_RAD,  // 着陆宽容弧度

      // 落地加速与摔倒爬起机制
      landingBoostSpeed: 150,                // 稳落后空翻瞬时加速增量 (px/s)
      landingBoostDuration: 1.65,            // 落地加速维持时长 (s)
      tumbleFriction: 270,                   // 摔倒滑滚减速 (px/s^2)
      tumbleRecoverTaps: 5,                  // 摔倒后狂点爬起所需次数
      tumbleTapProgress: 0.22,               // 每次狂点增加的起身进度 (0~1)
      tumbleAutoRecoverSec: 2.6,             // 不点击时的自动起身兜底时长 (s)
      recoverInvulnSec: 1.15                 // 起身后短暂无敌保护时长 (s)
    },

    // 连击倍率（x1~x8）、得分与火焰狂飙
    COMBO: {
      minMultiplier: 1,
      maxMultiplier: 8,
      speedBonusPerTier: 0.045,              // 每提升 1x 倍率增加 4.5% 基础滑速
      flameTriggerMultiplier: 6,             // 达到 x6 或单次多圈后空翻触发「火焰狂飙!」
      flameDuration: 5.2,                    // 火焰狂飙持续时长 (s)
      flameSpeedMult: 1.26,                  // 火焰狂飙速度倍率
      comboDecaySec: 8.0,                    // 无得分动作后倍率回落间隔 (s)
      scorePerMeter: 2,
      scoreBeanBase: 25,
      scoreBackflipBase: 200,
      scoreCabinSmashBase: 360,
      scoreMountPickup: 150
    },

    // 泥石流追击系统
    MUDSLIDE: {
      startOffsetPx: -460,                   // 开局在黄色木屋后方的初始距离
      baseSpeed: 292,                        // 初始泥石流推进速度 (px/s)
      speedRampPer1000m: 28,                 // 每前进 1000m 泥石流提速量 (px/s)
      maxSpeed: 545,                         // 泥石流速度上限 (px/s)
      maxLagDistPx: 1380,                    // 橡胶筋最大落后距离，保持压迫感
      warningDistPx: 740,                    // 警示条开始明显升高的距离阈值 (px)
      dangerDistPx: 290,                     // 进入红色危急警示的距离阈值 (px)
      catchMarginPx: 22                      // 吞噬判定距离 (px)
    },

    // 徒步（无坐骑）基准参数
    BASE_RIDER: {
      id: 'none',
      name: '徒步滑雪',
      icon: '🏂',
      speedMult: 1.0,
      shields: 0,
      maxPassengers: 0,
      gravityScale: 1.0,
      glideFactor: 0.0,
      jumpMult: 1.0,
      flipSpeedMult: 1.0,
      canSmashRocks: false,
      canSmashCabins: false
    },

    // 4 种坐骑属性表
    MOUNT_ORDER: ['milk_fish', 'long_naiwa', 'archaeopteryx', 'yellow_atv'],
    MOUNTS: {
      milk_fish: {
        id: 'milk_fish',
        name: '奶鱼',
        icon: '🐟',
        color: '#6ec8ff',
        accent: '#fff6d6',
        speedMult: 1.22,                     // 速度倍率
        shields: 1,                          // 护盾层数
        maxPassengers: 0,                    // 最大载客数
        gravityScale: 0.94,                  // 重力系数
        glideFactor: 0.18,                   // 轻度空中滑翔系数
        jumpMult: 1.08,
        flipSpeedMult: 1.18,
        canSmashRocks: false,
        canSmashCabins: false,
        hasEngineAudio: false,
        minDistanceM: 70,
        spawnWeight: 36,
        desc: '贴地极速滑行、翻转敏捷，可挡一次撞石'
      },
      long_naiwa: {
        id: 'long_naiwa',
        name: '长条奶蛙',
        icon: '🦒',
        color: '#ffd94a',
        accent: '#e89a1c',
        speedMult: 1.18,
        shields: 2,
        maxPassengers: 2,
        gravityScale: 1.06,
        glideFactor: 0.06,
        jumpMult: 1.02,
        flipSpeedMult: 0.86,
        canSmashRocks: true,
        canSmashCabins: true,
        hasEngineAudio: false,
        minDistanceM: 220,
        spawnWeight: 28,
        desc: '双层护盾可载 2 位伙伴，高速直撞木屋与碎石'
      },
      archaeopteryx: {
        id: 'archaeopteryx',
        name: '始祖鸟',
        icon: '🦅',
        color: '#f49836',
        accent: '#5ec9a3',
        speedMult: 1.28,
        shields: 1,
        maxPassengers: 1,
        gravityScale: 0.48,
        glideFactor: 0.78,
        flapLift: 340,                       // 空中振翅升力 (px/s)
        jumpMult: 1.22,
        flipSpeedMult: 1.05,
        canSmashRocks: false,
        canSmashCabins: false,
        hasEngineAudio: false,
        minDistanceM: 420,
        spawnWeight: 22,
        desc: '超低重力展翅滑翔，长按空中借风高飞'
      },
      yellow_atv: {
        id: 'yellow_atv',
        name: '黄色越野车',
        icon: '🚜',
        color: '#ffc82c',
        accent: '#3e352b',
        speedMult: 1.44,
        shields: 3,
        maxPassengers: 3,
        gravityScale: 1.14,
        glideFactor: 0.04,
        jumpMult: 1.12,
        flipSpeedMult: 0.78,
        canSmashRocks: true,
        canSmashCabins: true,
        hasEngineAudio: true,
        minDistanceM: 680,
        spawnWeight: 14,
        desc: '3 层防滚护盾满载 3 客，引擎轰鸣碾压沿途障碍'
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
          baseAngleDeg: 13.0,
          minAngleDeg: 5.0,
          maxAngleDeg: 24.0,
          waveAmplitude: 58,
          waveLength: 520,
          secondaryAmp: 20,
          secondaryLen: 210,
          roughness: 0.24,
          rampChance: 0.28,
          rockDensity: 0.34,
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
          baseAngleDeg: 16.5,
          minAngleDeg: 6.0,
          maxAngleDeg: 31.0,
          waveAmplitude: 86,
          waveLength: 440,
          secondaryAmp: 30,
          secondaryLen: 185,
          roughness: 0.48,
          rampChance: 0.38,
          rockDensity: 0.56,
          cabinIntervalM: 380,
          speedScale: 1.12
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
          baseAngleDeg: 20.0,
          minAngleDeg: 8.0,
          maxAngleDeg: 38.0,
          waveAmplitude: 112,
          waveLength: 380,
          secondaryAmp: 40,
          secondaryLen: 165,
          roughness: 0.72,
          rampChance: 0.46,
          rockDensity: 0.78,
          cabinIntervalM: 440,
          speedScale: 1.25
        }
      }
    ],

    // 实体生成与碰撞参考尺寸
    ENTITIES: {
      beanArcMinCount: 4,
      beanArcMaxCount: 9,
      beanSpacingPx: 46,
      rockMinGapPx: 290,
      mountSpawnIntervalM: 210,
      cabinWidthPx: 148,
      cabinHeightPx: 108,
      cabinStartX: 280
    }
  };

  /**
   * 按 ID 获取坐骑配置；若为 'none' 或无效则返回 BASE_RIDER / null。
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
})(window);
