import * as THREE from 'three';
import { WEAPONS } from '../scripts/constants.js';

/**
 * Create a simple 3D blockout weapon mesh for the given weapon id.
 */
export function createWeaponMesh(weaponId = 'vayu') {
  const def = WEAPONS[weaponId] || WEAPONS.vayu;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: 0.45,
    metalness: 0.35
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    roughness: 0.35,
    metalness: 0.5
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x1a1e24,
    roughness: 0.6,
    metalness: 0.2
  });

  if (weaponId === 'chakra') {
    // Compact tactical pistol
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.28), bodyMat);
    slide.position.set(0, 0.04, 0.08);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.08), darkMat);
    grip.position.set(0, -0.04, -0.02);
    grip.rotation.x = 0.2;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.04), accentMat);
    sight.position.set(0, 0.09, 0.18);
    group.add(slide, grip, sight);
  } else if (weaponId === 'trishul') {
    // Long precision sniper rifle with scope
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.62), bodyMat);
    receiver.position.set(0, 0.02, 0.2);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.55), darkMat);
    barrel.position.set(0, 0.04, 0.72);
    const scope = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.32), accentMat);
    scope.position.set(0, 0.11, 0.22);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.28), darkMat);
    stock.position.set(0, 0, -0.2);
    group.add(receiver, barrel, scope, stock);
  } else if (weaponId === 'gada') {
    // Heavy close-range shotgun
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.45), bodyMat);
    body.position.set(0, 0.02, 0.16);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.48), darkMat);
    barrel.position.set(0, 0.05, 0.52);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.22), accentMat);
    pump.position.set(0, -0.01, 0.45);
    group.add(body, barrel, pump);
  } else {
    // Vayu AR / Bijli SMG
    const isSmg = weaponId === 'bijli';
    const len = isSmg ? 0.38 : 0.54;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, len), bodyMat);
    body.position.set(0, 0.02, len * 0.35);
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.038, isSmg ? 0.16 : 0.3), darkMat);
    barrel.position.set(0, 0.03, len * 0.85 + 0.08);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.07), accentMat);
    mag.position.set(0, -0.09, len * 0.35);
    mag.rotation.x = 0.18;
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.1, 0.2), darkMat);
    stock.position.set(0, 0.01, -0.1);
    group.add(body, barrel, mag, stock);
  }

  // Muzzle tip marker
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(0, 0.04, weaponId === 'chakra' ? 0.25 : weaponId === 'trishul' ? 1.0 : 0.72);
  group.add(muzzle);

  return group;
}

/**
 * Create a short-lived tracer line between two world points.
 */
export function spawnTracer(scene, start, end, color = 0xffd166) {
  const geom = new THREE.BufferGeometry().setFromPoints([start, end]);
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85
  });
  const line = new THREE.Line(geom, mat);
  scene.add(line);
  return {
    mesh: line,
    life: 0.075,
    maxLife: 0.075,
    dispose() {
      scene.remove(line);
      geom.dispose();
      mat.dispose();
    }
  };
}

/**
 * Create a quick expanding hit spark / impact sphere.
 */
export function spawnImpactBurst(scene, pos, color = 0xffb347, maxScale = 0.45) {
  const geom = new THREE.SphereGeometry(0.18, 6, 6);
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.9
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.copy(pos);
  scene.add(mesh);
  return {
    mesh,
    life: 0.16,
    maxLife: 0.16,
    update(dt) {
      this.life -= dt;
      const p = 1 - Math.max(0, this.life / this.maxLife);
      const s = 1 + p * (maxScale / 0.18);
      mesh.scale.setScalar(s);
      mat.opacity = 0.9 * (1 - p);
    },
    dispose() {
      scene.remove(mesh);
      geom.dispose();
      mat.dispose();
    }
  };
}

/**
 * Expanding fireball explosion for Frag Grenades.
 */
export function spawnExplosionEffect(scene, pos) {
  const geom = new THREE.SphereGeometry(0.8, 12, 10);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff6b2b,
    transparent: true,
    opacity: 0.88
  });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.copy(pos);
  scene.add(mesh);
  return {
    mesh,
    life: 0.42,
    maxLife: 0.42,
    update(dt) {
      this.life -= dt;
      const p = 1 - Math.max(0, this.life / this.maxLife);
      mesh.scale.setScalar(1 + p * 7.5);
      mat.opacity = 0.88 * (1 - p);
    },
    dispose() {
      scene.remove(mesh);
      geom.dispose();
      mat.dispose();
    }
  };
}
