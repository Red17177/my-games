(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  var isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  QQG.CONFIG = {
    version: '1.5.5-perf-mobile-polish',
    isMobile: isMobile,
    worldSize: 400,
    playBound: 168,
    eyeHeight: 1.75,
    playerRadius: 0.55,
    walkSpeed: 7.5,
    sprintSpeed: 13.5,
    flySpeed: 26.0,
    gravity: 22.0,
    jumpSpeed: 8.8,
    maxDpr: isMobile ? 1.5 : 2.0,
    shadowMapSize: isMobile ? 512 : 1024,

    // 玩家初始出生点（Step 6 交互验收机位）：羊村大铁门外主干道，即刻体验开门互动与首次打卡解锁
    spawn: {
      x: -17.5,
      z: 0.0,
      yaw: Math.PI * 0.5,
      pitch: 0.05
    },

    // 三区经典色板（Hex）
    colors: {
      skyDay: 0x7ec8ff,
      skyWolf: 0x4b3d68,
      fogDay: 0xd6f1ff,
      fogWolf: 0x54456f,
      grassBright: 0x6bcb5f,
      grassLight: 0x9be068,
      pathWarm: 0xe8c98f,
      riverWater: 0x3bb7e8,
      riverFoam: 0xb6f0ff,
      woodWarm: 0xb87a44,
      woodDark: 0x7c4e28,
      ropeTan: 0xd8b77c,
      devilGround: 0x524c5c,
      devilGrass: 0x4b5645,
      cliffRock: 0x403c4e,
      mountainGreen: 0x57a967,
      mountainWolf: 0x483c63
    },

    // 羊村椭圆形防狼围栏参数
    villageBounds: {
      cx: -76,
      cz: 2,
      rx: 52,
      rz: 60
    },

    // 木板吊桥参数（原点 0, 0）
    bridge: {
      xMin: -13.2,
      xMax: 13.2,
      halfWidth: 2.35,
      baseY: 0.72,
      archHeight: 1.15
    },

    // 全图 16 处经典地标快捷传送（全覆盖 12 处打卡地标 + 教室内 + 狼堡各层 + 高空航拍）
    teleports: [
      {
        id: 'sheep_gate',
        name: '羊村大铁门 · 哨塔与电网',
        desc: '按 E 开关铁门，还可敲响哨塔警报钟、测试高压电网与推吊床',
        zone: 'sheep',
        tag: '羊村',
        x: -17.5, y: null, z: 0.0,
        yaw: Math.PI * 0.5, pitch: 0.05,
        fly: false
      },
      {
        id: 'school_gate',
        name: '大肥羊学校 · 喷泉与操场',
        desc: '可开启 M 形庆典喷泉水柱，在操场来一记三分球投篮',
        zone: 'sheep',
        tag: '羊村',
        x: -72.0, y: null, z: -15.5,
        yaw: 0, pitch: 0.04,
        fly: false
      },
      {
        id: 'school_classroom',
        name: '大肥羊学校 · 经典教室内',
        desc: '步入主教学楼内部，参观黑板讲台与 6 套小羊耳朵木椅课桌',
        zone: 'sheep',
        tag: '羊村',
        x: -72.0, y: null, z: -32.2,
        yaw: 0, pitch: 0.02,
        fly: false
      },
      {
        id: 'plaza',
        name: '羊村中央庆典广场',
        desc: '软绵绵先祖雕像、庆典彩旗，东北侧可加速羊村大风车',
        zone: 'sheep',
        tag: '羊村',
        x: -54.0, y: null, z: 4.0,
        yaw: Math.PI * 0.5, pitch: 0.04,
        fly: false
      },
      {
        id: 'slowy_lab',
        name: '慢羊羊村长实验室 · 可入内',
        desc: '直接步入穹顶实验室，参观荧光绿培养舱、蓝屏主控台并按 E 超频发明',
        zone: 'sheep',
        tag: '羊村',
        x: -53.2, y: null, z: 16.8,
        yaw: -Math.PI * 0.72, pitch: 0.04,
        fly: false
      },
      {
        id: 'canteen',
        name: '羊村食堂 · 可入内品尝蛋糕',
        desc: '走进大锅盖食堂参观开放式厨房、青草蛋糕柜与长条餐桌，按 E 品尝蛋糕',
        zone: 'sheep',
        tag: '羊村',
        x: -88.2, y: null, z: 4.0,
        yaw: Math.PI * 0.5, pitch: 0.03,
        fly: false
      },
      {
        id: 'sheep_houses',
        name: '五位小羊特色羊舍 · 全可入内',
        desc: '喜/美/懒/沸/暖五座羊舍全部敞开可入内，4座双层可登楼参观原版内饰',
        zone: 'sheep',
        tag: '羊村',
        x: -70.0, y: null, z: 28.0,
        yaw: Math.PI * 0.85, pitch: 0.03,
        fly: false
      },
      {
        id: 'north_windmill',
        name: '北山坡 13 米观景大风车',
        desc: '强风加速 13 米巨型木格布帆旋转，俯瞰草原林海',
        zone: 'sheep',
        tag: '外围',
        x: -35.5, y: null, z: -68.0,
        yaw: 0.36, pitch: 0.12,
        fly: false
      },
      {
        id: 'picnic_clearing',
        name: '森林野餐空地与秋千',
        desc: '红白野餐布与青草蛋糕，按 E 用力把木秋千推高高',
        zone: 'sheep',
        tag: '外围',
        x: -27.0, y: null, z: 48.0,
        yaw: 0.65, pitch: 0.04,
        fly: false
      },
      {
        id: 'welcome_sign',
        name: '青青草原大欢迎牌',
        desc: '河岸主路旁红瓦木构欢迎牌坊，打卡留念经典机位',
        zone: 'river',
        tag: '河岸',
        x: -15.0, y: null, z: -7.5,
        yaw: 0.58, pitch: 0.06,
        fly: false
      },
      {
        id: 'bridge',
        name: '青青河木板吊桥',
        desc: '一桥分两界：西岸晴空万里、东岸魔鬼森林紫雾缭绕',
        zone: 'river',
        tag: '过渡带',
        x: -14.5, y: null, z: 2.0,
        yaw: -Math.PI * 0.48, pitch: -0.02,
        fly: false
      },
      {
        id: 'fishing_pier',
        name: '青青河西岸钓鱼码头',
        desc: '按 E 甩竿垂钓，随机钓起青青河肥鱼或灰太狼平底锅',
        zone: 'river',
        tag: '河岸',
        x: -6.5, y: null, z: 28.0,
        yaw: -Math.PI * 0.5, pitch: -0.04,
        fly: false
      },
      {
        id: 'wolf_gate',
        name: '狼堡大门与铁链吊桥',
        desc: '4层紫灰高塔、粉红补丁尖顶侧塔与狼爪拱门，可进楼逐层登顶',
        zone: 'wolf',
        tag: '狼堡',
        x: 67.5, y: null, z: 0.0,
        yaw: -Math.PI * 0.5, pitch: 0.16,
        fly: false
      },
      {
        id: 'wolf_hall',
        name: '狼堡 1F 大厅 · 煮羊大铁锅',
        desc: '按 E 添柴加火让大铁锅猛烈沸腾，沿东侧楼梯可上 2F~4F',
        zone: 'wolf',
        tag: '狼堡',
        x: 95.8, y: 5.4, z: 0.0,
        yaw: -Math.PI * 0.5, pitch: 0.03,
        fly: false
      },
      {
        id: 'wolf_lab',
        name: '狼堡 1F · 灰太狼实验室',
        desc: '按 E 超频启动 KL-001 紫晶克隆机实验舱，体验科幻电弧过载',
        zone: 'wolf',
        tag: '狼堡',
        x: 97.5, y: 5.4, z: 6.2,
        yaw: -Math.PI * 0.72, pitch: 0.03,
        fly: false
      },
      {
        id: 'wolf_balcony',
        name: '狼堡 2F · 红太狼卧室与大阳台',
        desc: '参观红太狼平底锅墙架与贵族大床，走出拱形阳台远眺羊村',
        zone: 'wolf',
        tag: '狼堡',
        x: 92.2, y: 12.0, z: 3.0,
        yaw: Math.PI * 0.5, pitch: -0.05,
        fly: false
      },
      {
        id: 'wolf_rooftop',
        name: '狼堡 4F 天台 · 双瞭望尖塔',
        desc: '登顶 35 米哥特城堡最高处，在大雪中俯瞰整片青青草原',
        zone: 'wolf',
        tag: '狼堡',
        x: 99.5, y: 31.8, z: 0.0,
        yaw: Math.PI * 0.5, pitch: -0.14,
        fly: false
      },
      {
        id: 'grassland_sky',
        name: '青青草原全景航拍',
        desc: '飞翔视角俯瞰满屏树林花海、飘动白云、羊村与狼堡',
        zone: 'sky',
        tag: '航拍',
        x: -24.0, y: 44.0, z: 68.0,
        yaw: 0.25, pitch: -0.42,
        fly: true
      }
    ],

    // 小地图展示的关键地标点
    mapMarkers: [
      { x: 0, z: 0, color: '#ffd447', r: 3.4, label: '桥' },
      { x: -24.6, z: 0, color: '#ffffff', r: 3.5, label: '门' },
      { x: -72, z: -34, color: '#e65b38', r: 3.4, label: '校' },
      { x: -62, z: 4, color: '#ffe57f', r: 3.4, label: '广' },
      { x: -42, z: -84, color: '#f59e0b', r: 3.5, label: '风' },
      { x: -32, z: 44, color: '#ff7875', r: 3.2, label: '野' },
      { x: -2.2, z: 28, color: '#38bdf8', r: 3.0, label: '钓' },
      { x: 102, z: 0, color: '#e05288', r: 4.2, label: '狼' }
    ]
  };
})(window);
