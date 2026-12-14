import * as THREE from 'three';
import { createWeaponMesh } from './weaponPrefab.js';

/**
 * Create a stylized third-person blockout character rig using simple 3D cubes.
 * Supports stand / crouch / prone posture animations and walk/shoot cycles.
 */
export function createCharacterMesh({
  primaryColor = 0xd96b27,
  secondaryColor = 0x222c36,
  visorColor = 0x48e5ff,
  weaponId = 'vayu',
  isBot = false
} = {}) {
  const root = new THREE.Group();

  const primaryMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.55,
    metalness: 0.15
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: secondaryColor,
    roughness: 0.65,
    metalness: 0.2
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: isBot ? 0x6f7a85 : 0xc6946b,
    roughness: 0.7
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visorColor,
    emissive: visorColor,
    emissiveIntensity: 0.4,
    roughness: 0.25
  });

  // Body pivot (used to lower/rotate torso for crouch & prone)
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.14, 0.78, 0);
  const leftLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.78, 0.22), secondaryMat);
  leftLegMesh.position.y = -0.39;
  leftLegMesh.castShadow = true;
  leftLegPivot.add(leftLegMesh);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.14, 0.78, 0);
  const rightLegMesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.78, 0.22), secondaryMat);
  rightLegMesh.position.y = -0.39;
  rightLegMesh.castShadow = true;
  rightLegPivot.add(rightLegMesh);

  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Torso + tactical chest rig
  const torso = new THREE.Group();
  torso.position.set(0, 1.15, 0);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.66, 0.28), primaryMat);
  chest.castShadow = true;
  chest.receiveShadow = true;
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.32), secondaryMat);
  vest.position.y = 0.05;
  vest.castShadow = true;
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.16), secondaryMat);
  backpack.position.set(0, 0.04, -0.2);
  backpack.castShadow = true;
  torso.add(chest, vest, backpack);
  bodyPivot.add(torso);

  // Head + tactical visor
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), skinMat);
  head.castShadow = true;
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.36), primaryMat);
  helmet.position.y = 0.1;
  helmet.castShadow = true;
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.06), visorMat);
  visor.position.set(0, 0.02, 0.17);
  headGroup.add(head, helmet, visor);
  bodyPivot.add(headGroup);

  // Arms
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 1.38, 0);
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.16), primaryMat);
  leftArm.position.y = -0.24;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);
  bodyPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 1.38, 0);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.56, 0.16), primaryMat);
  rightArm.position.y = -0.24;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);

  // Weapon socket attached to right arm
  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(-0.08, -0.42, 0.2);
  weaponSocket.rotation.x = Math.PI / 2;
  rightArmPivot.add(weaponSocket);
  bodyPivot.add(rightArmPivot);

  let weaponMesh = createWeaponMesh(weaponId);
  weaponSocket.add(weaponMesh);

  // Muzzle flash sphere
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0
  });
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), flashMat);
  muzzleFlash.position.set(0, 0.05, 0.72);
  weaponSocket.add(muzzleFlash);

  // Parachute canopy (shown during initial sky-drop)
  const chuteGroup = new THREE.Group();
  chuteGroup.position.set(0, 2.75, 0);
  chuteGroup.visible = false;
  const canopyMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.45,
    side: THREE.DoubleSide
  });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.55, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), canopyMat);
  canopy.position.y = 0.25;
  chuteGroup.add(canopy);
  const cordMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
  for (const cx of [-0.9, 0.9]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.5, 4), cordMat);
    cord.position.set(cx * 0.55, -0.45, 0);
    cord.rotation.z = cx > 0 ? -0.36 : 0.36;
    chuteGroup.add(cord);
  }
  root.add(chuteGroup);

  let hitFlashTimer = 0;
  let flashTimer = 0;
  let walkPhase = 0;

  return {
    root,
    bodyPivot,
    parts: { leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot, torso, headGroup },
    materials: [primaryMat, secondaryMat, visorMat],
    setWeapon(newWeaponId) {
      weaponSocket.remove(weaponMesh);
      weaponMesh = createWeaponMesh(newWeaponId);
      weaponSocket.add(weaponMesh);
    },
    setParachute(visible) {
      chuteGroup.visible = !!visible;
    },
    triggerMuzzleFlash() {
      flashTimer = 0.055;
      flashMat.opacity = 0.95;
    },
    triggerHitFlash() {
      hitFlashTimer = 0.12;
      primaryMat.emissive.setHex(0xffffff);
      primaryMat.emissiveIntensity = 0.65;
    },
    getMuzzleWorldPosition(targetVec) {
      const muzzleObj = weaponMesh.getObjectByName('muzzle');
      if (muzzleObj) {
        muzzleObj.getWorldPosition(targetVec);
      } else {
        weaponSocket.getWorldPosition(targetVec);
      }
      return targetVec;
    },
    updatePose(dt, { speed = 0, stance = 'stand', aimPitch = 0, isMoving = false } = {}) {
      if (flashTimer > 0) {
        flashTimer -= dt;
        if (flashTimer <= 0) flashMat.opacity = 0;
      }
      if (hitFlashTimer > 0) {
        hitFlashTimer -= dt;
        if (hitFlashTimer <= 0) {
          primaryMat.emissive.setHex(0x000000);
          primaryMat.emissiveIntensity = 0;
        }
      }

      // Stance interpolation
      let targetBodyY = 0;
      let targetBodyRotX = 0;
      let targetBodyZ = 0;
      if (stance === 'crouch') {
        targetBodyY = -0.42;
        targetBodyRotX = 0.15;
      } else if (stance === 'prone') {
        targetBodyY = 0.24;
        targetBodyRotX = 1.42;
        targetBodyZ = -0.6;
      }

      bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, targetBodyY, Math.min(1, dt * 14));
      bodyPivot.position.z = THREE.MathUtils.lerp(bodyPivot.position.z, targetBodyZ, Math.min(1, dt * 14));
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, targetBodyRotX, Math.min(1, dt * 14));

      // Walk cycle
      if (isMoving && stance !== 'prone') {
        walkPhase += dt * (4.5 + speed * 1.1);
        const swing = Math.sin(walkPhase) * 0.55;
        leftLegPivot.rotation.x = swing;
        rightLegPivot.rotation.x = -swing;
        leftArmPivot.rotation.x = -swing * 0.5 - 0.55;
      } else {
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, Math.min(1, dt * 10));
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, Math.min(1, dt * 10));
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.7, Math.min(1, dt * 10));
      }

      // Aiming right arm forward (+ pitch)
      const baseAim = stance === 'prone' ? -0.35 : -1.35;
      rightArmPivot.rotation.x = baseAim + aimPitch * 0.7;
      rightArmPivot.rotation.y = 0.18;
      leftArmPivot.rotation.y = -0.28;
    }
  };
}
