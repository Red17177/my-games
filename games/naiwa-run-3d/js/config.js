/* 奶蛙快跑 · 全局配置（数值策划集中在这里，方便后续调整） */
(function (global) {
  'use strict';
  var SR = global.SR = global.SR || {};

  SR.CONFIG = {
    GAME_ID: 'naiwa-run-3d',
    GAME_TITLE: '奶蛙快跑',
    SAVE_KEY: 'naiwa_snowrun_save_v1',

    // ---------------- 跑道 ----------------
    LANES: [-2.2, 0, 2.2],
    LANE_W: 2.2,
    TRACK_HALF: 3.6,           // 跑道半宽（含路肩）
    CHUNK_LEN: 40,             // 每段跑道长度（米）
    VIEW_AHEAD: 220,           // 前方生成距离
    VIEW_BEHIND: 30,

    // ---------------- 速度 ----------------
    SPEED_START: 11.5,
    SPEED_MAX: 25,
    SPEED_RAMP: 0.085,         // 每秒提速（逐渐递减）
    DEEP_SNOW_FACTOR: 0.88,    // 深雪区减速 12%
    ICE_FACTOR: 1.1,           // 冰面微加速
    RAGE_FACTOR: 1.35,         // 狂笑暴走冲刺倍率

    // ---------------- 角色物理 ----------------
    GRAVITY: 42,
    JUMP_V: 11.6,              // 起跳初速度（约 1.6m 高）
    SLIDE_TIME: 0.72,
    LANE_SWITCH_SPEED: 13,     // 普通变道速度
    ICE_LANE_DRIFT: 0.55,      // 冰面变道惯性（越大越飘）
    PLAYER_HALF_W: 0.32,
    PLAYER_H: 1.1,
    PLAYER_SLIDE_H: 0.5,
    PLAYER_HALF_D: 0.28,

    // ---------------- 追兵 ----------------
    CHASER_FAR: 13,            // 平时追兵距离（屏幕外，只闻其声）
    CHASER_NEAR: 2.7,          // 擦撞后贴背喘气距离
    CHASER_DANGER_TIME: 7.5,   // 贴背持续时间（期间再擦撞就会被抓）
    CHASER_RAGE_KNOCK: 40,     // 狂笑震飞距离

    // ---------------- 狂笑暴走 ----------------
    RAGE_TIME: 7,
    RAGE_MILESTONES: [1000, 3000, 6000, 10000, 15000, 21000, 28000, 36000, 45000, 55000, 66000, 78000, 91000, 105000],

    // ---------------- 积分 ----------------
    SCORE_PER_M: 1.6,
    DEEP_SNOW_SCORE_MULT: 1.5, // 深雪区“踩雪解压”积分加成
    NEAR_MISS_SCORE: 40,
    SMASH_SCORE: 60,
    COIN_SCORE: 5,

    // ---------------- 道具 ----------------
    POWER: {
      warmer: { name: '大笑暖宝宝', icon: '🔥', time: 7 },
      magnet: { name: '冰糖葫芦磁铁', icon: '🍡', time: 10 },
      hat: { name: '雷锋帽护盾', icon: '🧢', time: 0 },
      boots: { name: '弹簧棉靴', icon: '👢', time: 10 }
    },

    // ---------------- 经济（金币很难攒！） ----------------
    // 平均每局约 40~70 金币（熟练后 90+），约 1000~1300 金币/小时
    // 最便宜皮肤 ≈ 玩半天（2.5~3 小时），最贵的奶豪 ≈ 两天高强度游玩
    COIN_ROW_GAP_MIN: 115,     // 金币串最小间距（米）
    COIN_ROW_GAP_MAX: 190,
    COIN_ROW_LEN: [4, 6],
    END_BONUS_PER_1000: 2,     // 每 1000 分结算奖励 2 金币
    REVIVE_COST: [1, 2, 4, 8], // 复活消耗烤红薯

    SKINS: [
      { id: 'naiwa', name: '奶蛙', price: 0, rarity: '初始', color: '#ffd23f',
        desc: '捂着肚子狂笑的原味奶蛙，免费陪你踩雪。', laughRate: 1.0 },
      { id: 'nainaiwa', name: '奶奶蛙', price: 3000, rarity: '稀有', color: '#ff9fb2',
        desc: '慈祥又魔性的奶奶蛙，笑起来整片林子都在抖。', laughRate: 0.92 },
      { id: 'naishu', name: '奶叔', price: 7500, rarity: '史诗', color: '#8fd3ff',
        desc: '东北林场老把式奶叔，踩雪稳如老狗。', laughRate: 0.85 },
      { id: 'nailong', name: '奶龙', price: 14000, rarity: '传说', color: '#ffb347',
        desc: '圆滚滚的奶龙，雪地里最亮的那团小太阳。', laughRate: 1.08 },
      { id: 'naihao', name: '奶豪', price: 24000, rarity: '至尊', color: '#7cff6b',
        desc: '黑衣潮酷的奶豪，至尊限定，两天肝出来的排面！', laughRate: 0.96 }
    ],

    // 雪痕脚印样式：靠成就解锁（不花金币，保证金币只用于皮肤）
    PRINTS: [
      { id: 'frog', name: '蛙掌印', desc: '默认：三趾蛙掌', req: null },
      { id: 'heart', name: '爱心印', desc: '累计踩出 3000 个深雪脚印', req: { stat: 'footprints', n: 3000 } },
      { id: 'star', name: '星星印', desc: '累计触发 30 次狂笑暴走', req: { stat: 'rages', n: 30 } },
      { id: 'paw', name: '梅花爪印', desc: '累计奔跑 50 公里', req: { stat: 'distance', n: 50000 } },
      { id: 'bottle', name: '奶瓶印', desc: '单局最高分达到 30000', req: { stat: 'best', n: 30000 } }
    ],

    DAILY_LOGIN: [30, 50, 70, 90, 110, 140, 200],

    MISSION_POOL: [
      { id: 'deep', text: '单局在深雪中奔跑 {n} 米', stat: 'runDeep', n: [250, 400, 600], reward: [40, 60, 90] },
      { id: 'ice', text: '单局在冰面上滑行 {n} 米', stat: 'runIce', n: [200, 350, 500], reward: [40, 60, 90] },
      { id: 'dist', text: '单局跑到 {n} 米', stat: 'runDist', n: [1500, 2500, 4000], reward: [50, 80, 120] },
      { id: 'score', text: '单局获得 {n} 分', stat: 'runScore', n: [3000, 6000, 12000], reward: [50, 80, 120] },
      { id: 'rage', text: '累计触发 {n} 次狂笑暴走', stat: 'dayRages', n: [3, 6, 10], reward: [40, 70, 100] },
      { id: 'smash', text: '累计震碎 {n} 个雪人/圆木', stat: 'daySmash', n: [10, 25, 45], reward: [40, 70, 100] },
      { id: 'slide', text: '累计滑铲犁雪 {n} 次', stat: 'daySlides', n: [20, 40, 70], reward: [30, 50, 80] },
      { id: 'coins', text: '累计拾取 {n} 枚金币', stat: 'dayCoins', n: [60, 120, 200], reward: [30, 50, 80] },
      { id: 'near', text: '累计擦身而过 {n} 次', stat: 'dayNear', n: [10, 25, 45], reward: [40, 60, 90] },
      { id: 'prints', text: '累计踩出 {n} 个深雪脚印', stat: 'dayPrints', n: [300, 600, 1000], reward: [30, 50, 80] }
    ],

    BIOMES: [
      { id: 'forest', name: '东北松林木栈道', fog: 0xdfeaf5, sky: [0x9fc4ea, 0xeaf3fb] },
      { id: 'creek', name: '冰冻小溪', fog: 0xd9e8f6, sky: [0x8cb8e6, 0xe4f0fb] },
      { id: 'logging', name: '伐木雪场', fog: 0xe8e3dc, sky: [0xb0c6dd, 0xf3ece2] }
    ]
  };
})(window);
