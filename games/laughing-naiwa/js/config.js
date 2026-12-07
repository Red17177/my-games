(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》核心配置文件
   * 挂载到全局 window.LaughConfig，供 audio / physics / renderer / features / game 统一读取
   */

  // ==================== 1. 奶蛙美术色板（严格提取自参考图） ====================
  var PALETTE = {
    bodyLight: '#FFE05C',       // 哑光粘土高光亮黄
    bodyMain: '#FBC732',        // 奶蛙主暖黄
    bodyMid: '#EEA321',         // 身体过渡橘黄
    bodyShadow: '#C77A12',      // 粘土背光阴影
    bellyLight: '#F6EEDF',      // 肚皮中心浅奶油米白
    bellyEdge: '#DFCEB2',       // 肚皮边缘柔化过渡
    eyeSclera: '#8ED19D',       // 标志性淡薄荷绿眼白
    eyeScleraShade: '#62A874',  // 眼白边缘阴影
    pupil: '#151210',           // 死鱼眼纯黑瞳孔
    limbTip: '#3D3126',         // 手掌/脚掌末端深可可棕
    limbMid: '#7D6031',         // 手腕/脚踝渐变棕黄
    mouthInside: '#260E11',     // 口腔深处暗影
    mouthRoof: '#6B242B',       // 上颚暗红
    tongue: '#D8636A',          // 舌头肉粉
    teeth: '#FBFBF8',           // 写实白牙
    teethShade: '#DCD7CE',      // 牙齿边缘阴影
    blush: 'rgba(255, 102, 82, 0.55)',
    tear: '#74D2FF',
    studioGreenTop: '#249957',
    studioGreenBottom: '#167540'
  };

  // ==================== 2. 五阶情绪状态机参数 ====================
  var EMOTION_LEVELS = [
    {
      level: 0,
      id: 'deadpan',
      name: '死鱼眼待机',
      shortName: 'Lv.0 死鱼眼',
      min: 0,
      max: 27.99,
      decayPerSec: 4.8,
      pose: 'idle',
      eyeStyle: 'deadpan',
      mouthStyle: 'flat',
      jiggleAmp: 0.15,
      breathSpeed: 1.8,
      laughIntensity: 0,
      coinMultiplier: 1,
      desc: '淡绿死鱼眼冷漠凝视，毫无波澜'
    },
    {
      level: 1,
      id: 'holding',
      name: '憋笑破防',
      shortName: 'Lv.1 憋笑破防',
      min: 28,
      max: 54.99,
      decayPerSec: 6.8,
      pose: 'holding',
      eyeStyle: 'squint',
      mouthStyle: 'twitch',
      jiggleAmp: 0.45,
      breathSpeed: 4.2,
      laughIntensity: 0.35,
      coinMultiplier: 1,
      desc: '嘴角疯狂抽搐、双肩微抖，随时破功'
    },
    {
      level: 2,
      id: 'chuckle',
      name: '正常憨笑',
      shortName: 'Lv.2 正常憨笑',
      min: 55,
      max: 79.99,
      decayPerSec: 8.8,
      pose: 'hunch',
      eyeStyle: 'happy_arc',
      mouthStyle: 'open_smile',
      jiggleAmp: 0.85,
      breathSpeed: 6.4,
      laughIntensity: 0.68,
      coinMultiplier: 1.5,
      desc: '弯腰捂肚露出白牙，魔性笑声逐渐上头'
    },
    {
      level: 3,
      id: 'roar',
      name: '仰天狂笑',
      shortName: 'Lv.3 仰天狂笑',
      min: 80,
      max: 98.99,
      decayPerSec: 11.5,
      pose: 'skyward',
      eyeStyle: 'tight_shut',
      mouthStyle: 'wide_roar',
      jiggleAmp: 1.35,
      breathSpeed: 9.2,
      laughIntensity: 1.0,
      coinMultiplier: 2,
      desc: '仰天张大嘴露两排白牙狂笑，飙出眼泪'
    },
    {
      level: 4,
      id: 'hypoxia',
      name: '捧腹狂笑失控',
      shortName: 'Lv.4 捧腹狂笑',
      min: 99,
      max: 100,
      decayPerSec: 0,
      pose: 'collapse',
      eyeStyle: 'spiral_tears',
      mouthStyle: 'max_gasp',
      jiggleAmp: 1.9,
      breathSpeed: 13.5,
      laughIntensity: 1.35,
      coinMultiplier: 3,
      durationMin: 5.0,
      durationMax: 8.0,
      exhaustedDuration: 3.0,
      desc: '仰天与弯腰捧腹狂笑剧烈交替、双手猛拍大肚皮，5~8秒后笑脱力回 Lv.0'
    }
  ];

  var STATE_MACHINE = {
    maxHeat: 100,
    minHeat: 0,
    hypoxiaTriggerThreshold: 99,
    hypoxiaDurationMin: 5.0,
    hypoxiaDurationMax: 8.0,
    exhaustedDuration: 3.0,      // Lv.4 结束后精疲力竭瘫软喘气时长（秒）
    comboWindowSec: 1.1,         // 连击判定窗口
    maxComboMultiplier: 1.75,
    heatCooldownDelaySec: 0.55,  // 停止互动后延迟多久开始降温
    voiceCompanionThreshold: 0.14, // 声控陪笑分贝阈值（归一化 0~1）
    shakeImpulseHeat: 10.5,
    shakeCooldownSec: 0.9
  };

  // ==================== 3. 身体 6 大交互碰撞区 ====================
  var BODY_ZONES = {
    head: {
      id: 'head',
      name: '大脑门',
      tapHeat: 2.5,
      rubHeatPerSec: 7,
      dragHeat: 4,
      slapPitch: 1.15
    },
    cheek: {
      id: 'cheek',
      name: '软乎脸颊',
      tapHeat: 3.5,
      rubHeatPerSec: 9.5,
      dragHeat: 6,
      slapPitch: 1.25
    },
    mouth: {
      id: 'mouth',
      name: '大嘴巴',
      tapHeat: 4,
      rubHeatPerSec: 8.5,
      dragHeat: 7.5,
      slapPitch: 1.0
    },
    armpit: {
      id: 'armpit',
      name: '怕痒腋下',
      tapHeat: 6.5,
      rubHeatPerSec: 19,
      dragHeat: 7,
      slapPitch: 1.35
    },
    belly: {
      id: 'belly',
      name: 'Q弹奶油肚',
      tapHeat: 4.8,
      rubHeatPerSec: 14,
      dragHeat: 6,
      slapPitch: 0.72
    },
    foot: {
      id: 'foot',
      name: '敏感脚心',
      tapHeat: 7.5,
      rubHeatPerSec: 22,
      dragHeat: 6.5,
      slapPitch: 1.45
    }
  };

  // ==================== 4. 10 种魔性笑声包 + 随机盲盒 ====================
  var VOICES = [
    {
      id: 'signature',
      name: '招牌大笑',
      icon: '😂',
      desc: '奶蛙原味魔性哈哈哈，浑厚带感最上头',
      price: 0,
      unlockedByDefault: true,
      synth: {
        baseFreq: 215,
        pitchJitter: 28,
        syllableRate: 6.2,
        syllableCount: [4, 7],
        wave: 'sawtooth',
        formantFreq: 860,
        formantQ: 3.2,
        breathMix: 0.22,
        pitchContour: 'fall_bounce',
        reverbMix: 0.14,
        mouthGain: 1.05
      }
    },
    {
      id: 'kettle',
      name: '烧水壶鹅叫',
      icon: '🫖',
      desc: '笑到声带拉满，飙出高音烧水壶+大鹅嘎嘎叫',
      price: 0,
      unlockedByDefault: true,
      synth: {
        baseFreq: 640,
        pitchJitter: 95,
        syllableRate: 7.4,
        syllableCount: [4, 8],
        wave: 'triangle',
        formantFreq: 1950,
        formantQ: 7.5,
        breathMix: 0.45,
        pitchContour: 'kettle_rise',
        reverbMix: 0.12,
        mouthGain: 1.2
      }
    },
    {
      id: 'piggy',
      name: '猪叫抽气',
      icon: '🐷',
      desc: '笑到一半猛吸冷气，噗嗤哼哧根本停不下来',
      price: 0,
      unlockedByDefault: true,
      synth: {
        baseFreq: 168,
        pitchJitter: 36,
        syllableRate: 5.4,
        syllableCount: [4, 7],
        wave: 'sawtooth',
        formantFreq: 620,
        formantQ: 4.8,
        breathMix: 0.35,
        snortChance: 0.55,
        pitchContour: 'snort_gasp',
        reverbMix: 0.1,
        mouthGain: 0.95
      }
    },
    {
      id: 'leak',
      name: '漏气憋笑',
      icon: '💨',
      desc: '像轮胎扎钉子一样呲呲漏气，越憋越想笑',
      price: 30,
      unlockedByDefault: false,
      synth: {
        baseFreq: 310,
        pitchJitter: 18,
        syllableRate: 9.2,
        syllableCount: [5, 9],
        wave: 'sine',
        formantFreq: 2450,
        formantQ: 5.5,
        breathMix: 0.78,
        pitchContour: 'hiss_burst',
        reverbMix: 0.08,
        mouthGain: 0.65
      }
    },
    {
      id: 'delayed',
      name: '延迟反射弧笑',
      icon: '⏳',
      desc: '先死鱼眼沉默 0.7 秒，突然反应过来原地爆笑',
      price: 40,
      unlockedByDefault: false,
      synth: {
        baseFreq: 235,
        pitchJitter: 40,
        syllableRate: 6.8,
        syllableCount: [5, 8],
        delayBeforeLaugh: 0.68,
        wave: 'sawtooth',
        formantFreq: 980,
        formantQ: 3.6,
        breathMix: 0.25,
        pitchContour: 'delayed_explode',
        reverbMix: 0.18,
        mouthGain: 1.15
      }
    },
    {
      id: 'autotune',
      name: '电音混响笑',
      icon: '🎛️',
      desc: '录音棚百万调音师附体，全自动电音节拍大笑',
      price: 55,
      unlockedByDefault: false,
      synth: {
        baseFreq: 261.6,
        scaleSteps: [0, 2, 4, 7, 9, 12],
        pitchJitter: 0,
        syllableRate: 7.0,
        syllableCount: [5, 8],
        wave: 'square',
        formantFreq: 1320,
        formantQ: 4.0,
        breathMix: 0.12,
        pitchContour: 'quantized_step',
        reverbMix: 0.58,
        mouthGain: 1.1
      }
    },
    {
      id: 'glitch',
      name: '鬼畜变速笑',
      icon: '⚡',
      desc: '鬼畜区剪辑特效：忽快忽慢连环切片魔性洗脑',
      price: 65,
      unlockedByDefault: false,
      synth: {
        baseFreq: 290,
        pitchJitter: 120,
        syllableRate: 11.5,
        syllableCount: [6, 11],
        wave: 'sawtooth',
        formantFreq: 1480,
        formantQ: 4.5,
        breathMix: 0.18,
        pitchContour: 'glitch_warp',
        reverbMix: 0.22,
        mouthGain: 1.25
      }
    },
    {
      id: 'villain',
      name: '反派桀桀笑',
      icon: '😈',
      desc: '低沉诡异桀桀桀，仿佛刚抢走全世界鸡腿',
      price: 75,
      unlockedByDefault: false,
      synth: {
        baseFreq: 128,
        pitchJitter: 22,
        syllableRate: 4.8,
        syllableCount: [4, 7],
        wave: 'sawtooth',
        formantFreq: 540,
        formantQ: 5.2,
        breathMix: 0.28,
        pitchContour: 'villain_creep',
        reverbMix: 0.45,
        mouthGain: 1.15
      }
    },
    {
      id: 'robot',
      name: '机械假笑',
      icon: '🤖',
      desc: '毫无感情的“哈·哈·哈”金属礼貌假笑',
      price: 85,
      unlockedByDefault: false,
      synth: {
        baseFreq: 190,
        pitchJitter: 4,
        syllableRate: 4.2,
        syllableCount: [4, 6],
        wave: 'square',
        ringModFreq: 58,
        formantFreq: 1150,
        formantQ: 6.0,
        breathMix: 0.05,
        pitchContour: 'flat_staccato',
        reverbMix: 0.2,
        mouthGain: 0.85
      }
    },
    {
      id: 'dizzy',
      name: '晕笑',
      icon: '😵‍💫',
      desc: '摇晃过头天旋地转，带着颤音的迷糊傻笑',
      price: 95,
      unlockedByDefault: false,
      synth: {
        baseFreq: 245,
        pitchJitter: 52,
        syllableRate: 5.6,
        syllableCount: [4, 8],
        wave: 'triangle',
        vibratoRate: 11.5,
        vibratoDepth: 48,
        formantFreq: 820,
        formantQ: 3.0,
        breathMix: 0.3,
        pitchContour: 'wobble_dizzy',
        reverbMix: 0.32,
        mouthGain: 1.0
      }
    }
  ];

  var RANDOM_VOICE_MODE = {
    id: 'random',
    name: '随机盲盒模式',
    icon: '🎲',
    desc: '每次大笑随机抽取一种魔性笑声（可抽中未解锁体验）'
  };

  // ==================== 5. 5 种互动道具 ====================
  var PROPS = [
    {
      id: 'feather_duster',
      name: '鸡毛掸子',
      icon: '🪶',
      shortHint: '在肚皮/腋下/脚心快速搓动狂挠痒',
      interactionType: 'rub',
      heatPerSec: 20,
      tapHeat: 5.2,
      jiggleForce: 1.1,
      preferredZones: ['armpit', 'foot', 'belly'],
      soundEffect: 'tickle',
      particleColor: '#FFF3C4'
    },
    {
      id: 'studio_mic',
      name: '录音棚麦克风',
      icon: '🎤',
      shortHint: '凑近奶蛙嘴边开启强混响+演播室破防',
      interactionType: 'proximity',
      heatPerSec: 9.5,
      tapHeat: 6,
      reverbBoost: 0.72,
      preferredZones: ['mouth', 'cheek', 'head'],
      soundEffect: 'mic_tap',
      particleColor: '#7BE495'
    },
    {
      id: 'industrial_fan',
      name: '工业大风扇',
      icon: '🌀',
      shortHint: '对着奶蛙猛吹：脸皮肚皮高频抖动、吹飞假发',
      interactionType: 'blow',
      heatPerSec: 12.5,
      tapHeat: 4.5,
      windForce: 1.85,
      blowsWig: true,
      preferredZones: ['head', 'cheek', 'belly'],
      soundEffect: 'fan_wind',
      particleColor: '#CBEFFF'
    },
    {
      id: 'sour_spicy',
      name: '红辣椒/柠檬',
      icon: '🌶️',
      shortHint: '塞到嘴边：极酸/极辣皱脸后原地喷笑',
      interactionType: 'feed',
      heatPerSec: 8,
      tapHeat: 10,
      faceSquash: 1.45,
      preferredZones: ['mouth'],
      soundEffect: 'sour_spicy',
      particleColor: '#FF5B45'
    },
    {
      id: 'rubber_chicken',
      name: '尖叫鸡',
      icon: '🐔',
      shortHint: '疯狂按压发出魔性惨叫，奶蛙当场绷不住',
      interactionType: 'squeeze',
      heatPerSec: 15,
      tapHeat: 10,
      jiggleForce: 1.5,
      preferredZones: ['head', 'belly', 'mouth'],
      soundEffect: 'chicken_scream',
      particleColor: '#FFE047'
    }
  ];

  // ==================== 6. 换装清单（头饰 / 肚皮装 / 涂鸦 / 手持） ====================
  var WARDROBE_CATEGORIES = [
    { id: 'head', name: '头饰', icon: '🎧' },
    { id: 'belly', name: '肚皮装', icon: '👔' },
    { id: 'doodle', name: '肚皮涂鸦', icon: '🖍️' },
    { id: 'held', name: '手持', icon: '🧋' }
  ];

  var WARDROBE = {
    head: [
      { id: 'none', name: '清爽光头', icon: '🥚', desc: '原汁原味哑光大脑门', price: 0, unlockedByDefault: true },
      { id: 'headphones', name: '监听耳机', icon: '🎧', desc: '参考图同款录音棚专业大耳', price: 0, unlockedByDefault: true },
      { id: 'sunglasses', name: '黑超墨镜', icon: '🕶️', desc: '装酷神器，笑崩时滑落鼻梁', price: 35, unlockedByDefault: false },
      { id: 'wig', name: '防脱发假发', icon: '🦱', desc: '狂笑或大风扇一吹就会飞出去', price: 50, unlockedByDefault: false, detachable: true },
      { id: 'crown', name: '黄金皇冠', icon: '👑', desc: '笑神专属纯金小皇冠', price: 80, unlockedByDefault: false },
      { id: 'shower_cap', name: '泡泡浴帽', icon: '🛁', desc: '东北澡堂标配弹力小浴帽', price: 40, unlockedByDefault: false }
    ],
    belly: [
      { id: 'none', name: '原皮奶油肚', icon: '🟡', desc: '手感最好的经典圆润大肚皮', price: 0, unlockedByDefault: true },
      { id: 'crop_top', name: '露脐紧身衣', icon: '👚', desc: '紧绷勒出完美奶油肚轮廓', price: 45, unlockedByDefault: false },
      { id: 'rolled_vest', name: '卷边大爷汗衫', icon: '🎽', desc: '北京比基尼，肚脐以下全敞亮', price: 50, unlockedByDefault: false },
      { id: 'tight_suit', name: '紧绷西装暴徒', icon: '🤵', desc: '大笑到 Lv.3 时纽扣会崩飞', price: 90, unlockedByDefault: false, buttonsPop: true }
    ],
    doodle: [
      { id: 'none', name: '无涂鸦', icon: '✨', desc: '干干净净奶油肚', price: 0, unlockedByDefault: true },
      { id: 'abs', name: '八块腹肌', icon: '💪', desc: '黑色马克笔手绘硬核腹肌', price: 30, unlockedByDefault: false },
      { id: 'lucky', name: '大吉大利', icon: '🧧', desc: '毛笔红字迎财神，喜庆满分', price: 35, unlockedByDefault: false },
      { id: 'no_slap', name: '禁止拍打', icon: '🚫', desc: '写着禁止拍打，但越看越想拍', price: 40, unlockedByDefault: false },
      { id: 'smiley', name: '笑脸', icon: '🙂', desc: '肚皮上再画一张魔性微笑脸', price: 25, unlockedByDefault: false }
    ],
    held: [
      { id: 'none', name: '空手摸肚', icon: '🙌', desc: '经典双棕手随时准备捂肚', price: 0, unlockedByDefault: true },
      { id: 'palm_fan', name: '大蒲扇', icon: '🪭', desc: '乘凉扇风，狂笑时狂拍大腿', price: 35, unlockedByDefault: false },
      { id: 'bbq_skewer', name: '烤串', icon: '🍢', desc: '滋滋冒油的灵魂羊肉串', price: 45, unlockedByDefault: false },
      { id: 'goji_thermos', name: '枸杞保温杯', icon: '🧋', desc: '人到中年，边狂笑边养生', price: 55, unlockedByDefault: false }
    ]
  };

  // ==================== 7. 4 大场景配置 ====================
  var SCENES = [
    {
      id: 'white_studio',
      name: '纯白摄影棚',
      icon: '📸',
      desc: '经典无影白棚，精准还原奶蛙表情包原味质感',
      price: 0,
      unlockedByDefault: true,
      swatch: 'linear-gradient(180deg, #FFFFFF 0%, #EFECE3 100%)',
      reverbBonus: 0.05,
      bgColors: ['#FFFFFF', '#F6F4EE', '#E4DFD3'],
      floorColor: '#E8E3D8',
      lightingTint: 'rgba(255, 250, 235, 0.0)'
    },
    {
      id: 'green_studio',
      name: '绿幕录音棚',
      icon: '🎬',
      desc: '参考图同款绿幕+电容麦架，笑声自带棚内质感',
      price: 0,
      unlockedByDefault: true,
      swatch: 'linear-gradient(180deg, #27A15C 0%, #146B3A 100%)',
      reverbBonus: 0.25,
      bgColors: ['#28A45D', '#1E8A4C', '#146B3A'],
      floorColor: '#125F33',
      lightingTint: 'rgba(92, 230, 146, 0.07)'
    },
    {
      id: 'retro_disco',
      name: '复古迪斯科舞厅',
      icon: '🪩',
      desc: '旋转镜球、霓虹激光束，越笑灯光蹦得越疯',
      price: 70,
      unlockedByDefault: false,
      swatch: 'linear-gradient(135deg, #23113B 0%, #7C1E6D 55%, #FF4E88 100%)',
      reverbBonus: 0.42,
      bgColors: ['#170B2B', '#2F114D', '#120822'],
      floorColor: '#25103F',
      lightingTint: 'rgba(255, 84, 178, 0.12)'
    },
    {
      id: 'bathhouse',
      name: '东北大澡堂',
      icon: '♨️',
      desc: '雾气缭绕、暖黄瓷砖与超大回声，笑声响彻搓澡池',
      price: 85,
      unlockedByDefault: false,
      swatch: 'linear-gradient(180deg, #F6E2C5 0%, #D9A773 100%)',
      reverbBonus: 0.62,
      bgColors: ['#E7D6BE', '#D7BF9E', '#BD9D74'],
      floorColor: '#C5A57E',
      lightingTint: 'rgba(255, 224, 176, 0.14)'
    }
  ];

  // ==================== 8. 8 个隐藏彩蛋笑声图鉴组合 ====================
  var EASTER_EGGS = [
    {
      id: 'ceo_breakdown',
      name: '霸道总裁破防笑',
      icon: '🕶️',
      rewardCoins: 60,
      hint: '墨镜 + 紧绷西装暴徒 + 挠脚心',
      story: '三分凉薄三分讥笑，一挠脚心当场破功纽扣齐飞！',
      voiceOverride: 'villain',
      condition: {
        head: 'sunglasses',
        belly: 'tight_suit',
        zone: 'foot',
        actions: ['rub', 'tap']
      }
    },
    {
      id: 'studio_ng',
      name: '录音棚NG憋不住',
      icon: '🎙️',
      rewardCoins: 45,
      hint: '绿幕录音棚 + 监听耳机 + 录音棚麦克风贴嘴',
      story: '本想严肃录一首深情翻唱，对着麦憋了三秒直接笑场。',
      voiceOverride: 'leak',
      condition: {
        scene: 'green_studio',
        head: 'headphones',
        prop: 'studio_mic',
        zone: 'mouth'
      }
    },
    {
      id: 'bald_crisis',
      name: '发际线放飞狂笑',
      icon: '🌪️',
      rewardCoins: 55,
      hint: '戴防脱发假发时被工业大风扇吹飞（或笑到假发飞出）',
      story: '假发乘风破浪的那一刻，奶蛙彻底放弃了偶像包袱。',
      voiceOverride: 'kettle',
      condition: {
        head: 'wig',
        event: 'wig_flew_off'
      }
    },
    {
      id: 'bathhouse_uncle',
      name: '澡堂老大爷爽笑',
      icon: '♨️',
      rewardCoins: 60,
      hint: '东北大澡堂 + 浴帽或卷边汗衫 + 拍肚皮/鸡毛掸子搓澡',
      story: '这水温和搓澡力度太得劲儿了，瓷砖回声震耳欲聋！',
      voiceOverride: 'piggy',
      condition: {
        scene: 'bathhouse',
        anyWardrobe: { head: 'shower_cap', belly: 'rolled_vest' },
        zone: 'belly'
      }
    },
    {
      id: 'disco_fever',
      name: '迪斯科电音蛙王',
      icon: '🪩',
      rewardCoins: 65,
      hint: '复古迪斯科舞厅 + 电音混响笑 + 达到 Lv.3 仰天狂笑',
      story: '全场灯球为它旋转，每声哈哈都精准踩在 128 BPM 鼓点上。',
      voiceOverride: 'autotune',
      condition: {
        scene: 'retro_disco',
        voice: 'autotune',
        minLevel: 3
      }
    },
    {
      id: 'spicy_chicken_combo',
      name: '酸辣尖叫二重奏',
      icon: '🌶️',
      rewardCoins: 50,
      hint: '在纯白或绿幕棚里用红辣椒/柠檬怼嘴，或狂捏尖叫鸡把奶蛙逗到 Lv.3',
      story: '辣到喷火又被尖叫鸡补刀，奶蛙笑出了鬼畜区高能片段。',
      voiceOverride: 'glitch',
      condition: {
        anyProp: ['sour_spicy', 'rubber_chicken'],
        minLevel: 3
      }
    },
    {
      id: 'health_dizzy',
      name: '中年养生天旋地转',
      icon: '🧋',
      rewardCoins: 55,
      hint: '手持枸杞保温杯 + 肚皮涂鸦「大吉大利」+ 摇晃屏幕',
      story: '枸杞泡得再浓，也架不住被疯狂摇晃后的晕眩傻笑。',
      voiceOverride: 'dizzy',
      condition: {
        held: 'goji_thermos',
        doodle: 'lucky',
        event: 'shake'
      }
    },
    {
      id: 'laugh_god',
      name: '奶蛙笑神登基',
      icon: '👑',
      rewardCoins: 100,
      hint: '戴黄金皇冠 + 肚皮涂鸦「八块腹肌」+ 触发 Lv.4 捧腹狂笑失控',
      story: '八块腹肌全是笑出来的，封你为本世纪最魔性解压之王！',
      voiceOverride: 'signature',
      condition: {
        head: 'crown',
        doodle: 'abs',
        minLevel: 4
      }
    }
  ];

  // ==================== 9. 挑战模式配置 ====================
  var CHALLENGES = [
    {
      id: 'hold_laugh_15',
      name: '15秒憋笑挑战',
      icon: '🤐',
      durationSec: 15,
      rewardCoins: 70,
      failThreshold: 0.42, // 麦克风归一化音量超过此值持续判定破功
      desc: '开启麦克风，奶蛙将火力全开对你狂笑挑衅，15秒内不发出笑声即胜！'
    },
    {
      id: 'make_laugh_10',
      name: '10秒逗笑挑战',
      icon: '🔥',
      durationSec: 10,
      rewardCoins: 60,
      targetLevel: 4,
      desc: '从死鱼眼 Lv.0 开始，10秒内疯狂挠痒/拍肚/用道具把奶蛙逼到 Lv.4 捧腹狂笑！'
    }
  ];

  // ==================== 10. 默认存档结构 ====================
  var DEFAULT_SAVE = {
    coins: 60,
    selectedVoice: 'signature',
    randomVoiceMode: false,
    selectedScene: 'white_studio',
    wardrobe: {
      head: 'none',
      belly: 'none',
      doodle: 'none',
      held: 'none'
    },
    unlockedVoices: ['signature', 'kettle', 'piggy'],
    unlockedScenes: ['white_studio', 'green_studio'],
    unlockedWardrobe: {
      head: ['none', 'headphones'],
      belly: ['none'],
      doodle: ['none'],
      held: ['none']
    },
    unlockedEggs: [],
    stats: {
      totalClicks: 0,
      totalHypoxia: 0,
      holdLaughWins: 0,
      makeLaughWins: 0
    }
  };

  // ==================== 11. 外部真实素材替换占位口 ====================
  var ASSETS_CONFIG = {
    enabled: false,
    basePath: './assets/',
    // 预留真实语音 mp3/wav 覆盖：填入相对路径后，audio.js 可优先加载音频文件，缺省回退 Web Audio 合成
    voices: {
      signature: null,
      kettle: null,
      piggy: null,
      leak: null,
      delayed: null,
      autotune: null,
      glitch: null,
      villain: null,
      robot: null,
      dizzy: null
    },
    // 预留自定义角色贴图/帧序列覆盖：填入路径后，renderer.js 可叠加或替换程序化哑光粘土绘制
    sprites: {
      idle: null,
      studioDeadpan: null,
      hunchLaugh: null,
      skywardLaugh: null,
      collapseLaugh: null
    },
    // 预留自定义场景背景图覆盖
    scenes: {
      white_studio: null,
      green_studio: null,
      retro_disco: null,
      bathhouse: null
    },
    // 预留道具贴图覆盖
    props: {
      feather_duster: null,
      studio_mic: null,
      industrial_fan: null,
      sour_spicy: null,
      rubber_chicken: null
    }
  };

  // 辅助查找工具
  function findById(list, id) {
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  }

  function getEmotionLevelByHeat(heat) {
    var clamped = Math.max(STATE_MACHINE.minHeat, Math.min(STATE_MACHINE.maxHeat, heat));
    for (var i = EMOTION_LEVELS.length - 1; i >= 0; i--) {
      if (clamped >= EMOTION_LEVELS[i].min) {
        return EMOTION_LEVELS[i];
      }
    }
    return EMOTION_LEVELS[0];
  }

  global.LaughConfig = {
    STORAGE_KEY: 'laughing_naiwa_save_v1',
    PALETTE: PALETTE,
    EMOTION_LEVELS: EMOTION_LEVELS,
    STATE_MACHINE: STATE_MACHINE,
    BODY_ZONES: BODY_ZONES,
    VOICES: VOICES,
    RANDOM_VOICE_MODE: RANDOM_VOICE_MODE,
    PROPS: PROPS,
    WARDROBE_CATEGORIES: WARDROBE_CATEGORIES,
    WARDROBE: WARDROBE,
    SCENES: SCENES,
    EASTER_EGGS: EASTER_EGGS,
    CHALLENGES: CHALLENGES,
    DEFAULT_SAVE: DEFAULT_SAVE,
    ASSETS_CONFIG: ASSETS_CONFIG,
    findById: findById,
    getEmotionLevelByHeat: getEmotionLevelByHeat
  };
})(window);
