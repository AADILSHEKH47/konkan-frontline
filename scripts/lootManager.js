import * as THREE from 'three';
import { MAP_ZONES, MEDICAL_ITEMS } from './constants.js';
import { gameState } from './gameState.js';
import { audioManager } from './audio.js';

const LOOT_TYPES = {
  medkit: { label: 'Medkit (+60 HP)', color: 0x48c774, iconColor: '#48c774' },
  bandage: { label: 'Bandages (+22 HP)', color: 0xa8f5d2, iconColor: '#a8f5d2' },
  armorPlate: { label: 'Armor Plate (+45 ARM)', color: 0x38bdf8, iconColor: '#38bdf8' },
  ammo: { label: 'Ammo Pack', color: 0xffb347, iconColor: '#ffb347' },
  grenade: { label: 'Frag Grenade (+1)', color: 0xff5a4e, iconColor: '#ff5a4e' },
  gloo: { label: 'Gloo Wall (+2)', color: 0x5eead4, iconColor: '#5eead4' },
  mushroom: { label: 'EP Mushroom (+50 EP)', color: 0xfacc15, iconColor: '#facc15' },
  airdrop: { label: 'Airdrop Supply (Lvl-3 Gear)', color: 0xf59e0b, iconColor: '#f59e0b' }
};

/**
 * Manages 3D map loot pickups and elimination supply drops.
 */
export class LootManager {
  constructor(scene, mapScene) {
    this.scene = scene;
    this.mapScene = mapScene;
    this.items = [];
    this.sharedBoxGeo = new THREE.BoxGeometry(0.55, 0.36, 0.42);
    this.sharedRingGeo = new THREE.RingGeometry(0.45, 0.62, 16);
    this.sharedRingGeo.rotateX(-Math.PI / 2);
  }

  clear() {
    for (const item of this.items) {
      this.scene.remove(item.group);
      item.boxMat.dispose();
      item.ringMat.dispose();
    }
    this.items = [];
  }

  spawnInitialLoot() {
    this.clear();

    // Immediate tactical supplies near Central Bridge & nearby approaches
    const starterSpots = [
      { x: 56, z: 12, type: 'medkit' },
      { x: 64, z: -14, type: 'gloo' },
      { x: 52, z: -42, type: 'mushroom' },
      { x: 66, z: -78, type: 'armorPlate' }
    ];
    for (const s of starterSpots) {
      this.spawnLoot(s.x, s.z, s.type);
    }

    // Distribute medical, gloo, mushroom, grenade & ammo pickups across all 8 map zones
    const types = ['medkit', 'bandage', 'armorPlate', 'ammo', 'grenade', 'gloo', 'mushroom'];
    for (const zone of MAP_ZONES) {
      for (let i = 0; i < 5; i++) {
        const angle = (i / 3) * Math.PI * 2 + Math.random() * 0.8;
        const dist = 14 + Math.random() * Math.min(48, zone.radius * 0.45);
        const x = zone.center.x + Math.cos(angle) * dist;
        const z = zone.center.z + Math.sin(angle) * dist;
        const type = types[(i + zone.name.length) % types.length];
        this.spawnLoot(x, z, type);
      }
    }
  }

  spawnLoot(x, z, type = 'medkit') {
    const def = LOOT_TYPES[type] || LOOT_TYPES.medkit;
    const groundY = this.mapScene.getHeightAt(x, z);

    const group = new THREE.Group();
    group.position.set(x, groundY, z);

    const boxMat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: def.color,
      emissiveIntensity: 0.35,
      roughness: 0.35
    });
    const box = new THREE.Mesh(this.sharedBoxGeo, boxMat);
    box.position.y = 0.42;
    group.add(box);

    // White cross detail on medkits/bandages
    if (type === 'medkit' || type === 'bandage') {
      const crossMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.09), crossMat);
      bar1.position.y = 0.61;
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.28), crossMat);
      bar2.position.y = 0.61;
      group.add(bar1, bar2);
    }

    const ringMat = new THREE.MeshBasicMaterial({
      color: def.color,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(this.sharedRingGeo, ringMat);
    ring.position.y = 0.06;
    group.add(ring);

    if (type === 'airdrop') {
      box.scale.set(2.2, 2.2, 2.2);
      box.position.y = 0.7;
      const beamGeo = new THREE.CylinderGeometry(0.18, 0.45, 55, 8, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.y = 28;
      group.add(beam);
      gameState.airdropPos = { x, z };
    }

    this.scene.add(group);
    this.items.push({
      type,
      label: def.label,
      x,
      z,
      baseY: groundY,
      group,
      box,
      boxMat,
      ringMat,
      phase: Math.random() * Math.PI * 2
    });
  }

  dropEliminationLoot(x, z) {
    // Drop a medkit or gloo wall + ammo/grenade where an enemy fell
    const dropType = Math.random() < 0.45 ? 'medkit' : Math.random() < 0.6 ? 'gloo' : 'armorPlate';
    this.spawnLoot(x + (Math.random() - 0.5) * 1.4, z + (Math.random() - 0.5) * 1.4, dropType);
    this.spawnLoot(
      x + (Math.random() - 0.5) * 1.4,
      z + (Math.random() - 0.5) * 1.4,
      Math.random() < 0.4 ? 'grenade' : 'ammo'
    );
  }

  _collect(item) {
    if (item.type === 'medkit') {
      gameState.medkits += 1;
    } else if (item.type === 'bandage') {
      gameState.bandages += 2;
    } else if (item.type === 'armorPlate') {
      gameState.armorPlates += 1;
    } else if (item.type === 'grenade') {
      gameState.grenades += 1;
    } else if (item.type === 'gloo') {
      gameState.glooWalls += 2;
    } else if (item.type === 'mushroom') {
      gameState.ep = Math.min(gameState.maxEp, gameState.ep + 50);
    } else if (item.type === 'airdrop') {
      gameState.armor = gameState.maxArmor;
      gameState.medkits += 2;
      gameState.glooWalls += 2;
      gameState.grenades += 2;
      gameState.ep = Math.min(gameState.maxEp, gameState.ep + 50);
      gameState.airdropPos = null;
      gameState.banner = {
        title: 'AIRDROP SECURED!',
        sub: '+LVL-3 ARMOR • +2 MEDKITS • +2 GLOO • +2 GRENADES',
        color: '#fde047',
        ttl: 2.5
      };
    } else if (item.type === 'ammo') {
      for (const w of gameState.weapons) {
        if (w.id === 'trishul') w.reserve += 8;
        else if (w.id === 'gada') w.reserve += 12;
        else w.reserve += 40;
      }
    }
    audioManager.playPickup();
    this.scene.remove(item.group);
    item.boxMat.dispose();
    item.ringMat.dispose();
    gameState.emit('hud');
  }

  update(dt, playerPos, interactQueued = false) {
    let nearbyPrompt = '';
    const auto = gameState.settings.autoPickup;

    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i];
      item.phase += dt * 2.6;
      item.box.position.y = 0.42 + Math.sin(item.phase) * 0.1;
      item.box.rotation.y += dt * 1.5;

      const dx = playerPos.x - item.x;
      const dz = playerPos.z - item.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < 4.8) {
        if (auto || interactQueued) {
          this._collect(item);
          this.items.splice(i, 1);
          continue;
        } else if (!nearbyPrompt) {
          nearbyPrompt = `[F] Pick up ${item.label}`;
        }
      }
    }

    if (gameState.pickupPrompt !== nearbyPrompt) {
      gameState.pickupPrompt = nearbyPrompt;
      gameState.emit('hud');
    }
  }
}

export { MEDICAL_ITEMS };
