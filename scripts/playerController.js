import * as THREE from 'three';
import { createCharacterMesh } from '../prefabs/characterPrefab.js';
import { spawnTracer } from '../prefabs/weaponPrefab.js';
import { CHARACTERS, MEDICAL_ITEMS, worldToGrid } from './constants.js';
import { gameState } from './gameState.js';
import { audioManager } from './audio.js';
import { moveWithCollisions, raycastColliders } from './collision.js';

function dampFactor(speed, dt) {
  return 1 - Math.exp(-speed * dt);
}

export class PlayerController {
  constructor({
    scene,
    camera,
    mapScene,
    input,
    onHitTarget,
    onDamageNumber,
    onFirePing,
    onDamaged,
    onShootEvent,
    onHitRemotePlayer,
    onImpactBurst,
    onThrowGrenade,
    onDeployGlooWall,
    getExtraColliders
  }) {
    this.scene = scene;
    this.camera = camera;
    this.mapScene = mapScene;
    this.input = input;
    this.onHitTarget = onHitTarget;
    this.onDamageNumber = onDamageNumber;
    this.onFirePing = onFirePing;
    this.onDamaged = onDamaged;
    this.onShootEvent = onShootEvent;
    this.onHitRemotePlayer = onHitRemotePlayer;
    this.onImpactBurst = onImpactBurst;
    this.onThrowGrenade = onThrowGrenade;
    this.onDeployGlooWall = onDeployGlooWall;
    this.getExtraColliders = getExtraColliders;
    this.shakeAmount = 0;
    this.epAccum = 0;
    this.parachuting = false;

    this.position = new THREE.Vector3(60, 3, 28);
    this.velocityY = 0;
    this.velX = 0;
    this.velZ = 0;
    this.grounded = true;
    this.yaw = 0;
    this.pitch = 0.08;
    this.radius = 0.42;

    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.footstepTimer = 0;
    this.recoilPitch = 0;
    this.alive = true;

    // Smooth camera state
    this.smoothPivotHeight = 1.62;
    this.smoothShoulder = 0.62;
    this.smoothCamDist = 3.9;
    this.smoothCamPos = new THREE.Vector3(60, 5, 32);
    this.smoothLookTarget = new THREE.Vector3(60, 4, 10);
    this.cameraInitialized = false;

    this.rig = null;
    this._buildRig();
  }

  _buildRig() {
    if (this.rig) {
      this.scene.remove(this.rig.root);
    }
    const charDef = gameState.selectedCharacter;
    const variantIndex = Math.max(0, CHARACTERS.findIndex((c) => c.id === charDef.id));
    this.rig = createCharacterMesh({
      primaryColor: charDef.primaryColor,
      secondaryColor: charDef.secondaryColor,
      visorColor: charDef.visorColor,
      weaponId: gameState.activeWeaponSlot.id,
      isBot: false,
      variantIndex
    });
    this.rig.root.position.copy(this.position);
    this.scene.add(this.rig.root);
  }

  reset(spawnX = 60, spawnZ = 28, startInSky = true) {
    this._buildRig();
    const groundY = this.mapScene.getHeightAt(spawnX, spawnZ);
    this.parachuting = !!startInSky;
    gameState.parachuting = this.parachuting;
    this.position.set(spawnX, startInSky ? groundY + 56 : groundY, spawnZ);
    this.velocityY = 0;
    this.velX = 0;
    this.velZ = 0;
    this.grounded = !startInSky;
    this.yaw = 0;
    this.pitch = startInSky ? 0.28 : 0.05;
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.recoilPitch = 0;
    this.alive = true;
    this.epAccum = 0;
    this.smoothPivotHeight = 1.62;
    this.smoothShoulder = 0.62;
    this.smoothCamDist = startInSky ? 5.8 : 3.9;
    this.cameraInitialized = false;
    this.rig.setParachute(this.parachuting);
    this.rig.root.visible = true;
    this.rig.root.position.copy(this.position);
  }

  takeDamage(amount, attackerName = 'Bot', killerWeapon = 'Eliminated') {
    if (!this.alive) return;
    let remaining = amount;
    if (gameState.shieldActiveTimer > 0) {
      remaining *= 0.65; // Tara Aegis Barrier mitigation
    }
    if (gameState.armor > 0) {
      const absorbed = Math.min(gameState.armor, remaining * 0.45);
      gameState.armor = Math.max(0, Math.round(gameState.armor - absorbed));
      remaining -= absorbed;
    }
    gameState.hp = Math.max(0, Math.round(gameState.hp - remaining));
    this.rig.triggerHitFlash();
    if (this.onDamaged) this.onDamaged();
    gameState.emit('hud');

    if (gameState.hp <= 0) {
      this.alive = false;
      gameState.healing = null;
      gameState.scoped = false;
      gameState.victory = false;
      gameState.placement = Math.max(1, gameState.aliveCount);
      gameState.addKillFeed(attackerName, gameState.settings.playerName || gameState.selectedCharacter.name, killerWeapon, true);
      gameState.emit('player_died');
    }
  }

  startHeal(type = 'medkit') {
    if (!this.alive) return false;
    // If already healing same type, cancel
    if (gameState.healing) {
      gameState.healing = null;
      gameState.emit('hud');
      return false;
    }

    const itemDef = MEDICAL_ITEMS[type];
    if (!itemDef) return false;

    if (type === 'medkit') {
      if (gameState.medkits <= 0 || gameState.hp >= gameState.maxHp) return false;
    } else if (type === 'bandage') {
      if (gameState.bandages <= 0 || gameState.hp >= gameState.maxHp) return false;
    } else if (type === 'armorPlate') {
      if (gameState.armorPlates <= 0 || gameState.armor >= gameState.maxArmor) return false;
    }

    gameState.scoped = false;
    gameState.reloading = false;
    this.reloadTimer = 0;
    gameState.healing = {
      id: itemDef.id,
      name: itemDef.name,
      duration: itemDef.duration,
      remaining: itemDef.duration,
      progress: 0
    };
    gameState.emit('hud');
    return true;
  }

  triggerAbility() {
    if (!this.alive || gameState.abilityCooldown > 0) return false;
    const charDef = gameState.selectedCharacter;
    gameState.abilityCooldown = charDef.cooldown;
    audioManager.playAbility();

    if (charDef.id === 'mira') {
      // Pulse Mend: Instant +35 HP
      gameState.hp = Math.min(gameState.maxHp, gameState.hp + 35);
      audioManager.playHeal();
    } else if (charDef.id === 'veer') {
      // Tactical Surge: 4s high-speed dash & sprint boost
      gameState.surgeActiveTimer = 4.0;
    } else if (charDef.id === 'arjun') {
      // Tracker's Eye: reveal bots/players on minimap for 6s
      gameState.radarRevealTimer = 6.0;
    } else if (charDef.id === 'tara') {
      // Aegis Barrier: +35 armor & 6s damage reduction
      gameState.armor = Math.min(gameState.maxArmor, gameState.armor + 35);
      gameState.shieldActiveTimer = 6.0;
    }

    gameState.abilityActiveTimer = 4.0;
    gameState.emit('hud');
    return true;
  }

  update(dt, botManager, tracers, remoteManager = null) {
    if (!this.alive) return;

    this._updateTimers(dt);
    this._handleLook(dt, botManager, remoteManager);
    this._handleStanceAndSwitch();
    this._handleHealing(dt);
    this._handleMovement(dt);
    this._handleReload(dt);
    if (!this.parachuting) {
      this._handleShooting(dt, botManager, tracers, remoteManager);
    }
    this._updateCamera(dt);

    // Update current zone & grid for HUD
    const grid = worldToGrid(this.position.x, this.position.z);
    const zone = this.mapScene.getZoneAt(this.position.x, this.position.z);
    if (gameState.currentGrid !== grid || gameState.currentZoneName !== zone.name) {
      gameState.currentGrid = grid;
      gameState.currentZoneName = zone.name;
    }
  }

  _updateTimers(dt) {
    let changed = false;
    if (gameState.abilityCooldown > 0) {
      gameState.abilityCooldown = Math.max(0, gameState.abilityCooldown - dt);
      changed = true;
    }
    if (gameState.abilityActiveTimer > 0) {
      gameState.abilityActiveTimer = Math.max(0, gameState.abilityActiveTimer - dt);
    }
    if (gameState.radarRevealTimer > 0) {
      gameState.radarRevealTimer = Math.max(0, gameState.radarRevealTimer - dt);
    }
    if (gameState.shieldActiveTimer > 0) {
      gameState.shieldActiveTimer = Math.max(0, gameState.shieldActiveTimer - dt);
    }
    if (gameState.surgeActiveTimer > 0) {
      gameState.surgeActiveTimer = Math.max(0, gameState.surgeActiveTimer - dt);
    }
    if (gameState.spawnSafeTimer > 0 && !this.parachuting) {
      gameState.spawnSafeTimer = Math.max(0, gameState.spawnSafeTimer - dt);
      changed = true;
    }

    // Free Fire EP -> HP auto-regeneration when HP < Max HP
    if (gameState.hp > 0 && gameState.hp < gameState.maxHp && gameState.ep > 0) {
      this.epAccum += dt * 4.5;
      if (this.epAccum >= 1) {
        const healAmt = Math.min(Math.floor(this.epAccum), gameState.ep, gameState.maxHp - gameState.hp);
        if (healAmt > 0) {
          this.epAccum -= healAmt;
          gameState.ep -= healAmt;
          gameState.hp += healAmt;
          changed = true;
        }
      }
    } else {
      this.epAccum = 0;
    }

    if (changed && Math.floor((gameState.abilityCooldown + dt) * 2) !== Math.floor(gameState.abilityCooldown * 2)) {
      gameState.emit('hud');
    }
  }

  _handleLook(dt, botManager, remoteManager) {
    const { dx, dy } = this.input.consumeLookDelta();
    const scopePreset = gameState.activeScopePreset;
    const scopeMult = gameState.scoped ? scopePreset.sensMult : 1.0;
    const sens = 0.0028 * gameState.settings.sensitivity * scopeMult;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * sens, -0.78, 1.05);

    // Free Fire style soft Aim-Assist when scoping or firing
    if ((gameState.scoped || this.input.fireHeld) && !this.parachuting) {
      this._applySoftAimAssist(dt, botManager, remoteManager);
    }

    // Recover recoil smoothly
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, dampFactor(12, dt));
  }

  _applySoftAimAssist(dt, botManager, remoteManager) {
    const camPos = this.camera.position;
    const camDir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    let bestTarget = null;
    let bestDot = 0.992; // ~7.2 degree cone around crosshair

    const checkEntity = (pos) => {
      const targetPt = new THREE.Vector3(pos.x, pos.y + 1.25, pos.z);
      const toTarget = targetPt.clone().sub(camPos);
      const dist = toTarget.length();
      if (dist < 2 || dist > 110) return;
      toTarget.normalize();
      const dot = camDir.dot(toTarget);
      if (dot > bestDot) {
        bestDot = dot;
        bestTarget = targetPt;
      }
    };

    if (botManager) {
      for (const b of botManager.bots) {
        if (b.alive) checkEntity(b.pos);
      }
    }
    if (remoteManager) {
      for (const rp of remoteManager.players.values()) {
        if (rp.alive) checkEntity(rp.pos);
      }
    }

    if (bestTarget) {
      const dx = bestTarget.x - camPos.x;
      const dz = bestTarget.z - camPos.z;
      const desiredYaw = Math.atan2(-dx, -dz);
      let diff = ((desiredYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 6.5);
    }
  }

  _handleStanceAndSwitch() {
    if (this.input.crouchQueued) {
      gameState.stance = gameState.stance === 'crouch' ? 'stand' : 'crouch';
      gameState.emit('hud');
    }
    if (this.input.proneQueued) {
      gameState.stance = gameState.stance === 'prone' ? 'stand' : 'prone';
      gameState.emit('hud');
    }
    if (this.input.scopeToggleQueued) {
      if (gameState.healing) gameState.healing = null;
      gameState.scoped = !gameState.scoped;
      gameState.emit('hud');
    }
    if (this.input.cycleScopeQueued !== 0) {
      gameState.cycleScope(this.input.cycleScopeQueued);
    }
    if (this.input.healMedkitQueued) {
      if (!this.startHeal('medkit')) this.startHeal('bandage');
    }
    if (this.input.healBandageQueued) {
      this.startHeal('bandage');
    }
    if (this.input.armorPlateQueued) {
      this.startHeal('armorPlate');
    }
    if (this.input.abilityQueued) {
      this.triggerAbility();
    }
    if (this.input.grenadeQueued) {
      this._throwGrenade();
    }
    if (this.input.glooQueued) {
      this._deployGlooWall();
    }

    const sw = this.input.switchWeaponQueued;
    if (sw) {
      let nextIdx = gameState.activeWeaponIdx;
      if (sw === 'Digit1') nextIdx = 0;
      else if (sw === 'Digit2') nextIdx = 1;
      else if (sw === 'Digit3') nextIdx = 2;
      else nextIdx = (gameState.activeWeaponIdx + 1) % gameState.weapons.length;

      if (nextIdx !== gameState.activeWeaponIdx) {
        gameState.activeWeaponIdx = nextIdx;
        gameState.reloading = false;
        gameState.scoped = false;
        gameState.healing = null;
        this.reloadTimer = 0;
        this.rig.setWeapon(gameState.activeWeaponSlot.id);
        audioManager.playReload();
        gameState.emit('hud');
      }
    }
  }

  _handleHealing(dt) {
    const h = gameState.healing;
    if (!h) return;

    h.remaining -= dt;
    h.progress = Math.min(1, 1 - h.remaining / h.duration);

    if (h.remaining <= 0) {
      const def = MEDICAL_ITEMS[h.id];
      if (def) {
        if (h.id === 'medkit' && gameState.medkits > 0) {
          gameState.medkits -= 1;
          gameState.hp = Math.min(gameState.maxHp, gameState.hp + def.healHp);
        } else if (h.id === 'bandage' && gameState.bandages > 0) {
          gameState.bandages -= 1;
          gameState.hp = Math.min(gameState.maxHp, gameState.hp + def.healHp);
        } else if (h.id === 'armorPlate' && gameState.armorPlates > 0) {
          gameState.armorPlates -= 1;
          gameState.armor = Math.min(gameState.maxArmor, gameState.armor + def.healArmor);
        }
      }
      gameState.healing = null;
      audioManager.playHeal();
      gameState.emit('hud');
    }
  }

  _handleMovement(dt) {
    const move = this.input.getMoveVector();
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    if (this.parachuting) {
      const glideSpeed = 14.5;
      const forwardBoost = Math.max(0.25, move.y);
      const targetVelX = (forwardX * forwardBoost + rightX * move.x) * glideSpeed;
      const targetVelZ = (forwardZ * forwardBoost + rightZ * move.x) * glideSpeed;
      const accel = dampFactor(8, dt);
      this.velX = THREE.MathUtils.lerp(this.velX, targetVelX, accel);
      this.velZ = THREE.MathUtils.lerp(this.velZ, targetVelZ, accel);

      const groundY = moveWithCollisions(
        this.position,
        this.velX * dt,
        this.velZ * dt,
        this.radius,
        1.85,
        this.mapScene.colliders,
        (x, z) => this.mapScene.getHeightAt(x, z)
      );

      const diveFast = this.input.isSprinting() || this.input.keys.has('Space');
      this.position.y -= (diveFast ? 22 : 11.5) * dt;
      if (this.position.y <= groundY) {
        this.position.y = groundY;
        this.velocityY = 0;
        this.grounded = true;
        this.parachuting = false;
        gameState.parachuting = false;
        gameState.spawnSafeTimer = 6.0; // 6s landing & loot grace
        this.rig.setParachute(false);
        audioManager.playAbility();
        gameState.emit('hud');
      }
      this.rig.root.position.copy(this.position);
      this.rig.root.rotation.y = this.yaw + Math.PI;
      this.rig.updatePose(dt, { speed: 0, stance: 'stand', aimPitch: this.pitch, isMoving: false });
      return;
    }

    const wantsSprint =
      this.input.isSprinting() &&
      move.y > 0.25 &&
      gameState.stance === 'stand' &&
      !gameState.scoped &&
      !gameState.healing;
    gameState.sprinting = wantsSprint;

    let stanceSpeed =
      gameState.stance === 'prone'
        ? 2.5
        : gameState.stance === 'crouch'
        ? 4.8
        : gameState.scoped
        ? 4.8
        : wantsSprint
        ? 10.4
        : 7.8;

    if (gameState.healing) stanceSpeed *= 0.45;
    if (gameState.surgeActiveTimer > 0) stanceSpeed *= 1.4;

    const targetBloom = wantsSprint ? 10 : move.magnitude > 0.1 ? 5 : gameState.stance === 'crouch' ? -2 : 0;
    gameState.crosshairBloom = THREE.MathUtils.lerp(gameState.crosshairBloom, targetBloom, dampFactor(12, dt));

    const targetVelX = (forwardX * move.y + rightX * move.x) * stanceSpeed;
    const targetVelZ = (forwardZ * move.y + rightZ * move.x) * stanceSpeed;

    // Smooth acceleration & deceleration
    const accel = dampFactor(16, dt);
    this.velX = THREE.MathUtils.lerp(this.velX, targetVelX, accel);
    this.velZ = THREE.MathUtils.lerp(this.velZ, targetVelZ, accel);

    const allColliders = this.getExtraColliders
      ? this.mapScene.colliders.concat(this.getExtraColliders())
      : this.mapScene.colliders;

    const charHeight = gameState.stance === 'prone' ? 0.65 : gameState.stance === 'crouch' ? 1.25 : 1.85;
    const groundY = moveWithCollisions(
      this.position,
      this.velX * dt,
      this.velZ * dt,
      this.radius,
      charHeight,
      allColliders,
      (x, z) => this.mapScene.getHeightAt(x, z)
    );

    // Jump & gravity
    if (this.input.jumpQueued && this.grounded) {
      if (gameState.stance !== 'stand') {
        gameState.stance = 'stand';
        gameState.emit('hud');
      } else {
        this.velocityY = 7.4;
        this.grounded = false;
      }
    }

    this.velocityY -= 21 * dt;
    this.position.y += this.velocityY * dt;

    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocityY = 0;
      this.grounded = true;
    } else if (this.position.y > groundY + 0.15) {
      this.grounded = false;
    }

    // Footstep sound
    const actualSpeed = Math.hypot(this.velX, this.velZ);
    const isMoving = actualSpeed > 0.6 && this.grounded;
    if (isMoving) {
      this.footstepTimer -= dt * (actualSpeed / 6);
      if (this.footstepTimer <= 0) {
        audioManager.playFootstep();
        this.footstepTimer = 0.36;
      }
    }

    // Rotate character to match camera facing (TPP shooter style)
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw + Math.PI;
    this.rig.updatePose(dt, {
      speed: actualSpeed,
      stance: gameState.stance,
      aimPitch: this.pitch,
      isMoving
    });
  }

  _handleReload(dt) {
    const slot = gameState.activeWeaponSlot;
    const def = gameState.activeWeaponDef;

    if (
      (this.input.reloadQueued || (slot.ammo === 0 && !gameState.reloading)) &&
      !gameState.reloading &&
      slot.ammo < def.magSize &&
      slot.reserve > 0
    ) {
      gameState.healing = null;
      gameState.reloading = true;
      this.reloadTimer = def.reloadTime;
      audioManager.playReload();
      gameState.emit('hud');
    }

    if (gameState.reloading) {
      this.reloadTimer -= dt;
      gameState.reloadProgress = Math.max(0, 1 - this.reloadTimer / def.reloadTime);
      if (this.reloadTimer <= 0) {
        const needed = def.magSize - slot.ammo;
        const take = Math.min(needed, slot.reserve);
        slot.ammo += take;
        slot.reserve -= take;
        gameState.reloading = false;
        gameState.reloadProgress = 0;
        gameState.emit('hud');
      }
    }
  }

  _handleShooting(dt, botManager, tracers, remoteManager) {
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (gameState.reloading) return;

    const def = gameState.activeWeaponDef;
    const slot = gameState.activeWeaponSlot;

    const allColliders = this.getExtraColliders
      ? this.mapScene.colliders.concat(this.getExtraColliders())
      : this.mapScene.colliders;

    // Auto-fire check: raycast center crosshair against bots and online players
    let autoTrigger = false;
    if (gameState.settings.autoFire) {
      const aimRay = this._getCameraAimRay(0);
      const botTarget = botManager ? botManager.raycastBots(aimRay.origin, aimRay.dir, def.range) : null;
      const remoteTarget = remoteManager ? remoteManager.raycastPlayers(aimRay.origin, aimRay.dir, def.range) : null;
      const targetHit =
        botTarget && remoteTarget
          ? botTarget.dist <= remoteTarget.dist
            ? botTarget
            : remoteTarget
          : botTarget || remoteTarget;

      if (targetHit) {
        const wallDist = raycastColliders(aimRay.origin, aimRay.dir, targetHit.dist, allColliders);
        if (wallDist === null) autoTrigger = true;
      }
    }

    const wantsFire = def.automatic
      ? this.input.fireHeld || autoTrigger
      : this.input.fireJustPressed || autoTrigger;

    if (!wantsFire || this.fireCooldown > 0) return;
    if (slot.ammo <= 0) return;

    if (gameState.healing) {
      gameState.healing = null;
    }

    slot.ammo -= 1;
    this.fireCooldown = def.fireRate;
    const recoilScale = gameState.scoped ? 0.72 : 1.0;
    this.recoilPitch = Math.min(
      0.14,
      this.recoilPitch + (def.id === 'trishul' ? 0.055 : 0.012) * recoilScale
    );
    this.shakeAmount = Math.min(0.14, this.shakeAmount + (def.id === 'trishul' || def.id === 'gada' ? 0.09 : 0.028));
    gameState.crosshairBloom = Math.min(18, gameState.crosshairBloom + (def.id === 'trishul' ? 12 : 4));
    this.rig.triggerMuzzleFlash();
    audioManager.playGunshot(def.id, 0.36);
    if (this.onFirePing) this.onFirePing(this.position.x, this.position.z);

    const muzzlePos = this.rig.getMuzzleWorldPosition(new THREE.Vector3());
    const stanceAccuracy = gameState.stance === 'prone' ? 0.45 : gameState.stance === 'crouch' ? 0.6 : 1.0;
    const spread = (gameState.scoped ? def.adsSpread : def.spread) * stanceAccuracy;
    const dmgPerPellet = def.damage / def.pellets;
    const myName = gameState.settings.playerName || gameState.selectedCharacter.name;
    let lastEndPoint = null;

    for (let p = 0; p < def.pellets; p++) {
      const ray = this._getCameraAimRay(spread);
      const wallDist = raycastColliders(ray.origin, ray.dir, def.range, allColliders);
      const maxCheckDist = wallDist !== null ? wallDist : def.range;

      const botHit = botManager ? botManager.raycastBots(ray.origin, ray.dir, maxCheckDist) : null;
      const remoteHit = remoteManager ? remoteManager.raycastPlayers(ray.origin, ray.dir, maxCheckDist) : null;

      let chosen = null;
      let hitKind = null;
      if (botHit && remoteHit) {
        if (botHit.dist <= remoteHit.dist) {
          chosen = botHit;
          hitKind = 'bot';
        } else {
          chosen = remoteHit;
          hitKind = 'remote';
        }
      } else if (botHit) {
        chosen = botHit;
        hitKind = 'bot';
      } else if (remoteHit) {
        chosen = remoteHit;
        hitKind = 'remote';
      }

      let endPoint;
      if (chosen) {
        endPoint = ray.origin.clone().addScaledVector(ray.dir, chosen.dist);
        const isHeadshot = chosen.isHeadshot;
        const dmg = Math.round(dmgPerPellet * (isHeadshot ? 2.35 : 1.0));
        gameState.damageDealt += dmg;

        if (hitKind === 'bot') {
          const killed = botManager.damageBot(chosen.bot, dmg, myName, def.name);
          if (isHeadshot) audioManager.playHeadshot();
          else audioManager.playHitMarker(killed);
          if (this.onHitTarget) this.onHitTarget(killed);
          if (killed) this._registerKillBanner(isHeadshot);
        } else if (hitKind === 'remote') {
          const wouldKill = chosen.player.hp - dmg <= 0;
          if (isHeadshot) audioManager.playHeadshot();
          else audioManager.playHitMarker(wouldKill);
          if (this.onHitTarget) this.onHitTarget(wouldKill);
          if (wouldKill) this._registerKillBanner(isHeadshot);
          if (this.onHitRemotePlayer) {
            this.onHitRemotePlayer(chosen.player.id, dmg, isHeadshot, def.name);
          }
        }
        if (this.onImpactBurst) this.onImpactBurst(endPoint, isHeadshot ? 0xff2222 : 0xff5a4e, isHeadshot ? 0.72 : 0.52);
        if (this.onDamageNumber) this.onDamageNumber(endPoint, dmg, isHeadshot);
      } else {
        endPoint = ray.origin.clone().addScaledVector(ray.dir, maxCheckDist);
        if (wallDist !== null && this.onImpactBurst) {
          this.onImpactBurst(endPoint, 0xffe4a0, 0.35);
        }
      }

      lastEndPoint = endPoint;
      tracers.push(spawnTracer(this.scene, muzzlePos.clone(), endPoint, 0xffd166));
    }

    if (this.onShootEvent && lastEndPoint) {
      this.onShootEvent(muzzlePos, lastEndPoint, def.id);
    }

    gameState.emit('hud');
  }

  _getCameraAimRay(spread = 0) {
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    if (spread > 0) {
      dir.x += (Math.random() - 0.5) * spread * 2;
      dir.y += (Math.random() - 0.5) * spread * 2;
      dir.z += (Math.random() - 0.5) * spread * 2;
      dir.normalize();
    }
    return { origin: this.camera.position.clone(), dir };
  }

  _updateCamera(dt) {
    const scopePreset = gameState.activeScopePreset;
    const isSniperLens = gameState.scoped && scopePreset.sniperLens;

    // Hide character rig when looking through optical sniper/4x+ lens so helmet never blocks view
    this.rig.root.visible = this.alive && !isSniperLens;

    const targetFov = gameState.scoped ? scopePreset.fov : gameState.sprinting ? 71 : 66;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dampFactor(16, dt));
      this.camera.updateProjectionMatrix();
    }

    const targetPivotHeight =
      gameState.stance === 'prone' ? 0.6 : gameState.stance === 'crouch' ? 1.15 : 1.62;
    const targetShoulder = isSniperLens ? 0.0 : gameState.scoped ? 0.36 : 0.62;
    const targetCamDist = this.parachuting ? 5.6 : isSniperLens ? 0.35 : gameState.scoped ? 1.75 : 3.9;

    const camSmooth = dampFactor(16, dt);
    this.smoothPivotHeight = THREE.MathUtils.lerp(this.smoothPivotHeight, targetPivotHeight, camSmooth);
    this.smoothShoulder = THREE.MathUtils.lerp(this.smoothShoulder, targetShoulder, camSmooth);
    this.smoothCamDist = THREE.MathUtils.lerp(this.smoothCamDist, targetCamDist, camSmooth);

    const totalPitch = THREE.MathUtils.clamp(this.pitch - this.recoilPitch, -0.8, 1.1);
    const pivot = new THREE.Vector3(
      this.position.x,
      this.position.y + this.smoothPivotHeight,
      this.position.z
    );

    const backDir = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(totalPitch),
      Math.sin(totalPitch),
      Math.cos(this.yaw) * Math.cos(totalPitch)
    ).normalize();

    const rightVec = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const desiredCamPos = pivot
      .clone()
      .addScaledVector(rightVec, this.smoothShoulder)
      .addScaledVector(backDir, this.smoothCamDist);

    // Prevent camera from clipping through terrain or walls
    if (!isSniperLens) {
      const dirToCam = desiredCamPos.clone().sub(pivot);
      const desiredLen = dirToCam.length();
      if (desiredLen > 0.01) {
        dirToCam.normalize();
        const wallHit = raycastColliders(pivot, dirToCam, desiredLen, this.mapScene.colliders);
        if (wallHit !== null) {
          desiredCamPos.copy(pivot).addScaledVector(dirToCam, Math.max(0.45, wallHit - 0.25));
        }
      }
    }

    const minTerrainY = this.mapScene.getHeightAt(desiredCamPos.x, desiredCamPos.z) + 0.45;
    if (desiredCamPos.y < minTerrainY) desiredCamPos.y = minTerrainY;

    const desiredLook = pivot
      .clone()
      .addScaledVector(rightVec, this.smoothShoulder * 0.65)
      .addScaledVector(backDir, -24);

    if (!this.cameraInitialized) {
      this.smoothCamPos.copy(desiredCamPos);
      this.smoothLookTarget.copy(desiredLook);
      this.cameraInitialized = true;
    } else {
      const posLerp = dampFactor(26, dt);
      this.smoothCamPos.lerp(desiredCamPos, posLerp);
      this.smoothLookTarget.lerp(desiredLook, posLerp);
    }

    this.camera.position.copy(this.smoothCamPos);
    if (this.shakeAmount > 0.001) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmount;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmount;
      this.shakeAmount = THREE.MathUtils.lerp(this.shakeAmount, 0, dampFactor(18, dt));
    }
    this.camera.lookAt(this.smoothLookTarget);
  }

  _registerKillBanner(isHeadshot) {
    const now = performance.now();
    if (now - gameState.lastKillTime < 9000) {
      gameState.killStreak += 1;
    } else {
      gameState.killStreak = 1;
    }
    gameState.lastKillTime = now;

    const labels = ['', 'ELIMINATED!', 'DOUBLE KILL!', 'TRIPLE KILL!', 'MEGA KILL!', 'UNSTOPPABLE!'];
    const title = labels[Math.min(labels.length - 1, gameState.killStreak)] || 'UNSTOPPABLE!';
    gameState.banner = {
      title,
      sub: isHeadshot ? 'HEADSHOT BONUS' : `${gameState.kills} TOTAL KILLS`,
      color: isHeadshot ? '#ff4d4d' : '#ffb347',
      ttl: 2.1
    };
    audioManager.playKillBanner();
    gameState.emit('hud');
  }

  _throwGrenade() {
    if (!this.alive || this.parachuting || gameState.grenades <= 0 || !this.onThrowGrenade) return;
    gameState.grenades -= 1;
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    const startPos = this.position.clone().add(new THREE.Vector3(0, 1.55, 0)).addScaledVector(dir, 0.6);
    const velocity = dir.multiplyScalar(18).add(new THREE.Vector3(0, 6.2, 0));
    this.onThrowGrenade(startPos, velocity);
    gameState.emit('hud');
  }

  _deployGlooWall() {
    if (!this.alive || this.parachuting || gameState.glooWalls <= 0 || !this.onDeployGlooWall) return;
    gameState.glooWalls -= 1;
    const forwardX = -Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const wallPos = new THREE.Vector3(
      this.position.x + forwardX * 2.8,
      this.mapScene.getHeightAt(this.position.x + forwardX * 2.8, this.position.z + forwardZ * 2.8),
      this.position.z + forwardZ * 2.8
    );
    this.onDeployGlooWall(wallPos, this.yaw);
    audioManager.playAbility();
    gameState.emit('hud');
  }
}
