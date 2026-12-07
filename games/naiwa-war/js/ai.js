(function (global) {
  'use strict';

  var Cfg = global.NaiwaWarConfig;

  function EnemyAI(stageCfg) {
    this.stage = stageCfg || Cfg.STAGES[0];
    this.gold = this.stage.enemyStartGold;
    this.income = this.stage.enemyIncome;
    this.waveIndex = 0;
  }

  EnemyAI.prototype.pickUnitForWave = function (playerUnits, elapsedSec) {
    var pool = this.stage.pool || ['mini_naiwa'];

    // 第 5 关中后期（24秒后）派出奶龙与西格玛奶决战
    if (this.stage.bossLate && elapsedSec > 24 && this.gold >= 480) {
      return Math.random() < 0.5 ? 'zodiac_dragon' : 'sigma_nai';
    }

    // 第 4 关及以上：实时侦测我方前线兵种占比换兵反制
    if (this.stage.adaptive && playerUnits.length > 0) {
      var counts = {};
      for (var i = 0; i < playerUnits.length; i++) {
        var pid = playerUnits[i].id;
        counts[pid] = (counts[pid] || 0) + 1;
      }
      var topId = null;
      var topCount = 0;
      for (var k in counts) {
        if (counts[k] > topCount) { topCount = counts[k]; topId = k; }
      }
      if (topId) {
        var counters = [];
        for (var p = 0; p < pool.length; p++) {
          var def = Cfg.UNIT_MAP[pool[p]];
          if (def && Array.isArray(def.counters) && def.counters.indexOf(topId) !== -1 && def.cost <= this.gold) {
            counters.push(def.id);
          }
        }
        if (counters.length > 0) {
          return counters[Math.floor(Math.random() * counters.length)];
        }
      }
    }

    // 默认从本关兵池中挑选买得起的兵种
    var affordable = [];
    for (var j = 0; j < pool.length; j++) {
      var u = Cfg.UNIT_MAP[pool[j]];
      if (u && u.cost <= this.gold) affordable.push(u.id);
    }
    if (!affordable.length) return pool[0];
    return affordable[Math.floor(Math.random() * affordable.length)];
  };

  EnemyAI.prototype.burstSpawn = function (playerUnits, elapsedSec, spawnFn) {
    this.waveIndex += 1;
    var pickId = this.pickUnitForWave(playerUnits, elapsedSec);
    var def = Cfg.UNIT_MAP[pickId] || Cfg.UNIT_MAP.mini_naiwa;
    var spent = 0;
    var spawned = 0;
    while (this.gold >= def.cost && spawned < 32) {
      this.gold -= def.cost;
      spent += def.cost;
      spawnFn(pickId);
      spawned++;
    }
    // 快节奏经济滚雪球
    this.income += Math.round(spent * 0.19);
    this.gold += this.income;
    return pickId;
  };

  global.NaiwaWarAI = EnemyAI;
})(window);
