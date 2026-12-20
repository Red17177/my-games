(function (global) {
  'use strict';

  var QQG = global.QQG || (global.QQG = {});

  var STORAGE_KEY = 'qqg_3d_checkin_v1';

  // 12 大青青草原经典地标打卡图鉴
  var CHECKIN_LANDMARKS = [
    {
      id: 'sheep_gate',
      name: '羊村大铁门',
      zone: '羊村防线',
      tag: 'sheep',
      x: -24.6, z: 0, r: 13.5,
      tpId: 'sheep_gate',
      story: '木雕大羊头与防狼高压电网守护着羊村第一道大门，记得按 E 亲自开关铁门体验！'
    },
    {
      id: 'school',
      name: '大肥羊学校',
      zone: '羊村北区',
      tag: 'sheep',
      x: -72, z: -26, r: 16,
      tpId: 'school_gate',
      story: '慢羊羊村长授课的经典学堂，校前 M 形喷泉与操场篮球架见证了小羊们的日常。'
    },
    {
      id: 'plaza',
      name: '羊村中央庆典广场',
      zone: '羊村核心',
      tag: 'sheep',
      x: -62, z: 4, r: 13,
      tpId: 'plaza',
      story: '软绵绵先祖雕像矗立在广场中央，四周彩旗飘扬，是羊村举办庆典与集合的地方。'
    },
    {
      id: 'slowy_lab',
      name: '慢羊羊村长实验室',
      zone: '羊村东区',
      tag: 'sheep',
      x: -47, z: 22, r: 13,
      tpId: 'slowy_lab',
      story: '蓝色玻璃穹顶下藏着无数神奇发明，旋转雷达时刻监测着灰太狼的动向。'
    },
    {
      id: 'canteen',
      name: '羊村食堂',
      zone: '羊村西区',
      tag: 'sheep',
      x: -96, z: 4, r: 13,
      tpId: 'canteen',
      story: '大铁锅盖屋顶下飘出阵阵青草蛋糕香气，懒羊羊每天最爱来这里大快朵颐！'
    },
    {
      id: 'sheep_houses',
      name: '小羊们的温馨羊舍',
      zone: '羊村南区',
      tag: 'sheep',
      x: -78, z: 36, r: 22,
      tpId: 'sheep_houses',
      story: '喜羊羊的蓝顶铃铛屋、美羊羊的粉嫩花房、懒羊羊的蛋筒屋、沸羊羊的健身院与暖羊羊的紫屋。'
    },
    {
      id: 'north_windmill',
      name: '北山坡观景大风车',
      zone: '北丘陵',
      tag: 'sheep',
      x: -42, z: -84, r: 16,
      tpId: 'north_windmill',
      story: '13 米高木格布帆风车随草原清风旋转，是俯瞰整个羊村与青青河的最佳制高点。'
    },
    {
      id: 'picnic_clearing',
      name: '森林野餐空地',
      zone: '南草原',
      tag: 'sheep',
      x: -32, z: 44, r: 12,
      tpId: 'picnic_clearing',
      story: '铺着红白野餐布与青草蛋糕的树林空地，旁边还有一架可以推起来荡高高的原木秋千。'
    },
    {
      id: 'river_bridge',
      name: '青青河木板吊桥',
      zone: '草原过渡带',
      tag: 'river',
      x: 0, z: 0, r: 15,
      tpId: 'bridge',
      story: '横跨碧蓝青青河的木板吊桥，西侧晴空万里、东侧魔鬼森林紫雾缭绕，一桥分两界。'
    },
    {
      id: 'fishing_pier',
      name: '青青河钓鱼小码头',
      zone: '河岸风光',
      tag: 'river',
      x: -2.2, z: 28, r: 10.5,
      tpId: 'fishing_pier',
      story: '伸向清澈河面的木桩小栈桥，拿起竹制钓竿甩一竿，说不定能钓起灰太狼的平底锅！'
    },
    {
      id: 'wolf_gate',
      name: '狼堡大门与铁链吊桥',
      zone: '狼堡领地',
      tag: 'wolf',
      x: 78, z: 0, r: 16,
      tpId: 'wolf_gate',
      story: '跨过毒雾护城沟上的铁链吊桥，抬头便是巨大的刀疤狼头浮雕与不对称暗品红尖塔。'
    },
    {
      id: 'wolf_hall',
      name: '狼堡大厅与发明间',
      zone: '狼堡内部',
      tag: 'wolf',
      x: 102, z: 2, r: 14,
      tpId: 'wolf_hall',
      story: '滚烫的煮羊大铁锅、红太狼的平底锅王座、作战黑板与灰太狼克隆机实验室全在这里！'
    }
  ];

  var FISHING_LOOTS = [
    { name: '一条活蹦乱跳的青青河肥鱼', icon: '🐟' },
    { name: '灰太狼被红太狼打飞的平底锅', icon: '🍳' },
    { name: '一枚闪闪发亮的青青河彩贝', icon: '🐚' },
    { name: '一只懒羊羊落水的棉花糖抱枕', icon: '☁️' },
    { name: '一根神秘的发光水草', icon: '🌿' }
  ];

  function createInteractionsSystem(runtime) {
    var cfg = QQG.CONFIG;
    var audio = runtime.audio;
    var controls = runtime.controls;

    var promptBtn = document.getElementById('interact-prompt');
    var promptText = document.getElementById('interact-text');
    var toastEl = document.getElementById('action-toast');
    var checkinCard = document.getElementById('checkin-card');
    var checkinTitle = document.getElementById('checkin-title');
    var checkinZone = document.getElementById('checkin-zone');
    var checkinStory = document.getElementById('checkin-story');
    var checkinProgress = document.getElementById('checkin-progress');

    var btnCodex = document.getElementById('btn-codex');
    var codexBadge = document.getElementById('codex-badge');
    var codexDrawer = document.getElementById('codex-drawer');
    var btnCloseCodex = document.getElementById('btn-close-codex');
    var codexList = document.getElementById('codex-list');
    var codexStats = document.getElementById('codex-stats');

    var btnAudio = document.getElementById('btn-audio');
    var audioIcon = document.getElementById('audio-icon');
    var btnPhoto = document.getElementById('btn-photo');
    var photoBar = document.getElementById('photo-mode-bar');
    var btnSnap = document.getElementById('btn-photo-snap');
    var btnExitPhoto = document.getElementById('btn-photo-exit');

    var saved = { visited: {}, interactions: 0, cakes: 0, fishes: 0 };
    try {
      var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          saved.visited = parsed.visited || {};
          saved.interactions = parsed.interactions || 0;
          saved.cakes = parsed.cakes || 0;
          saved.fishes = parsed.fishes || 0;
        }
      }
    } catch (e) {}

    function persistState() {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
        }
      } catch (e) {}
    }

    var toastTimer = null;
    function showToast(msg, tone) {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.className = 'action-toast ' + (tone || 'info');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toastEl.classList.add('hidden');
      }, 3200);
    }

    var cardTimer = null;
    function showCheckinCard(lm, count, total) {
      if (!checkinCard) return;
      if (checkinZone) checkinZone.textContent = '✨ 新地标打卡 · ' + lm.zone;
      if (checkinTitle) checkinTitle.textContent = lm.name;
      if (checkinStory) checkinStory.textContent = lm.story;
      if (checkinProgress) {
        checkinProgress.textContent = count === total
          ? ('🏆 全图集齐 ' + count + ' / ' + total + ' · 青青草原荣誉探险家！')
          : ('探索进度：' + count + ' / ' + total);
      }
      checkinCard.classList.remove('hidden');
      if (cardTimer) clearTimeout(cardTimer);
      cardTimer = setTimeout(function () {
        checkinCard.classList.add('hidden');
      }, 4800);
    }

    function getVisitedCount() {
      var n = 0;
      for (var i = 0; i < CHECKIN_LANDMARKS.length; i++) {
        if (saved.visited[CHECKIN_LANDMARKS[i].id]) n++;
      }
      return n;
    }

    function renderCodex() {
      var count = getVisitedCount();
      var total = CHECKIN_LANDMARKS.length;
      if (codexBadge) codexBadge.textContent = count + '/' + total;
      if (codexStats) {
        codexStats.textContent = '已打卡 ' + count + '/' + total +
          ' · 趣味互动 ' + saved.interactions + ' 次 · 蛋糕 ' + saved.cakes + ' · 垂钓 ' + saved.fishes;
      }
      if (!codexList) return;
      codexList.innerHTML = '';

      CHECKIN_LANDMARKS.forEach(function (lm) {
        var done = !!saved.visited[lm.id];
        var item = document.createElement('button');
        item.type = 'button';
        item.className = 'codex-item' + (done ? ' visited' : '');
        item.innerHTML =
          '<div class="codex-left">' +
            '<div class="codex-name">' + (done ? '✅ ' : '🧭 ') + lm.name + '</div>' +
            '<div class="codex-desc">' + (done ? lm.story : '未探索 · 点击可一键传送前往打卡') + '</div>' +
          '</div>' +
          '<span class="tp-tag ' + lm.tag + '">' + (done ? '已打卡' : '前往') + '</span>';
        item.addEventListener('click', function () {
          var tp = null;
          for (var j = 0; j < cfg.teleports.length; j++) {
            if (cfg.teleports[j].id === lm.tpId) {
              tp = cfg.teleports[j];
              break;
            }
          }
          if (tp) {
            controls.teleportTo(tp);
          } else {
            controls.teleportTo({ x: lm.x, y: null, z: lm.z + 6, yaw: 0, pitch: 0.05, fly: false });
          }
          audio.playSfx('teleport');
          if (codexDrawer) codexDrawer.classList.add('hidden');
        });
        codexList.appendChild(item);
      });
    }

    renderCodex();

    var interactables = [
      {
        id: 'village_gate',
        x: -24.6, z: 0.0, r: 9.8,
        getLabel: function () {
          return runtime.sheepGateSchool.isGateOpen() ? '关闭羊村大铁门' : '打开羊村大铁门';
        },
        action: function () {
          runtime.sheepGateSchool.toggleGate();
          var open = runtime.sheepGateSchool.isGateOpen();
          audio.playSfx('gate', open);
          showToast(open ? '🚪 羊村大铁门已缓缓打开，欢迎进村！' : '🔒 羊村大铁门已锁紧，灰太狼休想进来！', 'sheep');
        }
      },
      {
        id: 'watchtower_bell',
        x: -31.5, z: 10.5, r: 6.2,
        label: '敲响哨塔防狼警报钟',
        action: function () {
          audio.playSfx('alarm');
          showToast('🔔 铛铛铛！“报告村长，东岸发现灰太狼踪迹！”', 'warn');
        }
      },
      {
        id: 'power_room',
        x: -33.5, z: 16.5, r: 6.2,
        label: '测试高压防狼电网',
        action: function () {
          runtime.sheepGateSchool.triggerFenceSurge();
          audio.playSfx('electric');
          showToast('⚡ 滋滋滋！高压防狼电网已满功率脉冲测试！', 'warn');
        }
      },
      {
        id: 'hammock',
        x: -32.5, z: -17.5, r: 5.5,
        label: '轻推椰树吊床',
        action: function () {
          runtime.sheepGateSchool.triggerHammockSwing();
          audio.playSfx('swing');
          showToast('🌴 懒羊羊最爱的午睡吊床悠闲地荡了起来~', 'sheep');
        }
      },
      {
        id: 'school_fountain',
        x: -72.0, z: -23.0, r: 6.8,
        label: '开启“M”形喷泉庆典水柱',
        action: function () {
          runtime.sheepGateSchool.triggerFountainBoost();
          audio.playSfx('fountain');
          showToast('⛲ 大肥羊学校“M”形喷泉全速喷涌，水花四溅！', 'river');
        }
      },
      {
        id: 'basketball',
        x: -100.5, z: -17.4, r: 6.0,
        label: '来一记三分球投篮',
        action: function () {
          runtime.sheepGateSchool.shootBasketball();
          audio.playSfx('basketball');
          showToast('🏀 刷网空心入筐！沸羊羊竖起大拇指点赞！', 'sheep');
        }
      },
      {
        id: 'village_windmill',
        x: -45.0, z: -18.0, r: 7.5,
        label: '顺风加速羊村风车',
        action: function () {
          runtime.sheepVillageCore.boostWindmill();
          audio.playSfx('windmill');
          showToast('🌬️ 呼呼呼！羊村大风车借着清风全速旋转！', 'sheep');
        }
      },
      {
        id: 'school_classroom_lesson',
        x: -72.0, z: -37.5, r: 4.8,
        label: '在讲台前听慢羊羊村长讲课',
        action: function () {
          audio.playSfx('bell');
          showToast('📚 叮铃铃！慢羊羊村长推了推眼镜：“今天我们讲《如何识破灰太狼的100种伪装》！”', 'sheep');
        }
      },
      {
        id: 'slowy_lab_gizmo',
        x: -47.0, z: 22.0, r: 9.0,
        label: '启动慢羊羊实验室发明装置',
        action: function () {
          runtime.sheepVillageCore.boostLab();
          audio.playSfx('lab');
          showToast('🔬 嘀嘀嘀！培养舱沸腾、防狼雷达与能量核心全功率超频运转！', 'river');
        }
      },
      {
        id: 'canteen_cake',
        x: -96.0, z: 4.0, r: 9.0,
        label: '品尝食堂招牌双层青草蛋糕',
        action: function () {
          saved.cakes += 1;
          audio.playSfx('cake');
          showToast('🍰 咬了一口刚出炉的招牌双层青草蛋糕！（已累计品尝 ' + saved.cakes + ' 份）', 'sheep');
        }
      },
      {
        id: 'xi_bell',
        x: -62.0, z: 36.0, r: 7.5,
        label: '摇响喜羊羊家门前大铜铃',
        action: function () {
          runtime.sheepVillageCore.ringXiBell();
          audio.playSfx('bell');
          showToast('🔔 叮铃铃！可步入喜羊羊双层洋房并登上二楼外挑阳台！', 'sheep');
        }
      },
      {
        id: 'mei_vanity',
        x: -78.0, z: 40.0, r: 6.8,
        label: '欣赏美羊羊的粉色梳妆台与花房',
        action: function () {
          audio.playSfx('bell');
          showToast('🎀 美羊羊笑着说：“欢迎来我 1F 客厅喝茶，2F 卧室有我的专属梳妆台哦！”', 'sheep');
        }
      },
      {
        id: 'lan_snacks',
        x: -94.0, z: 34.0, r: 6.8,
        label: '打开懒羊羊“一触即炸”零食柜',
        action: function () {
          saved.cakes += 1;
          audio.playSfx('cake');
          showToast('🍪 哗啦！零食山倾泻而出——顺手蹭到一块青草饼干！（累计 ' + saved.cakes + ' 份）', 'sheep');
        }
      },
      {
        id: 'nuan_tea',
        x: -80.0, z: 21.0, r: 6.5,
        label: '在暖羊羊家品尝暖心花果茶',
        action: function () {
          audio.playSfx('cake');
          showToast('🫖 班长暖羊羊为你倒上一杯热腾腾的花果茶，屋里暖意融融~', 'sheep');
        }
      },
      {
        id: 'fei_bag',
        x: -106.0, z: 20.0, r: 7.5,
        label: '击打沸羊羊拳击沙袋',
        action: function () {
          runtime.sheepVillageCore.punchFeiBag();
          audio.playSfx('punch');
          showToast('🥊 砰！沙袋剧烈回弹——二楼卧室里还有沸羊羊的床头迷你篮球框！', 'warn');
        }
      },
      {
        id: 'north_hill_mill',
        x: -42.0, z: -84.0, r: 9.5,
        label: '强风加速 13 米观景大风车',
        action: function () {
          runtime.ecologySys.boostHillWindmill();
          audio.playSfx('windmill');
          showToast('🌾 呼啸山风吹过，北山坡 13 米巨型风车呼呼狂转！', 'sheep');
        }
      },
      {
        id: 'picnic_swing',
        x: -29.0, z: 43.0, r: 7.2,
        label: '用力推一把林间木秋千',
        action: function () {
          runtime.ecologySys.pushSwing();
          audio.playSfx('swing');
          showToast('🎈 吱呀呀——木秋千荡得好高，花瓣随风飘落！', 'sheep');
        }
      },
      {
        id: 'fishing_rod',
        x: -2.2, z: 28.0, r: 6.8,
        label: '甩竿在青青河垂钓',
        action: function () {
          saved.fishes += 1;
          var loot = FISHING_LOOTS[(saved.fishes - 1) % FISHING_LOOTS.length];
          audio.playSfx('fishing');
          showToast(loot.icon + ' 鱼漂下沉啦！你钓起了：' + loot.name + '！', 'river');
        }
      },
      {
        id: 'wolf_trap',
        x: 56.0, z: 5.8, r: 5.8,
        label: '拆解灰太狼的青草蛋糕陷阱',
        action: function () {
          audio.playSfx('trap');
          showToast('🪤 啪嗒！陷阱提前弹飞——“哼，这点小伎俩骗不到喜羊羊！”', 'wolf');
        }
      },
      {
        id: 'wolf_cauldron',
        x: 100.0, z: 0.0, r: 6.2, maxY: 9.5,
        label: '往煮羊大铁锅添柴加火',
        action: function () {
          runtime.wolfCastle.stokeCauldron();
          audio.playSfx('cauldron');
          showToast('🍲 咕噜咕噜！大铁锅猛烈沸腾冒绿烟——“老婆，今晚吃全羊宴！”', 'wolf');
        }
      },
      {
        id: 'wolf_clone_lab',
        x: 103.5, z: 8.5, r: 6.2, maxY: 9.5,
        label: '超频启动灰太狼克隆机',
        action: function () {
          runtime.wolfCastle.overclockCloneMachine();
          audio.playSfx('clone');
          showToast('🧪 嗡嗡嗡！紫晶电弧过载旋转——“我一定会回来的！”', 'wolf');
        }
      },
      {
        id: 'wolf_f2_pans',
        x: 100.5, z: -6.5, r: 6.2, minY: 10.5, maxY: 16.5,
        label: '试掂红太狼的铸铁平底锅兵器架',
        action: function () {
          audio.playSfx('punch');
          showToast('🍳 咣当！三把铸铁平底锅沉甸甸的——“灰太狼，抓不到羊别想进卧室！”', 'wolf');
        }
      },
      {
        id: 'wolf_f3_hui',
        x: 98.5, z: -4.8, r: 6.2, minY: 17.0, maxY: 23.0,
        label: '陪小灰灰搭积木与抱小羊玩偶',
        action: function () {
          audio.playSfx('bell');
          showToast('🧸 小灰灰抱起小羊玩偶笑嘻嘻地说：“喜羊羊哥哥是我的好朋友，不许爸爸吃羊！”', 'sheep');
        }
      },
      {
        id: 'wolf_f4_scope',
        x: 95.5, z: 4.6, r: 6.2, minY: 23.5, maxY: 30.5,
        label: '用顶层黄铜望远镜侦察羊村',
        action: function () {
          audio.playSfx('bell');
          showToast('🔭 透过望远镜望向西岸：羊村阳光明媚，小羊们正在广场快乐散步！', 'wolf');
        }
      }
    ];

    var activeTarget = null;
    var photoMode = false;

    function refreshPromptUI() {
      if (!promptBtn || !promptText) return;
      if (!activeTarget || photoMode) {
        promptBtn.classList.add('hidden');
        return;
      }
      var label = activeTarget.getLabel ? activeTarget.getLabel() : activeTarget.label;
      promptText.textContent = cfg.isMobile ? ('点击 ' + label) : ('按 E 键或点击 ' + label);
      promptBtn.classList.remove('hidden');
    }

    function triggerActiveInteraction() {
      if (!activeTarget) return;
      saved.interactions += 1;
      activeTarget.action();
      persistState();
      renderCodex();
      refreshPromptUI();
    }

    if (promptBtn) {
      promptBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        triggerActiveInteraction();
      });
    }

    function setPhotoMode(enabled) {
      photoMode = !!enabled;
      document.body.classList.toggle('photo-mode', photoMode);
      if (photoBar) photoBar.classList.toggle('hidden', !photoMode);
      if (btnPhoto) btnPhoto.classList.toggle('active', photoMode);
      if (photoMode) {
        if (codexDrawer) codexDrawer.classList.add('hidden');
        var tpDrawer = document.getElementById('teleport-drawer');
        if (tpDrawer) tpDrawer.classList.add('hidden');
        showToast('📷 已进入纯净拍照模式，按 H 或点击右下角按钮退出', 'info');
      }
      refreshPromptUI();
    }

    function takePhoto() {
      audio.playSfx('camera');
      runtime.requestScreenshot = function (dataUrl) {
        try {
          var a = document.createElement('a');
          a.href = dataUrl;
          a.download = 'qingqing-grassland-3d-' + Date.now() + '.png';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast('📸 纪念照已保存至浏览器下载目录！', 'sheep');
        } catch (err) {
          showToast('📸 已完成拍摄（当前浏览器限制自动下载）', 'info');
        }
      };
    }

    if (btnCodex && codexDrawer) {
      btnCodex.addEventListener('click', function () {
        codexDrawer.classList.toggle('hidden');
        var tpDrawer = document.getElementById('teleport-drawer');
        if (tpDrawer) tpDrawer.classList.add('hidden');
        if (!codexDrawer.classList.contains('hidden') && document.pointerLockElement) {
          document.exitPointerLock();
        }
      });
    }
    if (btnCloseCodex && codexDrawer) {
      btnCloseCodex.addEventListener('click', function () {
        codexDrawer.classList.add('hidden');
      });
    }

    if (btnAudio) {
      btnAudio.addEventListener('click', function () {
        var nowMuted = audio.toggleMute();
        if (audioIcon) audioIcon.textContent = nowMuted ? '🔇' : '🔊';
        btnAudio.classList.toggle('muted', nowMuted);
        showToast(nowMuted ? '🔇 已静音环境与交互音效' : '🔊 已开启青青草原环境与交互音效', 'info');
      });
    }

    if (btnPhoto) {
      btnPhoto.addEventListener('click', function () { setPhotoMode(!photoMode); });
    }
    if (btnExitPhoto) {
      btnExitPhoto.addEventListener('click', function () { setPhotoMode(false); });
    }
    if (btnSnap) {
      btnSnap.addEventListener('click', takePhoto);
    }

    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      if (e.code === 'KeyE' && activeTarget) {
        triggerActiveInteraction();
      } else if (e.code === 'KeyH') {
        setPhotoMode(!photoMode);
      } else if (e.code === 'KeyM' && btnAudio) {
        btnAudio.click();
      } else if (e.code === 'KeyC' && btnCodex) {
        btnCodex.click();
      } else if (e.code === 'Escape') {
        if (codexDrawer) codexDrawer.classList.add('hidden');
        if (photoMode) setPhotoMode(false);
      }
    });

    var checkAcc = 0;

    function update(dt, playerPos) {
      if (!playerPos) return;
      checkAcc += dt;
      if (checkAcc < 0.12) return;
      checkAcc = 0;

      var best = null;
      var bestDist = Infinity;
      for (var i = 0; i < interactables.length; i++) {
        var it = interactables[i];
        if (it.minY !== undefined && playerPos.y < it.minY) continue;
        if (it.maxY !== undefined && playerPos.y > it.maxY) continue;
        var d = Math.hypot(playerPos.x - it.x, playerPos.z - it.z);
        if (d <= it.r && d < bestDist) {
          best = it;
          bestDist = d;
        }
      }
      if (best !== activeTarget) {
        activeTarget = best;
        refreshPromptUI();
      }

      for (var j = 0; j < CHECKIN_LANDMARKS.length; j++) {
        var lm = CHECKIN_LANDMARKS[j];
        if (saved.visited[lm.id]) continue;
        var ld = Math.hypot(playerPos.x - lm.x, playerPos.z - lm.z);
        if (ld <= lm.r) {
          saved.visited[lm.id] = true;
          persistState();
          var c = getVisitedCount();
          renderCodex();
          audio.playSfx('checkin');
          showCheckinCard(lm, c, CHECKIN_LANDMARKS.length);
          break;
        }
      }
    }

    return {
      update: update,
      setPhotoMode: setPhotoMode,
      showToast: showToast,
      getVisitedCount: getVisitedCount,
      getTotalLandmarks: function () { return CHECKIN_LANDMARKS.length; },
      getInteractableCount: function () { return interactables.length; }
    };
  }

  QQG.Interactions = {
    create: createInteractionsSystem
  };
})(window);
