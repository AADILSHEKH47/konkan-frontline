import * as THREE from 'three';
import { createWeaponMesh } from './weaponPrefab.js';

const SKIN_TONES = [0xd8a175, 0xc68b59, 0x9c643b, 0xefc39a];

/**
 * Create a stylized human tactical shooter character rig (Free Fire style):
 * - Human face with eyes, brows, hair/cap/headband (no robot visors)
 * - Articulated shoulders, elbows, two-handed rifle grip, vest, belt, cargo pants & boots
 * - Natural idle breathing, sprint lean, crouch/prone, and weapon recoil animation
 */
export function createCharacterMesh({
  primaryColor = 0xd96b27,
  secondaryColor = 0x222c36,
  visorColor = 0x222222,
  weaponId = 'vayu',
  isBot = false,
  variantIndex = 0
} = {}) {
  const root = new THREE.Group();

  const skinHex = isBot ? SKIN_TONES[variantIndex % SKIN_TONES.length] : 0xd8a175;
  const hairColors = [0x1c1917, 0x2f241d, 0x111827, 0x451a03];
  const hairHex = hairColors[variantIndex % hairColors.length];

  const primaryMat = new THREE.MeshStandardMaterial({
    color: primaryColor,
    roughness: 0.58,
    metalness: 0.08
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: secondaryColor,
    roughness: 0.72,
    metalness: 0.08
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isBot ? 0x2b333b : 0x1f2730,
    roughness: 0.78
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x14171a,
    roughness: 0.65
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.68
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex,
    roughness: 0.8
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: visorColor,
    roughness: 0.4,
    metalness: 0.25
  });

  // Body pivot (used for breathing, crouch, prone, sprint lean)
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs + Boots
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.13, 0.8, 0);
  const leftThigh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.42, 0.21), pantsMat);
  leftThigh.position.y = -0.2;
  leftThigh.castShadow = true;
  const leftShin = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.32, 0.19), pantsMat);
  leftShin.position.y = -0.54;
  leftShin.castShadow = true;
  const leftBoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.27), bootMat);
  leftBoot.position.set(0, -0.73, 0.04);
  leftBoot.castShadow = true;
  leftLegPivot.add(leftThigh, leftShin, leftBoot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.13, 0.8, 0);
  const rightThigh = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.42, 0.21), pantsMat);
  rightThigh.position.y = -0.2;
  rightThigh.castShadow = true;
  const rightShin = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.32, 0.19), pantsMat);
  rightShin.position.y = -0.54;
  rightShin.castShadow = true;
  const rightBoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.27), bootMat);
  rightBoot.position.set(0, -0.73, 0.04);
  rightBoot.castShadow = true;
  rightLegPivot.add(rightThigh, rightShin, rightBoot);

  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Waist / Belt + Torso Jacket + Tactical Vest + Backpack
  const torso = new THREE.Group();
  torso.position.set(0, 1.16, 0);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 0.27), bootMat);
  belt.position.y = -0.32;
  const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.62, 0.26), primaryMat);
  jacket.castShadow = true;
  jacket.receiveShadow = true;
  const collar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.22), secondaryMat);
  collar.position.y = 0.32;
  const chestVest = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.38, 0.29), secondaryMat);
  chestVest.position.y = 0.04;
  chestVest.castShadow = true;
  const chestStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.31), accentMat);
  chestStripe.position.y = 0.12;
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.15), secondaryMat);
  backpack.position.set(0, 0.02, -0.2);
  backpack.castShadow = true;

  torso.add(belt, jacket, collar, chestVest, chestStripe, backpack);
  bodyPivot.add(torso);

  // Neck + Human Head + Eyes + Eyebrows + Hair / Headgear
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.14, 8), skinMat);
  neck.position.y = -0.15;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.31, 0.27), skinMat);
  head.castShadow = true;

  // Expressive human eyes & brows
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
  for (const sx of [-0.062, 0.062]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.036, 0.02), eyeWhiteMat);
    eye.position.set(sx, 0.02, 0.138);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.03, 0.024), pupilMat);
    pupil.position.set(sx, 0.02, 0.142);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.018, 0.024), hairMat);
    brow.position.set(sx, 0.058, 0.141);
    headGroup.add(eye, pupil, brow);
  }

  // Nose & mouth subtle detail
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.048, 0.035), skinMat);
  nose.position.set(0, -0.02, 0.145);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.02), new THREE.MeshBasicMaterial({ color: 0x7c4a3a }));
  mouth.position.set(0, -0.08, 0.138);

  // Hair / Tactical Headgear by variant
  const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.11, 0.29), hairMat);
  hairTop.position.set(0, 0.13, -0.01);
  hairTop.castShadow = true;
  const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.22, 0.1), hairMat);
  hairBack.position.set(0, 0.04, -0.11);

  headGroup.add(neck, head, nose, mouth, hairTop, hairBack);

  const styleType = variantIndex % 3;
  if (styleType === 0) {
    // Styled front hair spikes + headband
    const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.08), hairMat);
    bangs.position.set(0, 0.12, 0.12);
    bangs.rotation.x = 0.25;
    const headband = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.045, 0.29), accentMat);
    headband.position.set(0, 0.08, 0);
    headGroup.add(bangs, headband);
  } else if (styleType === 1) {
    // Tactical Baseball Cap
    const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.1, 0.3), primaryMat);
    capCrown.position.set(0, 0.14, 0);
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.028, 0.15), secondaryMat);
    capBrim.position.set(0, 0.1, 0.18);
    headGroup.add(capCrown, capBrim);
  } else {
    // Commando Beret / Headset
    const beret = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.3), accentMat);
    beret.position.set(0.02, 0.15, 0);
    beret.rotation.z = -0.1;
    headGroup.add(beret);
  }

  bodyPivot.add(headGroup);

  // Human Arms (Sleeve + Bare Forearm/Glove)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.31, 1.4, 0);
  const leftUpperArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), primaryMat);
  leftUpperArm.position.y = -0.12;
  leftUpperArm.castShadow = true;
  const leftForearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.12), skinMat);
  leftForearm.position.y = -0.35;
  leftForearm.castShadow = true;
  const leftGlove = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.13), bootMat);
  leftGlove.position.y = -0.49;
  leftArmPivot.add(leftUpperArm, leftForearm, leftGlove);
  bodyPivot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.31, 1.4, 0);
  const rightUpperArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.14), primaryMat);
  rightUpperArm.position.y = -0.12;
  rightUpperArm.castShadow = true;
  const rightForearm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.12), skinMat);
  rightForearm.position.y = -0.35;
  rightForearm.castShadow = true;
  const rightGlove = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.13), bootMat);
  rightGlove.position.y = -0.49;
  rightArmPivot.add(rightUpperArm, rightForearm, rightGlove);

  // Weapon socket attached to right hand
  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(-0.1, -0.46, 0.22);
  weaponSocket.rotation.x = Math.PI / 2;
  rightArmPivot.add(weaponSocket);
  bodyPivot.add(rightArmPivot);

  let weaponMesh = createWeaponMesh(weaponId);
  weaponSocket.add(weaponMesh);

  // Muzzle flash attached dynamically to weapon's muzzle tip
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xffd166,
    transparent: true,
    opacity: 0
  });
  const muzzleFlash = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 6), flashMat);
  const attachMuzzleFlash = () => {
    const m = weaponMesh.getObjectByName('muzzle');
    if (m) m.add(muzzleFlash);
    else weaponSocket.add(muzzleFlash);
  };
  attachMuzzleFlash();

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
  let recoilKick = 0;
  let walkPhase = 0;
  let idlePhase = Math.random() * Math.PI * 2;

  return {
    root,
    bodyPivot,
    parts: { leftLegPivot, rightLegPivot, leftArmPivot, rightArmPivot, torso, headGroup },
    materials: [primaryMat, secondaryMat, accentMat],
    setWeapon(newWeaponId) {
      weaponSocket.remove(weaponMesh);
      weaponMesh = createWeaponMesh(newWeaponId);
      weaponSocket.add(weaponMesh);
      attachMuzzleFlash();
    },
    setParachute(visible) {
      chuteGroup.visible = !!visible;
    },
    triggerMuzzleFlash() {
      flashTimer = 0.055;
      recoilKick = 0.16;
      flashMat.opacity = 0.95;
    },
    triggerHitFlash() {
      hitFlashTimer = 0.12;
      primaryMat.emissive.setHex(0xffffff);
      primaryMat.emissiveIntensity = 0.55;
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
      idlePhase += dt * 2.4;
      if (flashTimer > 0) {
        flashTimer -= dt;
        if (flashTimer <= 0) flashMat.opacity = 0;
      }
      if (recoilKick > 0) {
        recoilKick = THREE.MathUtils.lerp(recoilKick, 0, Math.min(1, dt * 18));
      }
      if (hitFlashTimer > 0) {
        hitFlashTimer -= dt;
        if (hitFlashTimer <= 0) {
          primaryMat.emissive.setHex(0x000000);
          primaryMat.emissiveIntensity = 0;
        }
      }

      // Stance + natural human breathing / sprint lean
      const breathe = Math.sin(idlePhase) * 0.015;
      let targetBodyY = breathe;
      let targetBodyRotX = isMoving && speed > 8.5 ? 0.12 : 0;
      let targetBodyZ = 0;
      if (stance === 'crouch') {
        targetBodyY = -0.42 + breathe * 0.5;
        targetBodyRotX = 0.18;
      } else if (stance === 'prone') {
        targetBodyY = 0.24;
        targetBodyRotX = 1.42;
        targetBodyZ = -0.6;
      }

      bodyPivot.position.y = THREE.MathUtils.lerp(bodyPivot.position.y, targetBodyY, Math.min(1, dt * 14));
      bodyPivot.position.z = THREE.MathUtils.lerp(bodyPivot.position.z, targetBodyZ, Math.min(1, dt * 14));
      bodyPivot.rotation.x = THREE.MathUtils.lerp(bodyPivot.rotation.x, targetBodyRotX, Math.min(1, dt * 14));

      // Walk/sprint cycle
      if (isMoving && stance !== 'prone') {
        walkPhase += dt * (5.2 + speed * 1.15);
        const swing = Math.sin(walkPhase) * (speed > 8.5 ? 0.72 : 0.54);
        leftLegPivot.rotation.x = swing;
        rightLegPivot.rotation.x = -swing;
        leftArmPivot.rotation.x = -0.95 + Math.sin(walkPhase) * 0.12;
      } else {
        leftLegPivot.rotation.x = THREE.MathUtils.lerp(leftLegPivot.rotation.x, 0, Math.min(1, dt * 10));
        rightLegPivot.rotation.x = THREE.MathUtils.lerp(rightLegPivot.rotation.x, 0, Math.min(1, dt * 10));
        leftArmPivot.rotation.x = THREE.MathUtils.lerp(leftArmPivot.rotation.x, -0.98 + breathe, Math.min(1, dt * 10));
      }

      // Two-handed tactical rifle/gun grip + weapon recoil kick
      const baseAim = stance === 'prone' ? -0.35 : -1.32;
      rightArmPivot.rotation.x = baseAim + aimPitch * 0.72 - recoilKick;
      rightArmPivot.rotation.y = 0.24;
      leftArmPivot.rotation.y = -0.48;
      headGroup.rotation.x = THREE.MathUtils.clamp(aimPitch * 0.35, -0.3, 0.3);
    }
  };
}
