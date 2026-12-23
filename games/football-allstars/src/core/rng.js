(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  function normalizeSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
      return seed >>> 0;
    }
    return 0x6d2b79f5;
  }

  /**
   * Deterministic Mulberry32 PRNG.
   * Pure simulation module: no DOM/Canvas dependencies.
   */
  function createRNG(seed) {
    var state = normalizeSeed(seed);

    function next() {
      state = (state + 0x6d2b79f5) >>> 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }

    function range(min, max) {
      return min + (max - min) * next();
    }

    function int(min, max) {
      var lo = Math.ceil(min);
      var hi = Math.floor(max);
      if (hi <= lo) return lo;
      return lo + Math.floor(next() * (hi - lo + 1));
    }

    function getSeed() {
      return state >>> 0;
    }

    function setSeed(newSeed) {
      state = normalizeSeed(newSeed);
    }

    return {
      next: next,
      range: range,
      int: int,
      getSeed: getSeed,
      setSeed: setSeed
    };
  }

  FAS.RNG = {
    create: createRNG,
    mulberry32: createRNG
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
