(function (global) {
  'use strict';

  var NR = (global.NaiguaRun = global.NaiguaRun || {});

  // =========================================================================
  // 1. 全局资产映射表（ASSETS_CONFIG）
  // 规范：默认 src 为空，渲染时自动绘制带清晰中文代号与配色的占位图形；
  //      后续只需填入相对路径（如 'assets/naigua.png'），即可自动切换为贴图，
  //      若贴图加载失败则无缝回退至占位图形，零报错。
  // =========================================================================
  var ASSETS_CONFIG = {
    // --- 主力领头角色（默认对应 laughFrog：大笑奶蛙） ---
    leader_naigua: {
      src: '',
      label: '大笑奶蛙',
      shortLabel: '奶蛙',
      roleId: 'laughFrog',
      shape: 'laughFrog',
      color: '#FFD84D',
      accent: '#FFF4D2',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 14
    },

    // --- 奶黄家族队员池（8 位奶黄家族成员） ---
    member_laughFrog: {
      src: '',
      label: '大笑奶蛙',
      shortLabel: '大笑蛙',
      roleId: 'laughFrog',
      shape: 'laughFrog',
      color: '#FFD84D',
      accent: '#FFF4D2',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 14
    },
    member_eggFrog: {
      src: '',
      label: '蛋蛋奶蛙',
      shortLabel: '蛋蛋蛙',
      roleId: 'eggFrog',
      shape: 'eggFrog',
      color: '#FFE680',
      accent: '#FFF8DF',
      stroke: '#7A542B',
      textColor: '#432711',
      radius: 16
    },
    member_swirlFrog: {
      src: '',
      label: '螺旋奶蛙',
      shortLabel: '螺旋蛙',
      roleId: 'swirlFrog',
      shape: 'swirlFrog',
      color: '#FFE05C',
      accent: '#FFF3C4',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 14
    },
    member_crawlFrog: {
      src: '',
      label: '趴地奶蛙',
      shortLabel: '趴地蛙',
      roleId: 'crawlFrog',
      shape: 'crawlFrog',
      color: '#FFD954',
      accent: '#FFF5D6',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 12
    },
    member_heartFrog: {
      src: '',
      label: '比心奶蛙',
      shortLabel: '比心蛙',
      roleId: 'heartFrog',
      shape: 'heartFrog',
      color: '#FFDD59',
      accent: '#FF8FA3',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 14
    },
    member_miniFrog: {
      src: '',
      label: '小奶蛙',
      shortLabel: '小蛙',
      roleId: 'miniFrog',
      shape: 'miniFrog',
      color: '#FFDC5C',
      accent: '#FFF3C4',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 12
    },
    member_milkBunny: {
      src: '',
      label: '奶兔',
      shortLabel: '奶兔',
      roleId: 'milkBunny',
      shape: 'milkBunny',
      color: '#FFF0A8',
      accent: '#FFD1DC',
      stroke: '#825F36',
      textColor: '#432711',
      radius: 13
    },
    member_milkChick: {
      src: '',
      label: '奶鸡',
      shortLabel: '奶鸡',
      roleId: 'milkChick',
      shape: 'milkChick',
      color: '#FFE066',
      accent: '#FF9248',
      stroke: '#754C24',
      textColor: '#432711',
      radius: 13
    },

    // --- 旧版队员 key 兼容映射（保留贴图覆盖与历史回退兼容） ---
    member_naidan: {
      src: '',
      label: '蛋蛋奶蛙',
      shortLabel: '蛋蛋蛙',
      roleId: 'eggFrog',
      shape: 'eggFrog',
      color: '#FFE680',
      accent: '#FFF8DF',
      stroke: '#7A542B',
      textColor: '#432711',
      radius: 16
    },
    member_xiaonaigua: {
      src: '',
      label: '小奶蛙',
      shortLabel: '小蛙',
      roleId: 'miniFrog',
      shape: 'miniFrog',
      color: '#FFDC5C',
      accent: '#FFF3C4',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 12
    },
    member_naishu: {
      src: '',
      label: '奶鼠',
      shortLabel: '奶鼠',
      shape: 'roundRect',
      color: '#F7DC79',
      accent: '#FFE9B8',
      stroke: '#7C5A30',
      textColor: '#432711',
      radius: 13
    },
    member_naigou: {
      src: '',
      label: '奶狗',
      shortLabel: '奶狗',
      shape: 'roundRect',
      color: '#F5CE5B',
      accent: '#6E4725',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 12
    },
    member_naitu: {
      src: '',
      label: '奶兔',
      shortLabel: '奶兔',
      roleId: 'milkBunny',
      shape: 'milkBunny',
      color: '#FFF0A8',
      accent: '#FFD1DC',
      stroke: '#825F36',
      textColor: '#432711',
      radius: 13
    },
    member_naiji: {
      src: '',
      label: '奶鸡',
      shortLabel: '奶鸡',
      roleId: 'milkChick',
      shape: 'milkChick',
      color: '#FFE066',
      accent: '#FF9248',
      stroke: '#754C24',
      textColor: '#432711',
      radius: 13
    },
    // --- 稀有彩蛋角色：疾速摆臂奔跑奶蛙 ---
    member_runner_naigua: {
      src: '',
      label: '奔跑奶蛙',
      shortLabel: '奔跑蛙',
      shape: 'runnerNaigua',
      color: '#FFE354',
      accent: '#F7E6C4',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 14
    },

    // --- 路边待同化 NPC ---
    npc_survivor: {
      src: '',
      label: '路人',
      shortLabel: '救我',
      shape: 'roundRect',
      color: '#FFE8B6',
      accent: '#6FD38A',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 10
    },

    // --- 收集物与魔法道具 ---
    pearl: {
      src: '',
      label: '珍珠',
      shortLabel: '珠',
      shape: 'circle',
      color: '#5C3A21',
      accent: '#FFF5E1',
      stroke: '#FFD94A',
      textColor: '#FFFDF7',
      radius: 12
    },
    milk_tea_box: {
      src: '',
      label: '魔法奶茶',
      shortLabel: '?',
      shape: 'milkBox',
      color: '#E9D5FF',
      accent: '#FF85B3',
      stroke: '#6D28D9',
      textColor: '#4C1D95',
      radius: 10
    },

    // --- 5 级人数门槛甜点载具（2 / 4 / 8 / 12 / 16） ---
    vehicle_2: {
      src: '',
      label: '奶茶小推车',
      shortLabel: '推车',
      shape: 'vehicle',
      color: '#FFF2B2',
      accent: '#8FD9A8',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 10
    },
    vehicle_4: {
      src: '',
      label: '奶鸭小巴',
      shortLabel: '鸭巴',
      shape: 'vehicle',
      color: '#FFD84D',
      accent: '#FF9248',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 12
    },
    vehicle_8: {
      src: '',
      label: '芝士双层巴',
      shortLabel: '芝士巴',
      shape: 'vehicle',
      color: '#FFB833',
      accent: '#FFF3B0',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 12
    },
    vehicle_12: {
      src: '',
      label: '焦糖大卡车',
      shortLabel: '大卡车',
      shape: 'vehicle',
      color: '#E68A3E',
      accent: '#FFE5B4',
      stroke: '#5C3214',
      textColor: '#FFFDF7',
      radius: 12
    },
    vehicle_16: {
      src: '',
      label: '奶油巨无霸舰',
      shortLabel: '巨舰',
      shape: 'vehicle',
      color: '#FF6B93',
      accent: '#FFF0F5',
      stroke: '#7A1C3C',
      textColor: '#FFFDF7',
      radius: 14
    },

    // --- 陷阱与危险障碍 ---
    trap_puffer: {
      src: '',
      label: '刺豚',
      shortLabel: '刺豚',
      shape: 'spikyCircle',
      color: '#FF7EA8',
      accent: '#FFD6E5',
      stroke: '#9D174D',
      textColor: '#FFFFFF',
      radius: 18
    },
    trap_roomba: {
      src: '',
      label: '扫地机',
      shortLabel: '扫地机',
      shape: 'dome',
      color: '#64748B',
      accent: '#F43F5E',
      stroke: '#1E293B',
      textColor: '#F8FAFC',
      radius: 12
    },
    trap_goose: {
      src: '',
      label: '俯冲大白鹅',
      shortLabel: '大白鹅',
      shape: 'goose',
      color: '#FFFFFF',
      accent: '#FF8C2B',
      stroke: '#475569',
      textColor: '#1E293B',
      radius: 12
    }
  };

  // 暴露为全局 window.ASSETS_CONFIG，满足规范便于外部随时覆盖/填充图片路径
  global.ASSETS_CONFIG = ASSETS_CONFIG;

  // =========================================================================
  // 2. 奶黄家族队员池元数据（含低概率彩蛋角色：奔跑奶蛙）
  // =========================================================================
  var RUNNER_EASTER_EGG = {
    id: 'runner_naigua',
    assetKey: 'member_runner_naigua',
    name: '奔跑奶蛙',
    w: 42,
    h: 48,
    weight: 0.55, // 普通成员权重合计 8.4（1.4 + 7*1.0），总权重 8.95 -> 彩蛋出现概率约 6.1%
    isEasterEgg: true,
    speedBonusPerUnit: 0.06, // 每只提供 +6% 移速加成
    maxSpeedBonus: 0.24,     // 最高叠加 +24% 移速
    vehiclePower: 2,         // 顶撞载具等效 2 只普通奶蛙
    doublePearlChancePerUnit: 0.35 // 每只提供 35% 吃珍珠双倍概率（3 只及以上必双倍）
  };

  var DEFAULT_MEMBER_ID = 'laughFrog';

  var MEMBER_ROLE_ALIASES = {
    leader_naigua: 'laughFrog',
    naidan: 'eggFrog',
    member_naidan: 'eggFrog',
    xiaonaigua: 'miniFrog',
    member_xiaonaigua: 'miniFrog',
    naitu: 'milkBunny',
    member_naitu: 'milkBunny',
    naiji: 'milkChick',
    member_naiji: 'milkChick'
  };

  var MEMBER_POOL = [
    { id: 'laughFrog', assetKey: 'member_laughFrog', name: '大笑奶蛙', w: 40, h: 44, weight: 1.4, isDefault: true },
    { id: 'eggFrog', assetKey: 'member_eggFrog', name: '蛋蛋奶蛙', w: 36, h: 40, weight: 1.0 },
    { id: 'swirlFrog', assetKey: 'member_swirlFrog', name: '螺旋奶蛙', w: 38, h: 42, weight: 1.0 },
    { id: 'crawlFrog', assetKey: 'member_crawlFrog', name: '趴地奶蛙', w: 44, h: 30, weight: 1.0 },
    { id: 'heartFrog', assetKey: 'member_heartFrog', name: '比心奶蛙', w: 38, h: 42, weight: 1.0 },
    { id: 'miniFrog', assetKey: 'member_miniFrog', name: '小奶蛙', w: 30, h: 32, weight: 1.0 },
    { id: 'milkBunny', assetKey: 'member_milkBunny', name: '奶兔', w: 34, h: 44, weight: 1.0 },
    { id: 'milkChick', assetKey: 'member_milkChick', name: '奶鸡', w: 36, h: 38, weight: 1.0 },
    RUNNER_EASTER_EGG
  ];

  function pickWeightedMember(preferredId) {
    if (preferredId) {
      var targetId = MEMBER_ROLE_ALIASES[preferredId] || preferredId;
      for (var i = 0; i < MEMBER_POOL.length; i++) {
        if (MEMBER_POOL[i].id === targetId || MEMBER_POOL[i].assetKey === targetId) {
          return MEMBER_POOL[i];
        }
      }
    }
    var totalWeight = 0;
    for (var j = 0; j < MEMBER_POOL.length; j++) {
      totalWeight += MEMBER_POOL[j].weight != null ? MEMBER_POOL[j].weight : 1.0;
    }
    var r = Math.random() * totalWeight;
    for (var k = 0; k < MEMBER_POOL.length; k++) {
      r -= MEMBER_POOL[k].weight != null ? MEMBER_POOL[k].weight : 1.0;
      if (r <= 0) return MEMBER_POOL[k];
    }
    return MEMBER_POOL[0];
  }

  // =========================================================================
  // 3. 物理参数与手感配置（100% 还原 Zombie Tsunami 爽感参数）
  // =========================================================================
  var PHYSICS = {
    VIEW_W: 960,
    VIEW_H: 540,
    GROUND_Y: 432,           // 基准地面顶沿 Y 坐标
    FIXED_DT: 1 / 60,
    MAX_FRAME_DT: 0.05,

    // 奔跑速度与加速曲线（px/s）
    BASE_SPEED: 315,
    MAX_SPEED: 540,
    SPEED_ACCEL_PER_100M: 11, // 每前进 100m 提升的速度
    PIXELS_PER_METER: 26,     // 26px = 1m，800m 约 20800px（约 55~65 秒一次主题大瀑布切换）

    // 重力与单键可调跳跃（短按小跳、长按大跳/微滑翔）
    GRAVITY: 1760,
    MAX_FALL_SPEED: 860,
    JUMP_INITIAL_VY: -610,    // 起跳瞬时初速度
    JUMP_HOLD_ACCEL: -1020,   // 按住时向上的额外推进力（形成长按大跳）
    JUMP_MAX_HOLD_TIME: 0.24, // 最长蓄力抬升时间（秒）
    JUMP_CUT_MULTIPLIER: 0.56,// 短按提前松手时对上升速度的柔和截断
    COYOTE_TIME: 0.11,        // 离开平台边缘的土狼时间
    JUMP_BUFFER_TIME: 0.12,   // 落地前预输入缓冲时间

    // 队列波浪跟随物理
    LEADER_ANCHOR_X: 235,     // 领头大笑奶蛙基准 X
    MEMBER_SPACING_X: 28,     // 相邻队员默认间距（人数多时自动压缩）
    MIN_SPACING_X: 11,        // 队列极长时的最小间距
    MAX_SWARM_SIZE: 36,       // 同屏展示与有效人数软上限（保证性能与节奏）
    WAVE_DELAY_MIN_FRAMES: 3, // 领头起跳后每个队员延迟 3~5 帧波浪式起跳
    WAVE_DELAY_MAX_FRAMES: 5,
    WAVE_DELAY_DEFAULT_FRAMES: 4,

    // 碰撞宽容度（核心爽感调优）
    TRAP_HITBOX_SCALE: 0.70,      // 陷阱 Hitbox 缩为 70%（容错友好）
    COLLECT_HITBOX_SCALE: 1.20,   // 同伴与收集物 Hitbox 放大为 120%（丝滑吸入）
    VEHICLE_HITBOX_SCALE: 0.92    // 载具推翻判定框
  };

  // =========================================================================
  // 4. 5 级人数门槛载具配置（2 / 4 / 8 / 12 / 16）
  // =========================================================================
  var VEHICLES = [
    {
      tier: 1,
      required: 2,
      assetKey: 'vehicle_2',
      name: '奶茶小推车',
      w: 76,
      h: 52,
      rewardMembers: 1,
      rewardPearls: 4,
      minDistance: 0
    },
    {
      tier: 2,
      required: 4,
      assetKey: 'vehicle_4',
      name: '奶鸭小巴',
      w: 108,
      h: 68,
      rewardMembers: 2,
      rewardPearls: 7,
      minDistance: 60
    },
    {
      tier: 3,
      required: 8,
      assetKey: 'vehicle_8',
      name: '芝士双层巴',
      w: 138,
      h: 88,
      rewardMembers: 3,
      rewardPearls: 12,
      minDistance: 180
    },
    {
      tier: 4,
      required: 12,
      assetKey: 'vehicle_12',
      name: '焦糖大卡车',
      w: 164,
      h: 94,
      rewardMembers: 4,
      rewardPearls: 18,
      minDistance: 360
    },
    {
      tier: 5,
      required: 16,
      assetKey: 'vehicle_16',
      name: '奶油巨无霸舰',
      w: 196,
      h: 106,
      rewardMembers: 5,
      rewardPearls: 26,
      minDistance: 620
    }
  ];

  // =========================================================================
  // 5. 5 种魔法奶茶变身配置（对应 Zombie Tsunami 经典变身体验）
  // =========================================================================
  var TRANSFORM_ORDER = ['giant', 'balloon', 'dragon', 'ninja', 'tsunami'];

  var TRANSFORMS = {
    giant: {
      id: 'giant',
      name: '巨无霸奶蛙',
      shortName: '巨无霸',
      icon: '👑',
      duration: 9.0,
      color: '#FFB703',
      accent: '#FB8500',
      desc: '全员合体巨型奶蛙，无视一切障碍与载具门槛，落地自带震屏！',
      scale: 2.15,
      speedMult: 1.08,
      gravityMult: 1.05,
      crushAll: true,          // 直接碾碎陷阱与所有载具
      destroyTraps: true,
      laserEyes: true          // 额外视觉激光扫射装饰
    },
    balloon: {
      id: 'balloon',
      name: '气球飞天',
      shortName: '气球',
      icon: '🎈',
      duration: 9.5,
      color: '#FF6B93',
      accent: '#60A5FA',
      desc: '头顶彩虹气球！长按持续升空、松开缓缓飘落，轻松飞越深坑与刺豚！',
      scale: 1.0,
      speedMult: 1.04,
      riseAccel: -1350,        // 长按向上升力
      maxRiseSpeed: -290,      // 最大上升速度
      floatFallSpeed: 155,     // 松开时柔和飘落终速
      minAirY: 78,             // 天花板安全线
      crushAll: false
    },
    dragon: {
      id: 'dragon',
      name: '奶龙滑翔',
      shortName: '奶龙',
      icon: '🐉',
      duration: 9.0,
      color: '#F59E0B',
      accent: '#FDE047',
      desc: '奶黄家族连成飞龙队列！长按高空滑翔冲刺，直接撞翻路上载具！',
      scale: 1.12,
      speedMult: 1.24,
      glideFallSpeed: 72,      // 空中长按滑翔的极慢下落速度
      glideLiftVy: -95,        // 长按轻抬保持优雅波浪轨迹
      crushVehicles: true,     // 滑翔撞击无视人数门槛直接掀翻载具
      crushAll: false
    },
    ninja: {
      id: 'ninja',
      name: '荷叶忍者',
      shortName: '忍者',
      icon: '🍃',
      duration: 9.0,
      color: '#34D399',
      accent: '#059669',
      desc: '头顶神奇荷叶！解锁空中二段连跳，落地斩击劈开刺豚与扫地机！',
      scale: 1.0,
      speedMult: 1.12,
      extraAirJumps: 1,        // 额外 1 次空中二段跳（共二段跳）
      doubleJumpVy: -560,
      slashTraps: true,        // 接触普通陷阱直接劈碎并得珍珠
      crushVehicles: true,
      crushAll: false
    },
    tsunami: {
      id: 'tsunami',
      name: '牛奶海啸',
      shortName: '海啸',
      icon: '🌊',
      duration: 8.5,
      color: '#38BDF8',
      accent: '#FFFBEB',
      desc: '驾驭香浓牛奶巨浪！强力磁吸周围全部珍珠与路人，冲翻所有载具！',
      scale: 1.08,
      speedMult: 1.20,
      magnetRadius: 290,       // 超大珍珠/路人磁吸半径
      crushAll: true,          // 牛奶浪花直接冲毁陷阱与全部载具
      destroyTraps: true,
      waveBoostJump: -640
    }
  };

  // =========================================================================
  // 6. 800m 主题切换配置（奶香荷塘 <-> 甜品奶酪小镇）
  // =========================================================================
  var THEME_SWITCH_METERS = 800;

  var THEMES = [
    {
      id: 'lotus_pond',
      name: '奶香荷塘',
      subtitle: '巨型荷叶、奶盒小屋与清甜池塘',
      skyTop: '#4FB9F5',
      skyMid: '#98E0FF',
      skyBottom: '#FFF3D6',
      sunColor: '#FFF59D',
      cloudColor: 'rgba(255, 253, 245, 0.9)',
      farHillColor: '#8EDB9E',
      midHillColor: '#5DC27A',
      propPrimary: '#3DA35D',      // 荷叶绿
      propSecondary: '#FFFFFF',    // 奶盒白
      propAccent: '#FF9EBB',       // 荷花粉
      groundTop: '#F7C46C',        // 华夫饼/木桥面
      groundEdge: '#FFF7E0',       // 奶油边
      groundBody: '#B87442',       // 焦糖饼干底
      groundGrid: '#9C5C2E',
      pitLiquidTop: '#FFF8E7',     // 奶香池塘牛奶面
      pitLiquidBody: '#AEDFF7',
      waterfallColor: '#FFFDF7',
      waterfallFoam: '#FFE599'
    },
    {
      id: 'cheese_town',
      name: '甜品奶酪小镇',
      subtitle: '芝士塔、风车工坊与草莓冰淇淋山',
      skyTop: '#63B8FF',
      skyMid: '#B9E3FF',
      skyBottom: '#FFE0C2',
      sunColor: '#FFE066',
      cloudColor: 'rgba(255, 244, 232, 0.92)',
      farHillColor: '#FFC2D4',     // 草莓奶油远山
      midHillColor: '#FFE08A',     // 奶酪中景山丘
      propPrimary: '#FFD147',      // 孔洞芝士黄
      propSecondary: '#E8A86B',    // 饼干风车木色
      propAccent: '#FF7597',       // 草莓糖霜粉
      groundTop: '#F3B45A',        // 曲奇华夫路面
      groundEdge: '#FFF5DB',       // 厚厚炼乳边
      groundBody: '#9F5C33',       // 巧克力威化层
      groundGrid: '#7C4321',
      pitLiquidTop: '#FFF4DC',     // 香草奶昔河面
      pitLiquidBody: '#F2CFA0',
      waterfallColor: '#FFF8E7',
      waterfallFoam: '#FFC8DD'
    }
  ];

  // =========================================================================
  // 7. 陷阱参数配置
  // =========================================================================
  var TRAPS = {
    puffer: {
      assetKey: 'trap_puffer',
      name: '刺豚',
      w: 44,
      h: 40,
      bobAmp: 4,
      bobSpeed: 4.5
    },
    roomba: {
      assetKey: 'trap_roomba',
      name: '扫地机',
      w: 52,
      h: 28,
      patrolSpeed: 55
    },
    goose: {
      assetKey: 'trap_goose',
      name: '俯冲大白鹅',
      w: 62,
      h: 42,
      warningDuration: 1.15,  // 右侧 ! 预警持续时间（秒）
      diveSpeed: 640          // 预警结束后俯冲速度（px/s）
    }
  };

  // =========================================================================
  // 8. 通用资产加载器 + 自动回退占位绘制器（NaiguaRun.Assets）
  // =========================================================================
  var imageCache = Object.create(null);

  function loadAssetImage(key) {
    var cfg = ASSETS_CONFIG[key];
    if (!cfg || !cfg.src) return null;

    if (imageCache[key]) {
      var cached = imageCache[key];
      if (cached.src === cfg.src) {
        return cached.status === 'loaded' ? cached.img : null;
      }
    }

    var record = { src: cfg.src, status: 'loading', img: null };
    imageCache[key] = record;

    if (typeof global.Image === 'function') {
      var img = new global.Image();
      record.img = img;
      img.onload = function () {
        record.status = 'loaded';
      };
      img.onerror = function () {
        record.status = 'error';
      };
      img.src = cfg.src;
    } else {
      record.status = 'error';
    }
    return null;
  }

  function preloadAllAssets() {
    var keys = Object.keys(ASSETS_CONFIG);
    for (var i = 0; i < keys.length; i++) {
      loadAssetImage(keys[i]);
    }
  }

  function traceRoundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r || 8, w * 0.5, h * 0.5);
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, rad);
    } else {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    }
  }

  // ==================== 彩蛋角色：疾速摆臂奔跑奶蛙精细动画绘制 ====================
  // 还原参考图连帧：梨形哑光黄大肚躯干 + 浅米肚皮 + 薄荷绿眼圈 + 大黑眼珠 + 呆萌微笑
  // 重点刻画双节屈肘大幅交替摆臂、深灰棕圆润拳头、高抬膝大步蹬腿与疾风尾迹
  function drawRunnerArm(ctx, sx, sy, swing, isFar) {
    // swing ∈ [-1, 1]: 正值大幅前摆收胸前，负值大幅后甩伸展（屈肘 ~85°~115°）
    var upperLen = 15.5;
    var foreLen = 14.5;
    // 上臂围绕肩关节前后摆动（弧度制，0 指向正下方，正向顺时针向后，负向逆时针向前）
    var upperAng = -swing * 0.92 + (isFar ? -0.06 : 0.08);
    var ex = sx + Math.sin(-upperAng) * upperLen;
    var ey = sy + Math.cos(-upperAng) * upperLen;

    // 屈肘向前勾起，前摆时拳头冲到胸肚前方，后摆时肘部高抬后拉
    var bendAngle = 1.32 + swing * 0.24;
    var foreAng = upperAng - bendAngle;
    var hx = ex + Math.sin(-foreAng) * foreLen;
    var hy = ey + Math.cos(-foreAng) * foreLen;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 上臂 + 前臂（带柔和暖黄到深灰棕袖口渐变）
    var armGrad = ctx.createLinearGradient(sx, sy, hx, hy);
    if (isFar) {
      armGrad.addColorStop(0, '#EAB226');
      armGrad.addColorStop(0.72, '#D39219');
      armGrad.addColorStop(0.9, '#766748');
      armGrad.addColorStop(1, '#544832');
    } else {
      armGrad.addColorStop(0, '#FFF18E');
      armGrad.addColorStop(0.35, '#FFE252');
      armGrad.addColorStop(0.74, '#E8A820');
      armGrad.addColorStop(0.9, '#756648');
      armGrad.addColorStop(1, '#4E432F');
    }

    // 微微运动残影（高幅摆臂时的动感速度弧）
    if (!isFar && Math.abs(swing) > 0.55) {
      ctx.strokeStyle = 'rgba(255, 226, 82, 0.28)';
      ctx.lineWidth = 9.5;
      ctx.beginPath();
      ctx.moveTo(ex - swing * 3.5, ey + 1.5);
      ctx.lineTo(hx - swing * 5.5, hy + 2.2);
      ctx.stroke();
    }

    // 手臂主体
    ctx.strokeStyle = armGrad;
    ctx.lineWidth = isFar ? 8.2 : 9.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(ex + (isFar ? -1 : 1), ey + 1, hx, hy);
    ctx.stroke();

    // 近侧手臂顶部柔光
    if (!isFar) {
      ctx.strokeStyle = 'rgba(255, 253, 220, 0.36)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(sx - 1, sy - 1.5);
      ctx.quadraticCurveTo(ex - 1, ey - 1, (ex + hx) * 0.5, (ey + hy) * 0.5 - 1.5);
      ctx.stroke();
    }

    // 深灰棕圆润小拳头
    var fistGrad = ctx.createRadialGradient(hx - 1.5, hy - 1.8, 0.8, hx, hy, 5.6);
    fistGrad.addColorStop(0, isFar ? '#6D6044' : '#7E7051');
    fistGrad.addColorStop(0.62, isFar ? '#4C422E' : '#5A4F38');
    fistGrad.addColorStop(1, '#372F21');
    ctx.fillStyle = fistGrad;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 5.3, 4.7, -foreAng * 0.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawRunnerLeg(ctx, hipX, hipY, stride, isFar) {
    // stride ∈ [-1, 1]: 正值高抬膝向前跨步，负值向后大力蹬腿小腿后勾
    var thighLen = 13.5;
    var calfLen = 12.5;
    var thighAng = stride * 0.88; // 正向前抬，负向后伸
    var kx = hipX + Math.sin(thighAng) * thighLen;
    var ky = hipY + Math.cos(thighAng) * thighLen - Math.max(0, stride) * 3.5;

    // 膝盖向后弯折：前迈时微屈落地，后蹬时大幅向后勾脚（还原连帧动作！）
    var kneeBend = stride > 0 ? 0.38 + (1 - stride) * 0.35 : 1.05 + Math.abs(stride) * 0.32;
    var calfAng = thighAng - kneeBend;
    var fx = kx + Math.sin(calfAng) * calfLen;
    var fy = ky + Math.cos(calfAng) * calfLen;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    var legGrad = ctx.createLinearGradient(hipX, hipY, fx, fy);
    if (isFar) {
      legGrad.addColorStop(0, '#E09E1E');
      legGrad.addColorStop(0.68, '#C88416');
      legGrad.addColorStop(1, '#594D35');
    } else {
      legGrad.addColorStop(0, '#FFD94A');
      legGrad.addColorStop(0.62, '#E59F1E');
      legGrad.addColorStop(1, '#5F533A');
    }

    ctx.strokeStyle = legGrad;
    ctx.lineWidth = isFar ? 8.0 : 8.8;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kx, ky);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    // 宽大深灰棕蛙脚掌
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(clamp(-calfAng * 0.45, -0.55, 0.55));
    var footGrad = ctx.createRadialGradient(1, -1, 1, 2, 0, 8.5);
    footGrad.addColorStop(0, isFar ? '#64583F' : '#746649');
    footGrad.addColorStop(0.7, '#4F4430');
    footGrad.addColorStop(1, '#362E20');
    ctx.fillStyle = footGrad;
    ctx.beginPath();
    ctx.ellipse(2.6, 0.6, 7.6, 3.6, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawRunnerNaigua(ctx, x, y, w, h, animPhase, opts) {
    var options = opts || {};
    var phase = animPhase != null ? animPhase : (Date.now() * 0.013);
    var stride = Math.sin(phase);
    var cosStride = Math.cos(phase);
    var inAir = !!options.inAir;
    var showAura = options.showAura !== false;

    // 归一化设计尺寸：宽 68，高 78，锚点在底部中心
    var scaleX = w / 56;
    var scaleY = h / 66;
    var s = Math.min(scaleX, scaleY);
    var cx = x + w * 0.5;
    var footY = y + h;

    var bob = inAir ? -2 : -Math.abs(cosStride) * 4.2;
    var lean = inAir ? 0.22 : 0.14 + Math.sin(phase * 2) * 0.035;
    var bellyBounce = Math.sin(phase * 2 - 0.5) * 1.4;

    ctx.save();
    ctx.translate(cx, footY);
    ctx.scale(s, s);

    // 彩蛋专属金色疾风尾迹与星光
    if (showAura) {
      ctx.save();
      var aura = ctx.createRadialGradient(0, -34, 4, 0, -34, 34);
      aura.addColorStop(0, 'rgba(255, 240, 130, 0.34)');
      aura.addColorStop(0.65, 'rgba(255, 196, 46, 0.14)');
      aura.addColorStop(1, 'rgba(255, 196, 46, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -34, 34, 0, Math.PI * 2);
      ctx.fill();

      // 身后动感风线
      ctx.strokeStyle = 'rgba(255, 232, 118, 0.78)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      var lineShift = (Math.sin(phase * 2) + 1) * 3;
      ctx.beginPath();
      ctx.moveTo(-24 - lineShift, -44);
      ctx.lineTo(-34 - lineShift, -44);
      ctx.moveTo(-26 - lineShift * 0.7, -30);
      ctx.lineTo(-38 - lineShift * 0.7, -30);
      ctx.moveTo(-22 - lineShift * 1.1, -17);
      ctx.lineTo(-31 - lineShift * 1.1, -17);
      ctx.stroke();
      ctx.restore();
    }

    // 接地动态接触影（非悬浮时绘制）
    if (!inAir && options.drawShadow !== false) {
      ctx.fillStyle = 'rgba(67, 39, 17, 0.24)';
      ctx.beginPath();
      ctx.ellipse(0, 1.5, 19 + Math.abs(stride) * 4, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(0, bob);
    ctx.rotate(lean);

    // 1. 远侧手臂（与近侧腿同向，与近侧臂反相摆动！）
    drawRunnerArm(ctx, 8, -42, -stride, true);

    // 2. 远侧腿
    drawRunnerLeg(ctx, -4, -18, stride, true);

    // 3. 梨形哑光黄大肚躯干（无生硬黑线描边，还原 3D 粘土立体感）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-1, -64);
    ctx.bezierCurveTo(8, -64, 11, -55, 12.5, -46);
    ctx.bezierCurveTo(17, -39, 24.5 + bellyBounce * 0.5, -31, 24.5 + bellyBounce, -21);
    ctx.bezierCurveTo(24.5 + bellyBounce * 0.8, -10.5, 15, -6.5, 1, -7);
    ctx.bezierCurveTo(-14, -7.5, -21, -13, -19.5, -24);
    ctx.bezierCurveTo(-18, -35, -13, -42, -10.5, -48);
    ctx.bezierCurveTo(-9, -56, -8, -64, -1, -64);
    ctx.closePath();

    var bodyGrad = ctx.createRadialGradient(-9, -52, 3, 2, -26, 46);
    bodyGrad.addColorStop(0, '#FFF6A6');
    bodyGrad.addColorStop(0.28, '#FFE458');
    bodyGrad.addColorStop(0.7, '#F4BE2C');
    bodyGrad.addColorStop(0.94, '#E0951A');
    bodyGrad.addColorStop(1, '#C97C10');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 柔和下腹立体背光阴影 + 浅米色圆滚肚皮
    ctx.clip();
    var bellyGrad = ctx.createRadialGradient(4, -27, 2, 7 + bellyBounce * 0.6, -22, 18);
    bellyGrad.addColorStop(0, '#FFFDF5');
    bellyGrad.addColorStop(0.58, '#F6E5C2');
    bellyGrad.addColorStop(0.88, '#EBD2A4');
    bellyGrad.addColorStop(1, 'rgba(235, 210, 164, 0)');
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.ellipse(8.5 + bellyBounce * 0.6, -22, 16.5, 13.8, -0.14, 0, Math.PI * 2);
    ctx.fill();

    // 顶部柔和暖黄反光
    var topHi = ctx.createRadialGradient(-6, -55, 1, -5, -53, 14);
    topHi.addColorStop(0, 'rgba(255, 254, 232, 0.56)');
    topHi.addColorStop(1, 'rgba(255, 254, 232, 0)');
    ctx.fillStyle = topHi;
    ctx.beginPath();
    ctx.arc(-5, -53, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. 面部五官：薄荷绿突出眼圈 + 亮黑眼珠 + 呆萌小笑嘴（朝右奔跑侧前方视角）
    // 远侧小眼圈（边缘露出一点立体感，还原参考图侧脸！）
    ctx.fillStyle = '#75BD89';
    ctx.beginPath();
    ctx.ellipse(9.5, -55.2, 2.7, 3.6, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.beginPath();
    ctx.ellipse(10.3, -55.2, 1.5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 近侧标志性薄荷绿眼圈
    var eyeGrad = ctx.createRadialGradient(-1.5, -56.5, 0.6, 0.5, -55, 6.2);
    eyeGrad.addColorStop(0, '#BCEECA');
    eyeGrad.addColorStop(0.55, '#86CB9A');
    eyeGrad.addColorStop(1, '#589A6C');
    ctx.fillStyle = eyeGrad;
    ctx.beginPath();
    ctx.ellipse(0.5, -55.0, 5.2, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#121212';
    ctx.beginPath();
    ctx.ellipse(1.5, -55.0, 3.0, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0.4, -56.2, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // 嘴角一抹淡定小微笑
    ctx.strokeStyle = 'rgba(72, 53, 21, 0.88)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(5.6, -49.2);
    ctx.quadraticCurveTo(9.8, -48.6, 13.0, -49.8);
    ctx.stroke();

    // 5. 近侧腿（与远侧腿严格反相：前高抬膝、后蹬伸）
    drawRunnerLeg(ctx, 4.5, -17.5, -stride, false);

    // 6. 近侧摆臂（最具辨识度的大幅屈肘冲刺摆臂！）
    drawRunnerArm(ctx, -6.5, -40.5, stride, false);

    ctx.restore();
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  // 优先绘制外部图片贴图；若未配置或加载失败，则自动绘制带清晰中文代号的占位图形
  function drawAssetOrPlaceholder(ctx, key, x, y, w, h, opts) {
    var cfg = ASSETS_CONFIG[key] || {
      label: key || '物体',
      shortLabel: key || '?',
      shape: 'roundRect',
      color: '#FFD84D',
      accent: '#FFF4D2',
      stroke: '#6E4725',
      textColor: '#432711',
      radius: 10
    };
    var options = opts || {};

    var img = loadAssetImage(key);
    if (img) {
      ctx.drawImage(img, x, y, w, h);
      return true;
    }

    if (cfg.shape === 'runnerNaigua') {
      drawRunnerNaigua(ctx, x, y, w, h, options.animPhase, options);
      return false;
    }

    var fill = options.color || cfg.color;
    var accent = options.accent || cfg.accent;
    var stroke = options.stroke || cfg.stroke;
    var textColor = options.textColor || cfg.textColor;
    var label = options.label !== undefined ? options.label : (w < 54 ? (cfg.shortLabel || cfg.label) : cfg.label);

    ctx.save();

    if (cfg.shape === 'circle') {
      var cx = x + w * 0.5;
      var cy = y + h * 0.5;
      var r = Math.min(w, h) * 0.48;
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 珍珠高光
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.3, Math.max(2, r * 0.24), 0, Math.PI * 2);
      ctx.fill();
    } else if (cfg.shape === 'spikyCircle') {
      var scx = x + w * 0.5;
      var scy = y + h * 0.5;
      var sr = Math.min(w, h) * 0.42;
      ctx.fillStyle = stroke;
      for (var s = 0; s < 8; s++) {
        var ang = (Math.PI * 2 * s) / 8;
        ctx.beginPath();
        ctx.moveTo(scx + Math.cos(ang - 0.22) * sr * 0.85, scy + Math.sin(ang - 0.22) * sr * 0.85);
        ctx.lineTo(scx + Math.cos(ang) * (sr + 6), scy + Math.sin(ang) * (sr + 6));
        ctx.lineTo(scx + Math.cos(ang + 0.22) * sr * 0.85, scy + Math.sin(ang + 0.22) * sr * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(scx, scy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (cfg.shape === 'egg' || cfg.shape === 'eggFrog') {
      var ecx = x + w * 0.5;
      var ecy = y + h * 0.52;
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(ecx, ecy, w * 0.48, h * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(ecx, ecy + h * 0.12, w * 0.3, h * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (cfg.shape === 'milkBox') {
      // 彩虹牛奶盒轮廓 + 吸管
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.62, y + 6);
      ctx.lineTo(x + w * 0.72, y - 10);
      ctx.stroke();

      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      traceRoundRect(ctx, x + 2, y + 8, w - 4, h - 8, 8);
      ctx.fill();
      ctx.stroke();

      // 折顶三角
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(x + 2, y + 10);
      ctx.lineTo(x + w * 0.5, y);
      ctx.lineTo(x + w - 2, y + 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (cfg.shape === 'vehicle') {
      var wheelR = Math.max(8, Math.min(13, h * 0.18));
      var bodyH = h - wheelR * 0.75;
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.6;
      traceRoundRect(ctx, x, y, w, bodyH, cfg.radius || 12);
      ctx.fill();
      ctx.stroke();

      // 顶部装饰条
      ctx.fillStyle = accent;
      traceRoundRect(ctx, x + 6, y + 5, w - 12, Math.max(8, bodyH * 0.22), 5);
      ctx.fill();

      // 两只车轮
      ctx.fillStyle = '#332922';
      ctx.strokeStyle = '#FFFDF7';
      ctx.lineWidth = 2;
      var w1x = x + w * 0.24;
      var w2x = x + w * 0.76;
      var wy = y + h - wheelR;
      ctx.beginPath();
      ctx.arc(w1x, wy, wheelR, 0, Math.PI * 2);
      ctx.arc(w2x, wy, wheelR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (cfg.shape === 'dome') {
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h, w * 0.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(x + w * 0.5, y + h * 0.46, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (cfg.shape === 'goose') {
      // 俯冲白鹅简形：扁长车身 + 橙嘴
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      traceRoundRect(ctx, x + 8, y + 4, w - 10, h - 8, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(x + 10, y + h * 0.38);
      ctx.lineTo(x - 4, y + h * 0.52);
      ctx.lineTo(x + 10, y + h * 0.66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // 默认圆角矩形 + 肚皮高光块
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      traceRoundRect(ctx, x, y, w, h, cfg.radius || 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.82;
      traceRoundRect(ctx, x + w * 0.16, y + h * 0.48, w * 0.68, h * 0.36, 8);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 绘制清晰中文代号文字
    if (label && options.hideLabel !== true) {
      var fontSize = options.fontSize || Math.max(10, Math.min(15, Math.floor(w / Math.max(2, label.length * 1.15))));
      ctx.font = '900 ' + fontSize + 'px "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = textColor;
      ctx.fillText(label, x + w * 0.5, y + h * (cfg.shape === 'vehicle' ? 0.44 : 0.52));
    }

    ctx.restore();
    return false;
  }

  NR.Config = {
    PHYSICS: PHYSICS,
    DEFAULT_MEMBER_ID: DEFAULT_MEMBER_ID,
    MEMBER_ROLE_ALIASES: MEMBER_ROLE_ALIASES,
    MEMBER_POOL: MEMBER_POOL,
    RUNNER_EASTER_EGG: RUNNER_EASTER_EGG,
    EASTER_EGG_RUNNER: RUNNER_EASTER_EGG,
    pickWeightedMember: pickWeightedMember,
    VEHICLES: VEHICLES,
    TRANSFORMS: TRANSFORMS,
    TRANSFORM_ORDER: TRANSFORM_ORDER,
    THEME_SWITCH_METERS: THEME_SWITCH_METERS,
    THEMES: THEMES,
    TRAPS: TRAPS,
    STORAGE_KEY: 'naigua_run_records_v1',
    getThemeByDistance: function (meters) {
      var idx = Math.floor(Math.max(0, meters) / THEME_SWITCH_METERS) % THEMES.length;
      return THEMES[idx];
    },
    getThemeIndexByDistance: function (meters) {
      return Math.floor(Math.max(0, meters) / THEME_SWITCH_METERS) % THEMES.length;
    },
    getRunSpeedByDistance: function (meters) {
      var boost = (Math.max(0, meters) / 100) * PHYSICS.SPEED_ACCEL_PER_100M;
      return Math.min(PHYSICS.MAX_SPEED, PHYSICS.BASE_SPEED + boost);
    }
  };

  NR.Assets = {
    CONFIG: ASSETS_CONFIG,
    preloadAll: preloadAllAssets,
    getImage: loadAssetImage,
    draw: drawAssetOrPlaceholder,
    drawRunnerNaigua: drawRunnerNaigua,
    drawRunningNaigua: drawRunnerNaigua,
    traceRoundRect: traceRoundRect
  };
})(window);
