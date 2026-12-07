(function (global) {
  'use strict';

  var Cfg = global.NaiwaQuestConfig;

  var RARITIES = [
    { id: 'white', name: '普通', mul: 1.0, salvage: 12 },
    { id: 'blue', name: '精良', mul: 1.35, salvage: 26 },
    { id: 'purple', name: '史诗', mul: 1.85, salvage: 55 },
    { id: 'gold', name: '传说', mul: 2.55, salvage: 110 }
  ];

  var TREASURE_TYPES = [
    { id: 'naicha_pot', name: '奶茶聚宝壶', desc: '回复 35% 生命', cd: 16 },
    { id: 'naishi_bomb', name: '黄金奶屎弹', desc: '眩晕全场 Boss 2秒', cd: 18 },
    { id: 'naiping_shield', name: '能量奶瓶盾', desc: '4秒内减伤 70%', cd: 16 }
  ];

  var itemSeq = 100;

  function makeGear(slot, rarityIdx, stageIdx) {
    var r = RARITIES[Math.min(RARITIES.length - 1, Math.max(0, rarityIdx || 0))];
    var scale = (1 + (stageIdx || 0) * 0.32) * r.mul;
    var item = {
      uid: 'g_' + (Date.now() % 100000) + '_' + (itemSeq++),
      slot: slot,
      rarity: r.id,
      rarityName: r.name,
      rarityIdx: rarityIdx,
      level: 1,
      atk: 0,
      crit: 0,
      hp: 0,
      def: 0,
      treasureId: null,
      name: '',
      desc: ''
    };
    if (slot === 'weapon') {
      item.atk = Math.round(16 * scale);
      item.crit = Math.round((4 + rarityIdx * 4) * 10) / 10;
      item.name = r.name + '·笑声巨槌';
      item.desc = '攻+' + item.atk + ' 暴+' + item.crit + '%';
    } else if (slot === 'armor') {
      item.hp = Math.round(80 * scale);
      item.def = Math.round(6 * scale);
      item.name = r.name + '·奶肚软甲';
      item.desc = '血+' + item.hp + ' 防+' + item.def;
    } else {
      var tr = TREASURE_TYPES[Math.floor(Math.random() * TREASURE_TYPES.length)];
      item.treasureId = tr.id;
      item.hp = Math.round(25 * scale);
      item.atk = Math.round(5 * scale);
      item.name = r.name + '·' + tr.name;
      item.desc = tr.desc;
    }
    item.power = itemScore(item);
    return item;
  }

  function itemScore(it) {
    if (!it) return 0;
    var lvMul = 1 + ((it.level || 1) - 1) * 0.16;
    return Math.round(((it.atk || 0) * 3.5 + (it.crit || 0) * 4 + (it.hp || 0) * 0.45 + (it.def || 0) * 3 + (it.treasureId ? 45 : 0)) * lvMul);
  }

  function createDefaultSave() {
    var w0 = makeGear('weapon', 0, 0);
    var a0 = makeGear('armor', 0, 0);
    var t0 = makeGear('treasure', 0, 0);
    t0.treasureId = 'naicha_pot';
    t0.name = '普通·奶茶聚宝壶';
    t0.desc = '回复 35% 生命';
    return {
      souls: 40,
      maxStageCleared: 0,
      skillLevels: { u: 1, i: 1, o: 1, h: 1 },
      equipped: { weapon: w0, armor: a0, treasure: t0 },
      bag: []
    };
  }

  function loadSave() {
    var def = createDefaultSave();
    try {
      var raw = global.localStorage.getItem(Cfg.SAVE_KEY);
      if (!raw) return def;
      var p = JSON.parse(raw);
      var mergedSkills = {
        u: (p.skillLevels && p.skillLevels.u) || 1,
        i: (p.skillLevels && p.skillLevels.i) || 1,
        o: (p.skillLevels && p.skillLevels.o) || 1,
        h: (p.skillLevels && p.skillLevels.h) || 1
      };
      return {
        souls: Math.max(0, Math.floor(Number(p.souls) || 0)),
        maxStageCleared: Math.min(5, Math.max(0, Math.floor(Number(p.maxStageCleared) || 0))),
        skillLevels: mergedSkills,
        equipped: {
          weapon: (p.equipped && p.equipped.weapon) || def.equipped.weapon,
          armor: (p.equipped && p.equipped.armor) || def.equipped.armor,
          treasure: (p.equipped && p.equipped.treasure) || def.equipped.treasure
        },
        bag: Array.isArray(p.bag) ? p.bag.slice(0, 32) : []
      };
    } catch (e) {
      return def;
    }
  }

  function persistSave(s) {
    try { global.localStorage.setItem(Cfg.SAVE_KEY, JSON.stringify(s)); } catch (e) {}
  }

  function computePlayerStats(save) {
    var eq = save.equipped || {};
    var baseAtk = 26;
    var baseHp = 320;
    var baseDef = 5;
    var baseCrit = 10;
    var slots = ['weapon', 'armor', 'treasure'];
    for (var i = 0; i < slots.length; i++) {
      var g = eq[slots[i]];
      if (!g) continue;
      var lvMul = 1 + ((g.level || 1) - 1) * 0.16;
      baseAtk += Math.round((g.atk || 0) * lvMul);
      baseHp += Math.round((g.hp || 0) * lvMul);
      baseDef += Math.round((g.def || 0) * lvMul);
      baseCrit += (g.crit || 0);
    }
    var combatPower = Math.round(baseAtk * 4 + baseHp * 0.5 + baseDef * 3 + baseCrit * 5);
    return {
      atk: baseAtk,
      maxHp: baseHp,
      maxMp: 150,
      def: baseDef,
      crit: Math.min(75, baseCrit),
      power: combatPower,
      treasureId: (eq.treasure && eq.treasure.treasureId) || 'naicha_pot'
    };
  }

  function rollBossChest(stageIdx) {
    var slots = ['weapon', 'armor', 'treasure'];
    var slot = slots[Math.floor(Math.random() * slots.length)];
    var r = Math.random();
    var rarityIdx = stageIdx >= 3 ? (r < 0.25 ? 3 : (r < 0.7 ? 2 : 1)) : (r < 0.1 ? 3 : (r < 0.4 ? 2 : (r < 0.8 ? 1 : 0)));
    return makeGear(slot, rarityIdx, stageIdx);
  }

  function equipBest(save) {
    var changed = false;
    for (var i = save.bag.length - 1; i >= 0; i--) {
      var item = save.bag[i];
      var cur = save.equipped[item.slot];
      if (!cur || itemScore(item) > itemScore(cur)) {
        save.bag.splice(i, 1);
        if (cur) save.bag.push(cur);
        save.equipped[item.slot] = item;
        changed = true;
      }
    }
    if (changed) persistSave(save);
    return changed;
  }

  function salvageExtra(save) {
    var gained = 0;
    for (var i = save.bag.length - 1; i >= 0; i--) {
      var item = save.bag[i];
      var r = RARITIES[item.rarityIdx || 0] || RARITIES[0];
      gained += r.salvage + ((item.level || 1) - 1) * 10;
    }
    save.bag = [];
    save.souls += gained;
    persistSave(save);
    return gained;
  }

  function enhanceGear(save, slot) {
    var g = save.equipped[slot];
    if (!g) return false;
    var lv = g.level || 1;
    if (lv >= 10) return false;
    var cost = 20 + lv * 18;
    if (save.souls < cost) return false;
    save.souls -= cost;
    g.level = lv + 1;
    g.power = itemScore(g);
    persistSave(save);
    return true;
  }

  function upgradeSkill(save, skillId) {
    var lv = save.skillLevels[skillId] || 1;
    if (lv >= 6) return false;
    var cost = 25 + lv * 22;
    if (save.souls < cost) return false;
    save.souls -= cost;
    save.skillLevels[skillId] = lv + 1;
    persistSave(save);
    return true;
  }

  global.NaiwaQuestItems = {
    RARITIES: RARITIES,
    TREASURE_TYPES: TREASURE_TYPES,
    loadSave: loadSave,
    persistSave: persistSave,
    computePlayerStats: computePlayerStats,
    rollBossChest: rollBossChest,
    equipBest: equipBest,
    salvageExtra: salvageExtra,
    enhanceGear: enhanceGear,
    upgradeSkill: upgradeSkill,
    itemScore: itemScore
  };
})(window);
