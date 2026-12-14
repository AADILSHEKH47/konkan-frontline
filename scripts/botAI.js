import * as THREE from 'three';
import { createCharacterMesh } from '../prefabs/characterPrefab.js';
import { spawnTracer } from '../prefabs/weaponPrefab.js';
import { MAP_ZONES, PROTOTYPE_BOT_COUNT, WEAPONS } from './constants.js';
import { gameState } from './gameState.js';
import { audioManager } from './audio.js';
import { moveWithCollisions, raycastColliders } from './collision.js';

const BOT_NAMES = [
  'Aarav_FF', 'Rohan_OP', 'Neha_Sniper', 'Vikram_Pro', 'Zoya_99',
  'Dev_Clutch', 'Asha_MVP', 'Kiran_X', 'Samar_47', 'Isha_King'
];

const BOT_OUTFITS = [
  { primary: 0xc0392b, secondary: 0x1e293b, accent: 0xfacc15 },
  { primary: 0x2563eb, secondary: 0x0f172a, accent: 0x38bdf8 },
  { primary: 0x16a34a, secondary: 0x1e293b, accent: 0xfbbf24 },
  { primary: 0x9333ea, secondary: 0x1f2937, accent: 0xf472b6 },
  { primary: 0xea580c, secondary: 0x27272a, accent: 0xfef08a }
];

const BOT_WEAPONS = ['vayu', 'bijli', 'gada', 'chakra'];

export class BotManager {
  constructor({ scene, mapScene, onFirePing, onBotEliminated, getExtraColliders }) {
    this.scene = scene;
    this.mapScene = mapScene;
    this.onFirePing = onFirePing;
    this.onBotEliminated = onBotEliminated;
    this.getExtraColliders = getExtraColliders;
    this.bots = [];
  }

  clear() {
    for (const bot of this.bots) {
      this.scene.remove(bot.rig.root);
    }
    this.bots = [];
  }

  spawnBots(count = PROTOTYPE_BOT_COUNT) {
    this.clear();

    // Spread bots across the 8 Konkan sectors (safe distance from player's landing zone)
    const spawnCoords = [
      { x: 60, z: -135 },  // North side of Central Bridge
      { x: 145, z: -30 },  // East riverbank
      { x: -35, z: -45 },  // West riverbank
      { x: 115, z: 115 },  // Industrial Plant
      { x: 245, z: -210 }, // Port City approach
      { x: 320, z: 110 },  // Airfield
      { x: -175, z: 265 }, // Mountain Base
      { x: -270, z: 210 }, // Jungle Ruins
      { x: -30, z: -310 }, // Fishing Village
      { x: -290, z: -160 } // Desert Outpost
    ];

    for (let i = 0; i < count; i++) {
      const pt = spawnCoords[i % spawnCoords.length];
      const weaponId = BOT_WEAPONS[i % BOT_WEAPONS.length];
      const y = this.mapScene.getHeightAt(pt.x, pt.z);

      const outfit = BOT_OUTFITS[i % BOT_OUTFITS.length];
      const rig = createCharacterMesh({
        primaryColor: outfit.primary,
        secondaryColor: outfit.secondary,
        visorColor: outfit.accent,
        weaponId,
        isBot: true,
        variantIndex: i
      });
      rig.root.position.set(pt.x, y, pt.z);
      this.scene.add(rig.root);

      const zoneCenter = MAP_ZONES[i % MAP_ZONES.length].center;
      this.bots.push({
        id: i,
        name: BOT_NAMES[i % BOT_NAMES.length],
        weaponId,
        hp: 100,
        alive: true,
        pos: new THREE.Vector3(pt.x, y, pt.z),
        velY: 0,
        stance: 'stand',
        actionTimer: 1.5 + Math.random() * 2,
        yaw: Math.random() * Math.PI * 2,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.5,
        fireCooldown: 0.9 + Math.random() * 0.8,
        spottedTarget: null,
        waypoint: new THREE.Vector3(
          zoneCenter.x + (Math.random() - 0.5) * 45,
          0,
          zoneCenter.z + (Math.random() - 0.5) * 45
        ),
        rig
      });
    }
  }

  /**
   * Raycast ray(origin, dir) against all alive bot body/head hit capsules.
   */
  raycastBots(origin, dir, maxDist) {
    let best = null;
    let bestDist = maxDist;

    for (const bot of this.bots) {
      if (!bot.alive) continue;

      // Body sphere-cylinder approximation (center y+1.0, radius 0.48) + head (y+1.66, radius 0.28)
      const headCenter = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.66, bot.pos.z);
      const bodyCenter = new THREE.Vector3(bot.pos.x, bot.pos.y + 1.0, bot.pos.z);

      const headHit = intersectRaySphere(origin, dir, headCenter, 0.29);
      if (headHit !== null && headHit < bestDist) {
        bestDist = headHit;
        best = { bot, dist: headHit, isHeadshot: true };
        continue;
      }

      const bodyHit = intersectRaySphere(origin, dir, bodyCenter, 0.58);
      if (bodyHit !== null && bodyHit < bestDist) {
        bestDist = bodyHit;
        best = { bot, dist: bodyHit, isHeadshot: false };
      }
    }

    return best;
  }

  damageBot(bot, amount, killerName, weaponName) {
    if (!bot.alive) return false;
    bot.hp -= amount;
    bot.rig.triggerHitFlash();

    if (bot.hp <= 0) {
      bot.hp = 0;
      bot.alive = false;
      bot.rig.root.rotation.x = Math.PI / 2;
      bot.rig.root.position.y += 0.25;
      setTimeout(() => {
        if (!bot.alive) bot.rig.root.visible = false;
      }, 1500);

      const myName = gameState.settings.playerName || gameState.selectedCharacter.name;
      const playerKilled = killerName === myName || killerName === gameState.selectedCharacter.name;
      if (playerKilled) gameState.kills += 1;

      if (this.onBotEliminated) {
        this.onBotEliminated(bot);
      }

      gameState.aliveCount = Math.max(1, this.getAliveCount() + (gameState.hp > 0 ? 1 : 0));
      gameState.addKillFeed(killerName, bot.name, weaponName, playerKilled);
      gameState.emit('hud');

      // Check victory (in ONLINE mode, server/GameScene handles full match victory)
      if (gameState.mode !== 'ONLINE' && this.getAliveCount() === 0 && gameState.hp > 0) {
        gameState.victory = true;
        gameState.placement = 1;
        gameState.emit('match_won');
      }
      return true;
    }
    return false;
  }

  getAliveCount() {
    let count = 0;
    for (const b of this.bots) if (b.alive) count++;
    return count;
  }

  update(dt, player, tracers) {
    // Do not shoot player while skydiving or during initial safe-landing grace period
    const canTargetPlayer = player.alive && !player.parachuting && gameState.spawnSafeTimer <= 0;
    const playerTarget = canTargetPlayer
      ? new THREE.Vector3(player.position.x, player.position.y + 1.25, player.position.z)
      : null;

    const stealthRadius =
      gameState.stance === 'prone' ? 24 : gameState.stance === 'crouch' ? 40 : 68;

    for (const bot of this.bots) {
      if (!bot.alive) continue;

      if (bot.fireCooldown > 0) bot.fireCooldown -= dt;
      bot.strafeTimer -= dt;
      if (bot.strafeTimer <= 0) {
        bot.strafeDir *= -1;
        bot.strafeTimer = 1.2 + Math.random() * 1.8;
      }

      // Find nearest visible enemy (respecting stealth stance & Gloo Wall cover)
      let targetPos = null;
      let targetEntity = null; // 'player' or bot ref
      let nearestDist = stealthRadius;

      if (playerTarget) {
        const dPlayer = bot.pos.distanceTo(player.position);
        if (dPlayer < nearestDist && this._hasLineOfSight(bot.pos, playerTarget)) {
          nearestDist = dPlayer;
          targetPos = playerTarget;
          targetEntity = 'player';
        }
      }

      // Check other bots occasionally for organic BR skirmishes
      for (const other of this.bots) {
        if (other === bot || !other.alive) continue;
        const dOther = bot.pos.distanceTo(other.pos);
        if (dOther < Math.min(nearestDist, 65)) {
          const otherAim = new THREE.Vector3(other.pos.x, other.pos.y + 1.25, other.pos.z);
          if (this._hasLineOfSight(bot.pos, otherAim)) {
            nearestDist = dOther;
            targetPos = otherAim;
            targetEntity = other;
          }
        }
      }

      let moveX = 0;
      let moveZ = 0;
      let speed = 4.5;

      if (targetPos && targetEntity) {
        if (bot.spottedTarget !== targetEntity) {
          bot.spottedTarget = targetEntity;
          bot.fireCooldown = Math.max(bot.fireCooldown, 0.75); // Fair human reaction time
        }
        const toTarget = new THREE.Vector3().subVectors(targetPos, bot.pos);
        bot.yaw = Math.atan2(-toTarget.x, -toTarget.z);

        // Dynamic human combat actions (occasional strafe jump or crouch peek)
        bot.actionTimer -= dt;
        if (bot.actionTimer <= 0) {
          bot.actionTimer = 1.4 + Math.random() * 2.2;
          const r = Math.random();
          if (r < 0.28 && bot.velY === 0) {
            bot.velY = 6.5;
            bot.stance = 'stand';
          } else if (r < 0.55) {
            bot.stance = 'crouch';
          } else {
            bot.stance = 'stand';
          }
        }

        // Strafe & maintain comfortable combat distance (~18m)
        const forwardX = -Math.sin(bot.yaw);
        const forwardZ = -Math.cos(bot.yaw);
        const rightX = Math.cos(bot.yaw);
        const rightZ = -Math.sin(bot.yaw);

        const combatSpeed = bot.stance === 'crouch' ? 3.2 : 5.4;
        const approach = nearestDist > 26 ? 0.75 : nearestDist < 12 ? -0.5 : 0;
        moveX = (forwardX * approach + rightX * bot.strafeDir * 0.8) * combatSpeed;
        moveZ = (forwardZ * approach + rightZ * bot.strafeDir * 0.8) * combatSpeed;

        // Fire burst at target
        if (bot.fireCooldown <= 0) {
          this._fireAtTarget(bot, targetEntity, targetPos, player, tracers);
        }
      } else {
        bot.spottedTarget = null;
        bot.stance = 'stand';
        // If outside safe zone, sprint back toward safe zone center
        const z = gameState.zone;
        const distFromZone = Math.hypot(bot.pos.x - z.centerX, bot.pos.z - z.centerZ);
        if (distFromZone > z.radius - 10) {
          bot.waypoint.set(
            z.centerX + (Math.random() - 0.5) * Math.max(20, z.radius * 0.4),
            0,
            z.centerZ + (Math.random() - 0.5) * Math.max(20, z.radius * 0.4)
          );
          speed = 6.2;
        }

        // Patrol toward waypoint (slowly drifting inward toward Safe Zone)
        const dx = bot.waypoint.x - bot.pos.x;
        const dz = bot.waypoint.z - bot.pos.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 4) {
          bot.waypoint.set(
            THREE.MathUtils.lerp(bot.pos.x, z.centerX, 0.45) + (Math.random() - 0.5) * 65,
            0,
            THREE.MathUtils.lerp(bot.pos.z, z.centerZ, 0.45) + (Math.random() - 0.5) * 65
          );
        } else {
          bot.yaw = Math.atan2(-dx, -dz);
          moveX = (dx / dist) * speed * 0.85;
          moveZ = (dz / dist) * speed * 0.85;
        }
      }

      const groundY = moveWithCollisions(
        bot.pos,
        moveX * dt,
        moveZ * dt,
        0.42,
        1.8,
        this.mapScene.colliders,
        (x, z) => this.mapScene.getHeightAt(x, z)
      );

      bot.velY -= 21 * dt;
      bot.pos.y += bot.velY * dt;
      if (bot.pos.y <= groundY) {
        bot.pos.y = groundY;
        bot.velY = 0;
      }

      bot.rig.root.position.copy(bot.pos);
      bot.rig.root.rotation.y = bot.yaw + Math.PI;
      bot.rig.updatePose(dt, {
        speed: Math.hypot(moveX, moveZ),
        stance: bot.stance || 'stand',
        aimPitch: 0,
        isMoving: Math.hypot(moveX, moveZ) > 0.4 && bot.velY === 0
      });
    }
  }

  _hasLineOfSight(fromPos, targetPos) {
    const origin = new THREE.Vector3(fromPos.x, fromPos.y + 1.45, fromPos.z);
    const dir = new THREE.Vector3().subVectors(targetPos, origin);
    const dist = dir.length();
    if (dist < 0.5) return true;
    dir.normalize();
    const colliders = this.getExtraColliders
      ? this.mapScene.colliders.concat(this.getExtraColliders())
      : this.mapScene.colliders;
    const hit = raycastColliders(origin, dir, dist, colliders);
    return hit === null;
  }

  _fireAtTarget(bot, targetEntity, targetPos, player, tracers) {
    const def = WEAPONS[bot.weaponId] || WEAPONS.vayu;
    bot.fireCooldown = Math.max(0.45, def.fireRate * 3.8) + Math.random() * 0.4;
    bot.rig.triggerMuzzleFlash();

    const origin = bot.rig.getMuzzleWorldPosition(new THREE.Vector3());
    const dist = origin.distanceTo(targetPos);
    if (dist < 110) {
      audioManager.playGunshot(bot.weaponId, Math.max(0.05, 0.22 * (1 - dist / 110)));
    }
    if (this.onFirePing) this.onFirePing(bot.pos.x, bot.pos.z);

    // Fair tactical accuracy (crouching/cover reduces hit chance; reaction is rewarded)
    const stanceMult = targetEntity === 'player' && gameState.stance !== 'stand' ? 0.65 : 1.0;
    const hitChance = Math.max(0.14, (0.44 - dist * 0.0045) * stanceMult);
    const hit = Math.random() < hitChance;

    const endPoint = targetPos.clone();
    if (!hit) {
      endPoint.x += (Math.random() - 0.5) * 3.6;
      endPoint.y += (Math.random() - 0.5) * 2.0;
      endPoint.z += (Math.random() - 0.5) * 3.6;
    }

    tracers.push(spawnTracer(this.scene, origin, endPoint, 0xff7b54));

    if (hit) {
      const dmg = Math.max(4, Math.round(def.damage * 0.28));
      if (targetEntity === 'player') {
        player.takeDamage(dmg, bot.name);
      } else if (targetEntity && targetEntity.alive) {
        this.damageBot(targetEntity, dmg, bot.name, def.name);
      }
    }
  }
}

function intersectRaySphere(origin, dir, center, radius) {
  const ocX = origin.x - center.x;
  const ocY = origin.y - center.y;
  const ocZ = origin.z - center.z;
  const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}
