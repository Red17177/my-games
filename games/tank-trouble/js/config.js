(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});

  TT.Config = {
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.05,

    // 迷宫尺寸预设（cols x rows，每个格子对应像素大小）
    MAZE_SIZES: {
      compact: { cols: 8, rows: 6, cellSize: 96, wallThickness: 8, extraOpenRatio: 0.24 },
      standard: { cols: 11, rows: 7, cellSize: 84, wallThickness: 8, extraOpenRatio: 0.26 },
      large: { cols: 13, rows: 9, cellSize: 72, wallThickness: 7, extraOpenRatio: 0.28 }
    },

    // 坦克物理与手感参数
    TANK: {
      radius: 15,
      bodyLength: 32,
      bodyWidth: 24,
      barrelLength: 23,
      barrelWidth: 6,
      forwardSpeed: 158,
      backwardSpeed: 108,
      turnSpeed: 3.35,        // rad/s
      defaultMaxBullets: 5,
      defaultCooldown: 0.24,  // s
      recoilKick: 4.5,
      trackSpacing: 9
    },

    // 回合与道具节奏
    ROUND: {
      endGraceSeconds: 3.1,   // 仅剩 1 人后的残局缓冲（允许反弹弹同归于尽）
      bannerDuration: 2.0,
      pickupSpawnInterval: 6.5,
      pickupInitialDelay: 3.0,
      pickupMaxCount: 4,
      pickupRadius: 15,
      pickupLifetime: 26
    },

    // 玩家与 AI 配色方案
    PALETTES: [
      {
        id: 'p1',
        name: 'PLAYER 1',
        primary: '#00f0ff',
        secondary: '#064e63',
        glow: 'rgba(0, 240, 255, 0.55)',
        barrel: '#b8fcff'
      },
      {
        id: 'p2',
        name: 'PLAYER 2',
        primary: '#ff2e93',
        secondary: '#6b103f',
        glow: 'rgba(255, 46, 147, 0.55)',
        barrel: '#ffc2df'
      },
      {
        id: 'ai1',
        name: 'AI-VIPER',
        primary: '#ffb800',
        secondary: '#664800',
        glow: 'rgba(255, 184, 0, 0.52)',
        barrel: '#ffebb3'
      },
      {
        id: 'ai2',
        name: 'AI-PHANTOM',
        primary: '#39ff7a',
        secondary: '#0f5c2b',
        glow: 'rgba(57, 255, 122, 0.52)',
        barrel: '#c6ffd9'
      }
    ],

    // 武器系统参数（含默认弹 + 4 种特殊道具武器）
    WEAPONS: {
      normal: {
        id: 'normal',
        name: '标准穿甲弹',
        shortName: 'STD',
        color: '#e2f4ff',
        accent: '#00f0ff',
        speed: 315,
        radius: 4.2,
        lifetime: 9.2,
        maxBounces: 12,
        selfArmDelay: 0.14,
        cooldown: 0.24,
        ammo: Infinity
      },
      laser: {
        id: 'laser',
        name: '反弹激光炮',
        shortName: 'LASER',
        color: '#ff2e63',
        accent: '#ff7096',
        maxBounces: 5,
        maxLength: 1450,
        beamDuration: 0.32,
        cooldown: 0.45,
        ammo: 1
      },
      frag: {
        id: 'frag',
        name: '破片散弹炮',
        shortName: 'FRAG',
        color: '#ff9f1c',
        accent: '#ffd166',
        speed: 255,
        radius: 6.2,
        fuseTime: 1.55,
        maxBounces: 4,
        shardCount: 11,
        shardSpeed: 345,
        shardRadius: 3.1,
        shardLifetime: 2.4,
        shardBounces: 4,
        selfArmDelay: 0.18,
        cooldown: 0.4,
        ammo: 2
      },
      missile: {
        id: 'missile',
        name: '迷宫追踪导弹',
        shortName: 'HOMING',
        color: '#c084fc',
        accent: '#e9d5ff',
        speed: 228,
        turnSpeed: 5.8,
        radius: 5.5,
        lifetime: 10.0,
        maxBounces: 6,
        lockDelay: 0.45,
        repathInterval: 0.22,
        selfArmDelay: 0.35,
        cooldown: 0.45,
        ammo: 1
      },
      gatling: {
        id: 'gatling',
        name: '高速连发机枪',
        shortName: 'GATLING',
        color: '#39ff7a',
        accent: '#a7ffcb',
        speed: 390,
        radius: 3.0,
        lifetime: 3.6,
        maxBounces: 3,
        spread: 0.14,
        selfArmDelay: 0.14,
        cooldown: 0.075,
        ammo: 18
      }
    },

    // 道具箱可刷出的特殊武器池
    PICKUP_POOL: ['laser', 'frag', 'missile', 'gatling'],

    // AI 难度参数
    AI_PROFILES: {
      casual: {
        thinkInterval: 0.22,
        aimJitter: 0.16,
        fireCooldownScale: 1.45,
        dodgeSkill: 0.45,
        bounceShotChance: 0.35,
        pickupDesire: 0.5
      },
      tactical: {
        thinkInterval: 0.12,
        aimJitter: 0.075,
        fireCooldownScale: 1.05,
        dodgeSkill: 0.8,
        bounceShotChance: 0.72,
        pickupDesire: 0.78
      },
      ace: {
        thinkInterval: 0.07,
        aimJitter: 0.03,
        fireCooldownScale: 0.85,
        dodgeSkill: 0.98,
        bounceShotChance: 0.94,
        pickupDesire: 0.92
      }
    }
  };
})(window);
