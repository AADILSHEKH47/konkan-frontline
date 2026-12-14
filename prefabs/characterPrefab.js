import * as THREE from 'three';
import { createWeaponMesh } from './weaponPrefab.js';

const SKIN_TONES = [0xd8a175, 0xc68b59, 0x9c643b, 0xefc39a];

/**
 * Create a smooth, rounded 3D human tactical character rig (non-blocky):
 * - Smooth oval SphereGeometry head, curved hair/cap/beret, expressive eyes
 * - Tapered Cylinder torso, rounded shoulders, CapsuleGeometry arms/legs & boots
 * - Two-handed weapon grip, natural breathing, sprint lean, recoil & parachute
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
    roughness: 0.5,
    metalness: 0.1
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: secondaryColor,
    roughness: 0.65,
    metalness: 0.12
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isBot ? 0x283038 : 0x1e252e,
    roughness: 0.72
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x14171a,
    roughness: 0.55
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinHex,
    roughness: 0.62
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairHex,
    roughness: 0.75
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: visorColor,
    roughness: 0.35,
    metalness: 0.25
  });

  // Body pivot (breathing, crouch, prone, sprint lean)
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Smooth Capsule Legs + Rounded Boots
  const thighGeo = new THREE.CapsuleGeometry(0.088, 0.28, 4, 8);
  const shinGeo = new THREE.CapsuleGeometry(0.074, 0.26, 4, 8);
  const bootGeo = new THREE.CapsuleGeometry(0.078, 0.12, 4, 8);
  bootGeo.rotateX(Math.PI / 2);

  const makeLeg = (xOff) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.82, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.y = -0.2;
    thigh.castShadow = true;

    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.position.y = -0.52;
    shin.castShadow = true;

    const boot = new THREE.Mesh(bootGeo, bootMat);
    boot.position.set(0, -0.74, 0.04);
    boot.castShadow = true;

    legPivot.add(thigh, shin, boot);
    return legPivot;
  };

  const leftLegPivot = makeLeg(-0.125);
  const rightLegPivot = makeLeg(0.125);
  bodyPivot.add(leftLegPivot, rightLegPivot);

  // Pelvis + Tapered Torso + Tactical Vest + Rounded Backpack
  const torso = new THREE.Group();
  torso.position.set(0, 1.15, 0);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.16, 10), pantsMat);
  pelvis.position.y = -0.32;

  const jacket = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.18, 0.56, 12), primaryMat);
  jacket.scale.set(1.05, 1, 0.72);
  jacket.castShadow = true;
  jacket.receiveShadow = true;

  const chestVest = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.21, 0.36, 12), secondaryMat);
  chestVest.scale.set(1.06, 1, 0.78);
  chestVest.position.y = 0.05;
  chestVest.castShadow = true;

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.032, 6, 12), secondaryMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.28;

  const chestStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.245, 0.055, 12), accentMat);
  chestStripe.scale.set(1.06, 1, 0.8);
  chestStripe.position.y = 0.13;

  const backpack = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.2, 4, 8), secondaryMat);
  backpack.scale.set(1.1, 1, 0.65);
  backpack.position.set(0, 0.03, -0.18);
  backpack.castShadow = true;

  torso.add(pelvis, jacket, chestVest, collar, chestStripe, backpack);
  bodyPivot.add(torso);

  // Neck + Smooth Oval Human Head + Curved Hair / Headgear
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.63, 0);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.16, 10), skinMat);
  neck.position.y = -0.13;

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat);
  head.scale.set(0.92, 1.1, 0.98);
  head.castShadow = true;

  // Ears
  const earGeo = new THREE.SphereGeometry(0.035, 6, 6);
  for (const ex of [-0.142, 0.142]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.scale.set(0.55, 1.2, 0.8);
    ear.position.set(ex, 0.0, 0.0);
    headGroup.add(ear);
  }

  // Expressive Eyes & Brows
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const sx of [-0.052, 0.052]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), eyeWhiteMat);
    eye.scale.set(1.2, 0.78, 0.5);
    eye.position.set(sx, 0.02, 0.138);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 6, 6), pupilMat);
    pupil.position.set(sx, 0.02, 0.149);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.035, 3, 4), hairMat);
    brow.rotation.z = Math.PI / 2;
    brow.position.set(sx, 0.056, 0.142);
    headGroup.add(eye, pupil, brow);
  }

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 6), skinMat);
  nose.rotation.x = Math.PI * 0.35;
  nose.position.set(0, -0.015, 0.155);

  // Smooth Hair Cap
  const hairDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.162, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairDome.scale.set(0.95, 1.08, 1.02);
  hairDome.position.set(0, 0.015, -0.01);
  hairDome.rotation.x = -0.18;
  hairDome.castShadow = true;

  headGroup.add(neck, head, nose, hairDome);

  const styleType = variantIndex % 3;
  if (styleType === 0) {
    // Stylish headband + swept hair tuft
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 6, 16), accentMat);
    headband.rotation.x = Math.PI / 2 - 0.15;
    headband.position.set(0, 0.075, 0);
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.11, 7), hairMat);
    tuft.rotation.x = 0.65;
    tuft.position.set(0, 0.15, 0.08);
    headGroup.add(headband, tuft);
  } else if (styleType === 1) {
    // Curved Tactical Cap
    const capDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.166, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      primaryMat
    );
    capDome.scale.set(0.97, 1.02, 1.05);
    capDome.position.set(0, 0.04, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.018, 10, 1, false, -0.9, 1.8), secondaryMat);
    brim.position.set(0, 0.065, 0.085);
    headGroup.add(capDome, brim);
  } else {
    // Commando Beret
    const beret = new THREE.Mesh(new THREE.SphereGeometry(0.168, 12, 8), accentMat);
    beret.scale.set(1.06, 0.45, 1.06);
    beret.position.set(0.025, 0.135, -0.01);
    beret.rotation.z = -0.18;
    headGroup.add(beret);
  }

  bodyPivot.add(headGroup);

  // Smooth Capsule Arms + Rounded Shoulders + Gloved Hands
  const shoulderGeo = new THREE.SphereGeometry(0.082, 8, 8);
  const upperArmGeo = new THREE.CapsuleGeometry(0.065, 0.2, 4, 8);
  const forearmGeo = new THREE.CapsuleGeometry(0.056, 0.19, 4, 8);
  const gloveGeo = new THREE.SphereGeometry(0.058, 8, 8);

  const makeArm = (xOff) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOff, 1.38, 0);
    const shoulder = new THREE.Mesh(shoulderGeo, primaryMat);
    const upper = new THREE.Mesh(upperArmGeo, primaryMat);
    upper.position.y = -0.14;
    upper.castShadow = true;
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.position.y = -0.36;
    forearm.castShadow = true;
    const glove = new THREE.Mesh(gloveGeo, bootMat);
    glove.position.y = -0.5;
    armPivot.add(shoulder, upper, forearm, glove);
    return armPivot;
  };

  const leftArmPivot = makeArm(-0.275);
  const rightArmPivot = makeArm(0.275);
  bodyPivot.add(leftArmPivot, rightArmPivot);

  // Weapon socket attached to right hand
  const weaponSocket = new THREE.Group();
  weaponSocket.position.set(-0.08, -0.48, 0.22);
  weaponSocket.rotation.x = Math.PI / 2;
  rightArmPivot.add(weaponSocket);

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

      const baseAim = stance === 'prone' ? -0.35 : -1.32;
      rightArmPivot.rotation.x = baseAim + aimPitch * 0.72 - recoilKick;
      rightArmPivot.rotation.y = 0.24;
      leftArmPivot.rotation.y = -0.48;
      headGroup.rotation.x = THREE.MathUtils.clamp(aimPitch * 0.35, -0.3, 0.3);
    }
  };
}
