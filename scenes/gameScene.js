import * as THREE from 'three';
import { MapScene } from './mapScene.js';
import { InputManager } from '../scripts/inputManager.js';
import { PlayerController } from '../scripts/playerController.js';
import { BotManager } from '../scripts/botAI.js';
import { LootManager } from '../scripts/lootManager.js';
import { RemotePlayerManager } from '../scripts/remotePlayers.js';
import { netClient } from '../scripts/netClient.js';
import {
  spawnExplosionEffect,
  spawnImpactBurst,
  spawnTracer
} from '../prefabs/weaponPrefab.js';
import { gameState } from '../scripts/gameState.js';
import { audioManager } from '../scripts/audio.js';

const ZONE_PHASES = [
  { wait: 20, shrinkTime: 22, targetRadius: 240, dmgPerSec: 3 },
  { wait: 16, shrinkTime: 18, targetRadius: 135, dmgPerSec: 5 },
  { wait: 14, shrinkTime: 16, targetRadius: 65, dmgPerSec: 8 },
  { wait: 12, shrinkTime: 14, targetRadius: 24, dmgPerSec: 12 }
];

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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    container.appendChild(this.renderer.domElement);

    this.mapScene = new MapScene(this.scene);
    this.input = new InputManager(this.renderer.domElement);
    this.lootManager = new LootManager(this.scene, this.mapScene);
    this.remotePlayers = new RemotePlayerManager(this.scene);

    this.damageNumbers = [];
    this.tracers = [];
    this.impacts = [];
    this.grenades = [];
    this.glooWalls = [];
    this.damageLayer = document.getElementById('damage-layer');

    this._buildSafeZoneWall();

    this.player = new PlayerController({
      scene: this.scene,
      camera: this.camera,
      mapScene: this.mapScene,
      input: this.input,
      onHitTarget: (killed) => this.onHitTarget && this.onHitTarget(killed),
      onDamageNumber: (worldPos, dmg, isHead) => this._spawnDamageNumber(worldPos, dmg, isHead),
      onFirePing: (x, z) => this.onFirePing && this.onFirePing(x, z, true),
      onDamaged: () => this.onDamaged && this.onDamaged(),
      onImpactBurst: (pos, color, scale) => {
        this.impacts.push(spawnImpactBurst(this.scene, pos, color, scale));
      },
      onThrowGrenade: (startPos, vel) => this._spawnGrenade(startPos, vel),
      onDeployGlooWall: (pos, yaw) => this._deployGlooWall(pos, yaw),
      getExtraColliders: () => this.glooWalls.map((g) => g.box),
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
      getExtraColliders: () => this.glooWalls.map((g) => g.box),
      onBotEliminated: (bot) => {
        this.lootManager.dropEliminationLoot(bot.pos.x, bot.pos.z);
        this._checkOnlineVictory();
      }
    });

    this.applyQualityPreset(gameState.settings.quality);
    gameState.subscribe((_, ev) => {
      if (ev === 'quality') {
        this.applyQualityPreset(gameState.settings.quality);
      } else if (ev === 'character' && gameState.screen !== 'PLAYING') {
        this.player._buildRig();
      }
    });

    this.zoneDmgAccum = 0;
    this.airdropTimer = 18;
    this.netStateTimer = 0;
    this.fpsFrames = 0;
    this.fpsTimer = 0;
    this.lobbyAngle = 0;
    this.lastTime = performance.now();

    this._bindNetworkEvents();
    this._bindResize();
    this._loop();
  }

  _buildSafeZoneWall() {
    const geom = new THREE.CylinderGeometry(1, 1, 90, 48, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x2ea8ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    this.zoneWall = new THREE.Mesh(geom, mat);
    this.zoneWall.position.set(60, 35, -60);
    this.zoneWall.scale.set(380, 1, 380);
    this.zoneWall.visible = false;
    this.scene.add(this.zoneWall);
  }

  _deployGlooWall(pos, yaw) {
    const geom = new THREE.BoxGeometry(3.8, 2.3, 0.36);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.86,
      roughness: 0.2
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(pos.x, pos.y + 1.15, pos.z);
    mesh.rotation.y = yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    const box = new THREE.Box3().setFromObject(mesh);
    this.glooWalls.push({ mesh, geom, mat, box, ttl: 20 });
  }

  _updateGlooWalls(dt) {
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const g = this.glooWalls[i];
      g.ttl -= dt;
      if (g.ttl < 3) {
        g.mat.opacity = Math.max(0.1, (g.ttl / 3) * 0.86);
      }
      if (g.ttl <= 0) {
        this.scene.remove(g.mesh);
        g.geom.dispose();
        g.mat.dispose();
        this.glooWalls.splice(i, 1);
      }
    }
  }

  _spawnGrenade(startPos, vel) {
    const geom = new THREE.SphereGeometry(0.16, 8, 8);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x2d3a2d,
      emissive: 0xff4500,
      emissiveIntensity: 0.7
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.copy(startPos);
    this.scene.add(mesh);

    this.grenades.push({
      mesh,
      geom,
      mat,
      pos: startPos.clone(),
      vel: vel.clone(),
      fuse: 1.9
    });
  }

  _updateGrenades(dt) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vel.y -= 19 * dt;
      g.pos.addScaledVector(g.vel, dt);

      const floorY = this.mapScene.getHeightAt(g.pos.x, g.pos.z) + 0.16;
      if (g.pos.y <= floorY) {
        g.pos.y = floorY;
        g.vel.y = Math.abs(g.vel.y) * 0.42;
        g.vel.x *= 0.68;
        g.vel.z *= 0.68;
      }
      g.mesh.position.copy(g.pos);
      g.mesh.rotation.x += dt * 7;

      if (g.fuse <= 0) {
        this._detonateGrenade(g.pos);
        this.scene.remove(g.mesh);
        g.geom.dispose();
        g.mat.dispose();
        this.grenades.splice(i, 1);
      }
    }
  }

  _detonateGrenade(pos) {
    audioManager.playExplosion();
    this.impacts.push(spawnExplosionEffect(this.scene, pos));

    const blastRadius = 11.5;
    const distToPlayer = this.player.position.distanceTo(pos);
    if (distToPlayer < 25) {
      this.player.shakeAmount = Math.max(this.player.shakeAmount, 0.18 * (1 - distToPlayer / 25));
    }

    const myName = gameState.settings.playerName || gameState.selectedCharacter.name;
    let killsFromBlast = 0;

    for (const bot of this.botManager.bots) {
      if (!bot.alive) continue;
      const d = bot.pos.distanceTo(pos);
      if (d <= blastRadius) {
        const dmg = Math.round(95 * (1 - d / (blastRadius + 1.5)));
        const killed = this.botManager.damageBot(bot, dmg, myName, 'Frag Grenade');
        gameState.damageDealt += dmg;
        this._spawnDamageNumber(bot.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), dmg, dmg >= 70);
        if (killed) killsFromBlast++;
      }
    }

    if (gameState.mode === 'ONLINE') {
      for (const rp of this.remotePlayers.players.values()) {
        if (!rp.alive) continue;
        const d = rp.pos.distanceTo(pos);
        if (d <= blastRadius) {
          const dmg = Math.round(90 * (1 - d / (blastRadius + 1.5)));
          netClient.send({
            type: 'hit',
            targetId: rp.id,
            dmg,
            headshot: false,
            weaponName: 'Frag Grenade'
          });
          gameState.damageDealt += dmg;
          this._spawnDamageNumber(rp.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), dmg, false);
        }
      }
    }

    if (distToPlayer <= blastRadius * 0.75) {
      const selfDmg = Math.round(45 * (1 - distToPlayer / (blastRadius * 0.85)));
      if (selfDmg > 0) this.player.takeDamage(selfDmg, 'Frag Grenade', 'Self Blast');
    }

    if (killsFromBlast > 0) {
      this.player._registerKillBanner(false);
    }
    gameState.emit('hud');
  }

  _updateSafeZone(dt) {
    const z = gameState.zone;
    const phaseDef = ZONE_PHASES[Math.min(ZONE_PHASES.length - 1, z.phase - 1)];

    if (!z.shrinking) {
      z.timer -= dt;
      if (z.timer <= 0) {
        z.shrinking = true;
        z.targetRadius = phaseDef.targetRadius;
        z.timer = phaseDef.shrinkTime;
        gameState.banner = {
          title: `SAFE ZONE PHASE ${z.phase}`,
          sub: 'ZONE IS SHRINKING — MOVE INSIDE!',
          color: '#38bdf8',
          ttl: 2.6
        };
        gameState.emit('hud');
      }
    } else {
      const shrinkRate = (z.radius - z.targetRadius) / Math.max(0.5, z.timer);
      z.radius = Math.max(z.targetRadius, z.radius - shrinkRate * dt);
      z.timer -= dt;
      if (z.timer <= 0 || z.radius <= z.targetRadius + 0.5) {
        z.radius = z.targetRadius;
        z.shrinking = false;
        if (z.phase < ZONE_PHASES.length) {
          z.phase += 1;
          z.timer = ZONE_PHASES[z.phase - 1].wait;
        } else {
          z.timer = 99;
        }
      }
    }

    this.zoneWall.visible = true;
    this.zoneWall.position.set(z.centerX, 35, z.centerZ);
    this.zoneWall.scale.set(z.radius, 1, z.radius);

    // Check if player is outside safe zone
    const dist = Math.hypot(this.player.position.x - z.centerX, this.player.position.z - z.centerZ);
    const outside = dist > z.radius;
    if (outside !== z.outside) {
      z.outside = outside;
      gameState.emit('hud');
    }

    if (outside && this.player.alive) {
      this.zoneDmgAccum += phaseDef.dmgPerSec * dt;
      if (this.zoneDmgAccum >= 1) {
        const tick = Math.floor(this.zoneDmgAccum);
        this.zoneDmgAccum -= tick;
        this.player.takeDamage(tick, 'Safe Zone', 'Storm');
      }
    } else {
      this.zoneDmgAccum = 0;
    }

    // Bots also take storm damage if trapped outside
    for (const bot of this.botManager.bots) {
      if (!bot.alive) continue;
      const bd = Math.hypot(bot.pos.x - z.centerX, bot.pos.z - z.centerZ);
      if (bd > z.radius) {
        bot.hp -= phaseDef.dmgPerSec * 0.65 * dt;
        if (bot.hp <= 0) {
          this.botManager.damageBot(bot, 10, 'Safe Zone', 'Storm');
        }
      }
    }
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

  _clearMatchEntities() {
    for (const imp of this.impacts) imp.dispose();
    this.impacts = [];
    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
      g.geom.dispose();
      g.mat.dispose();
    }
    this.grenades = [];
    for (const gw of this.glooWalls) {
      this.scene.remove(gw.mesh);
      gw.geom.dispose();
      gw.mat.dispose();
    }
    this.glooWalls = [];
  }

  startMatch() {
    gameState.mode = 'SOLO';
    gameState.resetMatchStats();
    gameState.screen = 'PLAYING';
    this._clearMatchEntities();
    this.remotePlayers.clear();
    this.player.reset(60, 28);
    this.botManager.spawnBots(10);
    this.lootManager.spawnInitialLoot();
    this.airdropTimer = 16;
    gameState.aliveCount = this.botManager.getAliveCount() + 1;
    gameState.totalPlayers = gameState.aliveCount;
    gameState.banner = {
      title: 'PARACHUTE DROP!',
      sub: 'GLIDE WITH JOYSTICK / WASD • SHIFT TO DIVE FAST',
      color: '#38bdf8',
      ttl: 3.2
    };
    gameState.emit('screen');
    gameState.emit('hud');
  }

  startOnlineMatch(msg) {
    gameState.mode = 'ONLINE';
    gameState.resetMatchStats();
    gameState.screen = 'PLAYING';
    this._clearMatchEntities();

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
    this.zoneWall.visible = false;
    gameState.victory = victory;
    gameState.screen = 'RESULTS';
    audioManager.playMatchEnd(victory);
    gameState.emit('screen');
  }

  _spawnDamageNumber(worldPos, dmg, isHead) {
    if (!this.damageLayer) return;
    const el = document.createElement('div');
    el.className = `dmg-pop${isHead ? ' head' : ''}`;
    el.textContent = isHead ? `${dmg}! HEAD` : `${dmg}`;
    this.damageLayer.appendChild(el);
    this.damageNumbers.push({
      el,
      pos: worldPos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.3, 0)),
      life: 0.8,
      maxLife: 0.8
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
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].update(dt);
      if (this.impacts[i].life <= 0) {
        this.impacts[i].dispose();
        this.impacts.splice(i, 1);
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

    this.fpsFrames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      gameState.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    const isPortraitMobile = window.innerWidth <= 680 && window.innerHeight > window.innerWidth;
    if (gameState.screen === 'PLAYING' && !gameState.settingsOpen && !isPortraitMobile) {
      gameState.matchTime += dt;
      if (gameState.banner) {
        gameState.banner.ttl -= dt;
        if (gameState.banner.ttl <= 0) {
          gameState.banner = null;
          gameState.emit('hud');
        }
      }

      const remoteRef = gameState.mode === 'ONLINE' ? this.remotePlayers : null;
      this.player.update(dt, this.botManager, this.tracers, remoteRef);
      this.botManager.update(dt, this.player, this.tracers);
      this.lootManager.update(dt, this.player.position, this.input.interactQueued);
      this._updateGrenades(dt);
      this._updateGlooWalls(dt);
      this._updateSafeZone(dt);

      if (this.airdropTimer > 0) {
        this.airdropTimer -= dt;
        if (this.airdropTimer <= 0) {
          const z = gameState.zone;
          const ax = z.centerX + (Math.random() - 0.5) * 45;
          const az = z.centerZ + (Math.random() - 0.5) * 45;
          this.lootManager.spawnLoot(ax, az, 'airdrop');
          gameState.banner = {
            title: 'AIRDROP INCOMING!',
            sub: 'GOLDEN SUPPLY CRATE DROPPED NEAR SAFE ZONE',
            color: '#fde047',
            ttl: 2.8
          };
          gameState.emit('hud');
        }
      }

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
      this.zoneWall.visible = false;
      this.lobbyAngle += dt * 0.35;
      if (this.player?.rig) {
        this.player.rig.setParachute(false);
        this.player.rig.root.visible = true;
        this.player.rig.root.position.set(60, 2.4, -55);
        this.player.rig.root.rotation.set(0, Math.sin(this.lobbyAngle * 0.6) * 0.35, 0);
        this.player.rig.updatePose(dt, { speed: 0, stance: 'stand', aimPitch: 0.05, isMoving: false });
      }
      if (Math.abs(this.camera.fov - 56) > 0.2) {
        this.camera.fov = 56;
        this.camera.updateProjectionMatrix();
      }
      const cx = 60 + Math.sin(this.lobbyAngle * 0.4) * 1.4;
      const cz = -50.6;
      this.camera.position.set(cx, 4.1, cz);
      this.camera.lookAt(60, 3.65, -55);
    }

    this.renderer.render(this.scene, this.camera);
  }
}
