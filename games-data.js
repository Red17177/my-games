(function () {
  'use strict';

  window.GAMES = [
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
      description: '超解压哑光粘土奶蛙互动舞台！拍肚皮、搓腋下挠脚心、捏脸扒嘴触发 Lv.4 捧腹狂笑，解锁 11 种魔性笑声、换装彩蛋图鉴、双限时挑战与录屏导出。',
      tags: ['解压互动', '魔性声控', '全端适配'],
      path: './games/laughing-naiwa/index.html',
      coverImage: './games/laughing-naiwa/cover.svg',
      coverSvg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" width="480" height="270" role="img" aria-label="会大笑的奶蛙 - 一起大笑！">' +
        '<defs>' +
        '<linearGradient id="lnw-bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="68%" stop-color="#FFFDF7"/><stop offset="100%" stop-color="#FFF4D6"/></linearGradient>' +
        '<radialGradient id="lnw-glow-main" cx="65%" cy="54%" r="44%"><stop offset="0%" stop-color="#FFE68A" stop-opacity="0.72"/><stop offset="48%" stop-color="#FFF3C4" stop-opacity="0.42"/><stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="lnw-glow-soft" cx="25%" cy="46%" r="36%"><stop offset="0%" stop-color="#FFF0BA" stop-opacity="0.34"/><stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="lnw-clay-body" cx="38%" cy="28%" r="72%" fx="34%" fy="22%"><stop offset="0%" stop-color="#FFEA75"/><stop offset="28%" stop-color="#FDCF3A"/><stop offset="68%" stop-color="#F1A922"/><stop offset="92%" stop-color="#D48414"/><stop offset="100%" stop-color="#BA6B0E"/></radialGradient>' +
        '<radialGradient id="lnw-clay-head" cx="42%" cy="24%" r="70%"><stop offset="0%" stop-color="#FFF08A"/><stop offset="38%" stop-color="#FDD13C"/><stop offset="78%" stop-color="#EE9F1F"/><stop offset="100%" stop-color="#CC7B12"/></radialGradient>' +
        '<radialGradient id="lnw-belly" cx="44%" cy="34%" r="64%"><stop offset="0%" stop-color="#FFFDF8"/><stop offset="56%" stop-color="#F5ECDC"/><stop offset="86%" stop-color="#E5D4B6"/><stop offset="100%" stop-color="#D7BE96"/></radialGradient>' +
        '<linearGradient id="lnw-leg-l" x1="20%" y1="0%" x2="80%" y2="100%"><stop offset="0%" stop-color="#F1A922"/><stop offset="65%" stop-color="#D98B17"/><stop offset="100%" stop-color="#A86518"/></linearGradient>' +
        '<linearGradient id="lnw-leg-r" x1="20%" y1="0%" x2="85%" y2="100%"><stop offset="0%" stop-color="#F6B828"/><stop offset="68%" stop-color="#DB8B16"/><stop offset="100%" stop-color="#9A5C18"/></linearGradient>' +
        '<linearGradient id="lnw-foot" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#7B623B"/><stop offset="48%" stop-color="#4A3B2B"/><stop offset="100%" stop-color="#2D231A"/></linearGradient>' +
        '<linearGradient id="lnw-arm-l" x1="15%" y1="10%" x2="92%" y2="88%"><stop offset="0%" stop-color="#FFE263"/><stop offset="44%" stop-color="#F5B427"/><stop offset="74%" stop-color="#96743B"/><stop offset="100%" stop-color="#3E3226"/></linearGradient>' +
        '<linearGradient id="lnw-arm-r" x1="82%" y1="12%" x2="10%" y2="88%"><stop offset="0%" stop-color="#FFE56B"/><stop offset="46%" stop-color="#F5B427"/><stop offset="76%" stop-color="#8A6A36"/><stop offset="100%" stop-color="#3A2E23"/></linearGradient>' +
        '<radialGradient id="lnw-mouth-cavity" cx="50%" cy="62%" r="60%"><stop offset="0%" stop-color="#5B1B22"/><stop offset="55%" stop-color="#320E13"/><stop offset="100%" stop-color="#1E080B"/></radialGradient>' +
        '<radialGradient id="lnw-tongue" cx="48%" cy="32%" r="65%"><stop offset="0%" stop-color="#EC898F"/><stop offset="60%" stop-color="#D45E66"/><stop offset="100%" stop-color="#A83E47"/></radialGradient>' +
        '<filter id="lnw-blur-sm" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3.2"/></filter>' +
        '<filter id="lnw-blur-belly" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2"/></filter>' +
        '<filter id="lnw-blur-ground" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5.5"/></filter>' +
        '<clipPath id="lnw-mouth-clip"><path d="M 310,60 C 321,54 344,57 352,69 C 358,79 351,95 335,97 C 317,99 304,91 304,77 C 304,68 306,62 310,60 Z"/></clipPath>' +
        '</defs>' +
        '<rect width="480" height="270" fill="url(#lnw-bg)"/>' +
        '<ellipse cx="316" cy="144" rx="168" ry="122" fill="url(#lnw-glow-main)"/>' +
        '<ellipse cx="122" cy="126" rx="135" ry="96" fill="url(#lnw-glow-soft)"/>' +
        '<g opacity="0.55"><circle cx="52" cy="48" r="5" fill="#FFE073"/><circle cx="222" cy="54" r="3.5" fill="#FFC947"/><circle cx="436" cy="64" r="6" fill="#FFE073"/><circle cx="418" cy="186" r="4" fill="#FFD15C"/><circle cx="88" cy="218" r="4.5" fill="#FFE38A"/></g>' +
        '<g transform="translate(34, 0)">' +
        '<text x="0" y="138" font-family="PingFang SC,Hiragino Sans GB,Microsoft YaHei,system-ui,sans-serif" font-size="44" font-weight="900" letter-spacing="1"><tspan fill="#161412">一起</tspan><tspan fill="#F0931B">大笑</tspan><tspan fill="#161412">！</tspan></text>' +
        '<rect x="2" y="156" width="152" height="28" rx="14" fill="#FFF3CC"/>' +
        '<text x="78" y="175" text-anchor="middle" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="13" font-weight="800" fill="#B86B0A" letter-spacing="1.2">戳肚挠痒 · 爆笑解压</text>' +
        '</g>' +
        '<ellipse cx="310" cy="242" rx="76" ry="12" fill="#8D6E3D" opacity="0.22" filter="url(#lnw-blur-ground)"/>' +
        '<ellipse cx="277" cy="240" rx="28" ry="6" fill="#4E3A20" opacity="0.24" filter="url(#lnw-blur-sm)"/>' +
        '<ellipse cx="348" cy="243" rx="30" ry="6.5" fill="#4E3A20" opacity="0.26" filter="url(#lnw-blur-sm)"/>' +
        '<g>' +
        '<g fill="url(#lnw-foot)">' +
        '<path d="M 294,230 C 283,229 266,232 257,236 C 253,238 255,242 262,242 C 268,242 273,241 277,242 C 282,243 292,242 298,239 C 302,237 300,231 294,230 Z"/>' +
        '<ellipse cx="261" cy="239" rx="7.5" ry="3.2" transform="rotate(-6 261 239)"/><ellipse cx="270" cy="241" rx="7" ry="3"/>' +
        '<path d="M 326,235 C 335,233 352,234 363,238 C 369,240 368,246 360,246 C 351,247 343,246 337,246 C 328,246 322,243 322,239 C 322,236 324,235 326,235 Z"/>' +
        '<ellipse cx="359" cy="243" rx="8" ry="3.5" transform="rotate(8 359 243)"/><ellipse cx="346" cy="245" rx="7.5" ry="3.4"/><ellipse cx="333" cy="244" rx="6.5" ry="3.2"/>' +
        '</g>' +
        '<path d="M 271,191 C 269,207 273,221 281,234 C 287,237 296,235 299,229 C 301,218 302,206 306,196 Z" fill="url(#lnw-leg-l)"/>' +
        '<path d="M 317,196 C 324,211 331,226 336,238 C 343,241 353,239 356,233 C 356,219 354,204 352,188 Z" fill="url(#lnw-leg-r)"/>' +
        '<path d="M 331,42 C 350,42 365,53 367,71 C 369,84 368,94 373,104 C 387,118 394,142 387,168 C 379,195 352,209 314,209 C 276,209 252,193 247,165 C 242,139 253,114 275,102 C 291,93 295,84 298,70 C 302,52 313,42 331,42 Z" fill="url(#lnw-clay-body)"/>' +
        '<ellipse cx="333" cy="70" rx="34" ry="27" fill="url(#lnw-clay-head)" opacity="0.62"/>' +
        '<ellipse cx="305" cy="147" rx="54" ry="48" transform="rotate(-7 305 147)" fill="url(#lnw-belly)" filter="url(#lnw-blur-belly)"/>' +
        '<ellipse cx="301" cy="138" rx="40" ry="34" transform="rotate(-7 301 138)" fill="#FFFDF8" opacity="0.58"/>' +
        '<path d="M 251,168 C 266,192 311,197 354,185 C 369,181 378,173 383,164 C 377,194 351,208 314,208 C 278,208 256,193 251,168 Z" fill="#C97912" opacity="0.34"/>' +
        '<path d="M 308,52 Q 314,47 321,50" fill="none" stroke="#3D2C16" stroke-width="3.2" stroke-linecap="round"/>' +
        '<path d="M 342,50 Q 351,48 358,55" fill="none" stroke="#3D2C16" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M 307,55 Q 314,51 321,54" fill="none" stroke="#FFF299" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>' +
        '<path d="M 341,54 Q 350,52 357,59" fill="none" stroke="#FFF299" stroke-width="1.6" stroke-linecap="round" opacity="0.7"/>' +
        '<path d="M 307,58 C 320,51 346,54 355,68 C 362,80 353,99 334,101 C 314,103 300,93 300,77 C 300,67 303,61 307,58 Z" fill="#DC8B15" opacity="0.65"/>' +
        '<path d="M 310,60 C 321,54 344,57 352,69 C 358,79 351,95 335,97 C 317,99 304,91 304,77 C 304,68 306,62 310,60 Z" fill="url(#lnw-mouth-cavity)"/>' +
        '<g clip-path="url(#lnw-mouth-clip)">' +
        '<ellipse cx="326" cy="91" rx="22" ry="11" transform="rotate(-6 326 91)" fill="url(#lnw-tongue)"/>' +
        '<ellipse cx="324" cy="87" rx="12" ry="4" transform="rotate(-6 324 87)" fill="#F3A6AC" opacity="0.5"/>' +
        '<path d="M 306,63 C 319,56 341,58 352,70 L 348,75 C 338,65 320,63 309,69 Z" fill="#A9464D" opacity="0.88"/>' +
        '<path d="M 308,65 C 319,58 340,60 350,72 L 346,78 C 337,68 320,67 311,72 Z" fill="#FBFBF8"/>' +
        '<path d="M 309,70 C 320,65 337,67 347,76 L 346,78 C 337,68 320,67 311,72 Z" fill="#DCD7CE" opacity="0.72"/>' +
        '<g stroke="#C8C0B4" stroke-width="0.9" opacity="0.7"><line x1="316" y1="63" x2="317" y2="70"/><line x1="323" y1="61" x2="323" y2="69"/><line x1="330" y1="61" x2="329" y2="69"/><line x1="337" y1="63" x2="335" y2="71"/><line x1="343" y1="66" x2="340" y2="74"/></g>' +
        '<path d="M 311,93 C 322,97 336,96 345,91 L 343,87 C 334,92 322,93 313,89 Z" fill="#F7F6F0" opacity="0.92"/>' +
        '</g>' +
        '<ellipse cx="330" cy="103" rx="14" ry="3.5" fill="#FFE678" opacity="0.55"/>' +
        '<ellipse cx="277" cy="162" rx="16" ry="12" transform="rotate(14 277 162)" fill="#8B6E44" opacity="0.22" filter="url(#lnw-blur-sm)"/>' +
        '<ellipse cx="318" cy="167" rx="22" ry="12" transform="rotate(-6 318 167)" fill="#8B6E44" opacity="0.24" filter="url(#lnw-blur-sm)"/>' +
        '<path d="M 271,106 C 250,115 236,133 242,149 C 246,160 257,166 271,164 C 279,163 283,154 276,149 C 266,146 260,141 260,134 C 261,126 269,119 278,114 Z" fill="url(#lnw-arm-l)"/>' +
        '<g fill="#423529"><ellipse cx="277" cy="151" rx="8.5" ry="3.2" transform="rotate(-12 277 151)"/><ellipse cx="280" cy="157" rx="9" ry="3.3" transform="rotate(5 280 157)"/><ellipse cx="278" cy="163" rx="8.5" ry="3.1" transform="rotate(16 278 163)"/><ellipse cx="272" cy="167" rx="7" ry="2.8" transform="rotate(26 272 167)"/></g>' +
        '<path d="M 366,105 C 388,113 402,135 394,155 C 387,172 362,178 332,174 C 321,173 319,157 331,155 C 350,153 364,148 367,139 C 370,131 364,121 356,115 Z" fill="url(#lnw-arm-r)"/>' +
        '<path d="M 374,114 C 388,122 394,136 389,148" fill="none" stroke="#FFF199" stroke-width="4" stroke-linecap="round" opacity="0.48"/>' +
        '<g fill="#3E3226"><ellipse cx="328" cy="153" rx="8" ry="3.2" transform="rotate(34 328 153)"/><ellipse cx="318" cy="159" rx="11.5" ry="3.4" transform="rotate(-6 318 159)"/><ellipse cx="316" cy="165" rx="12" ry="3.4" transform="rotate(2 316 165)"/><ellipse cx="318" cy="171" rx="11" ry="3.2" transform="rotate(8 318 171)"/><ellipse cx="322" cy="176" rx="9" ry="2.9" transform="rotate(14 322 176)"/></g>' +
        '<g fill="#7A654A" opacity="0.55"><ellipse cx="321" cy="158" rx="6" ry="1.3" transform="rotate(-6 321 158)"/><ellipse cx="319" cy="164" rx="6.5" ry="1.3" transform="rotate(2 319 164)"/><ellipse cx="321" cy="170" rx="5.5" ry="1.2" transform="rotate(8 321 170)"/></g>' +
        '</g>' +
        '<g stroke="#F0931B" stroke-width="3.6" stroke-linecap="round" opacity="0.88"><line x1="364" y1="42" x2="376" y2="30"/><line x1="378" y1="56" x2="395" y2="51"/><line x1="344" y1="32" x2="348" y2="18"/></g>' +
        '</svg>'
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
    }
  ];
})();
