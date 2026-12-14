import * as THREE from 'three';
import { createCharacterMesh } from '../prefabs/characterPrefab.js';
import { CHARACTERS } from './constants.js';

function intersectRaySphere(origin, dir, center, radius) {
  const oc = origin.clone().sub(center);
  const b = oc.dot(dir);
  const c = oc.dot(oc) - radius * radius;
  const disc = b * b - c;
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Renders & smoothly interpolates remote online players.
 */
export class RemotePlayerManager {
  constructor(scene) {
    this.scene = scene;
    this.players = new Map();
  }

  clear() {
    for (const rp of this.players.values()) {
      this.scene.remove(rp.rig.root);
    }
    this.players.clear();
  }

  syncRoster(roster, myId, spawns = {}) {
    this.clear();
    for (const p of roster) {
      if (p.id === myId) continue;
      const sp = spawns[p.id] || { x: 60, z: -60 };
      this.upsertPlayer({
        id: p.id,
        name: p.name,
        charId: p.charId,
        x: sp.x,
        y: 2,
        z: sp.z,
        yaw: 0,
        pitch: 0,
        stance: 'stand',
        weaponId: 'vayu',
        hp: 100,
        alive: true
      });
    }
  }

  upsertPlayer(data) {
    let rp = this.players.get(data.id);
    if (!rp) {
      const charDef = CHARACTERS.find((c) => c.id === data.charId) || CHARACTERS[1];
      const variantIndex = Math.max(0, CHARACTERS.findIndex((c) => c.id === charDef.id));
      const rig = createCharacterMesh({
        primaryColor: charDef.primaryColor,
        secondaryColor: charDef.secondaryColor,
        visorColor: charDef.visorColor,
        weaponId: data.weaponId || 'vayu',
        isBot: false,
        variantIndex
      });
      rig.root.position.set(data.x || 60, data.y || 2, data.z || -60);
      this.scene.add(rig.root);

      rp = {
        id: data.id,
        name: data.name || 'Player',
        charId: data.charId || 'veer',
        weaponId: data.weaponId || 'vayu',
        hp: data.hp ?? 100,
        alive: data.alive !== false,
        pos: new THREE.Vector3(data.x || 60, data.y || 2, data.z || -60),
        targetPos: new THREE.Vector3(data.x || 60, data.y || 2, data.z || -60),
        yaw: data.yaw || 0,
        targetYaw: data.yaw || 0,
        pitch: data.pitch || 0,
        stance: data.stance || 'stand',
        rig
      };
      this.players.set(data.id, rp);
      return rp;
    }

    if (typeof data.x === 'number') {
      rp.targetPos.set(data.x, data.y, data.z);
    }
    if (typeof data.yaw === 'number') rp.targetYaw = data.yaw;
    if (typeof data.pitch === 'number') rp.pitch = data.pitch;
    if (data.stance) rp.stance = data.stance;
    if (data.weaponId && data.weaponId !== rp.weaponId) {
      rp.weaponId = data.weaponId;
      rp.rig.setWeapon(data.weaponId);
    }
    if (typeof data.hp === 'number') rp.hp = data.hp;
    if (typeof data.alive === 'boolean') {
      rp.alive = data.alive;
      if (!rp.alive) {
        rp.rig.root.rotation.x = Math.PI / 2;
        setTimeout(() => {
          if (!rp.alive) rp.rig.root.visible = false;
        }, 1500);
      }
    }
    return rp;
  }

  removePlayer(id) {
    const rp = this.players.get(id);
    if (rp) {
      this.scene.remove(rp.rig.root);
      this.players.delete(id);
    }
  }

  getAliveCount() {
    let count = 0;
    for (const rp of this.players.values()) {
      if (rp.alive) count++;
    }
    return count;
  }

  update(dt) {
    const t = 1 - Math.exp(-16 * dt);
    for (const rp of this.players.values()) {
      if (!rp.alive) continue;
      const moveDist = rp.pos.distanceTo(rp.targetPos);
      rp.pos.lerp(rp.targetPos, t);
      rp.yaw = lerpAngle(rp.yaw, rp.targetYaw, t);

      rp.rig.root.position.copy(rp.pos);
      rp.rig.root.rotation.y = rp.yaw + Math.PI;
      rp.rig.updatePose(dt, {
        speed: moveDist > 0.05 ? 6.5 : 0,
        stance: rp.stance,
        aimPitch: rp.pitch,
        isMoving: moveDist > 0.05
      });
    }
  }

  raycastPlayers(origin, dir, maxDist) {
    let best = null;
    let bestDist = maxDist;

    for (const rp of this.players.values()) {
      if (!rp.alive) continue;
      const headCenter = new THREE.Vector3(rp.pos.x, rp.pos.y + 1.66, rp.pos.z);
      const bodyCenter = new THREE.Vector3(rp.pos.x, rp.pos.y + 1.0, rp.pos.z);

      const headHit = intersectRaySphere(origin, dir, headCenter, 0.3);
      if (headHit !== null && headHit < bestDist) {
        bestDist = headHit;
        best = { player: rp, dist: headHit, isHeadshot: true };
        continue;
      }

      const bodyHit = intersectRaySphere(origin, dir, bodyCenter, 0.58);
      if (bodyHit !== null && bodyHit < bestDist) {
        bestDist = bodyHit;
        best = { player: rp, dist: bodyHit, isHeadshot: false };
      }
    }
    return best;
  }
}
