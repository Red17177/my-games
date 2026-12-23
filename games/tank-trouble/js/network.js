(function (global) {
  'use strict';

  const TT = (global.TankTrouble = global.TankTrouble || {});
  const NET_CTRL_RE = /[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

  function sanitizeNetName(raw, fallback, maxLen) {
    const cleaned = String(raw == null ? '' : raw)
      .replace(NET_CTRL_RE, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen || 16);
    return cleaned || fallback || 'COMMANDER-01';
  }

  function sanitizeNetRoomCode(raw, maxLen) {
    const cleaned = String(raw == null ? '' : raw)
      .replace(NET_CTRL_RE, '')
      .replace(/[^A-Za-z0-9_-]/g, '')
      .toUpperCase()
      .slice(0, maxLen || 12);
    return cleaned || 'ROOM-001';
  }

  /**
   * 联机状态同步适配器抽象基类（NetworkAdapter）
   *
   * 架构约定：
   * - 游戏核心模拟只读取 InputSource.sample()，完全不依赖具体传输层。
   * - 权威主机（Host）模式：客户端通过 sendInput(tick, playerId, cmd) 上报输入帧；
   *   Host 运行固定步长模拟后通过 broadcastState(snapshot) 广播权威状态快照。
   * - 确定性帧同步扩展：也可仅同步 Maze seed 与各端输入帧。
   */
  class NetworkAdapter {
    constructor(options) {
      this.options = options || {};
      this.transport = 'base';
      this.state = 'disconnected'; // disconnected | connecting | connected | error
      this.role = 'none';          // none | host | client
      this.roomCode = '';
      this.playerId = this.options.playerId || 'p1';
      this.playerName = sanitizeNetName(this.options.playerName, 'COMMANDER-01', 16);
      this.rttMs = null;
      this.listeners = Object.create(null);
    }

    on(eventName, handler) {
      if (!this.listeners[eventName]) this.listeners[eventName] = [];
      this.listeners[eventName].push(handler);
      return this;
    }

    off(eventName, handler) {
      const list = this.listeners[eventName];
      if (!list) return this;
      const idx = list.indexOf(handler);
      if (idx !== -1) list.splice(idx, 1);
      return this;
    }

    emit(eventName, payload) {
      const list = this.listeners[eventName];
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        try {
          list[i](payload);
        } catch (err) {
          console.error('[NetworkAdapter] listener error:', err);
        }
      }
    }

    setState(nextState, detail) {
      this.state = nextState;
      this.emit('status', {
        state: nextState,
        role: this.role,
        roomCode: this.roomCode,
        rttMs: this.rttMs,
        detail: detail || ''
      });
    }

    log(message) {
      this.emit('log', { time: new Date(), message: message });
    }

    async connect() {
      throw new Error('NetworkAdapter.connect() must be implemented');
    }

    disconnect() {
      this.role = 'none';
      this.roomCode = '';
      this.rttMs = null;
      this.setState('disconnected', '已断开连接');
    }

    async hostRoom(roomCode) {
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'host';
      this.roomCode = safeCode;
      return { roomCode: safeCode, role: 'host' };
    }

    async joinRoom(roomCode) {
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'client';
      this.roomCode = safeCode;
      return { roomCode: safeCode, role: 'client' };
    }

    sendInput(tick, playerId, command) {
      // 子类覆写
    }

    broadcastState(snapshot) {
      // 子类覆写
    }

    sendEvent(type, data) {
      // 子类覆写
    }

    getStatus() {
      return {
        transport: this.transport,
        state: this.state,
        role: this.role,
        roomCode: this.roomCode,
        rttMs: this.rttMs
      };
    }
  }

  /**
   * 1. 本地回环测试适配器（LocalLoopbackAdapter）
   *    无需后端即可在本地验证输入帧序列化、延迟回传、房间流程与状态快照接口。
   */
  class LocalLoopbackAdapter extends NetworkAdapter {
    constructor(options) {
      super(options);
      this.transport = 'loopback';
      this.simulatedRtt = (options && options.simulatedRtt) || 14;
      this.pingTimer = null;
      this.packetCount = 0;
    }

    async connect() {
      this.setState('connecting', '初始化本地回环通道...');
      this.log('[Loopback] 启动本地联机沙盒总线...');
      await new Promise(function (resolve) {
        setTimeout(resolve, 120);
      });
      this.rttMs = this.simulatedRtt;
      this.setState('connected', '本地回环就绪');
      this.log('[Loopback] 连接成功，可验证序列化输入帧与快照同步。');

      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (this.state !== 'connected') return;
        this.rttMs = Math.max(4, Math.round(this.simulatedRtt + (Math.random() - 0.5) * 6));
        this.emit('ping', { rttMs: this.rttMs });
      }, 2000);

      return true;
    }

    disconnect() {
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      super.disconnect();
      this.log('[Loopback] 回环通道已关闭。');
    }

    async hostRoom(roomCode) {
      if (this.state !== 'connected') await this.connect();
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'host';
      this.roomCode = safeCode;
      this.setState('connected', '已创建房间 ' + safeCode);
      this.log('[Loopback] Host 创建房间 [' + safeCode + '] 成功，等待成员加入或直接启动测试。');
      this.emit('room_ready', { roomCode: safeCode, role: 'host', members: [this.playerName] });
      return { roomCode: safeCode, role: 'host' };
    }

    async joinRoom(roomCode) {
      if (this.state !== 'connected') await this.connect();
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'client';
      this.roomCode = safeCode;
      this.setState('connected', '已加入房间 ' + safeCode);
      this.log('[Loopback] Client 加入本地回环房间 [' + safeCode + '] 成功。');
      this.emit('room_ready', { roomCode: safeCode, role: 'client', members: ['HOST-LOCAL', this.playerName] });
      return { roomCode: safeCode, role: 'client' };
    }

    sendInput(tick, playerId, command) {
      if (this.state !== 'connected') return;
      this.packetCount++;
      // 模拟 JSON 编解码与轻度网络延迟回环
      const wire = JSON.stringify({
        t: 'input',
        tick: tick,
        playerId: playerId,
        cmd: command
      });
      setTimeout(() => {
        if (this.state !== 'connected') return;
        const parsed = JSON.parse(wire);
        this.emit('remote_input', {
          tick: parsed.tick,
          playerId: parsed.playerId,
          command: parsed.cmd
        });
      }, Math.floor(this.simulatedRtt / 2));
    }

    broadcastState(snapshot) {
      if (this.state !== 'connected') return;
      this.packetCount++;
      this.emit('state_broadcast_local', {
        bytes: JSON.stringify(snapshot).length,
        tick: snapshot.tick
      });
    }

    sendEvent(type, data) {
      if (this.state !== 'connected') return;
      this.log('[Loopback Event] ' + type + ' ' + JSON.stringify(data || {}));
    }
  }

  /**
   * 2. WebSocket 适配器（WebSocketAdapter）
   *    接入任意 Node.js / Go / Rust WebSocket 房间转发或权威服务端即可联机。
   */
  class WebSocketAdapter extends NetworkAdapter {
    constructor(options) {
      super(options);
      this.transport = 'websocket';
      this.endpoint = (options && options.endpoint) || 'ws://localhost:8787/tank-room';
      this.ws = null;
      this.pingTimer = null;
    }

    connect(endpoint) {
      if (endpoint) this.endpoint = endpoint;
      this.disconnect();
      this.setState('connecting', '正在连接 ' + this.endpoint);
      this.log('[WebSocket] 连接至 ' + this.endpoint + ' ...');

      return new Promise((resolve, reject) => {
        try {
          const ws = new WebSocket(this.endpoint);
          this.ws = ws;

          ws.onopen = () => {
            this.setState('connected', '已连接服务器');
            this.log('[WebSocket] 握手成功。');
            this._startPingLoop();
            resolve(true);
          };

          ws.onmessage = (evt) => {
            this._handleMessage(evt.data);
          };

          ws.onerror = () => {
            this.setState('error', '无法连接服务器');
            this.log('[WebSocket] 连接失败：请确认服务端已在 ' + this.endpoint + ' 启动。');
            reject(new Error('WebSocket connection failed'));
          };

          ws.onclose = () => {
            if (this.pingTimer) {
              clearInterval(this.pingTimer);
              this.pingTimer = null;
            }
            if (this.state === 'connected') {
              this.setState('disconnected', '服务器连接已断开');
              this.log('[WebSocket] 连接已关闭。');
            }
          };
        } catch (err) {
          this.setState('error', '地址格式无效');
          this.log('[WebSocket] 初始化异常：' + err.message);
          reject(err);
        }
      });
    }

    _startPingLoop() {
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this._sendRaw({ t: 'ping', ts: performance.now() });
        }
      }, 2500);
    }

    _sendRaw(obj) {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
      this.ws.send(JSON.stringify(obj));
      return true;
    }

    _handleMessage(raw) {
      let msg = null;
      try {
        msg = JSON.parse(raw);
      } catch (e) {
        return;
      }

      if (msg.t === 'pong' && typeof msg.ts === 'number') {
        this.rttMs = Math.max(1, Math.round(performance.now() - msg.ts));
        this.emit('ping', { rttMs: this.rttMs });
      } else if (msg.t === 'input') {
        this.emit('remote_input', {
          tick: msg.tick,
          playerId: msg.playerId,
          command: msg.cmd
        });
      } else if (msg.t === 'state') {
        this.emit('remote_state', msg.snapshot);
      } else if (msg.t === 'room_ready') {
        this.log('[WebSocket] 房间就绪：' + JSON.stringify(msg.members || []));
        this.emit('room_ready', msg);
      } else if (msg.t === 'event') {
        this.emit('remote_event', msg);
      }
    }

    disconnect() {
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.ws) {
        try {
          this.ws.close();
        } catch (e) {}
        this.ws = null;
      }
      super.disconnect();
    }

    async hostRoom(roomCode) {
      if (this.state !== 'connected') await this.connect();
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'host';
      this.roomCode = safeCode;
      this._sendRaw({ t: 'host', roomCode: safeCode, name: this.playerName });
      this.log('[WebSocket] 已发送建房请求 [' + safeCode + ']。');
      return { roomCode: safeCode, role: 'host' };
    }

    async joinRoom(roomCode) {
      if (this.state !== 'connected') await this.connect();
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'client';
      this.roomCode = safeCode;
      this._sendRaw({ t: 'join', roomCode: safeCode, name: this.playerName });
      this.log('[WebSocket] 已发送加房请求 [' + safeCode + ']。');
      return { roomCode: safeCode, role: 'client' };
    }

    sendInput(tick, playerId, command) {
      this._sendRaw({ t: 'input', roomCode: this.roomCode, tick: tick, playerId: playerId, cmd: command });
    }

    broadcastState(snapshot) {
      this._sendRaw({ t: 'state', roomCode: this.roomCode, snapshot: snapshot });
    }

    sendEvent(type, data) {
      this._sendRaw({ t: 'event', roomCode: this.roomCode, eventType: type, data: data });
    }
  }

  /**
   * 3. WebRTC DataChannel 适配器预留实现（WebRTCAdapter）
   *    提供标准 P2P RTCDataChannel 通道创建、SDP Offer/Answer 交换钩子及低延迟不可靠通道配置，
   *    接入任意信令通道（如 WebSocket / Firebase / Supabase Realtime）即可实现 P2P 联机。
   */
  class WebRTCAdapter extends NetworkAdapter {
    constructor(options) {
      super(options);
      this.transport = 'webrtc';
      this.iceServers = (options && options.iceServers) || [
        { urls: 'stun:stun.l.google.com:19302' }
      ];
      this.pc = null;
      this.channel = null;
    }

    async connect() {
      if (typeof RTCPeerConnection === 'undefined') {
        this.setState('error', '当前浏览器不支持 WebRTC');
        this.log('[WebRTC] 当前环境不支持 RTCPeerConnection。');
        return false;
      }
      this.pc = new RTCPeerConnection({ iceServers: this.iceServers });
      this.pc.onicecandidate = (e) => {
        if (e.candidate) {
          this.emit('signal_ice', e.candidate);
        }
      };
      this.pc.ondatachannel = (e) => {
        this._bindChannel(e.channel);
      };
      this.setState('connecting', 'WebRTC Peer 已初始化，等待信令交换');
      this.log('[WebRTC] PeerConnection 已创建，调用 createOffer()/acceptOffer() 对接信令服务器即可建链。');
      return true;
    }

    _bindChannel(channel) {
      this.channel = channel;
      channel.onopen = () => {
        this.setState('connected', 'P2P DataChannel 已连通');
        this.log('[WebRTC] DataChannel (ordered=false) 通道已打开。');
      };
      channel.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.t === 'input') {
            this.emit('remote_input', { tick: msg.tick, playerId: msg.playerId, command: msg.cmd });
          } else if (msg.t === 'state') {
            this.emit('remote_state', msg.snapshot);
          }
        } catch (e) {}
      };
      channel.onclose = () => {
        this.setState('disconnected', 'DataChannel 已关闭');
      };
    }

    async hostRoom(roomCode) {
      await this.connect();
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'host';
      this.roomCode = safeCode;
      if (this.pc) {
        const ch = this.pc.createDataChannel('tank-sync', { ordered: false, maxRetransmits: 0 });
        this._bindChannel(ch);
        const offer = await this.pc.createOffer();
        await this.pc.setLocalDescription(offer);
        this.emit('signal_offer', { roomCode: safeCode, sdp: offer });
        this.log('[WebRTC] 已生成房间 [' + safeCode + '] SDP Offer（监听 signal_offer 事件即可转发至信令服）。');
      }
      return { roomCode: safeCode, role: 'host' };
    }

    async joinRoom(roomCode) {
      await this.connect();
      const safeCode = sanitizeNetRoomCode(roomCode, 12);
      this.role = 'client';
      this.roomCode = safeCode;
      this.log('[WebRTC] 房间 [' + safeCode + '] 客户端就绪，等待远端 SDP Offer 注入 acceptOffer(sdp)。');
      return { roomCode: safeCode, role: 'client' };
    }

    async acceptOffer(remoteOffer) {
      if (!this.pc) await this.connect();
      await this.pc.setRemoteDescription(remoteOffer);
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.emit('signal_answer', { roomCode: this.roomCode, sdp: answer });
      return answer;
    }

    async acceptAnswer(remoteAnswer) {
      if (this.pc) {
        await this.pc.setRemoteDescription(remoteAnswer);
      }
    }

    async addIceCandidate(candidate) {
      if (this.pc && candidate) {
        await this.pc.addIceCandidate(candidate);
      }
    }

    sendInput(tick, playerId, command) {
      if (this.channel && this.channel.readyState === 'open') {
        this.channel.send(JSON.stringify({ t: 'input', tick: tick, playerId: playerId, cmd: command }));
      }
    }

    broadcastState(snapshot) {
      if (this.channel && this.channel.readyState === 'open') {
        this.channel.send(JSON.stringify({ t: 'state', snapshot: snapshot }));
      }
    }

    disconnect() {
      if (this.channel) {
        try { this.channel.close(); } catch (e) {}
        this.channel = null;
      }
      if (this.pc) {
        try { this.pc.close(); } catch (e) {}
        this.pc = null;
      }
      super.disconnect();
    }
  }

  function createAdapter(type, options) {
    if (type === 'websocket') return new WebSocketAdapter(options);
    if (type === 'webrtc') return new WebRTCAdapter(options);
    return new LocalLoopbackAdapter(options);
  }

  function generateRoomCode() {
    const prefixes = ['NEON', 'APEX', 'ECHO', 'NOVA', 'VORTEX', 'PULSE'];
    const p = prefixes[Math.floor(Math.random() * prefixes.length)];
    const num = 100 + Math.floor(Math.random() * 900);
    return p + '-' + num;
  }

  TT.Network = {
    NetworkAdapter: NetworkAdapter,
    LocalLoopbackAdapter: LocalLoopbackAdapter,
    WebSocketAdapter: WebSocketAdapter,
    WebRTCAdapter: WebRTCAdapter,
    createAdapter: createAdapter,
    generateRoomCode: generateRoomCode
  };
})(window);
