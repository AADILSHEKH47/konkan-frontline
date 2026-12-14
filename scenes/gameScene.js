import * as THREE from 'three';
import { MapScene } from './mapScene.js';
import { InputManager } from '../scripts/inputManager.js';
import { PlayerController } from '../scripts/playerController.js';
import { BotManager } from '../scripts/botAI.js';
import { LootManager } from '../scripts/lootManager.js';
import { RemotePlayerManager } from '../scripts/remotePlayers.js';
import { netClient } from '../scripts/netClient.js';
import { spawnTracer } from '../prefabs/weaponPrefab.js';
import { gameState } from '../scripts/gameState.js';
import { audioManager } from '../scripts/audio.js';

export class GameScene {
  constructor(container, { onHitTarget, onFirePing, onDamaged }) {
    this.container = container;
    this.onHitTarget = onHitTarget;
    this.onFirePing = onFirePing;
    this.onDamaged = onDamaged;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      66,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.2,
      720
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    this.mapScene = new MapScene(this.scene);
    this.input = new InputManager(this.renderer.domElement);
    this.lootManager = new LootManager(this.scene, this.mapScene);
    this.remotePlayers = new RemotePlayerManager(this.scene);

    this.damageNumbers = [];
    this.tracers = [];
    this.damageLayer = document.getElementById('damage-layer');

    this.player = new PlayerController({
      scene: this.scene,
      camera: this.camera,
      mapScene: this.mapScene,
      input: this.input,
      onHitTarget: (killed) => this.onHitTarget && this.onHitTarget(killed),
      onDamageNumber: (worldPos, dmg, isHead) => this._spawnDamageNumber(worldPos, dmg, isHead),
      onFirePing: (x, z) => this.onFirePing && this.onFirePing(x, z, true),
      onDamaged: () => this.onDamaged && this.onDamaged(),
      onShootEvent: (muzzlePos, endPos, weaponId) => {
        if (gameState.mode === 'ONLINE' && netClient.ws?.readyState === 1) {
          netClient.send({
            type: 'shoot',
            muzzle: [muzzlePos.x, muzzlePos.y, muzzlePos.z],
            end: [endPos.x, endPos.y, endPos.z],
            weaponId
          });
        }
      },
      onHitRemotePlayer: (targetId, dmg, headshot, weaponName) => {
        if (gameState.mode === 'ONLINE') {
          netClient.send({ type: 'hit', targetId, dmg, headshot, weaponName });
        }
      }
    });

    this.botManager = new BotManager({
      scene: this.scene,
      mapScene: this.mapScene,
      onFirePing: (x, z) => this.onFirePing && this.onFirePing(x, z, false),
      onBotEliminated: (bot) => {
        this.lootManager.dropEliminationLoot(bot.pos.x, bot.pos.z);
        this._checkOnlineVictory();
      }
    });

    this.applyQualityPreset(gameState.settings.quality);
    gameState.subscribe((_, ev) => {
      if (ev === 'quality') {
        this.applyQualityPreset(gameState.settings.quality);
      }
    });

    this.netStateTimer = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.lobbyAngle = 0;
    this.lastTime = performance.now();

    this._bindNetworkEvents();
    this._bindResize();
    this._loop();
  }

  applyQualityPreset(quality = 'balanced') {
    const dpr = window.devicePixelRatio || 1;
    if (quality === 'lite') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.camera.far = 420;
      if (this.mapScene.sunLight) this.mapScene.sunLight.castShadow = false;
    } else if (quality === 'high') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.camera.far = 720;
      if (this.mapScene.sunLight) this.mapScene.sunLight.castShadow = true;
    } else {
      // balanced
      this.renderer.setPixelRatio(Math.min(dpr, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.camera.far = 560;
      if (this.mapScene.sunLight) this.mapScene.sunLight.castShadow = true;
    }
    this.camera.updateProjectionMatrix();
  }

  _bindNetworkEvents() {
    netClient.onMessage((msg) => {
      if (msg.type === 'match_start') {
        this.startOnlineMatch(msg);
        return;
      }

      if (gameState.mode !== 'ONLINE' || gameState.screen !== 'PLAYING') return;

      if (msg.type === 'player_state') {
        this.remotePlayers.upsertPlayer(msg);
      } else if (msg.type === 'player_left') {
        this.remotePlayers.removePlayer(msg.id);
        this._refreshOnlineAliveCount();
      } else if (msg.type === 'remote_shoot') {
        const rp = this.remotePlayers.players.get(msg.id);
        if (rp) rp.rig.triggerMuzzleFlash();
        if (msg.muzzle && msg.end) {
          const p1 = new THREE.Vector3(...msg.muzzle);
          const p2 = new THREE.Vector3(...msg.end);
          this.tracers.push(spawnTracer(this.scene, p1, p2, 0xff6b6b));
          if (this.onFirePing) this.onFirePing(p1.x, p1.z, false);
        }
      } else if (msg.type === 'take_damage') {
        const wasAlive = this.player.alive;
        this.player.takeDamage(msg.dmg, msg.attackerName || 'Player', msg.weaponName || 'Weapon');
        if (wasAlive && !this.player.alive) {
          netClient.send({
            type: 'player_died',
            killerName: msg.attackerName || 'Player',
            weaponName: msg.weaponName || 'Weapon'
          });
        }
      } else if (msg.type === 'player_eliminated') {
        const rp = this.remotePlayers.players.get(msg.victimId);
        if (rp) {
          this.lootManager.dropEliminationLoot(rp.pos.x, rp.pos.z);
          this.remotePlayers.upsertPlayer({ id: msg.victimId, alive: false, hp: 0 });
        }
        const myName = gameState.settings.playerName || gameState.selectedCharacter.name;
        const playerInvolved = msg.killerName === myName || msg.victimId === gameState.online.myId;
        if (msg.killerName === myName) {
          gameState.kills += 1;
        }
        gameState.addKillFeed(msg.killerName, msg.victimName, msg.weaponName, playerInvolved);
        this._refreshOnlineAliveCount();
        this._checkOnlineVictory();
      } else if (msg.type === 'match_victory') {
        if (this.player.alive) {
          gameState.placement = 1;
          this.endMatch(true);
        }
      }
    });
  }

  _refreshOnlineAliveCount() {
    if (gameState.mode !== 'ONLINE') return;
    const remoteAlive = this.remotePlayers.getAliveCount();
    const botsAlive = this.botManager.getAliveCount();
    const selfAlive = this.player.alive ? 1 : 0;
    gameState.aliveCount = Math.max(1, remoteAlive + botsAlive + selfAlive);
    gameState.emit('hud');
  }

  _checkOnlineVictory() {
    if (gameState.mode !== 'ONLINE' || gameState.screen !== 'PLAYING') return;
    if (!this.player.alive) return;
    if (this.remotePlayers.getAliveCount() === 0 && this.botManager.getAliveCount() === 0) {
      gameState.placement = 1;
      netClient.send({ type: 'end_match_reset' });
      this.endMatch(true);
    }
  }

  startMatch() {
    gameState.mode = 'SOLO';
    gameState.resetMatchStats();
    gameState.screen = 'PLAYING';
    this.remotePlayers.clear();
    this.player.reset(60, 28);
    this.botManager.spawnBots(10);
    this.lootManager.spawnInitialLoot();
    gameState.aliveCount = this.botManager.getAliveCount() + 1;
    gameState.totalPlayers = gameState.aliveCount;
    gameState.emit('screen');
    gameState.emit('hud');
  }

  startOnlineMatch(msg) {
    gameState.mode = 'ONLINE';
    gameState.resetMatchStats();
    gameState.screen = 'PLAYING';

    const myId = gameState.online.myId;
    const mySpawn = (msg.spawns && msg.spawns[myId]) || { x: 60, z: 28 };
    this.player.reset(mySpawn.x, mySpawn.z);

    this.remotePlayers.syncRoster(msg.players || [], myId, msg.spawns || {});
    this.lootManager.spawnInitialLoot();

    const botCount = msg.fillBots ? Math.max(0, 6 - this.remotePlayers.players.size) : 0;
    if (botCount > 0) {
      this.botManager.spawnBots(botCount);
    } else {
      this.botManager.clear();
    }

    gameState.aliveCount = 1 + this.remotePlayers.getAliveCount() + this.botManager.getAliveCount();
    gameState.totalPlayers = gameState.aliveCount;
    gameState.emit('screen');
    gameState.emit('hud');
  }

  endMatch(victory) {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
    gameState.victory = victory;
    gameState.screen = 'RESULTS';
    audioManager.playMatchEnd(victory);
    gameState.emit('screen');
  }

  _spawnDamageNumber(worldPos, dmg, isHead) {
    if (!this.damageLayer) return;
    const el = document.createElement('div');
    el.className = `dmg-pop${isHead ? ' head' : ''}`;
    el.textContent = isHead ? `${dmg}!` : `${dmg}`;
    this.damageLayer.appendChild(el);
    this.damageNumbers.push({
      el,
      pos: worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3, 0)),
      life: 0.75,
      maxLife: 0.75
    });
  }

  _updateDamageNumbers(dt) {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const d = this.damageNumbers[i];
      d.life -= dt;
      if (d.life <= 0) {
        d.el.remove();
        this.damageNumbers.splice(i, 1);
        continue;
      }
      d.pos.y += dt * 1.4;
      const proj = d.pos.clone().project(this.camera);
      if (proj.z > 1) {
        d.el.style.display = 'none';
      } else {
        d.el.style.display = 'block';
        const x = (proj.x * 0.5 + 0.5) * w;
        const y = (-proj.y * 0.5 + 0.5) * h;
        d.el.style.transform = `translate(${x}px, ${y}px)`;
        d.el.style.opacity = `${Math.min(1, d.life / 0.35)}`;
      }
    }
  }

  _updateTracers(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      this.tracers[i].life -= dt;
      if (this.tracers[i].life <= 0) {
        this.tracers[i].dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  _bindResize() {
    window.addEventListener('resize', () => {
      const w = this.container.clientWidth;
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
  }

  _loop() {
    requestAnimationFrame(() => this._loop());
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    // Track FPS smoothly
    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      gameState.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    if (gameState.screen === 'PLAYING' && !gameState.settingsOpen) {
      gameState.matchTime += dt;
      const remoteRef = gameState.mode === 'ONLINE' ? this.remotePlayers : null;
      this.player.update(dt, this.botManager, this.tracers, remoteRef);
      this.botManager.update(dt, this.player, this.tracers);
      this.lootManager.update(dt, this.player.position, this.input.interactQueued);
      if (gameState.mode === 'ONLINE') {
        this.remotePlayers.update(dt);
        this.netStateTimer += dt;
        if (this.netStateTimer >= 0.065) {
          this.netStateTimer = 0;
          netClient.send({
            type: 'state',
            x: Number(this.player.position.x.toFixed(2)),
            y: Number(this.player.position.y.toFixed(2)),
            z: Number(this.player.position.z.toFixed(2)),
            yaw: Number(this.player.yaw.toFixed(3)),
            pitch: Number(this.player.pitch.toFixed(3)),
            stance: gameState.stance,
            weaponId: gameState.activeWeaponSlot.id,
            hp: gameState.hp,
            alive: this.player.alive
          });
        }
      }
      this._updateTracers(dt);
      this._updateDamageNumbers(dt);
      this.input.clearFrameQueues();
    } else {
      // Scenic lobby camera flyover around Central Bridge & Konkan coast
      this.lobbyAngle += dt * 0.14;
      const cx = 60 + Math.cos(this.lobbyAngle) * 85;
      const cz = -60 + Math.sin(this.lobbyAngle) * 85;
      this.camera.position.set(cx, 32, cz);
      this.camera.lookAt(60, 4, -60);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
