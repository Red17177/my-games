(function (global) {
  'use strict';

  var NP = global.NaiwaPuzzle = global.NaiwaPuzzle || {};

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * 按确定性种子生成整张拼图的凹凸耳扣矩阵，保证相邻碎片严丝合缝
   */
  function generateEdgeGrid(cols, rows, seed) {
    var rng = mulberry32(seed || 1337);
    var vEdges = []; // rows x (cols - 1): +1 表示向右凸出，-1 表示向左凹入
    var hEdges = []; // (rows - 1) x cols: +1 表示向下凸出，-1 表示向上凹入

    var r, c;
    for (r = 0; r < rows; r++) {
      vEdges[r] = [];
      for (c = 0; c < cols - 1; c++) {
        vEdges[r][c] = rng() < 0.5 ? 1 : -1;
      }
    }
    for (r = 0; r < rows - 1; r++) {
      hEdges[r] = [];
      for (c = 0; c < cols; c++) {
        hEdges[r][c] = rng() < 0.5 ? 1 : -1;
      }
    }

    var cells = [];
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        cells.push({
          row: r,
          col: c,
          index: r * cols + c,
          edges: {
            top: r === 0 ? 0 : -hEdges[r - 1][c],
            right: c === cols - 1 ? 0 : vEdges[r][c],
            bottom: r === rows - 1 ? 0 : hEdges[r][c],
            left: c === 0 ? 0 : -vEdges[r][c - 1]
          }
        });
      }
    }
    return cells;
  }

  /**
   * 沿顺时针边 A->B 绘制严格对称的经典拼图凹凸耳扣贝塞尔曲线
   * 在屏幕坐标系（Y 向下）中，顺时针边的外法线始终为 (dy/len, -dx/len)
   */
  function traceEdge(ctx, ax, ay, bx, by, dir, tabDepth) {
    if (!dir) {
      ctx.lineTo(bx, by);
      return;
    }

    var dx = bx - ax;
    var dy = by - ay;
    var len = Math.hypot(dx, dy) || 1;
    var nx = (dy / len) * dir * tabDepth;
    var ny = (-dx / len) * dir * tabDepth;

    function px(t, h) {
      return ax + dx * t + nx * h;
    }
    function py(t, h) {
      return ay + dy * t + ny * h;
    }

    // 4 段严格关于 t=0.5 对称的三次贝塞尔：反向绘制 (-dir) 几何路径 100% 重合
    ctx.bezierCurveTo(
      px(0.22, 0.00), py(0.22, 0.00),
      px(0.37, -0.06), py(0.37, -0.06),
      px(0.39, 0.16), py(0.39, 0.16)
    );
    ctx.bezierCurveTo(
      px(0.40, 0.34), py(0.40, 0.34),
      px(0.28, 0.96), py(0.28, 0.96),
      px(0.50, 0.98), py(0.50, 0.98)
    );
    ctx.bezierCurveTo(
      px(0.72, 0.96), py(0.72, 0.96),
      px(0.60, 0.34), py(0.60, 0.34),
      px(0.61, 0.16), py(0.61, 0.16)
    );
    ctx.bezierCurveTo(
      px(0.63, -0.06), py(0.63, -0.06),
      px(0.78, 0.00), py(0.78, 0.00),
      bx, by
    );
  }

  function buildPiecePath(ctx, x, y, w, h, edges, tabDepth) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    traceEdge(ctx, x, y, x + w, y, edges.top, tabDepth);
    traceEdge(ctx, x + w, y, x + w, y + h, edges.right, tabDepth);
    traceEdge(ctx, x + w, y + h, x, y + h, edges.bottom, tabDepth);
    traceEdge(ctx, x, y + h, x, y, edges.left, tabDepth);
    ctx.closePath();
  }

  /**
   * 离屏烘焙单块拼图精灵（带真实 clip 裁切、立体微倒角与高速飘移清晰描边，零 runtime shadowBlur）
   */
  function bakePieceSprite(artCanvas, cell, cols, rows, pieceW, pieceH, tabDepth, pad, dpr) {
    var cssW = pieceW + pad * 2;
    var cssH = pieceH + pad * 2;

    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(cssW * dpr));
    c.height = Math.max(2, Math.round(cssH * dpr));
    var ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);

    var boardW = cols * pieceW;
    var boardH = rows * pieceH;
    var offsetX = pad - cell.col * pieceW;
    var offsetY = pad - cell.row * pieceH;

    // 1. 裁切真实拼图凹凸轮廓并绘制等比原图对应区域
    ctx.save();
    buildPiecePath(ctx, pad, pad, pieceW, pieceH, cell.edges, tabDepth);
    ctx.clip();
    ctx.drawImage(artCanvas, 0, 0, artCanvas.width, artCanvas.height, offsetX, offsetY, boardW, boardH);

    // 2. 轻微浮雕内高光与内阴影，增加厚实拼图卡质感
    ctx.save();
    ctx.translate(1.2, 1.2);
    buildPiecePath(ctx, pad, pad, pieceW, pieceH, cell.edges, tabDepth);
    ctx.strokeStyle = 'rgba(255, 255, 250, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.translate(-1.2, -1.2);
    buildPiecePath(ctx, pad, pad, pieceW, pieceH, cell.edges, tabDepth);
    ctx.strokeStyle = 'rgba(42, 26, 10, 0.28)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // 3. 清晰外描边（先暖白轮廓光环再深棕细边，高速漂移时极易凭凹凸轮廓辨认）
    buildPiecePath(ctx, pad, pad, pieceW, pieceH, cell.edges, tabDepth);
    ctx.strokeStyle = 'rgba(255, 253, 245, 0.86)';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    buildPiecePath(ctx, pad, pad, pieceW, pieceH, cell.edges, tabDepth);
    ctx.strokeStyle = 'rgba(56, 37, 16, 0.72)';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 同时烘焙一张轻薄纯色剪影用于拖拽浮起阴影（完全替代 shadowBlur）
    var shadowC = document.createElement('canvas');
    shadowC.width = c.width;
    shadowC.height = c.height;
    var sctx = shadowC.getContext('2d');
    sctx.scale(dpr, dpr);
    buildPiecePath(sctx, pad, pad, pieceW, pieceH, cell.edges, tabDepth);
    sctx.fillStyle = 'rgba(22, 48, 76, 0.24)';
    sctx.fill();

    return {
      canvas: c,
      shadowCanvas: shadowC,
      cssW: cssW,
      cssH: cssH,
      pad: pad
    };
  }

  /**
   * 离屏烘焙中央画框内的淡雅拼图槽位线网格，主循环一次 drawImage 搞定
   */
  function bakeSlotGrid(cols, rows, pieceW, pieceH, cells, tabDepth, dpr) {
    var boardW = cols * pieceW;
    var boardH = rows * pieceH;
    var c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(boardW * dpr));
    c.height = Math.max(2, Math.round(boardH * dpr));
    var ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);

    ctx.strokeStyle = 'rgba(46, 92, 130, 0.28)';
    ctx.lineWidth = 1.35;
    ctx.lineJoin = 'round';

    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var x = cell.col * pieceW;
      var y = cell.row * pieceH;
      // 仅绘制每个格子的右内边和下内边，避免重复描边变粗
      if (cell.col < cols - 1) {
        ctx.beginPath();
        ctx.moveTo(x + pieceW, y);
        traceEdge(ctx, x + pieceW, y, x + pieceW, y + pieceH, cell.edges.right, tabDepth);
        ctx.stroke();
      }
      if (cell.row < rows - 1) {
        ctx.beginPath();
        ctx.moveTo(x + pieceW, y + pieceH);
        traceEdge(ctx, x + pieceW, y + pieceH, x, y + pieceH, cell.edges.bottom, tabDepth);
        ctx.stroke();
      }
    }
    return c;
  }

  NP.Jigsaw = {
    generateEdgeGrid: generateEdgeGrid,
    traceEdge: traceEdge,
    buildPiecePath: buildPiecePath,
    bakePieceSprite: bakePieceSprite,
    bakeSlotGrid: bakeSlotGrid
  };
})(window);
