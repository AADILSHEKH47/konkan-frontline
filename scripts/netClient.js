import { gameState } from './gameState.js';

/**
 * WebSocket multiplayer client for KONKAN FRONTLINE.
 */
export class NetClient {
  constructor() {
    this.ws = null;
    this.handlers = new Set();
    this.pingTimer = null;
    this.connectPromise = null;
  }

  onMessage(fn) {
    this.handlers.add(fn);
    return () => this.handlers.delete(fn);
  }

  _emit(msg) {
    for (const fn of this.handlers) {
      fn(msg);
    }
  }

  _getWsUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.connectPromise) return this.connectPromise;

    gameState.online.connecting = true;
    gameState.online.status = 'Connecting to server...';
    gameState.online.error = '';
    gameState.emit('online');

    this.connectPromise = new Promise((resolve, reject) => {
      const ws = new WebSocket(this._getWsUrl());
      this.ws = ws;

      const timeout = setTimeout(() => {
        if (ws.readyState !== WebSocket.OPEN) {
          ws.close();
          reject(new Error('Server connection timed out'));
        }
      }, 6000);

      ws.onopen = () => {
        clearTimeout(timeout);
        gameState.online.connected = true;
        gameState.online.connecting = false;
        gameState.online.status = 'Connected';
        gameState.online.error = '';
        gameState.emit('online');

        clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => {
          this.send({ type: 'ping', t: Date.now() });
        }, 2500);
        this.send({ type: 'ping', t: Date.now() });
        resolve();
      };

      ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        this._handleSystemMessage(msg);
        this._emit(msg);
      };

      ws.onerror = () => {
        clearTimeout(timeout);
        gameState.online.connecting = false;
        gameState.online.connected = false;
        gameState.online.status = 'Server unreachable';
        gameState.online.error = 'Online server not running (start with npm start).';
        gameState.emit('online');
        this.connectPromise = null;
        reject(new Error('WebSocket error'));
      };

      ws.onclose = () => {
        clearTimeout(timeout);
        clearInterval(this.pingTimer);
        this.connectPromise = null;
        const wasConnected = gameState.online.connected;
        gameState.online.connected = false;
        gameState.online.connecting = false;
        gameState.online.roomCode = '';
        gameState.online.players = [];
        gameState.online.status = wasConnected ? 'Disconnected' : 'Offline';
        gameState.emit('online');
      };
    });

    return this.connectPromise;
  }

  _handleSystemMessage(msg) {
    if (msg.type === 'welcome') {
      gameState.online.myId = msg.id;
    } else if (msg.type === 'pong') {
      gameState.online.pingMs = Math.max(1, Date.now() - msg.t);
    } else if (msg.type === 'room_joined' || msg.type === 'room_update') {
      gameState.online.roomCode = msg.roomCode;
      gameState.online.players = msg.players || [];
      gameState.online.fillBots = msg.fillBots !== false;
      const me = gameState.online.players.find((p) => p.id === gameState.online.myId);
      gameState.online.isHost = !!(me && me.isHost);
      gameState.online.error = '';
      gameState.emit('online');
    } else if (msg.type === 'room_left') {
      gameState.online.roomCode = '';
      gameState.online.players = [];
      gameState.online.isHost = false;
      gameState.emit('online');
    } else if (msg.type === 'error') {
      gameState.online.error = msg.message || 'Online error';
      gameState.emit('online');
    }
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  async createRoom(isPublic = false) {
    await this.connect();
    this.send({
      type: 'create_room',
      name: gameState.settings.playerName,
      charId: gameState.selectedCharacterId,
      fillBots: gameState.online.fillBots,
      isPublic
    });
  }

  async joinRoom(roomCode) {
    await this.connect();
    this.send({
      type: 'join_room',
      roomCode,
      name: gameState.settings.playerName,
      charId: gameState.selectedCharacterId
    });
  }

  async quickJoin() {
    await this.connect();
    this.send({
      type: 'quick_join',
      name: gameState.settings.playerName,
      charId: gameState.selectedCharacterId
    });
  }

  leaveRoom() {
    this.send({ type: 'leave_room' });
  }
}

export const netClient = new NetClient();
