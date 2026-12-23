(function (root) {
  'use strict';

  var FAS = (root.FAS = root.FAS || {});

  /**
   * Local loopback transport matching the future online Transport contract.
   * Can be swapped with WebSocket / WebRTC implementations later.
   */
  function LocalLoopbackTransport() {
    this._queues = new Map();
    this._connected = true;
  }

  LocalLoopbackTransport.prototype.connect = function () {
    this._connected = true;
    return true;
  };

  LocalLoopbackTransport.prototype.disconnect = function () {
    this._connected = false;
    this.clear();
  };

  LocalLoopbackTransport.prototype.isConnected = function () {
    return this._connected;
  };

  LocalLoopbackTransport.prototype.sendCommand = function (cmd) {
    if (!cmd || !this._connected) return false;
    var targetTick = typeof cmd.tick === 'number' && Number.isFinite(cmd.tick) ? cmd.tick : 0;
    var list = this._queues.get(targetTick);
    if (!list) {
      list = [];
      this._queues.set(targetTick, list);
    }
    list.push(Object.assign({}, cmd, { tick: targetTick }));
    return true;
  };

  LocalLoopbackTransport.prototype.pollCommands = function (tick) {
    var targetTick = typeof tick === 'number' && Number.isFinite(tick) ? tick : 0;
    var out = [];

    // Flush target tick and any older buffered commands to prevent silent drops.
    var keys = Array.from(this._queues.keys()).sort(function (a, b) {
      return a - b;
    });
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (k <= targetTick) {
        var bucket = this._queues.get(k);
        if (bucket && bucket.length) {
          for (var j = 0; j < bucket.length; j++) {
            out.push(bucket[j]);
          }
        }
        this._queues.delete(k);
      } else {
        break;
      }
    }

    return out;
  };

  LocalLoopbackTransport.prototype.clear = function () {
    this._queues.clear();
  };

  LocalLoopbackTransport.prototype.getPendingCount = function () {
    var total = 0;
    this._queues.forEach(function (bucket) {
      total += bucket.length;
    });
    return total;
  };

  FAS.Transport = {
    LocalLoopbackTransport: LocalLoopbackTransport,
    createLocal: function () {
      return new LocalLoopbackTransport();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
