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
    RAGE_MILESTONE_STEP: 15000,    // 超出数组后每 +15000 分无限续接暴走里程碑

    // ---------------- 积分 ----------------
    SCORE_PER_M: 1.6,
    DEEP_SNOW_SCORE_MULT: 1.5, // 深雪区“踩雪解压”积分加成
    NEAR_MISS_SCORE: 40,
    SMASH_SCORE: 60,
    COIN_SCORE: 15,            // 跑道拾取 3D 奶盖豆提供更高局内得分，助力暴走充能与冲榜

    // ---------------- 道具 ----------------
    POWER: {
      warmer: { name: '大笑暖宝宝', icon: '🔥', time: 7 },
      magnet: { name: '冰糖葫芦磁铁', icon: '🍡', time: 10 },
      hat: { name: '雷锋帽护盾', icon: '🧢', time: 0 },
      boots: { name: '弹簧棉靴', icon: '👢', time: 10 }
    },

    // ---------------- 经济（接入全站统一【奶盖】货币） ----------------
    // 跑道拾取奶盖豆只加局内得分；局末统一由 PlayroomStore.submitScore 结算发放奶盖
    // 皮肤价格按旧价 2.5 : 1 等比折算，保证 5 套 3D 皮肤的实际肝度完全不变
    COIN_ROW_GAP_MIN: 115,     // 奶盖豆串最小间距（米）
    COIN_ROW_GAP_MAX: 190,
    COIN_ROW_LEN: [4, 6],
    REVIVE_COST: [1, 2, 4, 8], // 复活消耗烤红薯

    SKINS: [
      { id: 'naiwa', name: '奶蛙', price: 0, rarity: '初始', color: '#ffd23f',
        desc: '爱踩雪狂笑的原味奶蛙，免费陪你冲雪林。', laughRate: 1.0 },
      { id: 'naimei', name: '奶妹', price: 1200, rarity: '稀有', color: '#ff9fb2',
        desc: '软萌又鬼马的奶妹，笑起来整片林子都在抖。', laughRate: 1.06 },
      { id: 'naishu', name: '奶叔', price: 3000, rarity: '史诗', color: '#8fd3ff',
        desc: '东北林场老把式奶叔，踩雪稳如老狗。', laughRate: 0.85 },
      { id: 'naiyan', name: '奶炎', price: 5600, rarity: '传说', color: '#ffb347',
        desc: '炽热拉风的奶炎，雪地里最耀眼的那团小火球。', laughRate: 0.94 },
      { id: 'naihao', name: '奶豪', price: 9600, rarity: '至尊', color: '#7cff6b',
        desc: '黑衣潮酷的奶豪，至尊限定，两天肝出来的排面！', laughRate: 0.96 }
    ],

    // 雪痕脚印样式：靠成就解锁（不花奶盖，保证奶盖专心留给皮肤）
    PRINTS: [
      { id: 'frog', name: '蛙掌印', desc: '默认：三趾蛙掌', req: null },
      { id: 'heart', name: '爱心印', desc: '累计踩出 3000 个深雪脚印', req: { stat: 'footprints', n: 3000 } },
      { id: 'star', name: '星星印', desc: '累计触发 30 次狂笑暴走', req: { stat: 'rages', n: 30 } },
      { id: 'paw', name: '梅花爪印', desc: '累计奔跑 50 公里', req: { stat: 'distance', n: 50000 } },
      { id: 'bottle', name: '奶瓶印', desc: '单局最高分达到 30000', req: { stat: 'best', n: 30000 } }
    ],

    // 每日挑战：以烤红薯 🍠 为主 + 适量奶盖福利（10~20）
    MISSION_POOL: [
      { id: 'deep', text: '单局在深雪中奔跑 {n} 米', stat: 'runDeep', n: [250, 400, 600], reward: [10, 15, 20], potatoes: [1, 1, 2] },
      { id: 'ice', text: '单局在冰面上滑行 {n} 米', stat: 'runIce', n: [200, 350, 500], reward: [10, 15, 20], potatoes: [1, 1, 2] },
      { id: 'dist', text: '单局跑到 {n} 米', stat: 'runDist', n: [1500, 2500, 4000], reward: [12, 16, 20], potatoes: [1, 1, 2] },
      { id: 'score', text: '单局获得 {n} 分', stat: 'runScore', n: [3000, 6000, 12000], reward: [12, 16, 20], potatoes: [1, 1, 2] },
      { id: 'rage', text: '累计触发 {n} 次狂笑暴走', stat: 'dayRages', n: [3, 6, 10], reward: [10, 15, 20], potatoes: [1, 1, 2] },
      { id: 'smash', text: '累计震碎 {n} 个雪人/圆木', stat: 'daySmash', n: [10, 25, 45], reward: [10, 15, 20], potatoes: [1, 1, 2] },
      { id: 'slide', text: '累计滑铲犁雪 {n} 次', stat: 'daySlides', n: [20, 40, 70], reward: [10, 14, 18], potatoes: [1, 1, 2] },
      { id: 'coins', text: '累计拾取 {n} 颗奶盖豆', stat: 'dayCoins', n: [60, 120, 200], reward: [10, 14, 18], potatoes: [1, 1, 2] },
      { id: 'near', text: '累计擦身而过 {n} 次', stat: 'dayNear', n: [10, 25, 45], reward: [10, 15, 20], potatoes: [1, 1, 2] },
      { id: 'prints', text: '累计踩出 {n} 个深雪脚印', stat: 'dayPrints', n: [300, 600, 1000], reward: [10, 14, 18], potatoes: [1, 1, 2] }
    ],

    BIOMES: [
      { id: 'forest', name: '东北松林木栈道', fog: 0xdfeaf5, sky: [0x9fc4ea, 0xeaf3fb] },
      { id: 'creek', name: '冰冻小溪', fog: 0xd9e8f6, sky: [0x8cb8e6, 0xe4f0fb] },
      { id: 'logging', name: '伐木雪场', fog: 0xe8e3dc, sky: [0xb0c6dd, 0xf3ece2] }
    ],

    // ---------------- 中后期节奏与奇观/新障碍编排 ----------------
    SETPIECES: {
      INTRO_SAFE_DIST: 250,          // 0 ~ 250m：经典教学与流畅起跑
      UNLOCK_DIST: {
        rolling_snowball: 250,       // 250m+：滚落大雪球
        icicle_gate: 340,            // 340m+：冰柱矮拱门（滑铲钻过）
        cracked_ice: 460,            // 460m+：裂纹薄冰陷阱（跳跃或变道）
        sliding_log: 620             // 620m+：横移雪原滚木（滑槽预警）
      },
      CHASM_TYPES: ['ice_chasm_vine', 'zipline_cliff', 'tightrope_bridge'],
      CHASM_FIRST_MIN: 350,          // 首处「抓藤蔓跳冰窟」出现区间（米）
      CHASM_FIRST_MAX: 410,
      CHASM_GAP_MIN: 350,            // 后续每隔 350 ~ 500m 刷出一处深渊奇观
      CHASM_GAP_MAX: 500,
      CHASM_LEN_MIN: 22,             // 冰窟跨度（22 ~ 26m）
      CHASM_LEN_MAX: 26,
      ZIPLINE_UNLOCK_DIST: 520,      // 520m+ 解锁高空雪谷滑索
      ZIPLINE_LEN_MIN: 28,
      ZIPLINE_LEN_MAX: 34,
      TIGHTROPE_UNLOCK_DIST: 720,    // 720m+ 解锁冰谷独木/走钢丝桥
      TIGHTROPE_LEN_MIN: 22,
      TIGHTROPE_LEN_MAX: 28,
      CHASM_CLEAR_BUFFER: 25,        // 深渊前后各 25m 清空杂乱障碍与斜坡
      SNOWBALL_AFTER_CHASM_PAD: 55,  // 深渊对岸 55m 内不刷滚落雪球，防止滚入落地区
      SETPIECE_ROW_MIN_GAP: 14,      // 两个新立体障碍之间的最小间距（米）
      VINE_EARLY_JUMP_BUFFER: 0.32,  // 提前 0.3s 跳跃宽容抓取窗口（秒）
      TRAIN: {
        UNLOCK_DIST: 400,
        GAP_MIN: 180,
        GAP_MAX: 260,
        ROOF_Y: 1.55,
        RAMP_LEN: 5.5,
        MOVING_SPEED: 7.5
      },
      HILLS: {
        START_DIST: 120,
        MAX_AMP: 1.35,
        FLAT_PAD: 18
      }
    }
  };

  // 顶层快捷别名（兼容 C.TRAIN / C.HILLS 与 C.SETPIECES.TRAIN / C.SETPIECES.HILLS 两种读取方式）
  SR.CONFIG.TRAIN = SR.CONFIG.SETPIECES.TRAIN;
  SR.CONFIG.HILLS = SR.CONFIG.SETPIECES.HILLS;
})(window);
