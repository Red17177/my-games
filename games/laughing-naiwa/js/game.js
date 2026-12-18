/* 会大笑的奶蛙 3D · 汤姆猫互动主控、高难笑点衰减/耐受、变声学舌、3D 皮肤替换与表情包 */
(function (global) {
  'use strict';
  var LN = global.LN = global.LN || {};
  var C = LN.CONFIG;

  var dom = {};
  var meter = 0;
  var level = 0;
  var finaleTimer = 0;
  var currentSkinObj = C.SKINS[0];

  // 高难度核心：连续同部位耐受 + 弱点切换 + 道具冷却
  var lastZone = '';
  var zoneRepeat = 0;
  var comboCount = 0;
  var comboMult = 1.0;
  var comboResetTimer = 0;
  var weakZone = 'footL';
  var weakSwitchTimer = 7.5;

  var activePropId = 'hand';
  var propCooldowns = {};

  // 汤姆猫互动状态
  var isListening = false;
  var isTalking = false;
  var talkFallbackIdx = 0;
  var bubbleTimer = null;
  var toastTimer = null;

  // 挑战模式
  var challenge = null; // { id, name, secLeft, reward, finalesHit, highMeterSec }

  // 抽屉栏状态
  var activeTab = null; // null | 'props' | 'skins' | 'challenges' | 'scenes'

  // 指针交互（区分点击部位 vs 拖动旋转 vs 羽毛刷挠）
  var pointer = {
    down: false,
    id: null,
    x0: 0,
    y0: 0,
    lastX: 0,
    moved: false,
    tickleTimer: 0
  };

  var sessionPeakDb = 0;
  var sessionLaughSec = 0;
  var activeSec = 0;
  var lastInteractTime = -99;
  var globalTime = 0;
  var lastFrameMs = 0;
  var snapshotCanvas = null;

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function getBalance() {
    return LN.Save.getBalance();
  }

  function formatNaigai(n) {
    if (global.PlayroomStore && typeof global.PlayroomStore.formatCoins === 'function') {
      return global.PlayroomStore.formatCoins(n);
    }
    return String(Math.max(0, Math.floor(Number(n) || 0)));
  }

  function naigaiIcon(size, uidPrefix) {
    if (global.PlayroomStore && typeof global.PlayroomStore.getNaigaiIconSvg === 'function') {
      return global.PlayroomStore.getNaigaiIconSvg(size || 16, uidPrefix);
    }
    return '🧋';
  }

  function markActive() {
    lastInteractTime = globalTime;
  }

  function spawnNaigaiFloat(prefix, amount, clientX, clientY) {
    if (!dom.floatLayer || !amount || amount <= 0) return;
    var el = document.createElement('div');
    el.className = 'float-tip coin';
    el.innerHTML = '<span>' + prefix + '</span>' + naigaiIcon(16) + '<span>+' + formatNaigai(amount) + ' 奶盖</span>';
    var x = clientX ? (clientX + (Math.random() - 0.5) * 44) + 'px' : (38 + Math.random() * 24) + '%';
    var y = clientY ? (clientY - 14 + (Math.random() - 0.5) * 28) + 'px' : (36 + Math.random() * 14) + '%';
    if (dom.floatLayer.children.length > 5) {
      dom.floatLayer.removeChild(dom.floatLayer.firstChild);
    }
    el.style.left = x;
    el.style.top = y;
    dom.floatLayer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 920);
  }

  function showToast(msg) {
    if (!dom.toast) return;
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { dom.toast.classList.add('hidden'); }, 1800);
  }

  function say(text, holdSec) {
    if (!dom.speechBubble) return;
    dom.speechBubble.textContent = text;
    if (bubbleTimer) clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(function () {
      if (finaleTimer > 0) dom.speechBubble.textContent = '哈哈哈哈哈！！根本停不下来！！';
      else dom.speechBubble.textContent = '戳头、拍肚、挠腋下、或按下方对我说话！';
    }, (holdSec || 2.4) * 1000);
  }

  function spawnFloat(text, cls, clientX, clientY) {
    if (!dom.floatLayer) return;
    var el = document.createElement('div');
    el.className = 'float-tip ' + (cls || '');
    el.textContent = text;
    var x = clientX ? (clientX + (Math.random() - 0.5) * 44) + 'px' : (38 + Math.random() * 24) + '%';
    var y = clientY ? (clientY - 14 + (Math.random() - 0.5) * 28) + 'px' : (36 + Math.random() * 14) + '%';
    if (dom.floatLayer.children.length > 5) {
      dom.floatLayer.removeChild(dom.floatLayer.firstChild);
    }
    el.style.left = x;
    el.style.top = y;
    dom.floatLayer.appendChild(el);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 920);
  }

  function computeLevel(m) {
    for (var i = C.LEVELS.length - 1; i >= 0; i--) {
      if (m >= C.LEVELS[i].min) return C.LEVELS[i].lv;
    }
    return 0;
  }

  function pickNextWeakZone() {
    var keys = Object.keys(C.ZONES);
    var cand = keys.filter(function (k) { return k !== weakZone; });
    weakZone = cand[Math.floor(Math.random() * cand.length)];
    weakSwitchTimer = 7.0;
  }

  // ---------------- 核心：部位戳挠 & 道具破防 ----------------
  function interactZone(zone, clientX, clientY) {
    LN.Audio.unlock();
    markActive();
    if (finaleTimer > 0) {
      LN.Stage3D.triggerAction(zone === 'head' ? 'bonk' : zone, 0.45);
      spawnFloat('狂笑停不下来！', '', clientX, clientY);
      return;
    }

    var zDef = C.ZONES[zone] || C.ZONES.belly;
    // 单部位耐受判断：连点同一部位 >3 次收益锐减至 30%
    if (lastZone === zone) {
      zoneRepeat++;
    } else {
      lastZone = zone;
      zoneRepeat = 1;
      comboMult = Math.min(2.2, comboMult + 0.18);
    }
    comboCount++;
    comboResetTimer = 2.4;

    var resFactor = zoneRepeat > 3 ? 0.3 : (zoneRepeat === 3 ? 0.65 : 1.0);
    var featherBonus = (activePropId === 'feather' && (zone.indexOf('armpit') === 0 || zone.indexOf('foot') === 0)) ? 1.35 : 1.0;
    var isWeak = (zone === weakZone);
    var weakMult = isWeak ? 1.65 : 1.0;

    var gain = zDef.baseGain * resFactor * featherBonus * weakMult * (0.85 + comboMult * 0.28);
    meter = clamp(meter + gain, 0, 100);
    level = computeLevel(meter);
    if (level >= 3) {
      var estDb = Math.round(78 + meter * 0.22);
      if (estDb > sessionPeakDb) sessionPeakDb = estDb;
    }

    // 动作反馈
    if (zone === 'head' && zoneRepeat >= 4) {
      LN.Stage3D.triggerAction('dizzy', 1.45);
      LN.Audio.playUiSfx('dizzy');
      say('嗷呜…脑瓜子嗡嗡转小星星啦！', 2.0);
    } else {
      LN.Stage3D.triggerAction(zone === 'head' ? 'bonk' : zone, 0.55);
      LN.Audio.playZoneSfx(zone, level, currentSkinObj.laughRate || 1.0);
    }

    if (resFactor < 0.5) {
      spawnFloat('耐受衰减! 换个部位', 'resist', clientX, clientY);
      say('同一块肉搓麻啦！换个地方或用尖叫鸡！', 2.0);
    } else if (isWeak) {
      spawnFloat('🎯 弱点暴击 +' + gain.toFixed(0) + '%', 'weak', clientX, clientY);
      LN.Save.bumpDaily('weakHits', 1);
      pickNextWeakZone();
      say(zDef.line, 2.0);
    } else {
      spawnFloat('+' + gain.toFixed(1) + '%', '', clientX, clientY);
      if (Math.random() < 0.45) say(zDef.line, 1.8);
    }

    // 每满 12 连击触发玩法正反馈「笑穴暴击」：立即清空当前部位耐受并额外 +8% 笑点值
    if (comboCount % 12 === 0) {
      lastZone = '';
      zoneRepeat = 0;
      meter = clamp(meter + 8, 0, 100);
      level = computeLevel(meter);
      LN.Audio.playUiSfx('coin');
      spawnFloat('⚡ 笑穴暴击 +8% · 耐受清空!', 'weak', clientX, clientY);
    }

    if (meter >= 100) triggerFinale();
    updateHud();
  }

  function useInstantProp(propId) {
    var prop = C.PROPS.find(function (p) { return p.id === propId; });
    if (!prop || !prop.instant) return;
    if ((propCooldowns[propId] || 0) > 0) {
      showToast(prop.name + ' 冷却中（' + Math.ceil(propCooldowns[propId]) + 's）');
      return;
    }
    LN.Audio.unlock();
    markActive();
    propCooldowns[propId] = prop.cooldown;
    LN.Audio.playPropSfx(propId);
    LN.Stage3D.triggerAction(propId, propId === 'chili' ? 1.15 : 0.9);
    LN.Save.bumpDaily('props', 1);

    if (propId === 'chicken') {
      // 尖叫小黄鸡：吓飞奶蛙并清除所有部位耐受
      lastZone = '';
      zoneRepeat = 0;
      say('嘎啊啊！吓一跳！全身耐受清空啦！', 2.2);
      spawnFloat('🐔 耐受清空!', 'weak');
    } else if (propId === 'chili') {
      say('呼哈——！辣到喷火！笑穴全开啦！', 2.2);
    } else if (propId === 'ice') {
      say('阿嚏！冰块掉进脖子里冻激灵啦！', 2.2);
    } else if (propId === 'cushion') {
      say('噗——！！不是本蛙干的，快捂脸！', 2.2);
    }

    if (finaleTimer <= 0) {
      meter = clamp(meter + prop.gain, 0, 100);
      level = computeLevel(meter);
      spawnFloat('+' + prop.gain + '%', 'weak');
      if (meter >= 100) triggerFinale();
    }
    if (activeTab === 'props') renderDrawerContent();
    updateHud();
  }

  function triggerFinale() {
    if (finaleTimer > 0) return;
    markActive();
    meter = 100;
    level = 4;
    finaleTimer = C.FINALE_DURATION;
    LN.Stage3D.triggerAction('finale', C.FINALE_DURATION);
    LN.Audio.playFinaleLaugh(currentSkinObj.laughRate || 1.0, C.FINALE_DURATION);
    say('哈哈哈哈哈！！本蛙彻底破防啦！！', C.FINALE_DURATION);

    var peak = Math.max(96, Math.round(104 + Math.random() * 12));
    if (peak > sessionPeakDb) sessionPeakDb = peak;
    sessionLaughSec += C.FINALE_DURATION;
    var score = Math.round(sessionPeakDb * 8 + sessionLaughSec * 45 + (LN.Save.data.stats.challengesWon || 0) * 50);
    LN.Save.recordFinale(sessionPeakDb, C.FINALE_DURATION, score);

    if (challenge && challenge.id === 'speed25') {
      challenge.finalesHit++;
      endChallenge(true);
    } else {
      var res = submitLeaderboard(score);
      var earned = (res && res.coins && res.coins.earned) ? res.coins.earned : 0;
      if (earned > 0) {
        spawnNaigaiFloat('🎉 终极大笑', earned);
        if (challenge) challenge.earnedNaigai = (challenge.earnedNaigai || 0) + earned;
      } else {
        spawnFloat('🎉 终极大笑！', 'weak');
      }
      if (challenge) challenge.finalesHit++;
    }
    updateHud();
    refreshTaskDot();
  }

  // ---------------- 汤姆猫变声学舌 ----------------
  function startVoiceMimic() {
    if (isListening || isTalking) return;
    LN.Audio.unlock();
    markActive();
    isListening = true;
    dom.btnTalk.classList.add('listening');
    dom.talkLabel.textContent = '侧耳倾听中…请说话';
    say('嗯？你说啥？本蛙仔细听着呢~', 4.5);

    LN.Audio.startListening(function (hasAudio) {
      isListening = false;
      dom.btnTalk.classList.remove('listening');
      if (hasAudio) {
        beginTalkingUi('听清楚啦！看本蛙学你说话！');
        LN.Audio.playMimic(currentSkinObj.talkPitch || 1.35, finishTalkingUi);
      } else {
        triggerPhraseMimic(C.PHRASES[talkFallbackIdx % C.PHRASES.length]);
        talkFallbackIdx++;
      }
    }, function () {
      // 无麦克风或被拒绝：友好无缝退化为奶蛙花栗鼠学舌演出
      isListening = false;
      dom.btnTalk.classList.remove('listening');
      var phrase = C.PHRASES[talkFallbackIdx % C.PHRASES.length];
      talkFallbackIdx++;
      showToast('未检测到麦克风，已用奶蛙花栗鼠语音学舌！');
      triggerPhraseMimic(phrase);
    });
  }

  function triggerPhraseMimic(text) {
    if (isListening || isTalking) return;
    LN.Audio.unlock();
    markActive();
    beginTalkingUi('🐸 “' + text + '”');
    LN.Audio.playPhraseMimic(text, currentSkinObj.talkPitch || 1.35, finishTalkingUi);
  }

  function beginTalkingUi(line) {
    isTalking = true;
    dom.btnTalk.classList.add('talking');
    dom.talkLabel.textContent = '变声学舌中…';
    say(line, 3.0);
    LN.Save.data.stats.mimics++;
    LN.Save.bumpDaily('mimics', 1);
    refreshTaskDot();
  }

  function finishTalkingUi() {
    isTalking = false;
    dom.btnTalk.classList.remove('talking');
    dom.talkLabel.textContent = '对我说话（变声学舌）';
    if (finaleTimer <= 0) {
      meter = clamp(meter + 6, 0, 99);
      level = computeLevel(meter);
      updateHud();
    }
  }

  // ---------------- 限时挑战 ----------------
  function startChallenge(id) {
    var ch = C.CHALLENGES.find(function (x) { return x.id === id; });
    if (!ch) return false;
    if (finaleTimer > 0) {
      showToast('奶蛙正在捧腹狂笑，请等笑完（' + Math.ceil(finaleTimer) + 's）再开战！');
      return false;
    }
    closeDrawer();
    markActive();
    meter = 0;
    level = 0;
    lastZone = '';
    zoneRepeat = 0;
    LN.Audio.stopLaugh();
    challenge = {
      id: ch.id,
      name: ch.name,
      secLeft: ch.sec,
      scoreBonus: ch.scoreBonus || 200,
      finalesHit: 0,
      highMeterSec: 0,
      earnedNaigai: 0
    };
    dom.challengeBar.classList.remove('hidden');
    dom.challengeName.textContent = ch.name;
    say('计时开始！快多部位轮流搓挠用道具破防！', 2.5);
    updateHud();
    return true;
  }

  function endChallenge(won) {
    if (!challenge) return;
    var ch = challenge;
    challenge = null;
    dom.challengeBar.classList.add('hidden');
    if (won) {
      LN.Audio.playUiSfx('win');
      if (ch.id === 'hold15' && ch.finalesHit === 0) {
        if (sessionPeakDb < 88) sessionPeakDb = 88;
        sessionLaughSec += Math.max(3.5, Math.round(ch.highMeterSec * 0.6 * 10) / 10);
      }
      var sc = Math.round(sessionPeakDb * 8 + sessionLaughSec * 45 + ((LN.Save.data.stats.challengesWon || 0) + 1) * 50 + (ch.scoreBonus || 200));
      LN.Save.recordChallengeWin(sc);
      var res = submitLeaderboard(sc);
      var earned = (res && res.coins && res.coins.earned) ? res.coins.earned : 0;
      var totalEarned = earned + (ch.earnedNaigai || 0);
      var reason = (res && res.coins && res.coins.reason) ? res.coins.reason : '';
      if (earned > 0) {
        spawnNaigaiFloat('🏆 挑战通关', earned);
      }
      dom.resBadge.textContent = '🏆';
      dom.resTitle.textContent = ch.name + ' · 通关！';
      dom.resDesc.textContent = '操作丝滑到飞起！奶蛙完全被你治得服服帖帖！';
      if (earned > 0) {
        dom.resReward.innerHTML = naigaiIcon(18) + '<span>+' + formatNaigai(earned) + ' 奶盖</span>';
      } else if (totalEarned > 0) {
        dom.resReward.innerHTML = naigaiIcon(18) + '<span>本轮已获 +' + formatNaigai(totalEarned) + ' 奶盖</span>';
      } else if (reason === 'cooldown') {
        dom.resReward.textContent = '挑战通关 · 奶盖发币冷却中';
      } else if (reason === 'daily_cap' || reason === 'game_daily_cap') {
        dom.resReward.textContent = '挑战通关 · 今日奶盖已达上限';
      } else {
        dom.resReward.textContent = '挑战通关！';
      }
    } else {
      LN.Audio.playUiSfx('fail');
      dom.resBadge.textContent = '😏';
      dom.resTitle.textContent = '差点意思~ 挑战超时';
      dom.resDesc.textContent = '奶蛙死鱼眼憋笑扛住了！记住换着部位挠、配合尖叫鸡清耐受！';
      dom.resReward.textContent = '再接再厉！';
    }
    dom.resultModal.classList.remove('hidden');
    dom.btnResRetry.setAttribute('data-cid', ch.id);
    updateHud();
    refreshTaskDot();
  }

  // ---------------- 3D 皮肤切换与皮肤商城 ----------------
  function applySkinById(skinId) {
    var sk = C.SKINS.find(function (s) { return s.id === skinId; }) || C.SKINS[0];
    currentSkinObj = sk;
    dom.loadingMask.classList.remove('hidden');
    return LN.Stage3D.setSkin(sk.id).then(function () {
      dom.loadingMask.classList.add('hidden');
    }).catch(function () {
      dom.loadingMask.classList.add('hidden');
    });
  }

  // ---------------- 抽屉面板渲染 ----------------
  function openDrawer(tab) {
    if (activeTab === tab) { closeDrawer(); return; }
    activeTab = tab;
    document.querySelectorAll('.dock-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    dom.drawer.classList.remove('hidden');
    renderDrawerContent();
  }

  function closeDrawer() {
    activeTab = null;
    dom.drawer.classList.add('hidden');
    document.querySelectorAll('.dock-btn').forEach(function (b) { b.classList.remove('active'); });
  }

  function renderDrawerContent() {
    if (!activeTab) return;
    var d = LN.Save.data;
    if (activeTab === 'props') {
      dom.drawerTitle.textContent = '🪶 汤姆猫整蛊道具';
      dom.drawerSub.textContent = '选中空手/羽毛点击或刷动奶蛙；辣椒/冰块/尖叫鸡/屁垫点按直接整蛊';
      dom.drawerBody.innerHTML = '<div class="props-grid">' + C.PROPS.map(function (p) {
        var cd = Math.ceil(propCooldowns[p.id] || 0);
        var isAct = !p.instant && activePropId === p.id;
        return '<button type="button" class="prop-card ' + (isAct ? 'active ' : '') + (cd > 0 ? 'cooldown' : '') + '" data-pid="' + p.id + '">' +
          '<span class="prop-ico">' + p.icon + '</span>' +
          '<strong class="prop-name">' + p.name + (cd > 0 ? ' (' + cd + 's)' : '') + '</strong>' +
          '<span class="prop-desc">' + p.desc + '</span>' +
          '</button>';
      }).join('') + '</div>';
    } else if (activeTab === 'skins') {
      var bal = getBalance();
      dom.drawerTitle.textContent = '🐸 切换 3D 奶蛙皮肤';
      dom.drawerSub.textContent = '全站通用奶盖兑换 · 轻度互动收藏价';
      dom.drawerBody.innerHTML = '<div class="skins-list">' + C.SKINS.map(function (s) {
        var owned = !!d.owned[s.id];
        var eq = d.skin === s.id;
        var canBuy = bal >= s.price;
        var pct = s.price ? Math.min(100, Math.floor((bal / s.price) * 100)) : 100;
        var priceTxt = formatNaigai(s.price);
        var btnHtml = eq
          ? '✓ 使用中'
          : (owned
            ? '换上皮肤'
            : (canBuy
              ? (naigaiIcon(14) + '<span>' + priceTxt + ' 解锁</span>')
              : ('<span>🔒</span>' + naigaiIcon(14) + '<span>' + priceTxt + ' 奶盖</span>')));
        return '<div class="skin-card ' + (eq ? 'equipped' : '') + '">' +
          '<div class="skin-info">' +
          '<div class="skin-top"><span class="skin-tag" style="background:' + s.color + '">' + s.rarity + '</span><strong>' + s.name + '</strong></div>' +
          '<div class="skin-desc">' + s.desc + '</div>' +
          (!owned ? '<div class="skin-prog"><div class="skin-prog-fill" style="width:' + pct + '%"></div></div>' : '') +
          '</div>' +
          '<div class="skin-actions">' +
          '<button type="button" class="btn-audition" data-aud="' + s.id + '" title="试听该皮肤专属笑声">🔊</button>' +
          '<button type="button" class="btn-skin ' + (eq ? 'equipped' : (owned ? 'owned' : '')) + '" data-sid="' + s.id + '" ' + (eq || (!owned && !canBuy) ? 'disabled' : '') + '>' + btnHtml + '</button>' +
          '</div>' +
          '</div>';
      }).join('') + '</div>';
    } else if (activeTab === 'challenges') {
      dom.drawerTitle.textContent = '⚡ 限时挑战 & 每日逗蛙任务';
      dom.drawerSub.textContent = '多部位轮流触发防耐受，通关由全站奶盖钱包统一结算！';
      var chalHtml = C.CHALLENGES.map(function (ch) {
        return '<div class="chal-card"><div><strong>' + ch.name + '</strong><p>' + ch.desc + '</p></div>' +
          '<button type="button" class="btn-skin" data-cid="' + ch.id + '">⚡ 开战</button></div>';
      }).join('');
      var misHtml = d.daily.missions.map(function (m, idx) {
        var b = m.claimed
          ? '已领'
          : (m.done ? ('<span>领</span>' + naigaiIcon(14) + '<span>' + formatNaigai(m.reward) + '</span>') : (m.progress + '/' + m.n));
        return '<div class="chal-card"><div><strong>' + m.text + '</strong><p>进度 ' + m.progress + ' / ' + m.n + '</p></div>' +
          '<button type="button" class="btn-skin ' + (m.done && !m.claimed ? '' : 'owned') + '" data-mi="' + idx + '" ' + (!m.done || m.claimed ? 'disabled' : '') + '>' + b + '</button></div>';
      }).join('');
      dom.drawerBody.innerHTML = '<div class="chal-list">' + chalHtml + '</div><div class="section-label">今日逗蛙任务（全站每日福利上限）</div><div class="chal-list">' + misHtml + '</div>';
    } else if (activeTab === 'scenes') {
      dom.drawerTitle.textContent = '🎬 3D 灯光舞台';
      dom.drawerSub.textContent = '全部免费切换！不同灯光氛围陪你逗蛙';
      dom.drawerBody.innerHTML = '<div class="scenes-grid">' + C.SCENES.map(function (sc) {
        var act = d.scene === sc.id;
        return '<button type="button" class="scene-card ' + (act ? 'active' : '') + '" data-scid="' + sc.id + '">' +
          '<span>' + sc.icon + '</span><strong>' + sc.name + '</strong></button>';
      }).join('') + '</div>';
    }
  }

  // ---------------- 表情包抓取与合成 ----------------
  function drawMemeCanvas() {
    if (!snapshotCanvas || !dom.memeCanvas) return;
    var ctx = dom.memeCanvas.getContext('2d');
    var W = 540, H = 540;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    // 居中裁剪正方形舞台截图
    var sw = snapshotCanvas.width, sh = snapshotCanvas.height;
    var size = Math.min(sw, sh);
    var sx = (sw - size) * 0.5, sy = (sh - size) * 0.5;
    ctx.drawImage(snapshotCanvas, sx, sy, size, size, 0, 0, W, H);

    var topTxt = (dom.memeTop.value || '').trim();
    var botTxt = (dom.memeBottom.value || '').trim();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#141414';
    ctx.fillStyle = '#ffdf4d';
    ctx.font = '900 32px PingFang SC, Microsoft YaHei, sans-serif';
    if (topTxt) { ctx.strokeText(topTxt, W / 2, 52); ctx.fillText(topTxt, W / 2, 52); }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px PingFang SC, Microsoft YaHei, sans-serif';
    if (botTxt) { ctx.strokeText(botTxt, W / 2, H - 28); ctx.fillText(botTxt, W / 2, H - 28); }
  }

  // ---------------- HUD 与排行榜同步 ----------------
  function updateHud() {
    if (dom.coinCount) dom.coinCount.textContent = formatNaigai(getBalance());
    var pct = Math.round(meter);
    dom.meterPct.textContent = pct + '%';
    dom.meterFill.style.width = pct + '%';
    var lvObj = C.LEVELS[level] || C.LEVELS[0];
    dom.levelBadge.textContent = lvObj.label;
    dom.levelBadge.setAttribute('data-lv', level);
    dom.meterBox.classList.toggle('is-finale', finaleTimer > 0);

    var env = LN.Audio.getEnvelope();
    var db = finaleTimer > 0 ? Math.round(92 + env * 24) : (isTalking ? Math.round(68 + env * 18) : Math.round(meter * 0.55));
    dom.dbBadge.textContent = db + ' dB';

    var wz = C.ZONES[weakZone] ? C.ZONES[weakZone].name : '肚皮';
    dom.meterSub.textContent = '🎯 怕痒弱点：' + wz + ' · 连击 x' + comboMult.toFixed(1) + (zoneRepeat > 3 ? ' (该部位已耐受!)' : '');
  }

  function refreshTaskDot() {
    var has = LN.Save.data.daily.missions.some(function (m) { return m.done && !m.claimed; });
    if (dom.taskDot) dom.taskDot.classList.toggle('hidden', !has);
  }

  function submitLeaderboard(score) {
    if (!global.PlayroomStore || typeof global.PlayroomStore.submitScore !== 'function') return null;
    if (score <= 0) return null;
    return global.PlayroomStore.submitScore(C.GAME_ID, score, {
      maxDb: Math.round(sessionPeakDb || 98),
      laughSec: Math.round(sessionLaughSec * 10) / 10,
      durationSec: Math.round(activeSec * 10) / 10
    });
  }

  // ---------------- 主循环 ----------------
  function frame(nowMs) {
    global.requestAnimationFrame(frame);
    if (!lastFrameMs) lastFrameMs = nowMs;
    var dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) * 0.001));
    lastFrameMs = nowMs;
    globalTime += dt;

    // 仅在玩家真实活跃互动（最近 4 秒内有操作 / 终极大笑 / 变声学舌 / 限时挑战）时累计有效互动时长
    if ((globalTime - lastInteractTime) <= 4.0 || finaleTimer > 0 || isListening || isTalking || challenge) {
      activeSec += dt;
    }

    // 道具冷却更新
    var cdChanged = false;
    Object.keys(propCooldowns).forEach(function (k) {
      if (propCooldowns[k] > 0) {
        propCooldowns[k] = Math.max(0, propCooldowns[k] - dt);
        cdChanged = true;
      }
    });
    if (cdChanged && activeTab === 'props' && Math.floor(globalTime * 4) !== Math.floor((globalTime - dt) * 4)) {
      renderDrawerContent();
    }

    // 弱点定时切换 & 连击超时重置
    weakSwitchTimer -= dt;
    if (weakSwitchTimer <= 0) {
      pickNextWeakZone();
      updateHud();
    }
    if (comboResetTimer > 0) {
      comboResetTimer -= dt;
      if (comboResetTimer <= 0) {
        comboCount = 0;
        comboMult = 1.0;
        lastZone = '';
        zoneRepeat = 0;
        updateHud();
      }
    }

    // 终极大笑倒计时 或 高难度快速回落衰减
    if (finaleTimer > 0) {
      finaleTimer -= dt;
      if (finaleTimer <= 0) {
        finaleTimer = 0;
        meter = 15;
        level = computeLevel(meter);
        lastZone = '';
        zoneRepeat = 0;
        LN.Audio.stopLaugh();
        say('呼…笑得肚子疼！还想再逗本蛙？没那么容易！', 2.4);
      }
    } else if (meter > 0) {
      var decay = 4.2 + Math.pow(meter / 100, 1.4) * 14.5;
      meter = Math.max(0, meter - decay * dt);
      level = computeLevel(meter);
    }

    // 限时挑战计时
    if (challenge) {
      challenge.secLeft -= dt;
      if (challenge.id === 'hold15' && meter >= 72) challenge.highMeterSec += dt;
      dom.challengeStat.textContent = '剩余 ' + Math.max(0, challenge.secLeft).toFixed(1) + 's';
      if (challenge.secLeft <= 0) {
        var won = challenge.id === 'hold15' && (challenge.finalesHit >= 1 || challenge.highMeterSec >= 7.5);
        endChallenge(won);
      }
    }

    var audioEnv = LN.Audio.getEnvelope();
    LN.Stage3D.update(dt, globalTime, level, meter, audioEnv, isListening, isTalking);
    if (Math.floor(globalTime * 10) !== Math.floor((globalTime - dt) * 10)) updateHud();
  }

  // ---------------- 事件绑定与启动 ----------------
  function bindEvents() {
    var cv = dom.gameCanvas;
    cv.addEventListener('pointerdown', function (e) {
      LN.Audio.unlock();
      pointer.down = true;
      pointer.id = e.pointerId;
      pointer.x0 = e.clientX;
      pointer.y0 = e.clientY;
      pointer.lastX = e.clientX;
      pointer.moved = false;
      pointer.tickleTimer = 0;
    });

    global.addEventListener('pointermove', function (e) {
      if (!pointer.down || e.pointerId !== pointer.id) return;
      var dx = e.clientX - pointer.lastX;
      pointer.lastX = e.clientX;
      var totalMove = Math.hypot(e.clientX - pointer.x0, e.clientY - pointer.y0);
      if (totalMove > 14) pointer.moved = true;

      var z = LN.Stage3D.pickZone(e.clientX, e.clientY);
      if (z) {
        // 在奶蛙身上连续刷动（尤其羽毛刷腋下/脚心）持续触发痒痒！
        pointer.tickleTimer += 0.016;
        if (totalMove > 16 && (activePropId === 'feather' || z.indexOf('armpit') === 0 || z.indexOf('foot') === 0)) {
          if (Math.random() < 0.25) interactZone(z, e.clientX, e.clientY);
        }
      } else if (pointer.moved) {
        // 拖动空白舞台区旋转 3D 模型
        LN.Stage3D.rotateBy(dx * 0.01);
      }
    });

    global.addEventListener('pointerup', function (e) {
      if (!pointer.down || e.pointerId !== pointer.id) return;
      pointer.down = false;
      pointer.id = null;
      if (!pointer.moved) {
        var zone = LN.Stage3D.pickZone(e.clientX, e.clientY);
        if (zone) interactZone(zone, e.clientX, e.clientY);
      }
    });

    // 底部 4 个抽屉页签与抽屉内部代理点击
    document.querySelectorAll('.dock-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openDrawer(btn.getAttribute('data-tab'));
      });
    });
    dom.btnCloseDrawer.addEventListener('click', closeDrawer);

    dom.drawerBody.addEventListener('click', function (e) {
      var propBtn = e.target.closest('.prop-card');
      if (propBtn) {
        var pid = propBtn.getAttribute('data-pid');
        var pObj = C.PROPS.find(function (x) { return x.id === pid; });
        if (pObj && pObj.instant) useInstantProp(pid);
        else { activePropId = pid; renderDrawerContent(); showToast('已选中「' + pObj.name + '」，去戳挠奶蛙吧！'); }
        return;
      }

      var audBtn = e.target.closest('.btn-audition');
      if (audBtn) {
        var ask = C.SKINS.find(function (s) { return s.id === audBtn.getAttribute('data-aud'); });
        if (ask) LN.Audio.previewSkinLaugh(ask.laughRate);
        return;
      }

      var skinBtn = e.target.closest('.btn-skin');
      if (skinBtn) {
        var sid = skinBtn.getAttribute('data-sid');
        var cid = skinBtn.getAttribute('data-cid');
        var mi = skinBtn.getAttribute('data-mi');
        if (sid) {
          if (LN.Save.data.owned[sid]) {
            LN.Save.equipSkin(sid);
            applySkinById(sid);
            showToast('已切换皮肤：' + currentSkinObj.name + '！');
          } else {
            var buyRes = LN.Save.buySkin(sid);
            if (buyRes && buyRes.ok) {
              LN.Audio.playUiSfx('win');
              applySkinById(sid);
              LN.Audio.previewSkinLaugh(currentSkinObj.laughRate);
              showToast('🎉 消耗 ' + formatNaigai(buyRes.skin.price) + ' 奶盖，解锁「' + currentSkinObj.name + '」！');
            } else {
              showToast('奶盖不足，再去逗逗奶蛙或玩其他小游戏攒奶盖吧！');
            }
          }
          renderDrawerContent();
          updateHud();
        } else if (cid) {
          startChallenge(cid);
        } else if (mi !== null) {
          var claimRes = LN.Save.claimDaily(Number(mi));
          if (claimRes && claimRes.granted > 0) {
            LN.Audio.playUiSfx('coin');
            showToast('🎁 领取每日任务 +' + formatNaigai(claimRes.granted) + ' 奶盖！');
            renderDrawerContent();
            updateHud();
            refreshTaskDot();
          } else if (claimRes && claimRes.capped) {
            showToast('今日全站福利奶盖已达上限，明天再来领取吧！');
            renderDrawerContent();
            refreshTaskDot();
          }
        }
        return;
      }

      var scBtn = e.target.closest('.scene-card');
      if (scBtn) {
        var scid = scBtn.getAttribute('data-scid');
        LN.Save.equipScene(scid);
        LN.Stage3D.applyScene(scid);
        renderDrawerContent();
      }
    });

    // 汤姆猫说话按钮 & 快捷台词
    dom.btnTalk.addEventListener('click', function () {
      if (isListening) LN.Audio.stopListening(true);
      else startVoiceMimic();
    });
    dom.phraseStrip.innerHTML = C.PHRASES.map(function (ph, i) {
      return '<button type="button" class="phrase-chip" data-pi="' + i + '">' + ph.slice(0, 7) + '…</button>';
    }).join('');
    dom.phraseStrip.addEventListener('click', function (e) {
      var chip = e.target.closest('.phrase-chip');
      if (!chip) return;
      var text = C.PHRASES[Number(chip.getAttribute('data-pi'))] || C.PHRASES[0];
      triggerPhraseMimic(text);
    });

    // 顶部按钮：摇晃 / 表情包 / 排行榜 / 静音
    dom.btnShake.addEventListener('click', function () {
      LN.Audio.unlock();
      LN.Audio.playUiSfx('dizzy');
      LN.Stage3D.triggerShake();
      say('别晃了别晃了，要被你甩成奶昔了！', 1.8);
    });

    dom.btnMute.addEventListener('click', function () {
      var next = LN.Save.setMuted(!LN.Audio.isMuted());
      LN.Audio.setMuted(next);
      dom.btnMute.textContent = next ? '🔇' : '🔊';
    });

    dom.btnLb.addEventListener('click', function () {
      if (global.PlayroomStore && typeof global.PlayroomStore.openModal === 'function') {
        global.PlayroomStore.openModal(C.GAME_ID);
      }
    });

    dom.btnMeme.addEventListener('click', function () {
      snapshotCanvas = LN.Stage3D.captureSnapshot();
      drawMemeCanvas();
      dom.memeModal.classList.remove('hidden');
    });
    dom.btnCloseMeme.addEventListener('click', function () { dom.memeModal.classList.add('hidden'); });
    dom.btnRetakeMeme.addEventListener('click', function () {
      snapshotCanvas = LN.Stage3D.captureSnapshot();
      drawMemeCanvas();
    });
    dom.memeTop.addEventListener('input', drawMemeCanvas);
    dom.memeBottom.addEventListener('input', drawMemeCanvas);
    dom.btnSaveMeme.addEventListener('click', function () {
      drawMemeCanvas();
      var triggerLinkDownload = function (href, revokeAfter) {
        var a = document.createElement('a');
        a.download = 'naiwa-3d-meme.png';
        a.href = href;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(function () {
          if (a.parentNode) a.parentNode.removeChild(a);
          if (revokeAfter && global.URL && global.URL.revokeObjectURL) {
            try { global.URL.revokeObjectURL(href); } catch (_) {}
          }
        }, 1000);
      };
      var isIos = /iP(hone|ad|od)/i.test(navigator.userAgent || '');
      if (dom.memeCanvas.toBlob) {
        dom.memeCanvas.toBlob(function (blob) {
          if (!blob) {
            triggerLinkDownload(dom.memeCanvas.toDataURL('image/png'), false);
            showToast('表情包 PNG 已导出！');
            return;
          }
          if (isIos && navigator.share && navigator.canShare) {
            try {
              var file = new File([blob], 'naiwa-3d-meme.png', { type: 'image/png' });
              if (navigator.canShare({ files: [file] })) {
                navigator.share({ files: [file], title: '奶蛙表情包' }).catch(function () {});
                showToast('已调起系统分享保存表情包！');
                return;
              }
            } catch (_) {}
          }
          var url = (global.URL || global.webkitURL).createObjectURL(blob);
          triggerLinkDownload(url, true);
          showToast(isIos ? '已导出，如未自动保存可长按预览图保存' : '表情包 PNG 已导出！');
        }, 'image/png');
      } else {
        triggerLinkDownload(dom.memeCanvas.toDataURL('image/png'), false);
        showToast('表情包 PNG 已导出！');
      }
    });

    dom.btnCancelChallenge.addEventListener('click', function () { endChallenge(false); });
    dom.btnResClose.addEventListener('click', function () { dom.resultModal.classList.add('hidden'); });
    dom.btnResRetry.addEventListener('click', function () {
      var cid = dom.btnResRetry.getAttribute('data-cid') || 'speed25';
      if (startChallenge(cid)) {
        dom.resultModal.classList.add('hidden');
      }
    });

    global.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      var k = (e.key || '').toLowerCase();
      if (k === ' ') { e.preventDefault(); interactZone('belly'); }
      else if (k === 's') dom.btnShake.click();
      else if (k === 'm') dom.btnMute.click();
      else if (e.key === 'Escape') closeDrawer();
    });

    global.addEventListener('resize', LN.Stage3D.resize);
  }

  function cacheDom() {
    [
      'gameCanvas', 'coinPill', 'coinIcon', 'coinCount', 'meterBox', 'levelBadge', 'dbBadge', 'meterPct', 'meterFill', 'meterSub',
      'btnShake', 'btnMeme', 'btnLb', 'btnMute', 'challengeBar', 'challengeName', 'challengeStat', 'btnCancelChallenge',
      'speechBubble', 'floatLayer', 'toast', 'loadingMask', 'btnTalk', 'talkLabel', 'phraseStrip',
      'drawer', 'drawerTitle', 'drawerSub', 'drawerBody', 'btnCloseDrawer', 'taskDot',
      'memeModal', 'btnCloseMeme', 'memeCanvas', 'memeTop', 'memeBottom', 'btnRetakeMeme', 'btnSaveMeme',
      'resultModal', 'resBadge', 'resTitle', 'resDesc', 'resReward', 'btnResClose', 'btnResRetry'
    ].forEach(function (id) { dom[id] = $(id); });
  }

  function init() {
    LN.Save.load();
    LN.Save.onChange(function () {
      updateHud();
      if (activeTab === 'skins') renderDrawerContent();
    });
    cacheDom();
    if (dom.coinIcon) {
      dom.coinIcon.innerHTML = naigaiIcon(18, 'ln_hud_ng');
    }
    if (global.PlayroomStore && typeof global.PlayroomStore.onWalletUpdate === 'function') {
      global.PlayroomStore.onWalletUpdate(function () {
        updateHud();
        if (activeTab === 'skins' || activeTab === 'challenges') renderDrawerContent();
      });
    }
    LN.Audio.setMuted(!!LN.Save.data.muted);
    dom.btnMute.textContent = LN.Save.data.muted ? '🔇' : '🔊';

    LN.Stage3D.init(dom.gameCanvas);
    LN.Stage3D.applyScene(LN.Save.data.scene);
    bindEvents();
    pickNextWeakZone();
    updateHud();
    refreshTaskDot();

    var mig = LN.Save.getLastMigration && LN.Save.getLastMigration();
    if (mig && mig.migrated && mig.added > 0) {
      showToast('🎉 原有 ' + mig.legacyCoins + ' 笑点币已按 7.5:1 无损折算为 +' + formatNaigai(mig.added) + ' 全站奶盖！');
    }

    applySkinById(LN.Save.data.skin).then(function () {
      LN.ready = true;
    });
    global.requestAnimationFrame(frame);
  }

  LN.Game = {
    interactZone: interactZone,
    useInstantProp: useInstantProp,
    triggerFinale: triggerFinale,
    triggerPhraseMimic: triggerPhraseMimic,
    openDrawer: openDrawer,
    applySkinById: applySkinById,
    startChallenge: startChallenge,
    get meter() { return meter; },
    get level() { return level; },
    get finaleTimer() { return finaleTimer; },
    get activeSec() { return activeSec; },
    get zoneRepeat() { return zoneRepeat; },
    get weakZone() { return weakZone; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
