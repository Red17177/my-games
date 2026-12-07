(function (global) {
  'use strict';

  /**
   * 《会大笑的奶蛙》换装存档、笑声图鉴彩蛋、内置双挑战与录屏/表情包导出模块
   * 挂载到全局 window.LaughFeatures
   */

  var Cfg = global.LaughConfig || {};
  var AudioMod = null;
  var PhysicsMod = null;

  var stageCanvas = null;
  var save = null;
  var currentPanel = null;         // 'props' | 'wardrobe' | 'scenes' | 'voices' | 'archive' | null
  var wardrobeSubtab = 'head';     // 'head' | 'belly' | 'doodle' | 'held'
  var archiveSubtab = 'eggs';      // 'eggs' | 'challenges'
  var unreadEggsCount = 0;

  // 挑战模式运行态
  var challenge = {
    active: false,
    id: null,
    timeLeft: 0,
    duration: 0,
    lastId: 'hold_laugh_15',
    provokeTimer: 0,
    failAccum: 0,
    peakMic: 0,
    peakLevel: 0,
    wasMicActiveBefore: false
  };

  // 录屏状态
  var recorder = {
    active: false,
    mediaRecorder: null,
    chunks: [],
    startTime: 0,
    maxDurationSec: 15,
    timerId: null
  };

  // 表情包快照缓存
  var memeSnapshotCanvas = null;
  var MEME_QUICK_PRESETS = [
    { label: '哈哈哈哈笑死我了', top: '', bottom: '哈哈哈哈笑死我了' },
    { label: '在工位憋笑的我', top: '', bottom: '在工位憋笑的我' },
    { label: '听过奶蛙吗', top: '', bottom: '不知道大家有没有听过「奶蛙」？' },
    { label: '一起大笑', top: '一起大笑！', bottom: '哈哈哈哈根本停不下来' },
    { label: '精神状态', top: '今天的精神状态', bottom: '表面平静 内心已笑疯' }
  ];

  // DOM 缓存
  var dom = {};

  function $(id) {
    return document.getElementById(id);
  }

  // ==================== 1. 本地存档（localStorage） ====================

  function cloneDefaultSave() {
    var def = Cfg.DEFAULT_SAVE || {
      coins: 60,
      selectedVoice: 'signature',
      randomVoiceMode: false,
      selectedScene: 'white_studio',
      wardrobe: { head: 'none', belly: 'none', doodle: 'none', held: 'none' },
      unlockedVoices: ['signature', 'kettle', 'piggy'],
      unlockedScenes: ['white_studio', 'green_studio'],
      unlockedWardrobe: { head: ['none', 'headphones'], belly: ['none'], doodle: ['none'], held: ['none'] },
      unlockedEggs: [],
      stats: { totalClicks: 0, totalHypoxia: 0, holdLaughWins: 0, makeLaughWins: 0 }
    };
    return JSON.parse(JSON.stringify(def));
  }

  function mergeUnique(baseArr, extraArr) {
    var out = Array.isArray(baseArr) ? baseArr.slice() : [];
    if (!Array.isArray(extraArr)) return out;
    for (var i = 0; i < extraArr.length; i++) {
      if (out.indexOf(extraArr[i]) === -1) out.push(extraArr[i]);
    }
    return out;
  }

  function loadSave() {
    var def = cloneDefaultSave();
    try {
      var raw = global.localStorage.getItem(Cfg.STORAGE_KEY || 'laughing_naiwa_save_v1');
      if (!raw) {
        save = def;
        return save;
      }
      var parsed = JSON.parse(raw);
      save = {
        coins: typeof parsed.coins === 'number' && isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : def.coins,
        selectedVoice: parsed.selectedVoice || def.selectedVoice,
        randomVoiceMode: !!parsed.randomVoiceMode,
        selectedScene: parsed.selectedScene || def.selectedScene,
        wardrobe: {
          head: (parsed.wardrobe && parsed.wardrobe.head) || def.wardrobe.head,
          belly: (parsed.wardrobe && parsed.wardrobe.belly) || def.wardrobe.belly,
          doodle: (parsed.wardrobe && parsed.wardrobe.doodle) || def.wardrobe.doodle,
          held: (parsed.wardrobe && parsed.wardrobe.held) || def.wardrobe.held
        },
        unlockedVoices: mergeUnique(def.unlockedVoices, parsed.unlockedVoices),
        unlockedScenes: mergeUnique(def.unlockedScenes, parsed.unlockedScenes),
        unlockedWardrobe: {
          head: mergeUnique(def.unlockedWardrobe.head, parsed.unlockedWardrobe && parsed.unlockedWardrobe.head),
          belly: mergeUnique(def.unlockedWardrobe.belly, parsed.unlockedWardrobe && parsed.unlockedWardrobe.belly),
          doodle: mergeUnique(def.unlockedWardrobe.doodle, parsed.unlockedWardrobe && parsed.unlockedWardrobe.doodle),
          held: mergeUnique(def.unlockedWardrobe.held, parsed.unlockedWardrobe && parsed.unlockedWardrobe.held)
        },
        unlockedEggs: mergeUnique([], parsed.unlockedEggs),
        stats: {
          totalClicks: (parsed.stats && parsed.stats.totalClicks) || 0,
          totalHypoxia: (parsed.stats && parsed.stats.totalHypoxia) || 0,
          holdLaughWins: (parsed.stats && parsed.stats.holdLaughWins) || 0,
          makeLaughWins: (parsed.stats && parsed.stats.makeLaughWins) || 0
        }
      };
    } catch (e) {
      save = def;
    }
    return save;
  }

  function persistSave() {
    if (!save) return;
    try {
      global.localStorage.setItem(Cfg.STORAGE_KEY || 'laughing_naiwa_save_v1', JSON.stringify(save));
    } catch (e) {
      // 隐私模式或空间已满时静默忽略
    }
  }

  function addCoins(amount, silent) {
    if (!save || !amount || amount <= 0) return;
    save.coins += Math.floor(amount);
    persistSave();
    updateCoinDisplay(true);
    if (!silent && AudioMod) {
      AudioMod.playRewardChime(false);
    }
  }

  function spendCoins(amount) {
    if (!save || amount < 0) return false;
    if (save.coins < amount) return false;
    save.coins -= Math.floor(amount);
    persistSave();
    updateCoinDisplay(false);
    return true;
  }

  function updateCoinDisplay(animate) {
    if (dom.coinCount && save) {
      dom.coinCount.textContent = String(save.coins);
    }
    if (animate && dom.coinDisplay) {
      dom.coinDisplay.classList.remove('pop');
      // 强制重排触发动画
      void dom.coinDisplay.offsetWidth;
      dom.coinDisplay.classList.add('pop');
    }
  }

  // ==================== 2. Toast 通知与酷炫彩蛋解锁横幅 ====================

  function showToast(text, type) {
    if (!dom.toastLayer) return;
    var el = document.createElement('div');
    el.className = 'toast-item' + (type === 'egg' ? ' toast-egg' : '');
    el.textContent = text;
    dom.toastLayer.appendChild(el);

    // 限制同时最多展示 3 条
    while (dom.toastLayer.children.length > 3) {
      dom.toastLayer.removeChild(dom.toastLayer.firstChild);
    }

    var stayMs = type === 'egg' ? 3800 : 2300;
    setTimeout(function () {
      el.classList.add('toast-out');
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 260);
    }, stayMs);
  }

  // ==================== 3. 笑声图鉴彩蛋检测系统 ====================

  function matchAction(allowedActions, gesture) {
    if (!Array.isArray(allowedActions) || !allowedActions.length) return true;
    if (!gesture) return false;
    if (allowedActions.indexOf(gesture) !== -1) return true;
    if (gesture === 'rapid_tap' && allowedActions.indexOf('tap') !== -1) return true;
    if (gesture === 'prop_use' && allowedActions.indexOf('rub') !== -1) return true;
    return false;
  }

  /**
   * 监听当前服装、场景、道具、部位、事件与等级，自动解锁 8 个隐藏笑声图鉴
   */
  function checkEasterEggs(context) {
    if (!save || !Array.isArray(Cfg.EASTER_EGGS)) return [];
    context = context || {};

    var w = save.wardrobe;
    var sceneId = save.selectedScene;
    var activeProp = context.prop !== undefined
      ? context.prop
      : (PhysicsMod ? PhysicsMod.getActiveProp() : null);
    var activeVoice = context.voice || save.selectedVoice;
    var curLevel = typeof context.level === 'number'
      ? context.level
      : (PhysicsMod ? PhysicsMod.getState().level : 0);

    var newlyUnlocked = [];

    for (var i = 0; i < Cfg.EASTER_EGGS.length; i++) {
      var egg = Cfg.EASTER_EGGS[i];
      if (save.unlockedEggs.indexOf(egg.id) !== -1) continue;

      var c = egg.condition || {};
      var ok = true;

      if (c.head && w.head !== c.head) ok = false;
      if (c.belly && w.belly !== c.belly) ok = false;
      if (c.doodle && w.doodle !== c.doodle) ok = false;
      if (c.held && w.held !== c.held) ok = false;
      if (c.scene && sceneId !== c.scene) ok = false;
      if (c.voice && activeVoice !== c.voice) ok = false;
      if (c.prop && activeProp !== c.prop) ok = false;
      if (c.anyProp && c.anyProp.indexOf(activeProp) === -1) ok = false;
      if (c.zone && context.zone !== c.zone) ok = false;
      if (c.actions && !matchAction(c.actions, context.gesture)) ok = false;
      if (c.event && context.event !== c.event) ok = false;
      if (typeof c.minLevel === 'number' && curLevel < c.minLevel) ok = false;

      if (c.anyWardrobe) {
        var anyMatch = false;
        for (var k in c.anyWardrobe) {
          if (Object.prototype.hasOwnProperty.call(c.anyWardrobe, k)) {
            if (w[k] === c.anyWardrobe[k]) {
              anyMatch = true;
              break;
            }
          }
        }
        if (!anyMatch) ok = false;
      }

      if (ok) {
        save.unlockedEggs.push(egg.id);
        newlyUnlocked.push(egg);
        var reward = egg.rewardCoins || 50;
        save.coins += reward;
        persistSave();
        updateCoinDisplay(true);

        if (AudioMod) {
          AudioMod.playRewardChime(true);
          if (egg.voiceOverride) {
            AudioMod.playLaugh(egg.voiceOverride, Math.max(3, curLevel), { forceImmediate: true });
          }
        }

        showToast('🎉 解锁隐藏图鉴【' + egg.icon + ' ' + egg.name + '】+' + reward + ' 笑点币！', 'egg');

        if (currentPanel === 'archive') {
          renderDrawerContent();
        } else {
          unreadEggsCount++;
          updateArchiveBadge();
        }
      }
    }

    return newlyUnlocked;
  }

  function updateArchiveBadge() {
    if (!dom.archiveBadge) return;
    if (unreadEggsCount > 0) {
      dom.archiveBadge.classList.remove('hidden');
    } else {
      dom.archiveBadge.classList.add('hidden');
    }
  }

  // ==================== 4. 换装 / 场景 / 笑声 / 道具状态同步 ====================

  function syncRuntimeFromSave() {
    if (!save) return;
    if (PhysicsMod) {
      PhysicsMod.syncAppearance(save.wardrobe, save.selectedScene);
    }
    if (AudioMod) {
      var sceneCfg = Cfg.findById ? Cfg.findById(Cfg.SCENES, save.selectedScene) : null;
      AudioMod.setSceneReverb(sceneCfg ? sceneCfg.reverbBonus : 0.05);
    }
  }

  function selectProp(propId) {
    if (!PhysicsMod) return;
    var cur = PhysicsMod.getActiveProp();
    var next = (cur === propId || !propId) ? null : propId;
    PhysicsMod.setActiveProp(next);

    if (AudioMod) {
      AudioMod.setFanFlutter(0);
      AudioMod.setStudioMicBoost(0);
    }

    if (next) {
      var pCfg = Cfg.findById ? Cfg.findById(Cfg.PROPS, next) : null;
      if (dom.activePropBar && pCfg) {
        dom.activePropIcon.textContent = pCfg.icon;
        dom.activePropName.textContent = pCfg.name;
        dom.activePropBar.classList.remove('hidden');
      }
      if (pCfg) showToast(pCfg.icon + ' ' + pCfg.name + '：' + pCfg.shortHint);
    } else if (dom.activePropBar) {
      dom.activePropBar.classList.add('hidden');
    }

    if (currentPanel === 'props') renderDrawerContent();
  }

  function selectWardrobeItem(category, itemId) {
    var list = (Cfg.WARDROBE && Cfg.WARDROBE[category]) || [];
    var item = Cfg.findById ? Cfg.findById(list, itemId) : null;
    if (!item) return;

    var unlocked = save.unlockedWardrobe[category] || [];
    if (unlocked.indexOf(itemId) === -1) {
      var price = item.price || 0;
      if (!spendCoins(price)) {
        showToast('🪙 笑点币不足（需要 ' + price + ' 币），快去逗笑奶蛙或做挑战吧！');
        return;
      }
      unlocked.push(itemId);
      save.unlockedWardrobe[category] = unlocked;
      showToast('✨ 已解锁并穿戴：' + item.icon + ' ' + item.name);
      if (AudioMod) AudioMod.playRewardChime(false);
    }

    save.wardrobe[category] = itemId;
    persistSave();
    syncRuntimeFromSave();
    renderDrawerContent();
  }

  function selectScene(sceneId) {
    var scene = Cfg.findById ? Cfg.findById(Cfg.SCENES, sceneId) : null;
    if (!scene) return;

    if (save.unlockedScenes.indexOf(sceneId) === -1) {
      var price = scene.price || 0;
      if (!spendCoins(price)) {
        showToast('🪙 笑点币不足（需要 ' + price + ' 币），多逗笑奶蛙攒币解锁！');
        return;
      }
      save.unlockedScenes.push(sceneId);
      showToast('🎬 已解锁新场景：' + scene.icon + ' ' + scene.name);
      if (AudioMod) AudioMod.playRewardChime(false);
    }

    save.selectedScene = sceneId;
    // 切换到绿幕录音棚且当前没戴头饰时，贴心自动戴上默认已解锁的监听耳机还原参考图 1！
    if (sceneId === 'green_studio' && save.wardrobe.head === 'none') {
      save.wardrobe.head = 'headphones';
    }
    persistSave();
    syncRuntimeFromSave();
    renderDrawerContent();
  }

  function selectVoice(voiceId) {
    if (voiceId === 'random') {
      save.randomVoiceMode = !save.randomVoiceMode;
      persistSave();
      showToast(save.randomVoiceMode ? '🎲 已开启随机笑声盲盒模式！' : '已切换回固定笑声模式');
      if (AudioMod) AudioMod.playLaugh('random', 2, { short: true, forceImmediate: true });
      renderDrawerContent();
      return;
    }

    var voice = Cfg.findById ? Cfg.findById(Cfg.VOICES, voiceId) : null;
    if (!voice) return;

    if (save.unlockedVoices.indexOf(voiceId) === -1) {
      var price = voice.price || 0;
      if (!spendCoins(price)) {
        showToast('🪙 笑点币不足（需要 ' + price + ' 币），快去把奶蛙笑到缺氧赚币！');
        return;
      }
      save.unlockedVoices.push(voiceId);
      showToast('😂 已解锁魔性笑声：' + voice.icon + ' ' + voice.name);
      if (AudioMod) AudioMod.playRewardChime(false);
    }

    save.randomVoiceMode = false;
    save.selectedVoice = voiceId;
    persistSave();

    // 试听一声
    if (AudioMod) {
      AudioMod.playLaugh(voiceId, 2, { short: true, forceImmediate: true });
    }
    renderDrawerContent();
  }

  function getActiveVoiceId() {
    if (!save) return 'signature';
    return save.randomVoiceMode ? 'random' : (save.selectedVoice || 'signature');
  }

  // ==================== 5. 底部抽屉 UI 渲染 ====================

  var PANEL_META = {
    props: { title: '互动道具', subtitle: '选中后在奶蛙身上点按、搓动或拖动使用' },
    wardrobe: { title: '奶蛙换装间', subtitle: '头饰 / 肚皮装 / 肚皮涂鸦 / 手持道具自由混搭' },
    scenes: { title: '互动场景', subtitle: '切换不同场景并享受专属空间声场混响' },
    voices: { title: '魔性笑声库', subtitle: '11 种魔性笑声（含真人压轴原声）+ 随机盲盒模式' },
    archive: { title: '彩蛋图鉴 & 挑战', subtitle: '收集隐藏组合赢笑点币，或发起限时挑战' }
  };

  function openDrawer(panelType) {
    if (currentPanel === panelType) {
      closeDrawer();
      return;
    }
    currentPanel = panelType;
    if (panelType === 'archive') {
      unreadEggsCount = 0;
      updateArchiveBadge();
    }

    var meta = PANEL_META[panelType] || { title: '', subtitle: '' };
    if (dom.drawerTitle) dom.drawerTitle.textContent = meta.title;
    if (dom.drawerSubtitle) dom.drawerSubtitle.textContent = meta.subtitle;

    if (dom.drawerBackdrop) dom.drawerBackdrop.classList.remove('hidden');
    if (dom.drawerPanel) dom.drawerPanel.classList.remove('hidden');

    updateDockHighlight();
    renderDrawerSubtabs();
    renderDrawerContent();
  }

  function closeDrawer() {
    currentPanel = null;
    if (dom.drawerBackdrop) dom.drawerBackdrop.classList.add('hidden');
    if (dom.drawerPanel) dom.drawerPanel.classList.add('hidden');
    updateDockHighlight();
  }

  function updateDockHighlight() {
    if (!dom.bottomDock) return;
    var btns = dom.bottomDock.querySelectorAll('.dock-btn');
    for (var i = 0; i < btns.length; i++) {
      var p = btns[i].getAttribute('data-panel');
      btns[i].classList.toggle('is-active', p === currentPanel);
    }
  }

  function renderDrawerSubtabs() {
    if (!dom.drawerSubtabs) return;
    dom.drawerSubtabs.innerHTML = '';

    if (currentPanel === 'wardrobe') {
      dom.drawerSubtabs.classList.remove('hidden');
      var cats = Cfg.WARDROBE_CATEGORIES || [];
      for (var i = 0; i < cats.length; i++) {
        (function (cat) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'subtab-btn' + (wardrobeSubtab === cat.id ? ' is-active' : '');
          btn.textContent = cat.icon + ' ' + cat.name;
          btn.addEventListener('click', function () {
            wardrobeSubtab = cat.id;
            renderDrawerSubtabs();
            renderDrawerContent();
          });
          dom.drawerSubtabs.appendChild(btn);
        })(cats[i]);
      }
    } else if (currentPanel === 'archive') {
      dom.drawerSubtabs.classList.remove('hidden');
      var tabs = [
        { id: 'eggs', label: '🎁 隐藏图鉴 (' + save.unlockedEggs.length + '/' + (Cfg.EASTER_EGGS ? Cfg.EASTER_EGGS.length : 8) + ')' },
        { id: 'challenges', label: '🔥 限时挑战小游戏' }
      ];
      for (var j = 0; j < tabs.length; j++) {
        (function (tb) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'subtab-btn' + (archiveSubtab === tb.id ? ' is-active' : '');
          btn.textContent = tb.label;
          btn.addEventListener('click', function () {
            archiveSubtab = tb.id;
            renderDrawerSubtabs();
            renderDrawerContent();
          });
          dom.drawerSubtabs.appendChild(btn);
        })(tabs[j]);
      }
    } else {
      dom.drawerSubtabs.classList.add('hidden');
    }
  }

  function renderDrawerContent() {
    if (!dom.drawerContent || !currentPanel) return;
    dom.drawerContent.innerHTML = '';

    if (currentPanel === 'props') {
      var activeProp = PhysicsMod ? PhysicsMod.getActiveProp() : null;
      var grid = document.createElement('div');
      grid.className = 'item-grid';

      // 徒手卡片
      grid.appendChild(createCard({
        icon: '🖐️',
        name: '徒手互动',
        desc: '拍肚皮、挠痒、捏脸、扒嘴',
        selected: !activeProp,
        tagText: !activeProp ? '使用中' : '切换',
        tagClass: !activeProp ? 'tag-equipped' : '',
        onClick: function () { selectProp(null); }
      }));

      var props = Cfg.PROPS || [];
      for (var i = 0; i < props.length; i++) {
        (function (pr) {
          var isSel = activeProp === pr.id;
          grid.appendChild(createCard({
            icon: pr.icon,
            name: pr.name,
            desc: pr.shortHint,
            selected: isSel,
            tagText: isSel ? '手持中' : '免费使用',
            tagClass: isSel ? 'tag-equipped' : 'tag-unlocked',
            onClick: function () {
              selectProp(pr.id);
              closeDrawer();
            }
          }));
        })(props[i]);
      }
      dom.drawerContent.appendChild(grid);

    } else if (currentPanel === 'wardrobe') {
      var list = (Cfg.WARDROBE && Cfg.WARDROBE[wardrobeSubtab]) || [];
      var unlockedList = save.unlockedWardrobe[wardrobeSubtab] || [];
      var equippedId = save.wardrobe[wardrobeSubtab];
      var wGrid = document.createElement('div');
      wGrid.className = 'item-grid';

      for (var wi = 0; wi < list.length; wi++) {
        (function (it) {
          var isUnlocked = unlockedList.indexOf(it.id) !== -1;
          var isEq = equippedId === it.id;
          wGrid.appendChild(createCard({
            icon: it.icon,
            name: it.name,
            desc: it.desc,
            selected: isEq,
            locked: !isUnlocked,
            tagText: isEq ? '已穿戴' : (isUnlocked ? '穿戴' : '🪙 ' + it.price),
            tagClass: isEq ? 'tag-equipped' : (isUnlocked ? 'tag-unlocked' : 'tag-price'),
            onClick: function () { selectWardrobeItem(wardrobeSubtab, it.id); }
          }));
        })(list[wi]);
      }
      dom.drawerContent.appendChild(wGrid);

    } else if (currentPanel === 'scenes') {
      var sGrid = document.createElement('div');
      sGrid.className = 'item-grid wide-grid';
      var scenes = Cfg.SCENES || [];
      for (var si = 0; si < scenes.length; si++) {
        (function (sc) {
          var isUnlocked = save.unlockedScenes.indexOf(sc.id) !== -1;
          var isEq = save.selectedScene === sc.id;
          sGrid.appendChild(createCard({
            swatch: sc.swatch,
            icon: sc.icon,
            name: sc.name,
            desc: sc.desc,
            selected: isEq,
            locked: !isUnlocked,
            tagText: isEq ? '当前场景' : (isUnlocked ? '切换' : '🪙 ' + sc.price),
            tagClass: isEq ? 'tag-equipped' : (isUnlocked ? 'tag-unlocked' : 'tag-price'),
            onClick: function () { selectScene(sc.id); }
          }));
        })(scenes[si]);
      }
      dom.drawerContent.appendChild(sGrid);

    } else if (currentPanel === 'voices') {
      var vGrid = document.createElement('div');
      vGrid.className = 'item-grid';

      // 随机盲盒模式卡
      var rm = Cfg.RANDOM_VOICE_MODE || { icon: '🎲', name: '随机盲盒', desc: '每次随机抽一种魔性笑声' };
      vGrid.appendChild(createCard({
        icon: rm.icon,
        name: rm.name,
        desc: rm.desc,
        selected: save.randomVoiceMode,
        tagText: save.randomVoiceMode ? '盲盒开启' : '点击开启',
        tagClass: save.randomVoiceMode ? 'tag-equipped' : 'tag-unlocked',
        onClick: function () { selectVoice('random'); }
      }));

      var voices = Cfg.VOICES || [];
      for (var vi = 0; vi < voices.length; vi++) {
        (function (vo) {
          var isUnlocked = save.unlockedVoices.indexOf(vo.id) !== -1;
          var isEq = !save.randomVoiceMode && save.selectedVoice === vo.id;
          vGrid.appendChild(createCard({
            icon: vo.icon,
            name: vo.name,
            desc: vo.desc,
            selected: isEq,
            locked: !isUnlocked,
            tagText: isEq ? '使用中' : (isUnlocked ? '试听切换' : '🪙 ' + vo.price),
            tagClass: isEq ? 'tag-equipped' : (isUnlocked ? 'tag-unlocked' : 'tag-price'),
            onClick: function () { selectVoice(vo.id); }
          }));
        })(voices[vi]);
      }
      dom.drawerContent.appendChild(vGrid);

    } else if (currentPanel === 'archive') {
      if (archiveSubtab === 'eggs') {
        var eGrid = document.createElement('div');
        eGrid.className = 'item-grid wide-grid';
        var eggs = Cfg.EASTER_EGGS || [];
        for (var ei = 0; ei < eggs.length; ei++) {
          (function (egg) {
            var got = save.unlockedEggs.indexOf(egg.id) !== -1;
            eGrid.appendChild(createCard({
              icon: got ? egg.icon : '❓',
              name: got ? egg.name : '未解锁彩蛋',
              desc: got ? egg.story : ('线索：' + egg.hint),
              selected: got,
              locked: !got,
              tagText: got ? '已收录 · 点击回放' : ('奖励 🪙 ' + egg.rewardCoins),
              tagClass: got ? 'tag-unlocked' : 'tag-price',
              onClick: function () {
                if (got && AudioMod) {
                  AudioMod.playLaugh(egg.voiceOverride || 'signature', 3, { forceImmediate: true });
                  showToast(egg.icon + ' ' + egg.name + '：' + egg.story, 'egg');
                } else {
                  showToast('💡 触发提示：' + egg.hint);
                }
              }
            }));
          })(eggs[ei]);
        }
        dom.drawerContent.appendChild(eGrid);
      } else {
        var cList = document.createElement('div');
        cList.className = 'challenge-list';
        var challenges = Cfg.CHALLENGES || [];
        for (var ci = 0; ci < challenges.length; ci++) {
          (function (ch) {
            var card = document.createElement('div');
            card.className = 'challenge-card';
            var wins = ch.id === 'hold_laugh_15' ? save.stats.holdLaughWins : save.stats.makeLaughWins;
            card.innerHTML =
              '<div class="challenge-card-head">' +
                '<span class="challenge-card-title">' + ch.icon + ' ' + ch.name + '</span>' +
                '<span class="challenge-card-reward">+' + ch.rewardCoins + ' 🪙</span>' +
              '</div>' +
              '<p class="challenge-card-desc">' + ch.desc + '</p>' +
              '<div class="challenge-card-meta">' +
                '<span>历史通关：' + wins + ' 次</span>' +
                '<button type="button" class="challenge-start-btn">开始挑战</button>' +
              '</div>';
            card.querySelector('.challenge-start-btn').addEventListener('click', function () {
              startChallenge(ch.id);
            });
            cList.appendChild(card);
          })(challenges[ci]);
        }
        dom.drawerContent.appendChild(cList);
      }
    }
  }

  function createCard(opts) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-card' +
      (opts.selected ? ' is-selected' : '') +
      (opts.locked ? ' is-locked' : '');

    if (opts.swatch) {
      var sw = document.createElement('div');
      sw.className = 'card-swatch';
      sw.style.background = opts.swatch;
      btn.appendChild(sw);
    } else {
      var ico = document.createElement('div');
      ico.className = 'card-ico';
      ico.textContent = opts.icon || '✨';
      btn.appendChild(ico);
    }

    var name = document.createElement('div');
    name.className = 'card-name';
    name.textContent = opts.name;
    btn.appendChild(name);

    if (opts.desc) {
      var desc = document.createElement('div');
      desc.className = 'card-desc';
      desc.textContent = opts.desc;
      btn.appendChild(desc);
    }

    if (opts.tagText) {
      var tag = document.createElement('span');
      tag.className = 'card-tag ' + (opts.tagClass || '');
      tag.textContent = opts.tagText;
      btn.appendChild(tag);
    }

    if (opts.onClick) {
      btn.addEventListener('click', opts.onClick);
    }
    return btn;
  }

  // ==================== 6. 内置双挑战小游戏 ====================

  function startChallenge(challengeId) {
    var cfg = Cfg.findById ? Cfg.findById(Cfg.CHALLENGES, challengeId) : null;
    if (!cfg) return;

    closeDrawer();
    challenge.lastId = challengeId;

    if (challengeId === 'hold_laugh_15') {
      // 15秒憋笑挑战必须依赖麦克风分贝检测
      if (!AudioMod) return;
      challenge.wasMicActiveBefore = AudioMod.isMicActive();
      AudioMod.startMic().then(function (res) {
        if (!res.ok) {
          showToast('⚠️ 憋笑挑战需要麦克风权限检测笑声：' + res.message);
          return;
        }
        beginChallengeSession(cfg);
      });
    } else {
      beginChallengeSession(cfg);
    }
  }

  function beginChallengeSession(cfg) {
    challenge.active = true;
    challenge.id = cfg.id;
    challenge.duration = cfg.durationSec;
    challenge.timeLeft = cfg.durationSec;
    challenge.provokeTimer = 0.25;
    challenge.failAccum = 0;
    challenge.peakMic = 0;
    challenge.peakLevel = 0;

    if (dom.challengeHud) dom.challengeHud.classList.remove('hidden');
    if (dom.challengeTitle) dom.challengeTitle.textContent = cfg.icon + ' ' + cfg.name;
    if (dom.challengeDesc) dom.challengeDesc.textContent = cfg.desc;
    if (dom.challengeTag) dom.challengeTag.textContent = '挑战中';

    if (cfg.id === 'hold_laugh_15') {
      if (AudioMod) AudioMod.setVoiceCompanionEnabled(false);
      if (PhysicsMod) {
        PhysicsMod.setChallengeDecayLock(true);
        PhysicsMod.setHeatImmediate(76);
      }
      if (dom.challengeMetricRight) {
        dom.challengeMetricRight.textContent = '破功线: ' + Math.round((cfg.failThreshold || 0.42) * 100) + '%';
      }
      showToast('🤐 15秒憋笑挑战开始！绝对别出声！');
    } else if (cfg.id === 'make_laugh_10') {
      if (PhysicsMod) {
        PhysicsMod.setChallengeDecayLock(false);
        PhysicsMod.setHeatImmediate(0);
      }
      if (dom.challengeMetricRight) {
        dom.challengeMetricRight.textContent = '目标: Lv.4 捧腹狂笑';
      }
      showToast('🔥 10秒逗笑挑战开始！快疯狂挠痒/拍肚/摇晃！');
    }

    syncMicButtonUi();
  }

  function abortChallenge(silent) {
    if (!challenge.active) return;
    var wasHold = challenge.id === 'hold_laugh_15';
    challenge.active = false;
    challenge.id = null;

    if (dom.challengeHud) dom.challengeHud.classList.add('hidden');
    if (PhysicsMod) PhysicsMod.setChallengeDecayLock(false);
    if (AudioMod) {
      AudioMod.setVoiceCompanionEnabled(true);
      if (wasHold && !challenge.wasMicActiveBefore) {
        AudioMod.stopMic();
        syncMicButtonUi();
      }
    }
    if (!silent) showToast('已退出当前挑战');
  }

  function finishChallenge(won, reasonText) {
    var cfg = Cfg.findById ? Cfg.findById(Cfg.CHALLENGES, challenge.id) : null;
    var finishedId = challenge.id;
    abortChallenge(true);

    var reward = (won && cfg) ? cfg.rewardCoins : 0;
    if (won && cfg) {
      if (finishedId === 'hold_laugh_15') save.stats.holdLaughWins++;
      if (finishedId === 'make_laugh_10') save.stats.makeLaughWins++;
      addCoins(reward, false);
    }

    if (dom.resultEmoji) dom.resultEmoji.textContent = won ? '🏆' : '😂';
    if (dom.resultTitle) dom.resultTitle.textContent = won ? '挑战成功！' : '挑战破功啦！';
    if (dom.resultDesc) dom.resultDesc.textContent = reasonText || (won ? '太强了！' : '差一点点，再来一把！');
    if (dom.resultReward) {
      dom.resultReward.textContent = won ? ('+' + reward + ' 笑点币') : '再接再厉，不扣币';
    }
    if (dom.resultModal) dom.resultModal.classList.remove('hidden');
  }

  function updateChallenge(dt) {
    if (!challenge.active) return;

    challenge.timeLeft = Math.max(0, challenge.timeLeft - dt);
    if (dom.challengeTimer) {
      dom.challengeTimer.textContent = challenge.timeLeft.toFixed(1) + 's';
    }

    var cfg = Cfg.findById ? Cfg.findById(Cfg.CHALLENGES, challenge.id) : null;
    if (!cfg) return;

    if (challenge.id === 'hold_laugh_15') {
      // 奶蛙每 1.4~2.1 秒疯狂整活挑衅玩家
      challenge.provokeTimer -= dt;
      if (challenge.provokeTimer <= 0) {
        challenge.provokeTimer = 1.45 + Math.random() * 0.7;
        if (PhysicsMod) {
          var st = PhysicsMod.getState();
          // 轮番在 Lv.2 弯腰、Lv.3 仰天、摇晃晕笑间整活
          var roll = Math.random();
          if (roll < 0.28) {
            PhysicsMod.triggerShake(1.0);
          } else {
            PhysicsMod.setHeatImmediate(roll < 0.62 ? 82 : 62);
            PhysicsMod.requestLaugh(roll < 0.62 ? 3 : 2, {
              voiceOverride: 'random',
              force: true,
              forceImmediate: true
            });
          }
          if (st.level >= 2) {
            PhysicsMod.spawnParticle('ha', (Math.random() - 0.5) * 0.4, -0.9, {
              text: roll < 0.5 ? '憋住啊哈哈!' : '不许笑!!',
              color: '#FF6B4A',
              maxLife: 1.0
            });
          }
        }
      }

      // 实时检测玩家麦克风音量
      var micLvl = AudioMod ? AudioMod.getMicLevel() : 0;
      var pct = Math.min(100, Math.round(micLvl * 100));
      var threshold = cfg.failThreshold || 0.42;
      if (dom.challengeBarFill) {
        dom.challengeBarFill.style.width = Math.min(100, (micLvl / threshold) * 100).toFixed(1) + '%';
      }
      if (dom.challengeMetricLeft) {
        dom.challengeMetricLeft.textContent = '当前音量: ' + pct + '%';
      }

      if (micLvl >= threshold) {
        challenge.failAccum += dt;
        if (challenge.failAccum >= 0.22) {
          finishChallenge(false, '哈哈哈抓到你笑出声了！在第 ' + (challenge.duration - challenge.timeLeft).toFixed(1) + ' 秒破功！');
          return;
        }
      } else {
        challenge.failAccum = Math.max(0, challenge.failAccum - dt * 1.5);
      }

      if (challenge.timeLeft <= 0) {
        finishChallenge(true, '铁面无私！你顶住了奶蛙整整 15 秒的魔性嘲笑攻击！');
      }

    } else if (challenge.id === 'make_laugh_10') {
      var phyState = PhysicsMod ? PhysicsMod.getState() : { heat: 0, level: 0, hypoxiaActive: false };
      if (dom.challengeBarFill) {
        dom.challengeBarFill.style.width = Math.min(100, phyState.heat).toFixed(1) + '%';
      }
      if (dom.challengeMetricLeft) {
        dom.challengeMetricLeft.textContent = '当前笑点: ' + Math.round(phyState.heat) + '% (Lv.' + phyState.level + ')';
      }

      if (phyState.hypoxiaActive || phyState.level >= 4) {
        var used = (challenge.duration - challenge.timeLeft).toFixed(1);
        finishChallenge(true, '仅用 ' + used + ' 秒就把死鱼眼奶蛙逗到捧腹狂笑失控！解压大师就是你！');
        return;
      }

      if (challenge.timeLeft <= 0) {
        finishChallenge(false, '时间到！奶蛙最终停在 ' + Math.round(phyState.heat) + '%，试试鸡毛掸子狂搓脚心或摇晃屏幕！');
      }
    }
  }

  // ==================== 7. 一键 15 秒录屏导出 WebM ====================

  function pickSupportedRecorderMime() {
    if (typeof global.MediaRecorder === 'undefined') return '';
    var candidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm'
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (typeof global.MediaRecorder.isTypeSupported === 'function' && global.MediaRecorder.isTypeSupported(candidates[i])) {
        return candidates[i];
      }
    }
    return '';
  }

  function startRecording() {
    if (recorder.active) {
      stopRecording();
      return;
    }

    if (!stageCanvas || typeof stageCanvas.captureStream !== 'function' || typeof global.MediaRecorder === 'undefined') {
      showToast('⚠️ 当前浏览器不支持画布录屏，可使用“表情包”按钮导出高清图片！');
      return;
    }

    try {
      if (AudioMod) AudioMod.ensureRunning();
      var canvasStream = stageCanvas.captureStream(30);
      var combined = new global.MediaStream();
      canvasStream.getVideoTracks().forEach(function (t) { combined.addTrack(t); });

      var audioStream = AudioMod ? AudioMod.getRecordingStream() : null;
      if (audioStream) {
        audioStream.getAudioTracks().forEach(function (t) { combined.addTrack(t); });
      }

      var mime = pickSupportedRecorderMime();
      var mr = mime
        ? new global.MediaRecorder(combined, { mimeType: mime })
        : new global.MediaRecorder(combined);

      recorder.chunks = [];
      recorder.mediaRecorder = mr;
      recorder.active = true;
      recorder.startTime = Date.now();

      mr.ondataavailable = function (e) {
        if (e.data && e.data.size > 0) {
          recorder.chunks.push(e.data);
        }
      };

      mr.onstop = function () {
        recorder.active = false;
        updateRecordingUi();
        if (recorder.chunks.length > 0) {
          var blob = new Blob(recorder.chunks, { type: mime || 'video/webm' });
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = 'laughing-naiwa-' + Date.now() + '.webm';
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
          showToast('🎬 奶蛙爆笑短片已保存（WebM）！');
        }
        recorder.chunks = [];
      };

      mr.start(250);
      updateRecordingUi();
      showToast('⏺️ 开始录制（最长 15 秒），快疯狂逗笑奶蛙吧！');
    } catch (err) {
      recorder.active = false;
      updateRecordingUi();
      showToast('⚠️ 录屏启动失败，请确认浏览器支持 WebM 录制');
    }
  }

  function stopRecording() {
    if (!recorder.active || !recorder.mediaRecorder) return;
    try {
      if (recorder.mediaRecorder.state !== 'inactive') {
        recorder.mediaRecorder.stop();
      }
    } catch (e) {
      recorder.active = false;
      updateRecordingUi();
    }
  }

  function updateRecordingUi() {
    if (dom.btnRecord) {
      dom.btnRecord.classList.toggle('is-recording', recorder.active);
      dom.btnRecord.setAttribute('aria-pressed', recorder.active ? 'true' : 'false');
    }
    if (dom.recIndicator) {
      dom.recIndicator.classList.toggle('hidden', !recorder.active);
    }
  }

  function updateRecordingTimer() {
    if (!recorder.active) return;
    var elapsed = (Date.now() - recorder.startTime) / 1000;
    if (dom.recTime) {
      var sec = Math.min(recorder.maxDurationSec, Math.floor(elapsed));
      var pad = sec < 10 ? '0' + sec : String(sec);
      dom.recTime.textContent = 'REC 00:' + pad + ' / 00:' + recorder.maxDurationSec;
    }
    if (elapsed >= recorder.maxDurationSec) {
      stopRecording();
    }
  }

  // ==================== 8. 自定义配字表情包 PNG 合成与下载 ====================

  function captureMemeSnapshot() {
    if (!stageCanvas) return;
    if (!memeSnapshotCanvas) {
      memeSnapshotCanvas = document.createElement('canvas');
      memeSnapshotCanvas.width = 540;
      memeSnapshotCanvas.height = 540;
    }
    var sCtx = memeSnapshotCanvas.getContext('2d');
    var sw = stageCanvas.width;
    var sh = stageCanvas.height;
    var cropSize = Math.min(sw, sh);
    var sx = Math.round((sw - cropSize) * 0.5);
    var sy = Math.round((sh - cropSize) * 0.52);
    sy = Math.max(0, Math.min(sh - cropSize, sy));

    sCtx.clearRect(0, 0, 540, 540);
    sCtx.drawImage(stageCanvas, sx, sy, cropSize, cropSize, 0, 0, 540, 540);
  }

  function drawWrappedMemeText(ctx, text, x, y, maxWidth, fontSize, isBottom) {
    if (!text) return;
    var size = fontSize;
    ctx.textAlign = 'center';
    ctx.textBaseline = isBottom ? 'bottom' : 'top';
    ctx.lineJoin = 'round';

    // 超长文案自动微缩字号保证单行/双行饱满不溢出
    ctx.font = '900 ' + size + 'px "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';
    while (ctx.measureText(text).width > maxWidth * 1.85 && size > 24) {
      size -= 2;
      ctx.font = '900 ' + size + 'px "PingFang SC", "Microsoft YaHei", "Heiti SC", sans-serif';
    }

    var lines = [];
    if (ctx.measureText(text).width <= maxWidth) {
      lines.push(text);
    } else {
      var mid = Math.ceil(text.length / 2);
      lines.push(text.slice(0, mid));
      lines.push(text.slice(mid));
    }

    var lineHeight = size * 1.18;
    ctx.lineWidth = Math.max(7, size * 0.2);
    ctx.strokeStyle = '#1E1610';
    ctx.fillStyle = '#FFFFFF';

    for (var i = 0; i < lines.length; i++) {
      var ly = isBottom
        ? y - (lines.length - 1 - i) * lineHeight
        : y + i * lineHeight;
      ctx.strokeText(lines[i], x, ly);
      ctx.fillText(lines[i], x, ly);
    }
  }

  function renderMemePreview() {
    if (!dom.memePreviewCanvas || !memeSnapshotCanvas) return;
    var ctx = dom.memePreviewCanvas.getContext('2d');
    var w = dom.memePreviewCanvas.width;
    var h = dom.memePreviewCanvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(memeSnapshotCanvas, 0, 0, w, h);

    var topText = dom.memeTopText ? dom.memeTopText.value.trim() : '';
    var botText = dom.memeBottomText ? dom.memeBottomText.value.trim() : '';

    if (topText) {
      drawWrappedMemeText(ctx, topText, w * 0.5, 22, w - 44, 42, false);
    }
    if (botText) {
      // 底部微暗渐变垫底，保证在纯白摄影棚下白字黑边也清晰醒目
      var bg = ctx.createLinearGradient(0, h - 115, 0, h);
      bg.addColorStop(0, 'rgba(0, 0, 0, 0)');
      bg.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, h - 115, w, 115);

      drawWrappedMemeText(ctx, botText, w * 0.5, h - 22, w - 44, 44, true);
    }

    // 极简角落水印
    ctx.save();
    ctx.font = '700 13px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.strokeStyle = 'rgba(30, 22, 16, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeText('会大笑的奶蛙', w - 12, h - 8);
    ctx.fillText('会大笑的奶蛙', w - 12, h - 8);
    ctx.restore();
  }

  function openMemeModal() {
    closeDrawer();
    captureMemeSnapshot();
    if (dom.memeBottomText && !dom.memeBottomText.value.trim() && !(dom.memeTopText && dom.memeTopText.value.trim())) {
      dom.memeBottomText.value = '哈哈哈哈笑死我了';
    }
    renderMemePreview();
    if (dom.memeModal) dom.memeModal.classList.remove('hidden');
  }

  function closeMemeModal() {
    if (dom.memeModal) dom.memeModal.classList.add('hidden');
  }

  function downloadMemePng() {
    if (!dom.memePreviewCanvas) return;
    renderMemePreview();
    try {
      var dataUrl = dom.memePreviewCanvas.toDataURL('image/png');
      var a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'naiwa-meme-' + Date.now() + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('🖼️ 奶蛙表情包 PNG 已下载保存！');
      closeMemeModal();
    } catch (e) {
      showToast('⚠️ 表情包导出失败，请长按预览图手动保存');
    }
  }

  function buildMemePresets() {
    if (!dom.memePresets) return;
    dom.memePresets.innerHTML = '';
    for (var i = 0; i < MEME_QUICK_PRESETS.length; i++) {
      (function (pr) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-chip';
        btn.textContent = pr.label;
        btn.addEventListener('click', function () {
          if (dom.memeTopText) dom.memeTopText.value = pr.top;
          if (dom.memeBottomText) dom.memeBottomText.value = pr.bottom;
          renderMemePreview();
        });
        dom.memePresets.appendChild(btn);
      })(MEME_QUICK_PRESETS[i]);
    }
  }

  // ==================== 9. 麦克风按钮状态同步与模块初始化 ====================

  function syncMicButtonUi() {
    if (!dom.btnMic || !AudioMod) return;
    var active = AudioMod.isMicActive();
    dom.btnMic.classList.toggle('is-active', active);
    dom.btnMic.setAttribute('aria-pressed', active ? 'true' : 'false');
    if (!active && dom.micLevelBar) {
      dom.micLevelBar.style.transform = 'scaleX(0)';
    }
  }

  function init(options) {
    options = options || {};
    stageCanvas = options.canvas || $('gameCanvas');
    AudioMod = global.LaughAudio || null;
    PhysicsMod = global.LaughPhysics || null;

    dom = {
      coinDisplay: $('coinDisplay'),
      coinCount: $('coinCount'),
      btnMic: $('btnMic'),
      micLevelBar: $('micLevelBar'),
      btnRecord: $('btnRecord'),
      btnStopRecord: $('btnStopRecord'),
      recIndicator: $('recIndicator'),
      recTime: $('recTime'),
      btnMeme: $('btnMeme'),
      challengeHud: $('challengeHud'),
      challengeTag: $('challengeTag'),
      challengeTitle: $('challengeTitle'),
      challengeTimer: $('challengeTimer'),
      challengeDesc: $('challengeDesc'),
      challengeBarFill: $('challengeBarFill'),
      challengeMetricLeft: $('challengeMetricLeft'),
      challengeMetricRight: $('challengeMetricRight'),
      btnQuitChallenge: $('btnQuitChallenge'),
      activePropBar: $('activePropBar'),
      activePropIcon: $('activePropIcon'),
      activePropName: $('activePropName'),
      btnClearProp: $('btnClearProp'),
      toastLayer: $('toastLayer'),
      drawerBackdrop: $('drawerBackdrop'),
      drawerPanel: $('drawerPanel'),
      drawerTitle: $('drawerTitle'),
      drawerSubtitle: $('drawerSubtitle'),
      btnCloseDrawer: $('btnCloseDrawer'),
      drawerSubtabs: $('drawerSubtabs'),
      drawerContent: $('drawerContent'),
      bottomDock: $('bottomDock'),
      archiveBadge: $('archiveBadge'),
      memeModal: $('memeModal'),
      btnCloseMeme: $('btnCloseMeme'),
      memePreviewCanvas: $('memePreviewCanvas'),
      memeTopText: $('memeTopText'),
      memeBottomText: $('memeBottomText'),
      memePresets: $('memePresets'),
      btnRetakeMeme: $('btnRetakeMeme'),
      btnDownloadMeme: $('btnDownloadMeme'),
      resultModal: $('resultModal'),
      resultEmoji: $('resultEmoji'),
      resultTitle: $('resultTitle'),
      resultDesc: $('resultDesc'),
      resultReward: $('resultReward'),
      btnCloseResult: $('btnCloseResult'),
      btnRetryChallenge: $('btnRetryChallenge')
    };

    loadSave();
    updateCoinDisplay(false);
    syncRuntimeFromSave();
    buildMemePresets();

    // 绑定底部导航抽屉
    if (dom.bottomDock) {
      var dockBtns = dom.bottomDock.querySelectorAll('.dock-btn');
      for (var i = 0; i < dockBtns.length; i++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            if (AudioMod) AudioMod.ensureRunning();
            openDrawer(btn.getAttribute('data-panel'));
          });
        })(dockBtns[i]);
      }
    }

    if (dom.btnCloseDrawer) dom.btnCloseDrawer.addEventListener('click', closeDrawer);
    if (dom.drawerBackdrop) dom.drawerBackdrop.addEventListener('click', closeDrawer);
    if (dom.btnClearProp) dom.btnClearProp.addEventListener('click', function () { selectProp(null); });

    // 录屏与表情包按钮
    if (dom.btnRecord) dom.btnRecord.addEventListener('click', startRecording);
    if (dom.btnStopRecord) dom.btnStopRecord.addEventListener('click', stopRecording);
    if (dom.btnMeme) dom.btnMeme.addEventListener('click', openMemeModal);
    if (dom.btnCloseMeme) dom.btnCloseMeme.addEventListener('click', closeMemeModal);
    if (dom.btnRetakeMeme) {
      dom.btnRetakeMeme.addEventListener('click', function () {
        captureMemeSnapshot();
        renderMemePreview();
        showToast('📸 已重新抓拍当前表情！');
      });
    }
    if (dom.btnDownloadMeme) dom.btnDownloadMeme.addEventListener('click', downloadMemePng);
    if (dom.memeTopText) dom.memeTopText.addEventListener('input', renderMemePreview);
    if (dom.memeBottomText) dom.memeBottomText.addEventListener('input', renderMemePreview);

    // 挑战模式控制按钮
    if (dom.btnQuitChallenge) dom.btnQuitChallenge.addEventListener('click', function () { abortChallenge(false); });
    if (dom.btnCloseResult) {
      dom.btnCloseResult.addEventListener('click', function () {
        if (dom.resultModal) dom.resultModal.classList.add('hidden');
      });
    }
    if (dom.btnRetryChallenge) {
      dom.btnRetryChallenge.addEventListener('click', function () {
        if (dom.resultModal) dom.resultModal.classList.add('hidden');
        startChallenge(challenge.lastId || 'hold_laugh_15');
      });
    }

    return save;
  }

  function update(dt) {
    updateChallenge(dt);
    updateRecordingTimer();
  }

  function recordInteractionStat(isHypoxia) {
    if (!save) return;
    if (isHypoxia) {
      save.stats.totalHypoxia++;
    } else {
      save.stats.totalClicks++;
    }
    persistSave();
  }

  function getSave() {
    return save || loadSave();
  }

  function isChallengeActive() {
    return challenge.active;
  }

  global.LaughFeatures = {
    init: init,
    update: update,
    getSave: getSave,
    addCoins: addCoins,
    spendCoins: spendCoins,
    getActiveVoiceId: getActiveVoiceId,
    selectProp: selectProp,
    selectWardrobeItem: selectWardrobeItem,
    selectScene: selectScene,
    selectVoice: selectVoice,
    openDrawer: openDrawer,
    closeDrawer: closeDrawer,
    checkEasterEggs: checkEasterEggs,
    startChallenge: startChallenge,
    abortChallenge: abortChallenge,
    isChallengeActive: isChallengeActive,
    startRecording: startRecording,
    stopRecording: stopRecording,
    openMemeModal: openMemeModal,
    closeMemeModal: closeMemeModal,
    showToast: showToast,
    syncMicButtonUi: syncMicButtonUi,
    recordInteractionStat: recordInteractionStat
  };
})(window);
