(function () {
  'use strict';

  var EMAIL = 'red1717717777@gmail.com';
  var Store = window.PlayroomStore || null;
  var rawGames = Array.isArray(window.GAMES) ? window.GAMES : [];

  var CATEGORY_MAP = {
    'thunder-crash': { cat: 'casual', catLabel: '物理喜剧', accent: '#E53935', badge: 'NEW · 工业物理' },
    'naiwa-slope': { cat: 'runner', catLabel: '跑酷闯关', accent: '#2E9E5B', badge: 'HOT · 森林滑雪' },
    'naiwa-puzzle': { cat: 'casual', catLabel: '解压益智', accent: '#3B82F6', badge: '限时高能' },
    'naiwa-crisis': { cat: 'shooter', catLabel: '射击策略', accent: '#10B981', badge: '十轮守卫' },
    'naiwa-quest': { cat: 'action', catLabel: '动作割草', accent: '#F59E0B', badge: '2.5D 清版' },
    'naiwa-war': { cat: 'shooter', catLabel: '射击策略', accent: '#D97706', badge: '快节奏爆兵' },
    'naiwa-shooter': { cat: 'shooter', catLabel: '射击策略', accent: '#2563EB', badge: '街机弹幕' },
    'naiwa-snake': { cat: 'casual', catLabel: '解压益智', accent: '#16A34A', badge: '狂笑乱斗' },
    'laughing-naiwa': { cat: 'casual', catLabel: '解压益智', accent: '#F59E0B', badge: '魔性声控' },
    'naigua-run': { cat: 'runner', catLabel: '跑酷闯关', accent: '#0EA5E9', badge: '队列暴走' },
    'naiwa-mario': { cat: 'runner', catLabel: '跑酷闯关', accent: '#EF4444', badge: '7大主题关' },
    'naiwa-trial-nightmare': { cat: 'action', catLabel: '动作割草', accent: '#9333EA', badge: '噩梦高难' },
    'naiwa-trial': { cat: 'action', catLabel: '动作割草', accent: '#65A30D', badge: '7分钟割草' },
    'tank-trouble': { cat: 'shooter', catLabel: '射击策略', accent: '#06B6D4', badge: '双人/Boss' }
  };

  var FEATURED_IDS = [
    'thunder-crash',
    'naiwa-slope',
    'naiwa-quest',
    'naiwa-trial-nightmare',
    'laughing-naiwa'
  ];

  var CATEGORIES = [
    { id: 'all', label: '全部作品' },
    { id: 'action', label: '动作割草' },
    { id: 'runner', label: '跑酷闯关' },
    { id: 'shooter', label: '射击策略' },
    { id: 'casual', label: '解压益智' }
  ];

  function fixPath(p) {
    if (!p) return '';
    if (p.indexOf('./games/') === 0) return '../games/' + p.slice(8);
    if (p.indexOf('./index.html') === 0) return '../index.html';
    return p;
  }

  var games = rawGames.map(function (g, idx) {
    var meta = CATEGORY_MAP[g.id] || { cat: 'casual', catLabel: '独立佳作', accent: '#E63946', badge: '精选' };
    var numStr = (idx + 1 < 10 ? '0' : '') + (idx + 1);
    return {
      id: g.id,
      index: idx + 1,
      code: 'NO.' + numStr,
      title: g.title || '未命名游戏',
      shortTitle: (g.title || '').replace(/（.*?）/g, '').trim(),
      enTitle: ((g.title || '').match(/（(.*?)）/) || ['', ''])[1],
      description: g.description || '',
      tags: Array.isArray(g.tags) ? g.tags : [],
      path: fixPath(g.path),
      coverImage: fixPath(g.coverImage),
      coverSvg: g.coverSvg || '',
      coverEmoji: g.coverEmoji || '🎮',
      cat: meta.cat,
      catLabel: meta.catLabel,
      accent: meta.accent,
      badge: meta.badge
    };
  });

  var gamesById = {};
  games.forEach(function (g) { gamesById[g.id] = g; });

  var featuredGames = FEATURED_IDS.map(function (id) { return gamesById[id]; }).filter(Boolean);
  if (featuredGames.length === 0) featuredGames = games.slice(0, 5);

  function createCoverNode(game, extraClass) {
    var wrap = document.createElement('div');
    wrap.className = 'lab-cover-wrap' + (extraClass ? ' ' + extraClass : '');
    if (game.coverSvg) {
      wrap.classList.add('is-svg');
      var svgDiv = document.createElement('div');
      svgDiv.className = 'lab-cover-svg';
      svgDiv.innerHTML = game.coverSvg;
      wrap.appendChild(svgDiv);
    } else if (game.coverImage) {
      var img = document.createElement('img');
      img.className = 'lab-cover-img';
      img.src = game.coverImage;
      img.alt = game.shortTitle;
      img.loading = 'lazy';
      img.onerror = function () {
        wrap.innerHTML = '<span class="lab-cover-emoji">' + game.coverEmoji + '</span>';
      };
      wrap.appendChild(img);
    } else {
      wrap.innerHTML = '<span class="lab-cover-emoji">' + game.coverEmoji + '</span>';
    }
    return wrap;
  }

  function getPlayerSummary() {
    var uid = Store && Store.getUid ? Store.getUid() : 'R17-PREVIEW01';
    var nick = Store && Store.getNickname ? Store.getNickname() : '奶蛙玩家';
    var rankedCount = 0;
    var bestRank = 999;
    if (Store && Store.getPlayerBest) {
      games.forEach(function (g) {
        var b = Store.getPlayerBest(g.id);
        if (b && b.entry && b.rank > 0) {
          rankedCount++;
          if (b.rank < bestRank) bestRank = b.rank;
        }
      });
    }
    return {
      uid: uid,
      nick: nick,
      rankedCount: rankedCount,
      bestRank: bestRank < 999 ? bestRank : null
    };
  }

  function getGameBestText(gameId) {
    if (!Store || !Store.getLeaderboardGameConfig || !Store.getPlayerBest) {
      return { hasRecord: false, text: '待创纪录' };
    }
    var cfg = Store.getLeaderboardGameConfig(gameId);
    var best = Store.getPlayerBest(gameId);
    if (cfg && best && best.entry) {
      return {
        hasRecord: true,
        text: best.entry.score + cfg.unit + ' · 第 ' + best.rank + ' 名',
        short: '#' + best.rank + ' · ' + best.entry.score + cfg.unit
      };
    }
    return { hasRecord: false, text: '暂无个人纪录', short: '未上榜' };
  }

  function copyText(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        if (onDone) onDone(true);
      }).catch(function () {
        fallbackCopy(text, onDone);
      });
    } else {
      fallbackCopy(text, onDone);
    }
  }

  function fallbackCopy(text, onDone) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      if (onDone) onDone(true);
    } catch (e) {
      if (onDone) onDone(false);
    }
  }

  function formatDateTime(ts) {
    if (!ts) return '--';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '--';
    var p = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function injectLabSwitcher(activeKey) {
    if (document.getElementById('lab-switcher-bar')) return;
    var items = [
      { key: 'index', label: '对比总览', href: './index.html' },
      { key: 'warm', label: '① 暖瓷游戏馆', href: './theme-1-warm.html' },
      { key: 'console', label: '② 次世代主机', href: './theme-2-console.html' },
      { key: 'cartridge', label: '③ 复古潮玩卡带', href: './theme-3-cartridge.html' },
      { key: 'editorial', label: '④ 杂志极简', href: './theme-4-editorial.html' },
      { key: 'pop', label: '⑤ 街头波普', href: './theme-5-pop.html' }
    ];
    var bar = document.createElement('div');
    bar.id = 'lab-switcher-bar';
    bar.setAttribute('style', [
      'position:fixed', 'left:50%', 'bottom:14px', 'transform:translateX(-50%)',
      'z-index:9999', 'display:flex', 'align-items:center', 'gap:6px', 'flex-wrap:wrap', 'justify-content:center',
      'max-width:calc(100vw - 24px)', 'padding:7px 10px', 'border-radius:999px',
      'background:rgba(16,18,24,0.88)', 'backdrop-filter:blur(10px)',
      'border:1px solid rgba(255,255,255,0.16)', 'box-shadow:0 10px 28px rgba(0,0,0,0.34)',
      'font-family:"PingFang SC","Microsoft YaHei",sans-serif', 'font-size:12px'
    ].join(';'));

    items.forEach(function (it) {
      var a = document.createElement('a');
      a.href = it.href;
      a.textContent = it.label;
      var isAct = it.key === activeKey;
      a.setAttribute('style', [
        'text-decoration:none', 'padding:5px 11px', 'border-radius:999px', 'font-weight:600', 'white-space:nowrap',
        isAct
          ? 'background:#E63946;color:#fff;'
          : 'color:rgba(255,255,255,0.82);background:rgba(255,255,255,0.06);'
      ].join(';'));
      bar.appendChild(a);
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.title = '隐藏预览切换条';
    closeBtn.setAttribute('style', 'border:none;background:transparent;color:#9aa0ad;cursor:pointer;font-size:15px;padding:0 6px;line-height:1;');
    closeBtn.onclick = function () { bar.style.display = 'none'; };
    bar.appendChild(closeBtn);
    document.body.appendChild(bar);
  }

  function initLobby(options) {
    var opts = options || {};
    var state = {
      view: 'catalog',
      cat: 'all',
      query: '',
      layoutMode: 'grid',
      featuredIdx: 0,
      activeBoardId: null
    };

    if (opts.themeKey) injectLabSwitcher(opts.themeKey);

    var els = {
      count: document.querySelectorAll('[data-bind="game-count"]'),
      nick: document.querySelectorAll('[data-bind="player-nick"]'),
      uid: document.querySelectorAll('[data-bind="player-uid"]'),
      rankedCount: document.querySelectorAll('[data-bind="ranked-count"]'),
      bestRank: document.querySelectorAll('[data-bind="best-rank"]'),
      heroTitle: document.getElementById('hero-title'),
      heroDesc: document.getElementById('hero-desc'),
      heroBadge: document.getElementById('hero-badge'),
      heroCode: document.getElementById('hero-code'),
      heroTags: document.getElementById('hero-tags'),
      heroBest: document.getElementById('hero-best'),
      heroPlay: document.getElementById('hero-play'),
      heroMedia: document.getElementById('hero-media'),
      heroThumbs: document.getElementById('hero-thumbs'),
      catBar: document.getElementById('cat-bar'),
      searchInput: document.getElementById('search-input'),
      grid: document.getElementById('game-grid'),
      catalogView: document.getElementById('catalog-view'),
      leaderboardView: document.getElementById('leaderboard-view'),
      lbHub: document.getElementById('lb-hub'),
      lbDetail: document.getElementById('lb-detail'),
      lbList: document.getElementById('lb-game-list'),
      lbQuickTabs: document.getElementById('lb-quick-tabs'),
      lbTitle: document.getElementById('lb-detail-title'),
      lbSub: document.getElementById('lb-detail-sub'),
      lbPlayLink: document.getElementById('lb-detail-play'),
      lbMySummary: document.getElementById('lb-my-summary'),
      lbTableWrap: document.getElementById('lb-table-wrap')
    };

    function refreshPlayerUI() {
      var p = getPlayerSummary();
      els.count.forEach(function (el) { el.textContent = String(games.length); });
      els.nick.forEach(function (el) { el.textContent = p.nick; });
      els.uid.forEach(function (el) { el.textContent = p.uid; });
      els.rankedCount.forEach(function (el) { el.textContent = String(p.rankedCount); });
      els.bestRank.forEach(function (el) { el.textContent = p.bestRank ? ('第 ' + p.bestRank + ' 名') : '待冲榜'; });
    }

    function renderHero() {
      var g = featuredGames[state.featuredIdx] || games[0];
      if (!g) return;
      if (typeof opts.onFeaturedChange === 'function') opts.onFeaturedChange(g);
      if (els.heroTitle) els.heroTitle.textContent = g.shortTitle;
      if (els.heroDesc) els.heroDesc.textContent = g.description;
      if (els.heroBadge) els.heroBadge.textContent = g.badge;
      if (els.heroCode) els.heroCode.textContent = g.code + ' · ' + g.catLabel;
      if (els.heroPlay) els.heroPlay.href = g.path;
      if (els.heroBest) {
        var b = getGameBestText(g.id);
        els.heroBest.textContent = b.hasRecord ? ('🏆 你的纪录：' + b.text) : '🎯 你的纪录：暂未上榜';
      }
      if (els.heroTags) {
        els.heroTags.innerHTML = '';
        g.tags.forEach(function (t) {
          var s = document.createElement('span');
          s.className = 'hero-tag';
          s.textContent = t;
          els.heroTags.appendChild(s);
        });
      }
      if (els.heroMedia) {
        els.heroMedia.innerHTML = '';
        els.heroMedia.appendChild(createCoverNode(g, 'hero-cover-node'));
      }
      if (els.heroThumbs) {
        els.heroThumbs.innerHTML = '';
        featuredGames.forEach(function (fg, idx) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'hero-thumb-btn' + (idx === state.featuredIdx ? ' active' : '');
          btn.title = fg.shortTitle;
          btn.appendChild(createCoverNode(fg, 'thumb-mini-cover'));
          var cap = document.createElement('span');
          cap.className = 'hero-thumb-label';
          cap.textContent = fg.shortTitle;
          btn.appendChild(cap);
          btn.onclick = function () {
            state.featuredIdx = idx;
            renderHero();
          };
          els.heroThumbs.appendChild(btn);
        });
      }
    }

    function renderCategories() {
      if (!els.catBar) return;
      els.catBar.innerHTML = '';
      CATEGORIES.forEach(function (c) {
        var countNum = c.id === 'all' ? games.length : games.filter(function (g) { return g.cat === c.id; }).length;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cat-pill' + (state.cat === c.id ? ' active' : '');
        btn.innerHTML = '<span>' + c.label + '</span><em>' + countNum + '</em>';
        btn.onclick = function () {
          state.cat = c.id;
          renderCategories();
          renderGrid();
        };
        els.catBar.appendChild(btn);
      });
    }

    function getFilteredGames() {
      var q = state.query.trim().toLowerCase();
      return games.filter(function (g) {
        if (state.cat !== 'all' && g.cat !== state.cat) return false;
        if (!q) return true;
        var hay = (g.title + ' ' + g.description + ' ' + g.tags.join(' ') + ' ' + g.catLabel).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
    }

    function renderGrid() {
      if (!els.grid) return;
      var list = getFilteredGames();
      els.grid.innerHTML = '';
      els.grid.classList.toggle('is-list-mode', state.layoutMode === 'list');
      if (list.length === 0) {
        els.grid.innerHTML = '<div class="empty-state">没有找到匹配的游戏，换个关键词或分类试试吧。</div>';
        return;
      }
      list.forEach(function (g) {
        var best = getGameBestText(g.id);
        var card = typeof opts.renderCard === 'function'
          ? opts.renderCard(g, best, createCoverNode)
          : defaultRenderCard(g, best);
        els.grid.appendChild(card);
      });
    }

    function defaultRenderCard(g, best) {
      var art = document.createElement('article');
      art.className = 'game-card';
      art.setAttribute('data-cat', g.cat);
      art.style.setProperty('--card-accent', g.accent);

      var media = document.createElement('a');
      media.className = 'card-media';
      media.href = g.path;
      media.appendChild(createCoverNode(g, 'card-cover-node'));

      var codeTag = document.createElement('span');
      codeTag.className = 'card-code';
      codeTag.textContent = g.code;
      media.appendChild(codeTag);

      var body = document.createElement('div');
      body.className = 'card-body';

      var topMeta = document.createElement('div');
      topMeta.className = 'card-top-meta';
      topMeta.innerHTML = '<span class="card-cat">' + g.catLabel + '</span><span class="card-num">' + g.code + '</span>';

      var h3 = document.createElement('h3');
      h3.className = 'card-title';
      h3.textContent = g.shortTitle;

      var desc = document.createElement('p');
      desc.className = 'card-desc';
      desc.textContent = g.description;

      var tags = document.createElement('div');
      tags.className = 'card-tags';
      g.tags.slice(0, 2).forEach(function (t) {
        var sp = document.createElement('span');
        sp.className = 'card-tag';
        sp.textContent = t;
        tags.appendChild(sp);
      });

      var foot = document.createElement('div');
      foot.className = 'card-foot';
      var rec = document.createElement('span');
      rec.className = 'card-record' + (best.hasRecord ? ' has-rec' : '');
      rec.textContent = best.hasRecord ? ('🏆 ' + best.short) : '🎯 待创纪录';

      var play = document.createElement('a');
      play.className = 'card-play-btn';
      play.href = g.path;
      play.textContent = '开始游玩 ↗';

      foot.appendChild(rec);
      foot.appendChild(play);

      body.appendChild(topMeta);
      body.appendChild(h3);
      body.appendChild(desc);
      body.appendChild(tags);
      body.appendChild(foot);

      art.appendChild(media);
      art.appendChild(body);
      return art;
    }

    function switchView(viewName) {
      state.view = viewName;
      var isLb = viewName === 'leaderboard';
      document.querySelectorAll('[data-view-btn]').forEach(function (btn) {
        var active = btn.getAttribute('data-view-btn') === viewName;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      if (els.catalogView) els.catalogView.classList.toggle('hidden', isLb);
      if (els.leaderboardView) els.leaderboardView.classList.toggle('hidden', !isLb);
      if (isLb) {
        showLeaderboardHub();
      }
    }

    function showLeaderboardHub() {
      state.activeBoardId = null;
      if (els.lbHub) els.lbHub.classList.remove('hidden');
      if (els.lbDetail) els.lbDetail.classList.add('hidden');
      renderLbList();
      if (Store && Store.syncAllLeaderboards) Store.syncAllLeaderboards();
    }

    function renderLbList() {
      if (!els.lbList || !Store || !Store.getLeaderboardGames) return;
      els.lbList.innerHTML = '';
      Store.getLeaderboardGames().forEach(function (item) {
        var catG = gamesById[item.id] || {
          id: item.id, shortTitle: item.title, coverImage: fixPath(item.coverImage), coverSvg: '', coverEmoji: '🎮'
        };
        var board = item.enabled ? Store.getLeaderboard(item.id) : [];
        var top1 = board[0] || null;
        var myBest = item.enabled && Store.getPlayerBest ? Store.getPlayerBest(item.id) : { rank: -1, entry: null };

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lb-card';
        btn.appendChild(createCoverNode(catG, 'lb-card-cover'));

        var info = document.createElement('div');
        info.className = 'lb-card-info';
        info.innerHTML =
          '<h4>' + catG.shortTitle + '</h4>' +
          '<p>' + (top1 ? ('👑 榜首：' + top1.nickname + ' · ' + top1.score + item.unit) : '👑 榜首：虚位以待') + '</p>' +
          '<span class="lb-card-me">' +
            (myBest.rank > 0 && myBest.entry ? ('我的最佳：第 ' + myBest.rank + ' 名 (' + myBest.entry.score + item.unit + ')') : '查看 Top 10 榜单 →') +
          '</span>';
        btn.appendChild(info);
        btn.onclick = function () { openLbDetail(item.id, false); };
        els.lbList.appendChild(btn);
      });
    }

    function openLbDetail(gameId, skipFetch) {
      if (!Store) return;
      var cfg = Store.getLeaderboardGameConfig(gameId);
      if (!cfg) return;
      state.activeBoardId = gameId;
      if (els.lbHub) els.lbHub.classList.add('hidden');
      if (els.lbDetail) els.lbDetail.classList.remove('hidden');

      if (els.lbTitle) els.lbTitle.textContent = cfg.title;
      if (els.lbSub) els.lbSub.textContent = cfg.boardTitle;
      if (els.lbPlayLink) els.lbPlayLink.href = fixPath(cfg.playPath);

      if (els.lbQuickTabs) {
        els.lbQuickTabs.innerHTML = '';
        Store.getLeaderboardGames().forEach(function (g) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'lb-qtab' + (g.id === gameId ? ' active' : '');
          b.textContent = g.title.replace(/（.*?）/g, '');
          b.onclick = function () { openLbDetail(g.id, false); };
          els.lbQuickTabs.appendChild(b);
        });
      }

      var p = getPlayerSummary();
      var myBest = Store.getPlayerBest ? Store.getPlayerBest(gameId) : { rank: -1, entry: null };
      if (els.lbMySummary) {
        els.lbMySummary.innerHTML =
          '<span>玩家：<strong>' + p.nick + '</strong> (UID: ' + p.uid + ')</span>' +
          '<span>' + (myBest.rank > 0 && myBest.entry
            ? ('个人最佳：<strong>第 ' + myBest.rank + ' 名 · ' + myBest.entry.score + cfg.unit + '</strong>')
            : '暂未上榜，快去开一局吧！') + '</span>';
      }

      if (els.lbTableWrap) {
        var board = Store.getLeaderboard(gameId);
        var cols = Array.isArray(cfg.columns) ? cfg.columns : [];
        var html = '<table class="lb-table"><thead><tr><th>排名</th><th>玩家</th><th>' + cfg.metricLabel + '</th>';
        cols.forEach(function (c) { html += '<th>' + c.label + '</th>'; });
        html += '<th>时间</th></tr></thead><tbody>';
        var medals = ['🥇', '🥈', '🥉'];
        for (var i = 0; i < (Store.TOP_LIMIT || 10); i++) {
          var e = board[i] || null;
          var isMe = !!(e && (e.uid === p.uid || e.isMe));
          html += '<tr class="' + (isMe ? 'is-me' : '') + (!e ? ' is-empty' : '') + '">';
          html += '<td>' + (i < 3 ? medals[i] + ' #' + (i + 1) : '#' + (i + 1)) + '</td>';
          html += '<td>' + (e ? (e.nickname || '奶蛙玩家') + (isMe ? ' <span class="me-badge">我</span>' : '') : '虚位以待') + '</td>';
          html += '<td class="score-cell">' + (e ? e.score + cfg.unit : '--') + '</td>';
          cols.forEach(function (c) { html += '<td>' + (e ? c.render(e) : '--') + '</td>'; });
          html += '<td class="time-cell">' + (e ? formatDateTime(e.updatedAt) : '--') + '</td></tr>';
        }
        html += '</tbody></table>';
        els.lbTableWrap.innerHTML = html;
      }

      if (!skipFetch && Store.syncLeaderboard) Store.syncLeaderboard(gameId);
    }

    // 绑定通用交互
    document.querySelectorAll('[data-view-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.getAttribute('data-view-btn'));
      });
    });

    document.querySelectorAll('[data-action="random-play"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!games.length) return;
        var pick = games[Math.floor(Math.random() * games.length)];
        window.location.href = pick.path;
      });
    });

    document.querySelectorAll('[data-action="copy-email"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var orig = btn.getAttribute('data-orig') || btn.textContent;
        btn.setAttribute('data-orig', orig);
        copyText(EMAIL, function () {
          btn.textContent = '✓ 已复制邮箱';
          btn.classList.add('is-copied');
          setTimeout(function () {
            btn.textContent = orig;
            btn.classList.remove('is-copied');
          }, 1600);
        });
      });
    });

    document.querySelectorAll('[data-action="copy-uid"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = getPlayerSummary();
        copyText(p.uid, function () {
          btn.classList.add('is-copied');
          var t = btn.querySelector('[data-bind="player-uid"]');
          if (t) t.textContent = '已复制!';
          setTimeout(function () {
            btn.classList.remove('is-copied');
            refreshPlayerUI();
          }, 1100);
        });
      });
    });

    document.querySelectorAll('[data-action="edit-nick"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!Store || !Store.setNickname) return;
        var cur = Store.getNickname ? Store.getNickname() : '奶蛙玩家';
        var next = window.prompt('修改你的全站排行榜昵称（最多 14 字）：', cur);
        if (next !== null) {
          Store.setNickname(next);
          refreshPlayerUI();
          if (state.activeBoardId) openLbDetail(state.activeBoardId, true);
        }
      });
    });

    document.querySelectorAll('[data-layout-btn]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.layoutMode = btn.getAttribute('data-layout-btn');
        document.querySelectorAll('[data-layout-btn]').forEach(function (b) {
          b.classList.toggle('active', b === btn);
        });
        renderGrid();
      });
    });

    if (els.searchInput) {
      els.searchInput.addEventListener('input', function () {
        state.query = els.searchInput.value || '';
        renderGrid();
      });
    }

    var backHub = document.getElementById('btn-lb-back-hub');
    if (backHub) backHub.addEventListener('click', showLeaderboardHub);

    var backCat = document.getElementById('btn-lb-back-cat');
    if (backCat) backCat.addEventListener('click', function () { switchView('catalog'); });

    if (Store && Store.onLeaderboardUpdate) {
      Store.onLeaderboardUpdate(function () {
        refreshPlayerUI();
        renderHero();
        renderGrid();
        if (state.view === 'leaderboard') {
          if (state.activeBoardId) openLbDetail(state.activeBoardId, true);
          else renderLbList();
        }
      });
    }

    refreshPlayerUI();
    renderHero();
    renderCategories();
    renderGrid();
    if (Store && Store.syncAllLeaderboards) Store.syncAllLeaderboards();
  }

  window.LobbyLab = {
    EMAIL: EMAIL,
    games: games,
    initLobby: initLobby
  };
})();
