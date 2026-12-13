(function () {
  'use strict';

  window.GAMES = [
    {
      id: 'naiwa-jump',
      title: '奶蛙跳一跳（Naiwa Jump）',
      description: '2.5D 等轴测暖瓷软陶风休闲解压跳一跳！长按蓄力、松手起跳，精准落点靶心叠加中心连击与隐藏彩蛋方块加分，全端畅玩轻松上瘾！',
      tags: ['休闲', '奶蛙宇宙', '解压'],
      path: './games/naiwa-jump/index.html',
      coverImage: './games/naiwa-jump/cover.svg',
      coverEmoji: '🐸'
    },
    {
      id: 'naiwa-defense',
      title: '保卫奶蛙（Naiwa Defense）',
      description: '十二星座黄金圣殿清新策略塔防！排兵布阵建造升级特色炮塔、集火障碍爆金币，在晨曦草坪、黄金砂岩与星穹神殿击退来袭敌军，冲刺满血金奶蛙评级！',
      tags: ['策略', '塔防', '奶蛙宇宙'],
      path: './games/naiwa-defense/index.html',
      coverImage: './games/naiwa-defense/cover.svg',
      coverEmoji: '🛡️'
    },
    {
      id: 'tank-trouble',
      title: '坦克动荡（Tank Trouble）',
      description: '驾驶霓虹战车穿梭变幻迷宫！支持单人混战、本地双人对决、4 倍巨型要塞合作打 Boss（围攻双阶段 OMEGA 重装要塞）与联机沙盒。',
      tags: ['动作迷宫', '合作Boss', '双人/触屏'],
      path: './games/tank-trouble/index.html',
      coverImage: './games/tank-trouble/cover.svg',
      coverEmoji: '🎯'
    },
    {
      id: 'naiwa-trial',
      title: '奶蛙的试炼（Naiwa Trial）',
      description: '7 分钟高密度奶黄割草生存试炼！单挑接力登场的 12 生肖 Boss 与 5 大中立强敌，决战半血解锁怒气条触发「疯狂大笑」连放全生肖绝技的终极大笑奶蛙！',
      tags: ['7分钟割草', 'Roguelike', '触屏适配'],
      path: './games/naiwa-trial/index.html',
      coverImage: './games/naiwa-trial/cover.svg',
      coverEmoji: '🐸'
    },
    {
      id: 'naiwa-trial-nightmare',
      title: '奶蛙的试炼：噩梦难度（Naiwa Trial: Nightmare）',
      description: '暗紫雷暴下的高难奶黄割草试炼！直面全面强化的 12 生肖、四蛋终极融合与狂暴大笑奶蛙，挺过深渊禁忌「奶虫」的二阶段蜕变！',
      tags: ['高难割草', '噩梦难度', '触屏适配'],
      path: './games/naiwa-trial-nightmare/index.html',
      coverImage: './games/naiwa-trial-nightmare/cover.svg',
      coverEmoji: '☠️'
    },
    {
      id: 'naiwa-mario',
      title: '超级奶蛙大冒险（Super Naiwa Adventure）',
      description: '操控大笑奶蛙横版闯关冒险！用斜上方冲撞、肚皮千斤坠、奶瓶护盾与气泡二段跳，突破从阳光草地到终极城堡的 7 大主题关卡。',
      tags: ['横版闯关', '7大主题关', '触屏适配'],
      path: './games/naiwa-mario/index.html',
      coverImage: './games/naiwa-mario/cover.svg',
      coverEmoji: '⭐'
    },
    {
      id: 'naigua-run',
      title: '奔跑吧，奶蛙！（Naiwa Run!）',
      description: '带领奶黄家族开启甜点大暴走！单键波浪队列跳跃、凑齐 2~16 只推翻 5 级载具，喝魔法奶茶触发 5 种变身，招到彩蛋奔跑奶蛙还会一路魔性狂笑！',
      tags: ['横版跑酷', '队列玩法', '触屏适配'],
      path: './games/naigua-run/index.html',
      coverImage: './games/naigua-run/cover.svg',
      coverEmoji: '🧋'
    },
        {
      id: 'laughing-naiwa',
      title: '会大笑的奶蛙（Laughing Naiwa）',
      description: '3D 骨骼奶蛙汤姆猫互动舞台！麦克风花栗鼠变声学舌、戳头弹脑门拍肚挠脚心、辣椒冰块尖叫鸡花式整蛊，对抗高难耐受憋笑冲破 Lv.4 捧腹魔性终极大笑，攒笑点币直接解锁切换五套 3D 模型皮肤！',
      tags: ['3D互动', '变声学舌', '全端适配'],
      path: './games/laughing-naiwa/index.html',
      coverImage: './games/laughing-naiwa/cover.svg?v=2',
      coverEmoji: '🐸'
    },
    {
      id: 'naiwa-snake',
      title: '贪吃的奶蛙（Naiwa Snake）',
      description: '带领小奶蛙队列在 2400×2400 草原狂笑乱斗！按住加速触发魔性狂笑甩尾抢豆，撞翻对手爆满地奶蛋，喝奶茶狂吸、吃奶屎无敌喷射，畅玩双模式！',
      tags: ['贪吃乱斗', '双模式', '触屏适配'],
      path: './games/naiwa-snake/index.html',
      coverImage: './games/naiwa-snake/cover.svg',
      coverEmoji: '🐍'
    },
    {
      id: 'naiwa-shooter',
      title: '战斗的奶蛙（Battle Naiwa）',
      description: '竖屏街机雷霆弹幕空战！搭载 3 大主炮与双僚机助阵，吃 P 核触发 8 秒狂笑暴走与清屏冲击波，迎战 4 大主题关生肖巨型 Boss！',
      tags: ['弹幕空战', '机库养成', '触屏适配'],
      path: './games/naiwa-shooter/index.html',
      coverImage: './games/naiwa-shooter/cover.svg',
      coverEmoji: '✈️'
    },
    {
      id: 'naiwa-war',
      title: '对战吧奶蛙（Naiwa Wars）',
      description: '横版 2.5D 实景快节奏爆兵对决！每 7.5 秒极速爆兵倾泻、滚雪球涨经济，支持缩放观战与 10 大兵种克制，积满士气召唤大笑元帅战吼冲锋！',
      tags: ['策略爆兵', '兵种克制', '触屏适配'],
      path: './games/naiwa-war/index.html',
      coverImage: './games/naiwa-war/cover.svg',
      coverEmoji: '⚔️'
    },
    {
      id: 'naiwa-quest',
      title: '闯关吧奶蛙（Naiwa Quest）',
      description: '横版纵深甜品清版大乱斗！用魔性舞步「跳」连招攒气、砸箱抢 6 档品质甜品「唱」出千变音浪，满气开「Rap」变身大笑奶蛙霸体狂飙，激战 3 大主题关食物 Boss！',
      tags: ['横版清版', '唱跳Rap', '触屏适配'],
      path: './games/naiwa-quest/index.html',
      coverImage: './games/naiwa-quest/cover.svg',
      coverEmoji: '🔥'
    },
    {
      id: 'naiwa-crisis',
      title: '奶蛙危机（Naiwa Crisis）',
      description: '可爱零食广场上的高压枪战守卫！用珍珠机枪、爆米花霰弹与高压可乐炸弹罐死守 10 轮猛攻，迎战 8 大远古奶蛙巨兽与终极回归的大笑奶蛙三兄弟！',
      tags: ['零食枪战', '十轮守卫', '触屏适配'],
      path: './games/naiwa-crisis/index.html',
      coverImage: './games/naiwa-crisis/cover.svg',
      coverEmoji: '🥤'
    },
    {
      id: 'naiwa-puzzle',
      title: '奶蛙急急拼（Naiwa Drift Puzzle）',
      description: '碎片会不断飘走的限时高能拼图挑战！在越来越快的狂风气流中眼疾手快抓取细碎拼块，连击触发微风缓速，闯过 7 大主题关卡聆听魔性狂笑！',
      tags: ['限时拼图', '动态飘移', '触屏适配'],
      path: './games/naiwa-puzzle/index.html',
      coverImage: './games/naiwa-puzzle/cover.svg',
      coverEmoji: '🧩'
    },
    {
      id: 'naiwa-slope',
      title: '奶蛙大滑坡（Naiwa Big Slope）',
      description: '森林斜坡上的疯狂越野大逃亡！单键跳跃后空翻叠加火焰狂飙，骑上奶鱼、长条奶蛙、始祖鸟与奶黄越野车冲破黄色木屋，甩开身后翻滚的泥石流！',
      tags: ['斜坡越野', '坐骑叠乘', '触屏适配'],
      path: './games/naiwa-slope/index.html',
      coverImage: './games/naiwa-slope/cover.svg',
      coverEmoji: '🏂'
    },
    {
      id: 'thunder-crash',
      title: '雷霆摔车王（Thunder Crash）',
      description: '纯正极简工业风双键物理喜剧！控油门抬头、压避震蓄力防过载，精准弹射飞入工地、采石谷与立体货场，引爆油桶、矿车与气罐连锁惨案，小心失控爱车回来补刀！',
      tags: ['物理布娃娃', '双键微操', '连锁机关'],
      path: './games/thunder-crash/index.html',
      coverImage: './games/thunder-crash/cover.svg',
      coverEmoji: '🏍️'
    },
    {
      id: 'naiwa-run-3d',
      title: '奶蛙快跑（Naiwa Snow Run）',
      description: '穿梭东北松林木栈道、冰冻小溪与伐木雪场的 3D 解压踩雪跑酷！实时动态 Canvas 踩出双排深脚印、起跳雪窝与滑铲深雪沟，触发 7 秒「暖炉狂笑暴走」脚拖灼热橙色光带震碎雪人、震飞身后暴走大雪怪与巨型雪球，攒金币解锁五套带骨骼 3D 奶蛙皮肤（至尊奶豪等你肝出来）！',
      tags: ['3D跑酷', '踩雪解压', '全端适配'],
      path: './games/naiwa-run-3d/index.html',
      coverImage: './games/naiwa-run-3d/cover.svg?v=2',
      coverEmoji: '🐸'
    }
  ];
})();
