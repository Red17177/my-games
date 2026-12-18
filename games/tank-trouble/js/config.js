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

    // 1v1 AI 单挑 6 档固定难度与专属配色（九局五胜，顺序固定）
    DUEL_TIERS: [
      {
        id: 'doubao',
        tier: 1,
        name: 'Doubao',
        title: 'Lv.1 萌新哨兵',
        colorLabel: '红',
        colorHex: '#ff3b3b',
        badge: '🔴',
        desc: '基础巡逻与直视瞄准，适合热身熟悉反弹手感',
        targetScore: 5,
        palette: {
          id: 'ai_doubao',
          name: 'Doubao',
          primary: '#ff3b3b',
          secondary: '#6b1018',
          glow: 'rgba(255, 59, 59, 0.58)',
          barrel: '#ffb3b3'
        }
      },
      {
        id: 'deepseek',
        tier: 2,
        name: 'DeepSeek',
        title: 'Lv.2 推演先锋',
        colorLabel: '蓝',
        colorHex: '#3b82f6',
        badge: '🔵',
        desc: '开始预判走位与墙壁单次反弹，主动规避来袭弹道',
        targetScore: 5,
        palette: {
          id: 'ai_deepseek',
          name: 'DeepSeek',
          primary: '#3b82f6',
          secondary: '#12306b',
          glow: 'rgba(59, 130, 246, 0.58)',
          barrel: '#bfdbfe'
        }
      },
      {
        id: 'grok',
        tier: 3,
        name: 'Grok',
        title: 'Lv.3 突袭猎手',
        colorLabel: '绿',
        colorHex: '#22c55e',
        badge: '🟢',
        desc: '高机动抢夺武器箱，擅长拐角卡位与连续反弹压制',
        targetScore: 5,
        palette: {
          id: 'ai_grok',
          name: 'Grok',
          primary: '#22c55e',
          secondary: '#0d4a26',
          glow: 'rgba(34, 197, 94, 0.58)',
          barrel: '#bbf7d0'
        }
      },
      {
        id: 'gemini',
        tier: 4,
        name: 'Gemini',
        title: 'Lv.4 弹道大师',
        colorLabel: '紫',
        colorHex: '#a855f7',
        badge: '🟣',
        desc: '双次反弹狙击解算 + 极速弹幕闪避，失误极低',
        targetScore: 5,
        palette: {
          id: 'ai_gemini',
          name: 'Gemini',
          primary: '#a855f7',
          secondary: '#42166b',
          glow: 'rgba(168, 85, 247, 0.62)',
          barrel: '#e9d5ff'
        }
      },
      {
        id: 'claude',
        tier: 5,
        name: 'Claude',
        title: 'Lv.5 战术宗师',
        colorLabel: '橙',
        colorHex: '#f97316',
        badge: '🟠',
        desc: '超高频弹道推演、双反射预判狙杀与零自伤控场',
        targetScore: 5,
        palette: {
          id: 'ai_claude',
          name: 'Claude',
          primary: '#f97316',
          secondary: '#6b2c0a',
          glow: 'rgba(249, 115, 22, 0.62)',
          barrel: '#fed7aa'
        }
      },
      {
        id: 'gpt',
        tier: 6,
        name: 'GPT',
        title: 'Lv.6 不可战胜',
        colorLabel: '黑',
        colorHex: '#181c24',
        badge: '⚫',
        desc: '全帧 60Hz 弹道预判 + 三次折射必杀 + 极速微操规避',
        targetScore: 5,
        palette: {
          id: 'ai_gpt',
          name: 'GPT',
          primary: '#161b26',
          secondary: '#05070c',
          rim: '#f1f5f9',
          labelColor: '#f8fafc',
          glow: 'rgba(241, 245, 249, 0.72)',
          barrel: '#cbd5e1',
          isBlackBoss: true
        }
      }
    ],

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
      },
      doubao: {
        thinkInterval: 0.24,
        aimJitter: 0.17,
        fireCooldownScale: 1.5,
        dodgeSkill: 0.42,
        bounceShotChance: 0.28,
        pickupDesire: 0.48,
        maxBounceSearch: 1
      },
      deepseek: {
        thinkInterval: 0.16,
        aimJitter: 0.105,
        fireCooldownScale: 1.18,
        dodgeSkill: 0.68,
        bounceShotChance: 0.56,
        pickupDesire: 0.66,
        maxBounceSearch: 1
      },
      grok: {
        thinkInterval: 0.105,
        aimJitter: 0.06,
        fireCooldownScale: 0.96,
        dodgeSkill: 0.84,
        bounceShotChance: 0.8,
        pickupDesire: 0.82,
        maxBounceSearch: 1
      },
      gemini: {
        thinkInterval: 0.065,
        aimJitter: 0.028,
        fireCooldownScale: 0.82,
        dodgeSkill: 0.95,
        bounceShotChance: 0.94,
        pickupDesire: 0.92,
        maxBounceSearch: 2
      },
      claude: {
        thinkInterval: 0.032,
        aimJitter: 0.01,
        fireCooldownScale: 0.72,
        dodgeSkill: 0.99,
        bounceShotChance: 0.99,
        pickupDesire: 0.96,
        maxBounceSearch: 2,
        advancedDodge: true
      },
      gpt: {
        thinkInterval: 0,
        aimJitter: 0,
        fireCooldownScale: 0.52,
        dodgeSkill: 1.0,
        bounceShotChance: 1.0,
        pickupDesire: 1.0,
        maxBounceSearch: 3,
        advancedDodge: true,
        godMode: true,
        turnSpeedMult: 1.62,
        forwardSpeedMult: 1.22,
        backwardSpeedMult: 1.32,
        cooldownMult: 0.68
      }
    },

    // ==================== 合作打 Boss 模式增量配置 ====================
    COOP_BOSS: {
      MAP: {
        name: 'NEO-CITADEL // 巨型要塞',
        cols: 22,
        rows: 14,
        cellSize: 84,
        wallThickness: 10,
        viewportWidth: 1040,
        viewportHeight: 660
      },
      CAMERA: {
        lerpSpeed: 7.5,
        lookAhead: 56
      },
      PLAYER_HP: 4,
      ALLY_HP: 3,
      INVULN_DURATION: 0.9,
      MAX_MINIONS: 4,
      DAMAGE: {
        normal: 18,
        gatling: 10,
        frag: 28,
        shard: 10,
        missile: 58,
        laser: 68
      },
      // 友方 AI 专属蓝/绿涂装，清晰区分玩家与敌军
      ALLY_PALETTES: [
        {
          id: 'ally1',
          name: 'ALLY-AZURE',
          primary: '#38bdf8',
          secondary: '#0c4a6e',
          glow: 'rgba(56, 189, 248, 0.52)',
          barrel: '#bae6fd'
        },
        {
          id: 'ally2',
          name: 'ALLY-EMERALD',
          primary: '#34d399',
          secondary: '#065f46',
          glow: 'rgba(52, 211, 153, 0.52)',
          barrel: '#a7f3d0'
        },
        {
          id: 'ally3',
          name: 'ALLY-COBALT',
          primary: '#60a5fa',
          secondary: '#1e3a8a',
          glow: 'rgba(96, 165, 250, 0.52)',
          barrel: '#dbeafe'
        }
      ],
      MINION_PALETTE: {
        id: 'minion',
        name: 'DRONE',
        primary: '#fb7185',
        secondary: '#6b1227',
        glow: 'rgba(251, 113, 133, 0.55)',
        barrel: '#fecdd3'
      },
      BOSS: {
        name: 'OMEGA DREADNOUGHT // 终极重装要塞',
        radius: 46,
        bodyLength: 98,
        bodyWidth: 76,
        barrelLength: 56,
        moveSpeed: 54,
        turnSpeed: 1.55,
        turretTurnSpeed: 2.35
      },
      DIFFICULTIES: {
        normal: {
          label: '常规要塞',
          bossHp: 620,
          skillCooldownScale: 1.0,
          spreadCount: 5,
          summonCount: 2
        },
        furious: {
          label: '狂暴装甲',
          bossHp: 900,
          skillCooldownScale: 0.84,
          spreadCount: 6,
          summonCount: 2
        },
        nightmare: {
          label: '噩梦核心',
          bossHp: 1250,
          skillCooldownScale: 0.72,
          spreadCount: 7,
          summonCount: 3
        }
      }
    }
  };
})(window);
