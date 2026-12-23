(function () {
  'use strict';

  window.GAMES = [
    {
      id: 'naiwa-jump',
      title: '奶蛙跳一跳（Naiwa Jump）',
      description: '2.5D 等轴测暖瓷软陶风休闲解压跳一跳！长按蓄力、松手起跳，精准落点靶心叠加中心连击与隐藏彩蛋方块加分，全端畅玩轻松上瘾！',
      tags: ['休闲', '奶蛙宇宙', '解压'],
      path: './games/naiwa-jump/index.html',
      coverImage: './games/naiwa-jump/cover.svg?v=2',
      coverEmoji: '🐸'
    },
    {
      id: 'naiwa-defense',
      title: '保卫奶蛙（Naiwa Defense）',
      description: '十二星座黄金圣殿清新策略塔防！排兵布阵建造升级特色炮塔、集火障碍爆金币，在晨曦草坪、黄金砂岩与星穹神殿击退来袭敌军，冲刺满血金奶蛙评级！',
      tags: ['策略', '塔防', '奶蛙宇宙'],
      path: './games/naiwa-defense/index.html',
      coverImage: './games/naiwa-defense/cover.svg?v=2',
      coverEmoji: '🛡️'
    },
    {
      id: 'tank-trouble',
      title: '坦克动荡（Tank Trouble）',
      description: '驾驶霓虹战车穿梭变幻迷宫！新增 6 大 AI 天梯 1v1 单挑（Doubao→DeepSeek→Grok→Gemini→Claude→终极不可战胜 GPT，九局五胜），并支持单人混战、双人对决与合作打 Boss。',
      tags: ['1v1 AI单挑', '动作迷宫', '合作Boss'],
      path: './games/tank-trouble/index.html',
      coverImage: './games/tank-trouble/cover.svg?v=2',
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
      id: 'naiwa-trial-2',
      title: '奶蛙的试炼 修仙版',
      description: '传统大宝剑环绕护体的修仙割草续作！在五行秘境御剑斩妖、集齐 8 大修仙法宝、6 大飞升超武与 5 件上古仙宝，破 3 档仙箱拿神符，激战 8 大妖王、双形态青莲奶蛙剑尊与隐藏真结局「鸿蒙奶道祖」！',
      tags: ['御剑修仙', '五行秘境', '全端适配'],
      path: './games/naiwa-trial-2/index.html',
      coverImage: './games/naiwa-trial-2/cover.svg?v=2',
      coverEmoji: '⚔️'
    },
    {
      id: 'naiwa-mario',
      title: '超级奶蛙大冒险（Super Naiwa Adventure）',
      description: '操控大笑奶蛙横版闯关冒险！用斜上方冲撞、肚皮千斤坠、奶瓶护盾与气泡二段跳，突破从阳光草地到终极城堡的 7 大主题关卡。',
      tags: ['横版闯关', '7大主题关', '触屏适配'],
      path: './games/naiwa-mario/index.html',
      coverImage: './games/naiwa-mario/cover.svg?v=2',
      coverEmoji: '⭐'
    },
    {
      id: 'naigua-run',
      title: '奔跑吧，奶蛙！（Naiwa Run!）',
      description: '带领奶黄家族开启甜点大暴走！单键波浪队列跳跃、凑齐 2~16 只推翻 5 级载具，喝魔法奶茶触发 5 种变身，招到彩蛋奔跑奶蛙还会一路魔性狂笑！',
      tags: ['横版跑酷', '队列玩法', '触屏适配'],
      path: './games/naigua-run/index.html',
      coverImage: './games/naigua-run/cover.svg?v=2',
      coverEmoji: '🧋'
    },
        {
      id: 'laughing-naiwa',
      title: '会大笑的奶蛙（Laughing Naiwa）',
      description: '3D 骨骼奶蛙互动喜剧舞台！麦克风花栗鼠变声学舌、戳头弹脑门拍肚挠脚心、辣椒冰块尖叫鸡花式整蛊，对抗高难耐受憋笑冲破 Lv.4 捧腹魔性终极大笑，攒笑点币直接解锁切换五套 3D 模型皮肤！',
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
      coverImage: './games/naiwa-war/cover.svg?v=2',
      coverEmoji: '⚔️'
    },
    {
      id: 'naiwa-quest',
      title: '闯关吧奶蛙（Naiwa Quest）',
      description: '横版纵深甜品清版大乱斗！用魔性舞步「跳」连招攒气、砸箱抢 6 档品质甜品「唱」出千变音浪，满气开「Rap」变身大笑奶蛙霸体狂飙，激战 3 大主题关食物 Boss！',
      tags: ['横版清版', '唱跳Rap', '触屏适配'],
      path: './games/naiwa-quest/index.html',
      coverImage: './games/naiwa-quest/cover.svg?v=2',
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
      description: '极限雪山速降逃亡！单键起跳、空中长按 360° 后空翻叠满 8 倍黄焰→蓝焰碎石加速，骑乘并叠乘企鹅、双形态雪怪、老鹰与雪地摩托冲破木屋、甩开滚滚雪崩！',
      tags: ['滑雪冒险', '坐骑叠乘', '触屏适配'],
      path: './games/naiwa-slope/index.html',
      coverImage: './games/naiwa-slope/cover.svg?v=3',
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
      coverImage: './games/naiwa-run-3d/cover.svg?v=4',
      coverEmoji: '🐸'
    },
    {
      id: 'mochi-merge',
      title: '团子烘焙屋（Mochi Bakery Merge）',
      description: '暖瓷软陶风 3D 物理合成解压小游戏！左右落位放下 Q 弹甜点小动物，从蓝莓马卡龙小鸡一路合成至终极「皇冠舒芙蕾猫」，连击触发最高双倍加分，攒满能量还能轻晃玻璃罐绝境翻盘！',
      tags: ['3D合成', '解压休闲', '全端适配'],
      path: './games/mochi-merge/index.html',
      coverImage: './games/mochi-merge/cover.svg',
      coverEmoji: '🧁'
    },
    {
      id: 'claw-machine',
      title: '星云盲盒抓机（Pastel Capsule Claw）',
      description: '3D 复古霓虹桌面盲盒抓机！支持正面/侧面双视角切换与地面瞄准光环，每局 6 枚代币抓取 6 款原创星云盲盒玩偶与马卡龙扭蛋，触发最高双倍连抓倍率并点亮专属盲盒展示架！',
      tags: ['3D抓机', '盲盒收藏', '全端适配'],
      path: './games/claw-machine/index.html',
      coverImage: './games/claw-machine/cover.svg',
      coverEmoji: '🧸'
    },
    {
      id: 'neon-pinball',
      title: '霓虹肉鸽弹珠台（Neon Roguelike Pinball）',
      description: '暗夜霓虹风 2D 物理肉鸽弹珠街机！6 次子步高精度碰撞、左右发光挡板与弹簧发射道，击碎顶部 TNT 连锁砖阵、穿过 ×3 旋转传送门，每过一波三选一解锁分身球、穿透激光、黑洞引力等 7 大肉鸽遗物！',
      tags: ['物理弹珠', '肉鸽构筑', '全端适配'],
      path: './games/neon-pinball/index.html',
      coverImage: './games/neon-pinball/cover.svg?v=2',
      coverEmoji: '🔮'
    },
    {
      id: 'piano-tiles',
      title: '星光别踩白块（Starlight Piano Tiles）',
      description: '高对比四轨星光钢琴音游！只踩亮色琴键、绝不碰白块，内含街机无尽、经典 50 块竞速与禅意 30 秒三大模式，支持经典钢琴黑/粉樱马卡龙/赛博霓虹三套主题、5 首内置钢琴曲目与长按/FEVER ×2/皇冠块！',
      tags: ['节奏音游', '手速冲榜', '全端适配'],
      path: './games/piano-tiles/index.html',
      coverImage: './games/piano-tiles/cover.svg?v=2',
      coverEmoji: '🎹'
    },
    {  
      id: 'naiwa-hillclimb',
      title: '奶蛙越野登山车（Naiwa Hill Climb）',
      description: '双弹簧避震物理越野爬坡！控油门与刹车稳住重心飞跃空翻、捡红油桶续命，挑战阿尔卑斯草原、极地冰川与月球低重力三大地形，在车库永久改装引擎、避震、抓地力与油箱！',
      tags: ['物理越野', '车库改装', '全端适配'],
      path: './games/naiwa-hillclimb/index.html',
      coverImage: './games/naiwa-hillclimb/cover.svg?v=2',
      coverEmoji: '🚙'
    },
    {
      id: 'slingshot-naiwa',
      title: '奶蛙弹弓（Naiwa Slingshot）',
      description: '远程超宽视距物理弹弓拆迁！拉满弹弓发射重锤角怪、冰晶刺客、熔岩爆弹魔与疾风影翼怪，轰塌木板/冰块/石柱/TNT 堡垒，把躲在里面的正版奶蛙全部掀翻！',
      tags: ['物理弹弓', '拆楼解压', '全端适配'],
      path: './games/slingshot-naiwa/index.html',
      coverImage: './games/slingshot-naiwa/cover.svg?v=3',
      coverEmoji: '🎯'
    },
    {
      id: 'naiwa-hook',
      title: '奶蛙飞索（Naiwa Hook）',
      description: '无尽高空物理摆荡跑酷！单键长按抓住浮空金色锚环荡出星光圆弧，松手飞跃穿越弹簧床与加速环、躲避空中棘刺，横跨 5 大天穹秘境冲击最远纪录！',
      tags: ['无尽跑酷', '物理飞索', '全端适配'],
      path: './games/naiwa-hook/index.html',
      coverImage: './games/naiwa-hook/cover.svg?v=3',
      coverEmoji: '🪢'
    },
    {
      id: 'naiwa-brick',
      title: '奶蛙弹球破砖机（Naiwa Brick Breaker）',
      description: '暗夜霓虹肉鸽弹球打砖块！拉激光瞄准线发射成群奶蛙能量球疯狂连环弹射，吃 +1 球、引爆 TNT，每 3 波三选一解锁连锁闪电、烈焰溅射、暴击核心与冰霜护盾！',
      tags: ['肉鸽破砖', '满屏弹射', '全端适配'],
      path: './games/naiwa-brick/index.html',
      coverImage: './games/naiwa-brick/cover.svg?v=3',
      coverEmoji: '⚡'
    },
    {
      id: 'burning-naiwa',
      title: '燃烧的奶蛙（Burning Naiwa）',
      description: '竖屏森林弹弓蓄力塔防！拉弓蓄力点燃烈焰、冰霜、三连分裂、雷霆、重装炸弹与圣骑 6 大软陶奶蛙，轰退蓝角小恶魔、重甲独角仙与巨型尖刺毛虫王 Boss！',
      tags: ['竖屏弹弓', '蓄力燃烧', '全端适配'],
      path: './games/burning-naiwa/index.html',
      coverImage: './games/burning-naiwa/cover.svg?v=3',
      coverEmoji: '🔥'
    },
    {
      id: 'naiwa-gate-rush',
      title: '奶蛙冲冲冲（Naiwa Gate Rush）',
      description: '超解压天空大桥倍率门突突突！左右走位穿过蓝色 ×2 / +N 增兵门避开红色减兵门，率领数十只奶蛙小队端起加特林疯狂扫射油桶，终极集火轰爆巨型熔岩奶蛙 Boss！',
      tags: ['倍率增兵', '爽快扫射', '全端适配'],
      path: './games/naiwa-gate-rush/index.html',
      coverImage: './games/naiwa-gate-rush/cover.svg?v=3',
      coverEmoji: '🔫'
    },
    {
      id: 'save-naiwa',
      title: '救救奶蛙（Save Naiwa）',
      description: '魔性一笔画线物理护盾闯关！用有限墨水为正版软陶奶蛙画出真实重力护盾，在岩浆池、尖刺与斜坡地形中死守 6 秒抵挡凶萌虎头蜂奶蛙狂轰乱炸，省墨冲三星！',
      tags: ['一笔画线', '物理解谜', '全端适配'],
      path: './games/save-naiwa/index.html',
      coverImage: './games/save-naiwa/cover.svg?v=3',
      coverEmoji: '🐝'
    },
    {
      id: 'naiwa-tower-math',
      title: '奶蛙爬塔比大小（Naiwa Tower Math）',
      description: '上头战力数字算术爬塔！指挥骑士奶蛙精算加减乘除顺序，先斩弱怪吸收战力、巧夺圣剑翻倍、避开诅咒陷阱，一刀劈飞喷火恶龙奶蛙救出塔顶皇冠宝箱奶蛙！',
      tags: ['算术爬塔', '策略益智', '全端适配'],
      path: './games/naiwa-tower-math/index.html',
      coverImage: './games/naiwa-tower-math/cover.svg?v=2',
      coverEmoji: '⚔️'
    },
    {
      id: 'naiwa-black-hole',
      title: '黑洞大嘴奶蛙（Naiwa Black Hole）',
      description: '90 秒玩具城大吞噬竞技！化身紫金漩涡大嘴奶蛙从 Lv.1 路障锥、汉堡、小汽车一路吞噬进化至 Lv.8，连整栋摩天大楼与对手黑洞统统吸入肚中冲刺全城第一！',
      tags: ['黑洞吞噬', '90秒竞技', '全端适配'],
      path: './games/naiwa-black-hole/index.html',
      coverImage: './games/naiwa-black-hole/cover.svg?v=2',
      coverEmoji: '🌀'
    },
    {
      id: 'naiwa-pull-pin',
      title: '拔针救奶蛙（Naiwa Pull Pin）',
      description: '经典地牢物理拔插销解谜！点击或拖动金色圆环按顺序抽针，用清水冷却熔岩成石块、借巨石与岩浆制服鲨鱼奶蛙，护送红围巾探险奶蛙安全抱回全部金币！',
      tags: ['拔针解谜', '物理机关', '全端适配'],
      path: './games/naiwa-pull-pin/index.html',
      coverImage: './games/naiwa-pull-pin/cover.svg',
      coverEmoji: '📍'
    },
    {
      id: 'naiwa-tile-match',
      title: '奶了个蛙（Naiwa Tile Match）',
      description: '上头立体叠层三消闯关！从第 1 关热身草地一路挑战至 150 张牌的奶蛙圣殿，集齐 3 张同款职业奶蛙牌放入 7 格木槽即刻消除，善用移出、撤回与洗牌三大道具破局！',
      tags: ['立体三消', '叠层闯关', '全端适配'],
      path: './games/naiwa-tile-match/index.html',
      coverImage: './games/naiwa-tile-match/cover.svg',
      coverEmoji: '🧩'
    },
    {
      id: 'naiwa-parking-jam',
      title: '奶蛙停车大挪移（Naiwa Parking Jam）',
      description: '烧脑滑块挪车解谜！沿车身方向挪动校车奶蛙、跑车奶蛙、冰淇淋车与警车奶蛙，避开护栏与交警老奶奶奶蛙，在有限步数内丝滑清空整座阳光玩具停车场！',
      tags: ['滑块挪车', '策略益智', '全端适配'],
      path: './games/naiwa-parking-jam/index.html',
      coverImage: './games/naiwa-parking-jam/cover.svg',
      coverEmoji: '🚗'
    },
    {
      id: 'naiwa-ocean-eat',
      title: '奶蛙大鱼吃小鱼（Naiwa Ocean Eat）',
      description: '阳光珊瑚礁大吞噬进化！化身小鱼苗奶蛙追吃小鱼苗一路进化至小丑鱼、刺豚、章鱼、锤头鲨与 Lv.6 霸王虎鲸奶蛙，连吃 5 条开启 Frenzy ×2 狂暴翻倍吞噬！',
      tags: ['大鱼吃小鱼', '吞噬进化', '全端适配'],
      path: './games/naiwa-ocean-eat/index.html',
      coverImage: './games/naiwa-ocean-eat/cover.svg',
      coverEmoji: '🐳'
    },
    {
      id: 'naiwa-tower-bloxx',
      title: '奶蛙叠叠乐摩天塔（Naiwa Tower Bloxx）',
      description: '超治愈公寓叠高高节奏挑战！看准红吊钩钟摆过中线精准落楼，偏差 ≤ 8% 触发 PERFECT 金光连击稳住晃动塔身，一路从蓝天草地直冲夕阳云端与银河星空！',
      tags: ['叠楼挑战', '节奏手感', '全端适配'],
      path: './games/naiwa-tower-bloxx/index.html',
      coverImage: './games/naiwa-tower-bloxx/cover.svg',
      coverEmoji: '🏗️'
    },
    {
      id: 'naiwa-pixel-smash',
      title: '霓虹碎砖风暴（Neon Pixel Smash）',
      description: '暗夜赛博霓虹超密微砖打砖块！内置 15 大手工霓虹像素关卡与无尽超频模式，操控激光挡板把弹球送进钢铁窄缝，引爆数百块荧光微砖与 TNT 链式轰炸，接住 ×3 分裂、烈焰穿透与双联激光胶囊爽快清屏！',
      tags: ['霓虹街机', '15大关卡', '多球狂轰'],
      path: './games/naiwa-pixel-smash/index.html',
      coverImage: './games/naiwa-pixel-smash/cover.svg?v=3',
      coverEmoji: '🧱'
    },
    {
      id: 'qingqing-grassland-3d',
      title: '青青草原 3D（Qingqing Grassland 3D）',
      description: '3D 开放漫游复刻经典《喜羊羊与灰太狼 · 青青草原》！横跨羊村大铁门、大肥羊学校、慢羊羊实验室、五位小羊特色羊舍、青青河吊桥与河对岸灰太狼哥特城堡，内置 17 处趣味机关互动、12 大经典地标打卡图鉴、纯 Web Audio 区域音效与纯净拍照模式，支持自由飞翔与双端畅游！',
      tags: ['3D漫游', '地标打卡', '全端适配'],
      path: './games/qingqing-grassland-3d/index.html',
      coverImage: './games/qingqing-grassland-3d/cover.svg?v=1',
      coverEmoji: '🐑'
    },
    {
      id: 'football-allstars',
      title: '足球全明星（Football All-Stars）',
      description: '4v4 跨界全明星 2.5D 足球对决！9 大足坛巨星迎战奶蛙、臭企鹅、哈基米、做题王、大肥鱼，每位球星自带专属大招，支持 1P/2P 双人对战、三档 AI 与触屏畅玩！',
      tags: ['体育竞技', '4v4对战', '全明星'],
      path: './games/football-allstars/index.html',
      coverImage: './games/football-allstars/cover.svg?v=1',
      coverEmoji: '⚽'
    }
  ];
})();
