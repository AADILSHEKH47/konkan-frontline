import {
  CHARACTERS,
  GAME_TITLE,
  GAME_SUBTITLE,
  MAP_ZONES,
  WEAPONS
} from '../scripts/constants.js';
import { gameState, requestLandscapeFullscreen } from '../scripts/gameState.js';
import { audioManager } from '../scripts/audio.js';
import { netClient } from '../scripts/netClient.js';

export class ScreensUI {
  constructor(rootEl, gameScene) {
    this.root = rootEl;
    this.gameScene = gameScene;
    this.activeLobbyTab = 'DEPLOY'; // DEPLOY | ONLINE | ARSENAL | MAP | SHOP
    this.matchmakingTimer = null;
    this.roomInputCode = '';
    this.copyFeedback = '';

    // Auto-detect ?room=XXXX invite link
    const params = new URLSearchParams(window.location.search);
    const inviteRoom = params.get('room');
    if (inviteRoom && inviteRoom.trim()) {
      this.activeLobbyTab = 'ONLINE';
      this.roomInputCode = inviteRoom.trim().toUpperCase().slice(0, 6);
      setTimeout(() => {
        netClient.joinRoom(this.roomInputCode).catch(() => {});
      }, 250);
    }
  }

  render() {
    if (gameState.settingsOpen) {
      this._renderSettingsModal();
      return;
    }

    if (gameState.screen === 'LOBBY') {
      this._renderLobby();
    } else if (gameState.screen === 'MATCHMAKING') {
      this._renderMatchmaking();
    } else if (gameState.screen === 'RESULTS') {
      this._renderResults();
    } else {
      this.root.innerHTML = '';
    }
  }

  _renderLobby() {
    const sel = gameState.selectedCharacter;
    const isOnlineTab = this.activeLobbyTab === 'ONLINE';
    const inRoom = !!gameState.online.roomCode;

    this.root.innerHTML = `
      <div class="screen lobby-screen">
        <header class="lobby-header">
          <div class="brand">
            <div class="brand-badge">KF</div>
            <div>
              <h1>${GAME_TITLE}</h1>
              <p class="subtitle">${GAME_SUBTITLE}</p>
            </div>
          </div>

          <div class="header-actions">
            <nav class="lobby-tabs">
              ${['DEPLOY', 'ONLINE', 'ARSENAL', 'MAP', 'SHOP']
                .map(
                  (t) =>
                    `<button class="tab-btn ${this.activeLobbyTab === t ? 'active' : ''}" data-tab="${t}">${
                      t === 'ONLINE' && inRoom ? `ONLINE (${gameState.online.roomCode})` : t
                    }</button>`
                )
                .join('')}
            </nav>
            <button id="btn-lobby-fullscreen" class="icon-btn" title="Fullscreen Landscape">⛶</button>
            <button id="btn-lobby-settings" class="icon-btn" title="Settings & Lite Mode">⚙</button>
          </div>
        </header>

        <main class="lobby-body">
          ${this._renderLobbyTabContent(sel)}
        </main>

        <footer class="lobby-footer">
          <div class="match-meta">
            <span>QUALITY: <strong>${gameState.settings.quality.toUpperCase()}</strong></span>
            <span>ONLINE: <strong>${
              gameState.online.connected
                ? `CONNECTED (${gameState.online.pingMs}ms)`
                : 'READY (CLICK ONLINE TAB)'
            }</strong></span>
          </div>
          <div class="footer-cta">
            ${
              !isOnlineTab
                ? `<button id="btn-go-online" class="sec-btn">ONLINE ROOM</button>
                   <button id="btn-play" class="play-btn">PLAY SOLO (10 BOTS)</button>`
                : inRoom && gameState.online.isHost
                ? `<button id="btn-start-online" class="play-btn">START ONLINE MATCH</button>`
                : inRoom
                ? `<button class="sec-btn" disabled>WAITING FOR HOST...</button>`
                : `<button id="btn-play" class="play-btn">PLAY SOLO (10 BOTS)</button>`
            }
          </div>
        </footer>
      </div>
    `;

    this.root.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        audioManager.unlock();
        this.activeLobbyTab = btn.dataset.tab;
        this.render();
      });
    });

    this.root.querySelectorAll('.char-card').forEach((card) => {
      card.addEventListener('click', () => {
        audioManager.unlock();
        gameState.selectedCharacterId = card.dataset.charId;
        gameState.emit('character');
        if (gameState.online.roomCode) {
          netClient.send({ type: 'update_profile', charId: gameState.selectedCharacterId });
        }
        this.render();
      });
    });

    document.getElementById('btn-lobby-fullscreen').addEventListener('click', () => {
      audioManager.unlock();
      requestLandscapeFullscreen();
    });

    document.getElementById('btn-lobby-settings').addEventListener('click', () => {
      audioManager.unlock();
      gameState.settingsOpen = true;
      this.render();
    });

    const playBtn = document.getElementById('btn-play');
    if (playBtn) {
      playBtn.addEventListener('click', () => {
        audioManager.unlock();
        if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
          requestLandscapeFullscreen();
        }
        this._startMatchmaking();
      });
    }

    const goOnlineBtn = document.getElementById('btn-go-online');
    if (goOnlineBtn) {
      goOnlineBtn.addEventListener('click', () => {
        audioManager.unlock();
        this.activeLobbyTab = 'ONLINE';
        this.render();
      });
    }

    const startOnlineBtn = document.getElementById('btn-start-online');
    if (startOnlineBtn) {
      startOnlineBtn.addEventListener('click', () => {
        audioManager.unlock();
        netClient.send({ type: 'start_match' });
      });
    }

    this._bindOnlineHandlers();
  }

  _bindOnlineHandlers() {
    if (this.activeLobbyTab !== 'ONLINE') return;

    const nameInput = document.getElementById('inp-player-name');
    if (nameInput) {
      nameInput.addEventListener('change', () => {
        gameState.savePlayerName(nameInput.value);
        if (gameState.online.roomCode) {
          netClient.send({ type: 'update_profile', name: gameState.settings.playerName });
        }
      });
    }

    const codeInput = document.getElementById('inp-room-code');
    if (codeInput) {
      codeInput.addEventListener('input', () => {
        this.roomInputCode = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        codeInput.value = this.roomInputCode;
      });
    }

    const btnQuick = document.getElementById('btn-quick-join');
    if (btnQuick) {
      btnQuick.addEventListener('click', () => {
        audioManager.unlock();
        if (nameInput) gameState.savePlayerName(nameInput.value);
        netClient.quickJoin().catch(() => {});
      });
    }

    const btnCreate = document.getElementById('btn-create-room');
    if (btnCreate) {
      btnCreate.addEventListener('click', () => {
        audioManager.unlock();
        if (nameInput) gameState.savePlayerName(nameInput.value);
        netClient.createRoom(false).catch(() => {});
      });
    }

    const btnJoin = document.getElementById('btn-join-room');
    if (btnJoin) {
      btnJoin.addEventListener('click', () => {
        audioManager.unlock();
        if (nameInput) gameState.savePlayerName(nameInput.value);
        const code = (codeInput?.value || this.roomInputCode).trim().toUpperCase();
        if (!code) {
          gameState.online.error = 'Please enter a Room Code.';
          this.render();
          return;
        }
        netClient.joinRoom(code).catch(() => {});
      });
    }

    const btnLeave = document.getElementById('btn-leave-room');
    if (btnLeave) {
      btnLeave.addEventListener('click', () => {
        netClient.leaveRoom();
      });
    }

    const btnCopy = document.getElementById('btn-copy-invite');
    if (btnCopy) {
      btnCopy.addEventListener('click', async () => {
        const url = `${window.location.origin}${window.location.pathname}?room=${gameState.online.roomCode}`;
        try {
          await navigator.clipboard.writeText(url);
          this.copyFeedback = 'Invite Link Copied!';
        } catch {
          this.copyFeedback = url;
        }
        this.render();
        setTimeout(() => {
          this.copyFeedback = '';
          if (gameState.screen === 'LOBBY' && this.activeLobbyTab === 'ONLINE') this.render();
        }, 2500);
      });
    }

    const chkBots = document.getElementById('chk-fill-bots');
    if (chkBots) {
      chkBots.addEventListener('change', () => {
        gameState.online.fillBots = chkBots.checked;
        netClient.send({ type: 'update_profile', fillBots: chkBots.checked });
      });
    }
  }

  _renderLobbyTabContent(sel) {
    if (this.activeLobbyTab === 'ONLINE') {
      const ol = gameState.online;
      if (ol.roomCode) {
        return `
          <div class="online-layout">
            <div class="online-card">
              <div class="card-top">
                <div>
                  <span class="tag">LIVE MULTIPLAYER ROOM</span>
                  <h2 class="room-code-big">CODE: ${ol.roomCode}</h2>
                </div>
                <div class="room-actions-top">
                  <button id="btn-copy-invite" class="sec-btn">COPY INVITE LINK</button>
                  <button id="btn-leave-room" class="danger-btn sm-btn">LEAVE</button>
                </div>
              </div>
              ${this.copyFeedback ? `<p class="success-note">${this.copyFeedback}</p>` : ''}
              <p class="card-desc">Share this Room Code or Invite Link with friends to play together on the same map!</p>

              ${
                ol.isHost
                  ? `<label class="toggle-row">
                      <span>Fill empty slots with AI Bots (action-packed match)</span>
                      <input id="chk-fill-bots" type="checkbox" ${ol.fillBots ? 'checked' : ''} />
                    </label>`
                  : `<p class="proto-note">Waiting for room host to click <strong>START ONLINE MATCH</strong>...</p>`
              }
            </div>

            <div class="online-card">
              <h3>PLAYERS IN ROOM (${ol.players.length} / 16)</h3>
              <div class="player-roster-list">
                ${ol.players
                  .map(
                    (p) => `
                  <div class="roster-row ${p.id === ol.myId ? 'me' : ''}">
                    <span><strong>${p.name}</strong> ${p.id === ol.myId ? '(YOU)' : ''}</span>
                    <span class="tag">${p.isHost ? 'HOST' : p.charId.toUpperCase()}</span>
                  </div>`
                  )
                  .join('')}
              </div>
            </div>
          </div>
        `;
      }

      return `
        <div class="online-layout">
          <div class="online-card">
            <span class="tag">ONLINE MULTIPLAYER</span>
            <h2>PLAY WITH FRIENDS ONLINE</h2>
            <p class="card-desc">Create a private Room Code for friends or join a public Konkan match.</p>

            <div class="setting-row">
              <label for="inp-player-name">Your Soldier Name</label>
              <input id="inp-player-name" class="text-input" type="text" maxlength="16" value="${gameState.settings.playerName}" placeholder="Enter name..." />
            </div>

            <div class="online-btn-row">
              <button id="btn-quick-join" class="play-btn">QUICK PUBLIC MATCH</button>
              <button id="btn-create-room" class="sec-btn">CREATE PRIVATE ROOM</button>
            </div>

            <div class="join-row">
              <input id="inp-room-code" class="text-input code-input" type="text" maxlength="6" value="${this.roomInputCode}" placeholder="ROOM CODE (e.g. KF42)" />
              <button id="btn-join-room" class="sec-btn">JOIN ROOM</button>
            </div>

            ${ol.connecting ? `<p class="proto-note">Connecting to multiplayer server...</p>` : ''}
            ${ol.error ? `<p class="error-note">${ol.error}</p>` : ''}
          </div>

          <div class="online-card">
            <h3>HOW ONLINE WORKS</h3>
            <p class="card-desc">1. Click <strong>CREATE PRIVATE ROOM</strong> to get a 4-letter Room Code.</p>
            <p class="card-desc">2. Send the Room Code or Invite Link to your friends.</p>
            <p class="card-desc">3. All players get live PvP combat, tracers, medkits, scopes & optional AI bots.</p>
            <p class="proto-note">Tip: Switch Quality to <strong>LITE</strong> in Settings (⚙) for max FPS on mobile!</p>
          </div>
        </div>
      `;
    }

    if (this.activeLobbyTab === 'ARSENAL') {
      return `
        <div class="panel-grid">
          ${Object.values(WEAPONS)
            .map(
              (w) => `
            <div class="info-card">
              <div class="card-top">
                <strong>${w.name}</strong>
                <span class="tag">${w.category}</span>
              </div>
              <div class="card-stats">
                <span>DMG: ${w.damage}</span>
                <span>MAG: ${w.magSize}</span>
                <span>RANGE: ${w.range}m</span>
              </div>
            </div>`
            )
            .join('')}
        </div>
      `;
    }

    if (this.activeLobbyTab === 'MAP') {
      return `
        <div class="panel-grid">
          ${MAP_ZONES.map(
            (z) => `
            <div class="info-card">
              <div class="card-top">
                <strong>${z.name}</strong>
                <span class="tag">${z.gridLabel}</span>
              </div>
              <p class="card-desc">${z.description}</p>
              <span class="loot-tag">LOOT: ${z.lootTier}</span>
            </div>`
          ).join('')}
        </div>
      `;
    }

    if (this.activeLobbyTab === 'SHOP') {
      return `
        <div class="shop-placeholder">
          <h3>KONKAN ARMORY SUPPLY</h3>
          <p>Original operator skins, coastal camos, and tactical scopes ready in-game.</p>
          <div class="panel-grid">
            <div class="info-card"><strong>4X / 6X / 8X Sniper Lens</strong><p class="card-desc">Unlocked for Trishul & Vayu (Press V or Mouse Wheel while scoped)</p></div>
            <div class="info-card"><strong>Field Medical Kit</strong><p class="card-desc">Medkits (+60 HP), Bandages (+22 HP), Armor Plates (+45 ARM) + Map Loot</p></div>
          </div>
        </div>
      `;
    }

    return `
      <div class="deploy-layout">
        <div class="char-roster">
          <h3>SELECT OPERATOR (4 ORIGINAL)</h3>
          <div class="char-grid">
            ${CHARACTERS.map(
              (c) => `
              <button class="char-card ${c.id === sel.id ? 'selected' : ''}" data-char-id="${c.id}">
                <div class="char-swatch" style="background:#${c.primaryColor.toString(16).padStart(6, '0')}"></div>
                <div>
                  <strong>${c.name}</strong>
                  <span>${c.title}</span>
                </div>
              </button>`
            ).join('')}
          </div>
        </div>

        <div class="selected-spotlight">
          <span class="tag">SELECTED OPERATOR</span>
          <h2>${sel.name}</h2>
          <p class="role">${sel.title}</p>
          <div class="ability-box">
            <strong>${sel.abilityName} (Key: E • CD ${sel.cooldown}s)</strong>
            <p>${sel.abilityDesc}</p>
          </div>
          <p class="proto-note">Includes: Optical Scopes (V), Medkits/Bandages/Armor (H/B/G), Lite FPS Mode, & Online Rooms.</p>
        </div>
      </div>
    `;
  }

  _startMatchmaking() {
    gameState.screen = 'MATCHMAKING';
    this.render();

    let count = 1;
    const target = 11;
    clearInterval(this.matchmakingTimer);
    this.matchmakingTimer = setInterval(() => {
      count = Math.min(target, count + 2);
      const el = document.getElementById('mm-count');
      if (el) el.textContent = `${count} / ${target} READY`;
      if (count >= target) {
        clearInterval(this.matchmakingTimer);
        setTimeout(() => {
          if (gameState.screen === 'MATCHMAKING') {
            this.gameScene.startMatch();
          }
        }, 300);
      }
    }, 150);
  }

  _renderMatchmaking() {
    this.root.innerHTML = `
      <div class="screen center-screen">
        <div class="modal-card">
          <div class="spinner"></div>
          <h2>DEPLOYING TO KONKAN SECTOR</h2>
          <p id="mm-count">1 / 11 READY</p>
          <p class="subtitle">Drop Zone: Central Bridge Approach (E4)</p>
          <button id="btn-cancel-mm" class="sec-btn">CANCEL</button>
        </div>
      </div>
    `;

    document.getElementById('btn-cancel-mm').addEventListener('click', () => {
      clearInterval(this.matchmakingTimer);
      gameState.screen = 'LOBBY';
      this.render();
    });
  }

  _renderResults() {
    const mins = Math.floor(gameState.matchTime / 60);
    const secs = Math.floor(gameState.matchTime % 60)
      .toString()
      .padStart(2, '0');

    this.root.innerHTML = `
      <div class="screen center-screen">
        <div class="modal-card results-card ${gameState.victory ? 'victory' : 'defeat'}">
          <span class="tag">${gameState.victory ? 'SURVIVOR #1 • KONKAN ROYALE' : 'ELIMINATED'}</span>
          <h1 class="${gameState.victory ? 'booyah-title' : ''}">${gameState.victory ? 'BOOYAH!' : 'BETTER LUCK NEXT TIME'}</h1>
          <div class="results-grid">
            <div><span>RANK</span><strong>#${gameState.placement} / ${gameState.totalPlayers}</strong></div>
            <div><span>KILLS</span><strong>${gameState.kills}</strong></div>
            <div><span>DAMAGE</span><strong>${gameState.damageDealt}</strong></div>
            <div><span>TIME</span><strong>${mins}:${secs}</strong></div>
          </div>
          <div class="results-actions">
            ${
              gameState.mode === 'ONLINE'
                ? `<button id="btn-back-lobby" class="play-btn">BACK TO ONLINE ROOM</button>`
                : `<button id="btn-play-again" class="play-btn">PLAY AGAIN</button>
                   <button id="btn-back-lobby" class="sec-btn">RETURN TO LOBBY</button>`
            }
          </div>
        </div>
      </div>
    `;

    const againBtn = document.getElementById('btn-play-again');
    if (againBtn) {
      againBtn.addEventListener('click', () => {
        this.gameScene.startMatch();
      });
    }
    document.getElementById('btn-back-lobby').addEventListener('click', () => {
      gameState.screen = 'LOBBY';
      if (gameState.mode === 'ONLINE') this.activeLobbyTab = 'ONLINE';
      this.render();
    });
  }

  _renderSettingsModal() {
    const s = gameState.settings;
    this.root.innerHTML = `
      <div class="screen center-screen">
        <div class="modal-card settings-card">
          <div class="card-top">
            <h2>SETTINGS & LITE MODE</h2>
            <button id="btn-close-settings" class="icon-btn">✕</button>
          </div>

          <div class="setting-row">
            <label>Graphics Quality (Smoothness / FPS)</label>
            <div class="quality-pills">
              ${['lite', 'balanced', 'high']
                .map(
                  (q) =>
                    `<button class="q-pill ${s.quality === q ? 'active' : ''}" data-q="${q}">${q.toUpperCase()}</button>`
                )
                .join('')}
            </div>
          </div>

          <div class="setting-row">
            <label for="rng-sens">Aim Sensitivity: <strong id="sens-val">${s.sensitivity.toFixed(2)}</strong></label>
            <input id="rng-sens" type="range" min="0.4" max="2.5" step="0.05" value="${s.sensitivity}" />
          </div>

          <label class="toggle-row">
            <span>Auto-Fire (shoot when crosshair locks enemy)</span>
            <input id="chk-autofire" type="checkbox" ${s.autoFire ? 'checked' : ''} />
          </label>

          <label class="toggle-row">
            <span>Auto-Pickup Medkits & Loot</span>
            <input id="chk-autopickup" type="checkbox" ${s.autoPickup ? 'checked' : ''} />
          </label>

          <label class="toggle-row">
            <span>Show FPS Counter</span>
            <input id="chk-fps" type="checkbox" ${s.showFps ? 'checked' : ''} />
          </label>

          <label class="toggle-row">
            <span>Sound Effects</span>
            <input id="chk-sound" type="checkbox" ${s.soundEnabled ? 'checked' : ''} />
          </label>

          ${
            gameState.screen === 'PLAYING'
              ? `<button id="btn-quit-match" class="danger-btn">LEAVE MATCH TO LOBBY</button>`
              : ''
          }
        </div>
      </div>
    `;

    this.root.querySelectorAll('.q-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        gameState.saveQuality(btn.dataset.q);
        this.render();
      });
    });

    document.getElementById('rng-sens').addEventListener('input', (e) => {
      s.sensitivity = Number(e.target.value);
      document.getElementById('sens-val').textContent = s.sensitivity.toFixed(2);
    });
    document.getElementById('chk-autofire').addEventListener('change', (e) => {
      s.autoFire = e.target.checked;
    });
    document.getElementById('chk-autopickup').addEventListener('change', (e) => {
      s.autoPickup = e.target.checked;
    });
    document.getElementById('chk-fps').addEventListener('change', (e) => {
      s.showFps = e.target.checked;
    });
    document.getElementById('chk-sound').addEventListener('change', (e) => {
      s.soundEnabled = e.target.checked;
      audioManager.setEnabled(s.soundEnabled);
    });

    document.getElementById('btn-close-settings').addEventListener('click', () => {
      gameState.settingsOpen = false;
      this.render();
    });

    const quitBtn = document.getElementById('btn-quit-match');
    if (quitBtn) {
      quitBtn.addEventListener('click', () => {
        gameState.settingsOpen = false;
        if (gameState.mode === 'ONLINE') {
          netClient.send({ type: 'player_died', killerName: 'Left Match', weaponName: 'Quit' });
        }
        gameState.screen = 'LOBBY';
        gameState.emit('screen');
      });
    }
  }
}
