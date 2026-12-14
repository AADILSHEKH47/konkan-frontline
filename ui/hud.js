import {
  MAP_HALF,
  MAP_SIZE,
  MAP_ZONES,
  MAIN_ROADS
} from '../scripts/constants.js';
import { gameState, requestLandscapeFullscreen } from '../scripts/gameState.js';
import { audioManager } from '../scripts/audio.js';

export class HudUI {
  constructor(rootEl, gameScene) {
    this.root = rootEl;
    this.gameScene = gameScene;
    this.pings = []; // { x, z, isPlayer, ttl }
    this.hitTimer = 0;
    this.hitKill = false;
    this.dmgFlashTimer = 0;
    this._lastTabsKey = '';
    this._renderShell();
    this._bindControls();
  }

  _renderShell() {
    this.root.innerHTML = `
      <!-- Low HP & Damage Vignettes -->
      <div id="low-hp-vignette" class="low-hp-vignette hidden"></div>
      <div id="damage-flash" class="damage-flash"></div>

      <!-- Optical Scope Overlay (2X / 4X / 6X / 8X) -->
      <div id="scope-overlay" class="scope-overlay hidden">
        <div id="scope-sniper-lens" class="scope-sniper-lens hidden">
          <div class="scope-ring-outer">
            <div class="scope-h-line"></div>
            <div class="scope-v-line"></div>
            <div class="scope-mil-dots"></div>
            <div class="scope-center-dot"></div>
          </div>
        </div>
        <div id="scope-tac-ring" class="scope-tac-ring hidden">
          <div class="tac-circle"></div>
          <div class="tac-dot"></div>
        </div>
        <div id="scope-info-badge" class="scope-info-badge">2X</div>
      </div>

      <!-- Top Bar: Minimap + Compass + Alive/Kills + FPS/Ping + Settings -->
      <div class="hud-top">
        <div class="minimap-wrap">
          <canvas id="minimap-canvas" width="144" height="144"></canvas>
          <div id="zone-badge" class="zone-badge">E4 • Central Bridge</div>
          <div id="safezone-pill" class="safezone-pill">ZONE P1 • 20s</div>
        </div>

        <div class="compass-wrap">
          <div id="compass-strip" class="compass-strip">N</div>
          <div class="compass-caret">▼</div>
          <div id="net-fps-strip" class="net-fps-strip">
            <span id="fps-badge">60 FPS</span>
            <span id="ping-badge" class="hidden">0 ms</span>
          </div>
          <div id="kill-banner" class="kill-banner hidden">
            <strong id="kb-title">ELIMINATED!</strong>
            <span id="kb-sub">HEADSHOT</span>
          </div>
        </div>

        <div class="hud-top-right">
          <div class="stat-pills">
            <div class="stat-pill"><span class="lbl">ALIVE</span><strong id="hud-alive">11</strong></div>
            <div class="stat-pill"><span class="lbl">KILLS</span><strong id="hud-kills">0</strong></div>
          </div>
          <div class="hud-icon-row">
            <button id="btn-hud-fullscreen" class="icon-btn" title="Fullscreen Landscape">⛶</button>
            <button id="btn-hud-settings" class="icon-btn" title="Settings">⚙</button>
          </div>
          <div id="kill-feed" class="kill-feed"></div>
        </div>
      </div>

      <!-- Center Crosshair + Hitmarker + Healing Bar + Pickup Prompt -->
      <div id="crosshair" class="crosshair">
        <span class="ch-line ch-t"></span>
        <span class="ch-line ch-b"></span>
        <span class="ch-line ch-l"></span>
        <span class="ch-line ch-r"></span>
        <span class="ch-dot"></span>
        <div id="hitmarker" class="hitmarker"></div>
      </div>

      <div id="heal-progress-wrap" class="heal-progress-wrap hidden">
        <div class="heal-progress-head">
          <span id="heal-progress-label">USING MEDKIT...</span>
          <span id="heal-progress-time">2.0s</span>
        </div>
        <div class="heal-progress-track">
          <div id="heal-progress-fill" class="heal-progress-fill"></div>
        </div>
      </div>

      <div id="pickup-prompt" class="pickup-prompt hidden"></div>

      <!-- Bottom Bar: Left Joystick + Vitals + Medical | Right Weapon + Action Cluster -->
      <div class="hud-bottom">
        <div class="hud-left-cluster">
          <div id="joystick-zone" class="joystick-zone">
            <div id="joystick-base" class="joystick-base">
              <div id="joystick-knob" class="joystick-knob"></div>
            </div>
          </div>

          <div class="vitals-col">
            <div class="med-bar">
              <button id="btn-medkit" class="med-btn medkit" title="Use Medkit (H)">
                <span class="med-ico">+</span>
                <span class="med-lbl">MED</span>
                <strong id="cnt-medkit">2</strong>
              </button>
              <button id="btn-bandage" class="med-btn bandage" title="Use Bandage (B)">
                <span class="med-ico">🩹</span>
                <span class="med-lbl">BND</span>
                <strong id="cnt-bandage">3</strong>
              </button>
              <button id="btn-plate" class="med-btn plate" title="Use Armor Plate (G / 4)">
                <span class="med-ico">🛡</span>
                <span class="med-lbl">ARM</span>
                <strong id="cnt-plate">1</strong>
              </button>
              <button id="btn-grenade" class="med-btn grenade" title="Throw Frag Grenade (T / 5)">
                <span class="med-ico">💣</span>
                <span class="med-lbl">GRN</span>
                <strong id="cnt-grenade">2</strong>
              </button>
              <button id="btn-gloo" class="med-btn gloo" title="Deploy Gloo Wall (X / 6)">
                <span class="med-ico">🧱</span>
                <span class="med-lbl">GLOO</span>
                <strong id="cnt-gloo">2</strong>
              </button>
              <button id="btn-ability" class="med-btn ability" title="Character Ability (E)">
                <span class="med-ico">⚡</span>
                <span class="med-lbl" id="ability-lbl">READY</span>
              </button>
            </div>

            <div class="vitals-panel">
              <div class="stance-row">
                <span id="hud-stance" class="stance-pill">STAND</span>
                <span id="hud-char" class="char-pill">VEER</span>
              </div>
              <div class="bar-row">
                <span class="bar-tag">ARM</span>
                <div class="bar-track"><div id="armor-fill" class="bar-fill armor"></div></div>
                <span id="armor-val" class="bar-num">50</span>
              </div>
              <div class="bar-row">
                <span class="bar-tag ep-tag">EP</span>
                <div class="bar-track"><div id="ep-fill" class="bar-fill ep"></div></div>
                <span id="ep-val" class="bar-num">30</span>
              </div>
              <div class="bar-row">
                <span class="bar-tag">HP</span>
                <div class="bar-track"><div id="hp-fill" class="bar-fill hp"></div></div>
                <span id="hp-val" class="bar-num">100</span>
              </div>
            </div>
          </div>
        </div>

        <div class="hud-right-cluster">
          <div class="weapon-panel">
            <div class="weapon-tabs" id="weapon-tabs"></div>
            <div class="ammo-row">
              <span id="weapon-name" class="weapon-name">Vayu</span>
              <span id="ammo-count" class="ammo-count">30 / 150</span>
            </div>
            <div id="reload-bar-wrap" class="reload-bar-wrap hidden">
              <div id="reload-bar-fill" class="reload-bar-fill"></div>
            </div>
          </div>

          <div class="action-pad">
            <button id="btn-scope" class="act-btn sm">SCOPE</button>
            <button id="btn-scope-zoom" class="act-btn sm zoom-btn" title="Cycle Scope (V)">2X</button>
            <button id="btn-reload" class="act-btn sm">RELOAD</button>
            <button id="btn-jump" class="act-btn sm">JUMP</button>
            <button id="btn-crouch" class="act-btn sm">CROUCH</button>
            <button id="btn-prone" class="act-btn sm">PRONE</button>
            <button id="btn-fire" class="act-btn fire-btn">FIRE</button>
          </div>
        </div>
      </div>

      <div class="pc-hint">
        WASD Move • Shift Sprint • LMB Fire • RMB Scope • V Zoom • X Gloo Wall • T Grenade • H Medkit • G Armor • E Ability
      </div>
    `;

    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.minimapCtx = this.minimapCanvas.getContext('2d');
  }

  _bindControls() {
    const input = this.gameScene.input;

    // Virtual Joystick (touch + pointer)
    const joyZone = document.getElementById('joystick-zone');
    const joyKnob = document.getElementById('joystick-knob');
    let joyPointerId = null;
    const maxDist = 42;

    const updateJoy = (clientX, clientY) => {
      const rect = joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist) {
        dx = (dx / dist) * maxDist;
        dy = (dy / dist) * maxDist;
      }
      joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
      input.setJoystick(dx / maxDist, -dy / maxDist);
    };

    const resetJoy = () => {
      joyPointerId = null;
      joyKnob.style.transform = 'translate(0px, 0px)';
      input.setJoystick(0, 0);
    };

    joyZone.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      audioManager.unlock();
      joyPointerId = e.pointerId;
      joyZone.setPointerCapture?.(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    joyZone.addEventListener('pointermove', (e) => {
      if (e.pointerId === joyPointerId) updateJoy(e.clientX, e.clientY);
    });
    joyZone.addEventListener('pointerup', (e) => {
      if (e.pointerId === joyPointerId) resetJoy();
    });
    joyZone.addEventListener('pointercancel', resetJoy);

    // Fire button (hold / tap + drag-to-aim like Free Fire)
    const fireBtn = document.getElementById('btn-fire');
    let firePointerId = null;
    let fireLastX = 0;
    let fireLastY = 0;

    fireBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      audioManager.unlock();
      firePointerId = e.pointerId;
      fireLastX = e.clientX;
      fireLastY = e.clientY;
      fireBtn.setPointerCapture?.(e.pointerId);
      input.fireHeld = true;
      input.fireJustPressed = true;
    });
    fireBtn.addEventListener('pointermove', (e) => {
      if (e.pointerId === firePointerId && input.fireHeld) {
        const dx = e.clientX - fireLastX;
        const dy = e.clientY - fireLastY;
        fireLastX = e.clientX;
        fireLastY = e.clientY;
        input.lookDeltaX += dx * 1.45;
        input.lookDeltaY += dy * 1.45;
      }
    });
    const endFire = (e) => {
      e.stopPropagation();
      if (e.pointerId === firePointerId || firePointerId === null) {
        firePointerId = null;
        input.fireHeld = false;
      }
    };
    fireBtn.addEventListener('pointerup', endFire);
    fireBtn.addEventListener('pointercancel', endFire);

    const bindTap = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        audioManager.unlock();
        fn();
      });
    };

    bindTap('btn-jump', () => (input.jumpQueued = true));
    bindTap('btn-crouch', () => (input.crouchQueued = true));
    bindTap('btn-prone', () => (input.proneQueued = true));
    bindTap('btn-reload', () => (input.reloadQueued = true));
    bindTap('btn-scope', () => (input.scopeToggleQueued = true));
    bindTap('btn-scope-zoom', () => (input.cycleScopeQueued = 1));
    bindTap('btn-medkit', () => (input.healMedkitQueued = true));
    bindTap('btn-bandage', () => (input.healBandageQueued = true));
    bindTap('btn-plate', () => (input.armorPlateQueued = true));
    bindTap('btn-grenade', () => (input.grenadeQueued = true));
    bindTap('btn-gloo', () => (input.glooQueued = true));
    bindTap('btn-ability', () => (input.abilityQueued = true));
    bindTap('btn-hud-fullscreen', () => requestLandscapeFullscreen());
    bindTap('btn-hud-settings', () => {
      if (document.pointerLockElement) document.exitPointerLock?.();
      gameState.settingsOpen = true;
      gameState.emit('screen');
    });
  }

  triggerHitMarker(isKill) {
    this.hitTimer = 0.16;
    this.hitKill = isKill;
    const hm = document.getElementById('hitmarker');
    if (hm) {
      hm.classList.add('active');
      hm.classList.toggle('kill', isKill);
    }
  }

  triggerDamageFlash() {
    this.dmgFlashTimer = 0.24;
    const df = document.getElementById('damage-flash');
    if (df) df.classList.add('active');
  }

  addFirePing(x, z, isPlayer) {
    this.pings.push({ x, z, isPlayer, ttl: 0.9 });
  }

  refreshHud() {
    document.getElementById('hud-alive').textContent = `${gameState.aliveCount}`;
    document.getElementById('hud-kills').textContent = `${gameState.kills}`;
    const stanceText = gameState.parachuting
      ? 'PARACHUTE'
      : gameState.spawnSafeTimer > 0
      ? `SAFE ${Math.ceil(gameState.spawnSafeTimer)}s`
      : gameState.stance !== 'stand'
      ? `${gameState.stance.toUpperCase()} • STEALTH`
      : 'STAND';
    document.getElementById('hud-stance').textContent = stanceText;
    document.getElementById('hud-char').textContent = gameState.selectedCharacter.name.toUpperCase();
    document.getElementById('zone-badge').textContent = `${gameState.currentGrid} • ${gameState.currentZoneName}`;

    const hpPct = Math.max(0, Math.min(100, (gameState.hp / gameState.maxHp) * 100));
    const epPct = Math.max(0, Math.min(100, (gameState.ep / gameState.maxEp) * 100));
    const armPct = Math.max(0, Math.min(100, (gameState.armor / gameState.maxArmor) * 100));
    document.getElementById('hp-fill').style.width = `${hpPct}%`;
    document.getElementById('hp-val').textContent = `${gameState.hp}`;
    document.getElementById('ep-fill').style.width = `${epPct}%`;
    document.getElementById('ep-val').textContent = `${gameState.ep}`;
    document.getElementById('armor-fill').style.width = `${armPct}%`;
    document.getElementById('armor-val').textContent = `${gameState.armor}`;

    // Low HP vignette
    const lowHpEl = document.getElementById('low-hp-vignette');
    if (lowHpEl) lowHpEl.classList.toggle('hidden', gameState.hp > 35 || gameState.hp <= 0);

    // Medical counts & ability
    document.getElementById('cnt-medkit').textContent = `${gameState.medkits}`;
    document.getElementById('cnt-bandage').textContent = `${gameState.bandages}`;
    document.getElementById('cnt-plate').textContent = `${gameState.armorPlates}`;
    document.getElementById('cnt-grenade').textContent = `${gameState.grenades}`;
    document.getElementById('cnt-gloo').textContent = `${gameState.glooWalls}`;

    const grnBtn = document.getElementById('btn-grenade');
    if (grnBtn) grnBtn.classList.toggle('disabled', gameState.grenades <= 0);
    const glooBtn = document.getElementById('btn-gloo');
    if (glooBtn) glooBtn.classList.toggle('disabled', gameState.glooWalls <= 0);

    const bannerEl = document.getElementById('kill-banner');
    if (bannerEl) {
      if (gameState.banner) {
        bannerEl.classList.remove('hidden');
        document.getElementById('kb-title').textContent = gameState.banner.title;
        document.getElementById('kb-title').style.color = gameState.banner.color || '#ffb347';
        document.getElementById('kb-sub').textContent = gameState.banner.sub || '';
      } else {
        bannerEl.classList.add('hidden');
      }
    }

    const medBtn = document.getElementById('btn-medkit');
    const bndBtn = document.getElementById('btn-bandage');
    const pltBtn = document.getElementById('btn-plate');
    medBtn.classList.toggle('disabled', gameState.medkits <= 0 || gameState.hp >= gameState.maxHp);
    bndBtn.classList.toggle('disabled', gameState.bandages <= 0 || gameState.hp >= gameState.maxHp);
    pltBtn.classList.toggle('disabled', gameState.armorPlates <= 0 || gameState.armor >= gameState.maxArmor);

    const abBtn = document.getElementById('btn-ability');
    const abLbl = document.getElementById('ability-lbl');
    if (gameState.abilityCooldown > 0) {
      abLbl.textContent = `${Math.ceil(gameState.abilityCooldown)}s`;
      abBtn.classList.add('disabled');
    } else {
      abLbl.textContent = 'READY';
      abBtn.classList.remove('disabled');
    }
    abBtn.classList.toggle('active', gameState.abilityActiveTimer > 0);

    // Healing bar
    const healWrap = document.getElementById('heal-progress-wrap');
    if (gameState.healing) {
      healWrap.classList.remove('hidden');
      document.getElementById('heal-progress-label').textContent = `USING ${gameState.healing.name.toUpperCase()}...`;
      document.getElementById('heal-progress-time').textContent = `${Math.max(0, gameState.healing.remaining).toFixed(1)}s`;
      document.getElementById('heal-progress-fill').style.width = `${Math.round(gameState.healing.progress * 100)}%`;
    } else {
      healWrap.classList.add('hidden');
    }

    // Pickup prompt
    const promptEl = document.getElementById('pickup-prompt');
    if (gameState.pickupPrompt) {
      promptEl.classList.remove('hidden');
      promptEl.textContent = gameState.pickupPrompt;
    } else {
      promptEl.classList.add('hidden');
    }

    const slot = gameState.activeWeaponSlot;
    const def = gameState.activeWeaponDef;
    document.getElementById('weapon-name').textContent = `${def.name} (${def.category})`;
    document.getElementById('ammo-count').textContent = `${slot.ammo} / ${slot.reserve}`;

    const reloadWrap = document.getElementById('reload-bar-wrap');
    reloadWrap.classList.toggle('hidden', !gameState.reloading);

    // Scope overlay & zoom badge
    const scopePreset = gameState.activeScopePreset;
    const scopeOverlay = document.getElementById('scope-overlay');
    const sniperLens = document.getElementById('scope-sniper-lens');
    const tacRing = document.getElementById('scope-tac-ring');
    const crosshair = document.getElementById('crosshair');

    document.getElementById('btn-scope').classList.toggle('active', gameState.scoped);
    document.getElementById('btn-scope-zoom').textContent = scopePreset.label;
    document.getElementById('scope-info-badge').textContent = `${def.name.toUpperCase()} • ${scopePreset.label}`;

    if (gameState.scoped) {
      scopeOverlay.classList.remove('hidden');
      sniperLens.classList.toggle('hidden', !scopePreset.sniperLens);
      tacRing.classList.toggle('hidden', scopePreset.sniperLens);
      crosshair.classList.toggle('hidden', scopePreset.sniperLens);
      crosshair.classList.add('scoped');
    } else {
      scopeOverlay.classList.add('hidden');
      crosshair.classList.remove('hidden');
      crosshair.classList.remove('scoped');
    }

    // Weapon switch tabs (only rebuild DOM when active weapon or slots change)
    const tabsKey = `${gameState.activeWeaponIdx}|${gameState.weapons.map((w) => w.id).join(',')}`;
    if (this._lastTabsKey !== tabsKey) {
      this._lastTabsKey = tabsKey;
      const tabsEl = document.getElementById('weapon-tabs');
      tabsEl.innerHTML = gameState.weapons
        .map((w, idx) => {
          const active = idx === gameState.activeWeaponIdx ? 'active' : '';
          return `<button class="w-tab ${active}" data-idx="${idx}">${idx + 1}: ${w.id.toUpperCase()}</button>`;
        })
        .join('');
      tabsEl.querySelectorAll('.w-tab').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          const idx = Number(btn.dataset.idx);
          this.gameScene.input.switchWeaponQueued = `Digit${idx + 1}`;
        });
      });
    }
  }

  refreshKillFeed() {
    const el = document.getElementById('kill-feed');
    if (!el) return;
    el.innerHTML = gameState.killFeed
      .map(
        (k) => `
      <div class="kf-item ${k.isPlayerInvolved ? 'highlight' : ''}">
        <span>${k.killer}</span> <span class="kf-wpn">[${k.weaponName}]</span> <span>${k.victim}</span>
      </div>`
      )
      .join('');
  }

  updateFrame(dt) {
    if (gameState.screen !== 'PLAYING') return;

    if (this.hitTimer > 0) {
      this.hitTimer -= dt;
      if (this.hitTimer <= 0) {
        const hm = document.getElementById('hitmarker');
        if (hm) hm.classList.remove('active', 'kill');
      }
    }

    if (this.dmgFlashTimer > 0) {
      this.dmgFlashTimer -= dt;
      if (this.dmgFlashTimer <= 0) {
        const df = document.getElementById('damage-flash');
        if (df) df.classList.remove('active');
      }
    }

    if (gameState.reloading) {
      const fill = document.getElementById('reload-bar-fill');
      if (fill) fill.style.width = `${Math.round(gameState.reloadProgress * 100)}%`;
    }

    if (gameState.healing) {
      document.getElementById('heal-progress-time').textContent = `${Math.max(0, gameState.healing.remaining).toFixed(1)}s`;
      document.getElementById('heal-progress-fill').style.width = `${Math.round(gameState.healing.progress * 100)}%`;
    }

    const fpsEl = document.getElementById('fps-badge');
    if (fpsEl) {
      fpsEl.classList.toggle('hidden', !gameState.settings.showFps);
      fpsEl.textContent = `${gameState.fps} FPS`;
    }
    const pingEl = document.getElementById('ping-badge');
    if (pingEl) {
      const showPing = gameState.mode === 'ONLINE';
      pingEl.classList.toggle('hidden', !showPing);
      if (showPing) pingEl.textContent = `${gameState.online.pingMs} ms`;
    }

    document.getElementById('zone-badge').textContent = `${gameState.currentGrid} • ${gameState.currentZoneName}`;

    const szEl = document.getElementById('safezone-pill');
    if (szEl) {
      const z = gameState.zone;
      if (z.outside) {
        szEl.textContent = 'OUTSIDE ZONE! RUN IN!';
        szEl.classList.add('danger');
      } else {
        szEl.classList.remove('danger');
        szEl.textContent = z.shrinking
          ? `SHRINKING P${z.phase} • ${Math.ceil(z.timer)}s`
          : `ZONE P${z.phase} • ${Math.ceil(z.timer)}s`;
      }
    }

    const ch = document.getElementById('crosshair');
    if (ch && !gameState.scoped) {
      const sz = Math.round(Math.max(18, Math.min(46, 26 + gameState.crosshairBloom)));
      ch.style.width = `${sz}px`;
      ch.style.height = `${sz}px`;
    } else if (ch) {
      ch.style.width = '';
      ch.style.height = '';
    }

    this._updateCompass();
    this._drawMinimap(dt);
  }

  _updateCompass() {
    const yaw = this.gameScene.player.yaw;
    let deg = Math.round(((-yaw * 180) / Math.PI) % 360);
    if (deg < 0) deg += 360;
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const label = dirs[Math.round(deg / 45) % 8];
    const strip = document.getElementById('compass-strip');
    if (strip) strip.textContent = `${label} • ${deg}°`;
  }

  _drawMinimap(dt) {
    const ctx = this.minimapCtx;
    const size = 144;
    ctx.clearRect(0, 0, size, size);

    ctx.fillStyle = '#334d37';
    ctx.fillRect(0, 0, size, size);

    const toPx = (wx, wz) => ({
      x: ((wx + MAP_HALF) / MAP_SIZE) * size,
      y: ((wz + MAP_HALF) / MAP_SIZE) * size
    });

    // River band & north bay
    ctx.fillStyle = '#1b5f78';
    ctx.fillRect(0, 0, size, (90 / MAP_SIZE) * size);
    ctx.beginPath();
    for (let x = 0; x <= size; x += 6) {
      const wx = (x / size) * MAP_SIZE - MAP_HALF;
      const wz = -60 + Math.sin(wx * 0.008) * 35;
      const p = toPx(wx, wz);
      if (x === 0) ctx.moveTo(p.x, p.y - 5);
      else ctx.lineTo(p.x, p.y - 5);
    }
    for (let x = size; x >= 0; x -= 6) {
      const wx = (x / size) * MAP_SIZE - MAP_HALF;
      const wz = -60 + Math.sin(wx * 0.008) * 35;
      const p = toPx(wx, wz);
      ctx.lineTo(p.x, p.y + 5);
    }
    ctx.closePath();
    ctx.fill();

    // Grid lines (8x8)
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    const cellPx = size / 8;
    for (let i = 1; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cellPx, 0);
      ctx.lineTo(i * cellPx, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cellPx);
      ctx.lineTo(size, i * cellPx);
      ctx.stroke();
    }

    // Roads
    ctx.strokeStyle = '#6c737c';
    ctx.lineWidth = 2;
    for (const road of MAIN_ROADS) {
      ctx.beginPath();
      road.points.forEach((pt, idx) => {
        const p = toPx(pt.x, pt.z);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // Zone dots
    for (const z of MAP_ZONES) {
      const p = toPx(z.center.x, z.center.z);
      ctx.fillStyle = z.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Medical loot dots nearby
    for (const item of this.gameScene.lootManager.items) {
      if (item.type === 'medkit' || item.type === 'armorPlate' || item.type === 'grenade') {
        const lp = toPx(item.x, item.z);
        ctx.fillStyle = item.type === 'medkit' ? '#48c774' : item.type === 'grenade' ? '#ff5a4e' : '#38bdf8';
        ctx.fillRect(lp.x - 1, lp.y - 1, 2.2, 2.2);
      }
    }

    // Safe Zone Blue Circle
    const z = gameState.zone;
    const zCenter = toPx(z.centerX, z.centerZ);
    const zRadiusPx = (z.radius / MAP_SIZE) * size;
    ctx.strokeStyle = z.shrinking ? '#38bdf8' : 'rgba(56, 189, 248, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(zCenter.x, zCenter.y, zRadiusPx, 0, Math.PI * 2);
    ctx.stroke();

    // Golden Airdrop Supply Marker
    if (gameState.airdropPos) {
      const ap = toPx(gameState.airdropPos.x, gameState.airdropPos.z);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(ap.x, ap.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Arjun's Tracker's Eye radar reveal
    if (gameState.radarRevealTimer > 0) {
      ctx.fillStyle = '#ff4d4d';
      for (const b of this.gameScene.botManager.bots) {
        if (!b.alive) continue;
        const bp = toPx(b.pos.x, b.pos.z);
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const rp of this.gameScene.remotePlayers.players.values()) {
        if (!rp.alive) continue;
        const rpp = toPx(rp.pos.x, rp.pos.z);
        ctx.beginPath();
        ctx.arc(rpp.x, rpp.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Gunfire pings
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const ping = this.pings[i];
      ping.ttl -= dt;
      if (ping.ttl <= 0) {
        this.pings.splice(i, 1);
        continue;
      }
      const p = toPx(ping.x, ping.z);
      ctx.strokeStyle = ping.isPlayer ? 'rgba(255,230,100,0.8)' : 'rgba(255,80,70,0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 + (1 - ping.ttl) * 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player marker & view cone
    const pl = this.gameScene.player;
    const pp = toPx(pl.position.x, pl.position.z);
    const dirAngle = -pl.yaw - Math.PI / 2;
    ctx.fillStyle = 'rgba(255, 215, 100, 0.25)';
    ctx.beginPath();
    ctx.moveTo(pp.x, pp.y);
    ctx.arc(pp.x, pp.y, 16, dirAngle - 0.45, dirAngle + 0.45);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
