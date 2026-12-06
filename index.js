(function () {
  'use strict';

  var grid = document.getElementById('game-grid');
  var count = document.getElementById('game-count');
  var games = Array.isArray(window.GAMES) ? window.GAMES : [];

  count.textContent = String(games.length);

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

    var artwork = document.createElement('div');
    artwork.className = 'card-art';
    artwork.setAttribute('aria-hidden', 'true');

    var icon = document.createElement('span');
    icon.className = 'cover-emoji';
    icon.textContent = game.coverEmoji || '🎮';
    artwork.appendChild(icon);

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
})();
