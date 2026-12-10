(function () {
  'use strict';

  var Store = window.PlayroomStore || null;
  var grid = document.getElementById('game-grid');
  var count = document.getElementById('game-count');
  var games = Array.isArray(window.GAMES) ? window.GAMES : [];
  var gamesById = {};
  games.forEach(function (g) {
    if (g && g.id) gamesById[g.id] = g;
  });

  var nickPill = document.getElementById('player-nick-pill');
  var nickValueEl = document.getElementById('player-nick-value');
  var uidPill = document.getElementById('player-uid-pill');
  var uidValueEl = document.getElementById('player-uid-value');
  var lbMyUidEl = document.getElementById('lb-my-uid');

  var tabCatalog = document.getElementById('tab-catalog');
  var tabLeaderboard = document.getElementById('tab-leaderboard');
  var sectionNote = document.getElementById('section-note');
  var catalogView = document.getElementById('catalog-view');
  var leaderboardView = document.getElementById('leaderboard-view');

  var lbHub = document.getElementById('lb-hub');
  var lbDetail = document.getElementById('lb-detail');
  var lbGameList = document.getElementById('lb-game-list');
  var lbQuickTabs = document.getElementById('lb-quick-tabs');
  var btnBackCatalogFromHub = document.getElementById('btn-back-catalog-from-hub');
  var btnBackLbHub = document.getElementById('btn-back-lb-hub');

  var lbDetailTitle = document.getElementById('lb-detail-game-title');
  var lbDetailSubtitle = document.getElementById('lb-detail-subtitle');
  var lbDetailPlayLink = document.getElementById('lb-detail-play-link');
  var lbMySummary = document.getElementById('lb-my-summary');
  var lbTableWrap = document.getElementById('lb-table-wrap');

  var activeBoardGameId = null;

  // ==================== 1. 显示持久化玩家 UID 与昵称 ====================
  var myUid = Store ? Store.getUid() : '000000000000';
  var myNick = Store && Store.getNickname ? Store.getNickname() : '奶蛙玩家';
  if (uidValueEl) uidValueEl.textContent = myUid;
  if (nickValueEl) nickValueEl.textContent = myNick;
  if (lbMyUidEl) lbMyUidEl.textContent = myNick + ' (' + myUid + ')';

  if (nickPill && Store && Store.setNickname) {
    nickPill.addEventListener('click', function () {
      var next = typeof window.prompt === 'function'
        ? window.prompt('设置你的全站排行榜昵称（最多 14 字）：', myNick)
        : null;
      if (next !== null) {
        myNick = Store.setNickname(next);
        if (nickValueEl) nickValueEl.textContent = myNick;
        if (lbMyUidEl) lbMyUidEl.textContent = myNick + ' (' + myUid + ')';
        if (activeBoardGameId) openGameLeaderboard(activeBoardGameId, true);
      }
    });
  }

  if (uidPill) {
    uidPill.addEventListener('click', function () {
      var prev = uidValueEl ? uidValueEl.textContent : myUid;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(myUid).catch(function () {});
      }
      if (uidValueEl) {
        uidValueEl.textContent = '已复制!';
        uidPill.classList.add('copied');
        setTimeout(function () {
          uidValueEl.textContent = prev;
          uidPill.classList.remove('copied');
        }, 1000);
      }
    });
  }

  function findCatalogGame(gameId) {
    if (!gameId) return null;
    if (gamesById[gameId]) return gamesById[gameId];
    var liveGames = Array.isArray(window.GAMES) ? window.GAMES : games;
    for (var i = 0; i < liveGames.length; i++) {
      if (liveGames[i] && liveGames[i].id === gameId) return liveGames[i];
    }
    return null;
  }

  // ==================== 2. 渲染游戏目录（全部游戏 + 个人最佳纪录） ====================
  function renderCatalog() {
    if (!grid) return;
    grid.innerHTML = '';
    if (count) count.textContent = String(games.length);

    if (games.length === 0) {
      var emptyState = document.createElement('p');
      emptyState.className = 'empty-state';
      emptyState.textContent = '这里暂时还没有游戏，添加新作后就会出现在这里。';
      grid.appendChild(emptyState);
      return;
    }

    games.forEach(function (game) {
      var article = document.createElement('article');
      article.className = 'game-card';
      if (game.id) article.setAttribute('data-game-id', game.id);

      var artwork = document.createElement('div');
      artwork.className = 'card-art';
      artwork.setAttribute('aria-hidden', 'true');

      var icon = document.createElement('span');
      icon.className = 'cover-emoji';
      icon.textContent = game.coverEmoji || '🎮';

      if (game.coverSvg) {
        artwork.classList.add('has-cover-image', 'has-cover-svg');
        var svgWrap = document.createElement('div');
        svgWrap.className = 'cover-art-svg';
        svgWrap.innerHTML = game.coverSvg;
        artwork.appendChild(svgWrap);
      } else if (game.coverImage) {
        artwork.classList.add('has-cover-image');
        var coverImg = document.createElement('img');
        coverImg.className = 'cover-art-img';
        coverImg.src = game.coverImage;
        coverImg.alt = '';
        coverImg.loading = 'lazy';
        coverImg.onerror = function () {
          if (game.coverFallback && coverImg.getAttribute('src') !== game.coverFallback) {
            coverImg.src = game.coverFallback;
            return;
          }
          artwork.classList.remove('has-cover-image');
          if (coverImg.parentNode) coverImg.parentNode.removeChild(coverImg);
          if (!icon.parentNode) artwork.insertBefore(icon, artwork.firstChild);
        };
        artwork.appendChild(coverImg);
      } else {
        artwork.appendChild(icon);
      }

      var badge = document.createElement('span');
      badge.className = 'art-label';
      badge.textContent = 'READY TO PLAY';
      artwork.appendChild(badge);

      var content = document.createElement('div');
      content.className = 'card-content';

      var heading = document.createElement('h3');
      heading.textContent = game.title || '未命名游戏';
      content.appendChild(heading);

      var description = document.createElement('p');
      description.className = 'card-description';
      description.textContent = game.description || '';
      content.appendChild(description);

      var tags = document.createElement('div');
      tags.className = 'card-tags';
      (Array.isArray(game.tags) ? game.tags : []).forEach(function (tag) {
        var chip = document.createElement('span');
        chip.className = 'tag';
        chip.textContent = tag;
        tags.appendChild(chip);
      });
      content.appendChild(tags);

      // 个人最佳纪录展示条（本地 + 全服排名）
      if (Store && Store.getLeaderboardGameConfig && Store.getPlayerBest) {
        var lbCfg = Store.getLeaderboardGameConfig(game.id);
        var bestInfo = Store.getPlayerBest(game.id);
        var bestStrip = document.createElement('div');
        bestStrip.className = 'card-best-strip' + (bestInfo && bestInfo.entry ? ' has-record' : '');
        if (lbCfg && bestInfo && bestInfo.entry) {
          bestStrip.textContent = '🏆 个人最佳：' + bestInfo.entry.score + lbCfg.unit + ' (全服第 ' + bestInfo.rank + ' 名)';
        } else {
          bestStrip.textContent = '🎯 暂无个人纪录 · 等你来冲榜';
        }
        content.appendChild(bestStrip);
      }

      var actions = document.createElement('div');
      actions.className = 'card-actions';

      var play = document.createElement('a');
      play.className = 'play-button';
      play.href = game.path || './index.html';
      play.textContent = '开始游玩';

      var arrow = document.createElement('span');
      arrow.className = 'play-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      play.appendChild(arrow);
      actions.appendChild(play);
      content.appendChild(actions);

      article.appendChild(artwork);
      article.appendChild(content);
      grid.appendChild(article);
    });
  }

  renderCatalog();

  function updateSectionNoteForLeaderboard() {
    if (!sectionNote) return;
    var status = Store && Store.getCloudStatus ? Store.getCloudStatus() : { online: true, syncing: false };
    var syncBadge = status.syncing
      ? ' · 🌐 正在同步全服榜单...'
      : (status.online ? ' · 🌐 全服实时榜已连接' : ' · 📴 离线模式（显示本地缓存）');
    sectionNote.innerHTML =
      '全站 ' + games.length + ' 款游戏 Top 10 战绩总榜' + syncBadge + ' <span aria-hidden="true">🏆</span>';
  }

  // ==================== 3. 大厅同级视图切换：游戏目录 <-> 全站游戏排行榜 ====================
  function switchHallView(viewName) {
    var isLb = viewName === 'leaderboard';
    if (tabCatalog) {
      tabCatalog.classList.toggle('active', !isLb);
      tabCatalog.setAttribute('aria-selected', !isLb ? 'true' : 'false');
    }
    if (tabLeaderboard) {
      tabLeaderboard.classList.toggle('active', isLb);
      tabLeaderboard.setAttribute('aria-selected', isLb ? 'true' : 'false');
    }
    if (catalogView) catalogView.classList.toggle('hidden', isLb);
    if (leaderboardView) leaderboardView.classList.toggle('hidden', !isLb);

    if (sectionNote) {
      if (isLb) {
        updateSectionNoteForLeaderboard();
      } else {
        sectionNote.innerHTML = '挑一款，马上开局 <span aria-hidden="true">↘</span>';
      }
    }

    if (isLb) {
      showLeaderboardHub();
    }
  }

  function showLeaderboardHub() {
    activeBoardGameId = null;
    if (lbHub) lbHub.classList.remove('hidden');
    if (lbDetail) lbDetail.classList.add('hidden');
    renderLeaderboardGameList();
    if (Store && typeof Store.syncAllLeaderboards === 'function') {
      Store.syncAllLeaderboards();
      updateSectionNoteForLeaderboard();
    }
  }

  function formatDateTime(ts) {
    if (!ts) return '--';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '--';
    var pad = function (n) {
      return n < 10 ? '0' + n : String(n);
    };
    return (
      d.getFullYear() +
      '-' +
      pad(d.getMonth() + 1) +
      '-' +
      pad(d.getDate()) +
      ' ' +
      pad(d.getHours()) +
      ':' +
      pad(d.getMinutes())
    );
  }

  function renderQuickTabs(selectedId) {
    if (!lbQuickTabs || !Store) return;
    lbQuickTabs.innerHTML = '';
    var lbGames = Store.getLeaderboardGames();
    lbGames.forEach(function (g) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lb-qtab' + (g.id === selectedId ? ' active' : '');
      btn.textContent = g.title.replace(/（.*?）/g, '');
      btn.addEventListener('click', function () {
        openGameLeaderboard(g.id, false);
      });
      lbQuickTabs.appendChild(btn);
    });
  }

  // 排行榜第一层：展示全部游戏排行榜入口卡片
  function renderLeaderboardGameList() {
    if (!lbGameList || !Store) return;
    lbGameList.innerHTML = '';

    var lbGames = Store.getLeaderboardGames();
    lbGames.forEach(function (item) {
      var board = item.enabled ? Store.getLeaderboard(item.id) : [];
      var topEntry = board.length > 0 ? board[0] : null;
      var myBest = item.enabled && Store.getPlayerBest ? Store.getPlayerBest(item.id) : { rank: -1, entry: null };

      var catalogGame = findCatalogGame(item.id);
      var coverImage = (catalogGame && catalogGame.coverImage) || item.coverImage || '';
      var coverFallback = (catalogGame && catalogGame.coverFallback) || item.coverFallback || '';
      var coverEmoji = (catalogGame && catalogGame.coverEmoji) || item.coverEmoji || '🎮';

      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'lb-game-card' + (item.enabled ? '' : ' is-disabled');
      if (item.id) card.setAttribute('data-game-id', item.id);
      card.disabled = !item.enabled;

      var thumb = document.createElement('div');
      thumb.className = 'lb-game-thumb';
      if (coverImage) {
        thumb.classList.add('has-cover-image');
        var img = document.createElement('img');
        img.className = 'lb-cover-img';
        img.src = coverImage;
        img.alt = '';
        img.loading = 'lazy';
        img.onerror = function () {
          if (coverFallback && img.getAttribute('src') !== coverFallback) {
            img.src = coverFallback;
            return;
          }
          if (catalogGame && catalogGame.coverSvg) {
            thumb.classList.add('has-cover-svg');
            if (img.parentNode) img.parentNode.removeChild(img);
            var svgWrap = document.createElement('div');
            svgWrap.className = 'cover-art-svg';
            svgWrap.innerHTML = catalogGame.coverSvg;
            thumb.insertBefore(svgWrap, thumb.firstChild);
            return;
          }
          thumb.classList.remove('has-cover-image');
          if (img.parentNode) img.parentNode.removeChild(img);
          var fbIcon = document.createElement('span');
          fbIcon.className = 'cover-emoji';
          fbIcon.textContent = coverEmoji;
          thumb.insertBefore(fbIcon, thumb.firstChild);
        };
        thumb.appendChild(img);
      } else if (catalogGame && catalogGame.coverSvg) {
        thumb.classList.add('has-cover-image', 'has-cover-svg');
        var inlineSvgWrap = document.createElement('div');
        inlineSvgWrap.className = 'cover-art-svg';
        inlineSvgWrap.innerHTML = catalogGame.coverSvg;
        thumb.appendChild(inlineSvgWrap);
      } else {
        var emptyIcon = document.createElement('span');
        emptyIcon.className = 'cover-emoji';
        emptyIcon.textContent = coverEmoji;
        thumb.appendChild(emptyIcon);
      }

      var statusChip = document.createElement('span');
      statusChip.className = 'lb-status-chip' + (item.enabled ? ' is-open' : '');
      statusChip.textContent = item.enabled ? '🌐 全服 TOP 10' : '即将开放';
      thumb.appendChild(statusChip);

      var info = document.createElement('div');
      info.className = 'lb-game-info';

      var nameEl = document.createElement('h4');
      nameEl.textContent = item.title;
      info.appendChild(nameEl);

      var descEl = document.createElement('p');
      descEl.textContent = item.description;
      info.appendChild(descEl);

      var metaRow = document.createElement('div');
      metaRow.className = 'lb-game-meta';

      if (item.enabled) {
        var champion = document.createElement('span');
        champion.textContent = topEntry
          ? '全服榜首：' + topEntry.nickname + ' · ' + topEntry.score + item.unit
          : '全服榜首：虚位以待';
        metaRow.appendChild(champion);

        var myStat = document.createElement('span');
        myStat.className = 'lb-meta-me';
        myStat.textContent =
          myBest.rank > 0 && myBest.entry
            ? '我的最佳：第 ' + myBest.rank + ' 名 (' + myBest.entry.score + item.unit + ')'
            : '点击进入前 10 榜单 →';
        metaRow.appendChild(myStat);
      }

      info.appendChild(metaRow);
      card.appendChild(thumb);
      card.appendChild(info);

      if (item.enabled) {
        card.addEventListener('click', function () {
          openGameLeaderboard(item.id, false);
        });
      }

      lbGameList.appendChild(card);
    });
  }

  // 排行榜第二层：具体游戏前 10 名详情表
  function openGameLeaderboard(gameId, skipFetch) {
    if (!Store) return;
    var cfg = Store.getLeaderboardGameConfig(gameId);
    if (!cfg || !cfg.enabled) return;

    activeBoardGameId = gameId;
    if (lbHub) lbHub.classList.add('hidden');
    if (lbDetail) lbDetail.classList.remove('hidden');

    renderQuickTabs(gameId);

    if (lbDetailTitle) lbDetailTitle.textContent = cfg.title;
    if (lbDetailSubtitle) {
      var st = Store.getCloudStatus ? Store.getCloudStatus() : { online: true, syncing: false };
      var stStr = st.syncing ? ' · 🌐 同步全服榜中...' : (st.online ? ' · 🌐 全服实时榜' : ' · 📴 离线缓存榜');
      lbDetailSubtitle.textContent = cfg.boardTitle + stStr;
    }
    if (lbDetailPlayLink) lbDetailPlayLink.href = cfg.playPath || './index.html';

    var board = Store.getLeaderboard(gameId);
    var myBest = Store.getPlayerBest ? Store.getPlayerBest(gameId) : Store.getPlayerRank(gameId);

    if (lbMySummary) {
      lbMySummary.innerHTML = '';
      var leftSpan = document.createElement('span');
      leftSpan.textContent = '我的昵称：' + myNick + ' · UID ';
      var uidStrong = document.createElement('strong');
      uidStrong.textContent = myUid;
      leftSpan.appendChild(uidStrong);

      var rightSpan = document.createElement('span');
      if (myBest.rank > 0 && myBest.entry) {
        rightSpan.innerHTML =
          '个人最佳：<strong>全服第 ' +
          myBest.rank +
          ' 名</strong> · <strong>' +
          myBest.entry.score +
          cfg.unit +
          '</strong>';
      } else {
        rightSpan.textContent = '暂无上榜纪录，去玩一局冲击前 10 吧！';
      }
      lbMySummary.appendChild(leftSpan);
      lbMySummary.appendChild(rightSpan);
    }

    if (lbTableWrap) {
      lbTableWrap.innerHTML = '';

      var table = document.createElement('table');
      table.className = 'lb-table';

      var cols = Array.isArray(cfg.columns) ? cfg.columns : [];
      var thead = document.createElement('thead');
      var htr = document.createElement('tr');
      var headers = ['排名', '玩家昵称', cfg.metricLabel];
      for (var c = 0; c < cols.length; c++) headers.push(cols[c].label);
      headers.push('记录时间');
      headers.forEach(function (h) {
        var th = document.createElement('th');
        th.textContent = h;
        htr.appendChild(th);
      });
      thead.appendChild(htr);
      table.appendChild(thead);

      var tbody = document.createElement('tbody');
      var medals = ['🥇', '🥈', '🥉'];

      for (var i = 0; i < Store.TOP_LIMIT; i++) {
        var entry = board[i] || null;
        var tr = document.createElement('tr');
        var isMe = !!(entry && (entry.uid === myUid || entry.isMe));
        var isPersonalBest = !!(entry && myBest.entry && entry.runId === myBest.entry.runId);
        if (isPersonalBest) tr.classList.add('is-me');
        if (!entry) tr.classList.add('is-empty-slot');

        var rankTd = document.createElement('td');
        rankTd.className = 'col-rank';
        rankTd.textContent = i < 3 ? medals[i] + ' #' + (i + 1) : '#' + (i + 1);
        tr.appendChild(rankTd);

        var uidTd = document.createElement('td');
        uidTd.className = 'col-uid';
        if (entry) {
          var displayName = entry.nickname || '奶蛙玩家';
          if (!entry.isCloud && entry.uid && displayName.indexOf('#') === -1) {
            displayName += ' (' + entry.uid.slice(-4) + ')';
          }
          uidTd.textContent = displayName;
          if (isMe) {
            var meBadge = document.createElement('span');
            meBadge.className = 'me-chip';
            meBadge.textContent = isPersonalBest ? '个人最佳' : '我';
            uidTd.appendChild(meBadge);
          }
        } else {
          uidTd.textContent = '虚位以待';
        }
        tr.appendChild(uidTd);

        var scoreTd = document.createElement('td');
        scoreTd.className = 'col-score';
        scoreTd.textContent = entry ? entry.score + cfg.unit : '--';
        tr.appendChild(scoreTd);

        for (var ci = 0; ci < cols.length; ci++) {
          var colTd = document.createElement('td');
          colTd.textContent = entry ? cols[ci].render(entry) : '--';
          tr.appendChild(colTd);
        }

        var timeTd = document.createElement('td');
        timeTd.className = 'col-time';
        timeTd.textContent = entry ? formatDateTime(entry.updatedAt) : '--';
        tr.appendChild(timeTd);

        tbody.appendChild(tr);
      }

      table.appendChild(tbody);
      lbTableWrap.appendChild(table);
    }

    if (!skipFetch && Store && typeof Store.syncLeaderboard === 'function') {
      Store.syncLeaderboard(gameId);
      if (lbDetailSubtitle) {
        lbDetailSubtitle.textContent = cfg.boardTitle + ' · 🌐 同步全服榜中...';
      }
    }
  }

  // 监听云端榜单更新回调，自动刷新当前大厅界面
  if (Store && typeof Store.onLeaderboardUpdate === 'function') {
    Store.onLeaderboardUpdate(function (updatedGameId) {
      renderCatalog();
      if (leaderboardView && !leaderboardView.classList.contains('hidden')) {
        updateSectionNoteForLeaderboard();
        if (activeBoardGameId && (!updatedGameId || updatedGameId === activeBoardGameId)) {
          openGameLeaderboard(activeBoardGameId, true);
        } else if (!activeBoardGameId) {
          renderLeaderboardGameList();
        }
      }
    });
  }

  // 页面加载后静默同步一次全服榜单，让首页卡片的「个人最佳：全服第 X 名」保持最新
  if (Store && typeof Store.syncAllLeaderboards === 'function') {
    Store.syncAllLeaderboards();
  }

  if (tabCatalog) {
    tabCatalog.addEventListener('click', function () {
      switchHallView('catalog');
    });
  }
  if (tabLeaderboard) {
    tabLeaderboard.addEventListener('click', function () {
      switchHallView('leaderboard');
    });
  }
  if (btnBackCatalogFromHub) {
    btnBackCatalogFromHub.addEventListener('click', function () {
      switchHallView('catalog');
    });
  }
  if (btnBackLbHub) {
    btnBackLbHub.addEventListener('click', function () {
      showLeaderboardHub();
    });
  }

  if (window.location && window.location.hash === '#leaderboard') {
    switchHallView('leaderboard');
  }

  window.addEventListener('storage', function () {
    renderCatalog();
    if (activeBoardGameId) {
      openGameLeaderboard(activeBoardGameId, true);
    } else if (leaderboardView && !leaderboardView.classList.contains('hidden')) {
      renderLeaderboardGameList();
    }
  });
})();
