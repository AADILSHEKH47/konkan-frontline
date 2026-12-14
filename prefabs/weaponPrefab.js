import * as THREE from 'three';
import { WEAPONS } from '../scripts/constants.js';

const SHARED_TRACER_GEO = new THREE.CylinderGeometry(0.022, 0.022, 1, 5);
SHARED_TRACER_GEO.rotateX(Math.PI / 2);

const SHARED_IMPACT_GEO = new THREE.SphereGeometry(0.16, 6, 6);
const SHARED_EXPLOSION_GEO = new THREE.SphereGeometry(0.85, 10, 8);

/**
 * Create detailed, lightweight GTA-style 3D weapon meshes.
 */
export function createWeaponMesh(weaponId = 'vayu') {
  const def = WEAPONS[weaponId] || WEAPONS.vayu;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: def.color,
    roughness: 0.4,
    metalness: 0.45
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accent,
    roughness: 0.32,
    metalness: 0.55
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x15181c,
    roughness: 0.5,
    metalness: 0.35
  });
  const lensMat = new THREE.MeshBasicMaterial({ color: def.accent });

  if (weaponId === 'chakra') {
    // Sleek Tactical Pistol with underbarrel light
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.34), bodyMat);
    slide.position.set(0, 0.045, 0.1);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.04, 0.3), darkMat);
    frame.position.set(0, 0.0, 0.09);
    const tacLight = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.036, 0.1), accentMat);
    tacLight.position.set(0, -0.02, 0.21);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.16, 0.085), darkMat);
    grip.position.set(0, -0.06, -0.02);
    grip.rotation.x = 0.22;
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.025, 0.04), lensMat);
    sight.position.set(0, 0.095, 0.23);
    group.add(slide, frame, tacLight, grip, sight);
  } else if (weaponId === 'trishul') {
    // Heavy Anti-Materiel Sniper Rifle
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.72), bodyMat);
    receiver.position.set(0, 0.02, 0.22);
    const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.08, 0.42), darkMat);
    shroud.position.set(0, 0.035, 0.58);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.72, 6), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.045, 0.92);
    const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.11), accentMat);
    muzzleBrake.position.set(0, 0.045, 1.28);
    const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.42, 8), darkMat);
    scopeTube.rotation.x = Math.PI / 2;
    scopeTube.position.set(0, 0.135, 0.26);
    const scopeLens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 8), lensMat);
    scopeLens.rotation.x = Math.PI / 2;
    scopeLens.position.set(0, 0.135, 0.47);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.34), darkMat);
    stock.position.set(0, -0.01, -0.24);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.12), accentMat);
    mag.position.set(0, -0.09, 0.25);
    group.add(receiver, shroud, barrel, muzzleBrake, scopeTube, scopeLens, stock, mag);
  } else if (weaponId === 'gada') {
    // Tactical Combat Pump Shotgun
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.52), bodyMat);
    body.position.set(0, 0.02, 0.18);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6), darkMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.06, 0.65);
    const underTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.54, 6), bodyMat);
    underTube.rotation.x = Math.PI / 2;
    underTube.position.set(0, 0.0, 0.6);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.075, 0.26), accentMat);
    pump.position.set(0, -0.005, 0.54);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.13, 0.32), darkMat);
    stock.position.set(0, -0.02, -0.2);
    group.add(body, barrel, underTube, pump, stock);
  } else {
    // Vayu (Heavy Carbine / Rifle) or Bijli (Tactical SMG)
    const isSmg = weaponId === 'bijli';
    const len = isSmg ? 0.44 : 0.64;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.115, len), bodyMat);
    body.position.set(0, 0.02, len * 0.35);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, len * 0.85), darkMat);
    rail.position.set(0, 0.088, len * 0.38);

    const holo = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.11), darkMat);
    holo.position.set(0, 0.125, len * 0.28);
    const holoDot = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.032, 0.02), lensMat);
    holoDot.position.set(0, 0.125, len * 0.33);

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.025, isSmg ? 0.22 : 0.38, 6),
      darkMat
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, len * 0.85 + (isSmg ? 0.1 : 0.18));

    const muzzleTip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.07), accentMat);
    muzzleTip.position.set(0, 0.035, len * 0.85 + (isSmg ? 0.21 : 0.36));

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.22, 0.085), accentMat);
    mag.position.set(0, -0.11, len * 0.38);
    mag.rotation.x = 0.22;

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.075), darkMat);
    grip.position.set(0, -0.07, 0.04);
    grip.rotation.x = 0.2;

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.12, 0.26), darkMat);
    stock.position.set(0, 0.005, -0.14);

    group.add(body, rail, holo, holoDot, barrel, muzzleTip, mag, grip, stock);
  }

  group.scale.setScalar(1.18);

  // Muzzle tip marker
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(
    0,
    0.04,
    weaponId === 'chakra' ? 0.3 : weaponId === 'trishul' ? 1.32 : weaponId === 'bijli' ? 0.65 : 0.92
  );
  group.add(muzzle);

  return group;
}

/**
 * Create a crisp, visible 3D glowing tracer bolt (not a 1px WebGL line).
 */
export function spawnTracer(scene, start, end, color = 0xffd166) {
  const dir = new THREE.Vector3().subVectors(end, start);
  const totalDist = Math.max(0.5, dir.length());
  const beamLen = Math.min(totalDist, 18);

  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92
  });
  const mesh = new THREE.Mesh(SHARED_TRACER_GEO, mat);
  mesh.scale.set(1, 1, beamLen);

  // Place tracer along trajectory and animate it forward
  const unit = dir.normalize();
  const mid = start.clone().addScaledVector(unit, beamLen * 0.5);
  mesh.position.copy(mid);
  mesh.lookAt(end);
  scene.add(mesh);

  return {
    mesh,
    life: 0.09,
    maxLife: 0.09,
    dispose() {
      scene.remove(mesh);
      mat.dispose();
    }
  };
}

/**
 * Create a quick expanding hit spark / blood / impact burst (shared geometry).
 */
export function spawnImpactBurst(scene, pos, color = 0xffb347, maxScale = 0.45) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92
  });
  const mesh = new THREE.Mesh(SHARED_IMPACT_GEO, mat);
  mesh.position.copy(pos);
  scene.add(mesh);
  return {
    mesh,
    life: 0.16,
    maxLife: 0.16,
    update(dt) {
      this.life -= dt;
      const p = 1 - Math.max(0, this.life / this.maxLife);
      mesh.scale.setScalar(1 + p * (maxScale / 0.16));
      mat.opacity = 0.92 * (1 - p);
    },
    dispose() {
      scene.remove(mesh);
      mat.dispose();
    }
  };
}

/**
 * Expanding fireball explosion for Frag Grenades.
 */
export function spawnExplosionEffect(scene, pos) {
  const mat = new THREE.MeshBasicMaterial({
    color: 0xff6b2b,
    transparent: true,
    opacity: 0.9
  });
  const mesh = new THREE.Mesh(SHARED_EXPLOSION_GEO, mat);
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
      mat.opacity = 0.9 * (1 - p);
    },
    dispose() {
      scene.remove(mesh);
      mat.dispose();
    }
  };
}
