import * as THREE from 'three';

/**
 * Helper to create a box mesh, place it on terrain, and optionally register an AABB collider.
 */
export function addBlock(parent, colliders, {
  x,
  y,
  z,
  w,
  h,
  d,
  color = 0x7a838c,
  roughness = 0.8,
  metalness = 0.1,
  solid = true,
  castShadow = true,
  receiveShadow = true,
  rotY = 0
}) {
  const geom = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.set(x, y + h / 2, z);
  mesh.rotation.y = rotY;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);

  if (solid && colliders) {
    // Compute world-aligned bounding box even if rotated
    const halfW = rotY === 0 ? w / 2 : (Math.abs(Math.cos(rotY)) * w + Math.abs(Math.sin(rotY)) * d) / 2;
    const halfD = rotY === 0 ? d / 2 : (Math.abs(Math.sin(rotY)) * w + Math.abs(Math.cos(rotY)) * d) / 2;
    colliders.push({
      minX: x - halfW,
      maxX: x + halfW,
      minY: y,
      maxY: y + h,
      minZ: z - halfD,
      maxZ: z + halfD,
      mesh
    });
  }
  return mesh;
}

/**
 * Build a multi-story blockout building with doorway gaps / roof lip for tactical cover.
 */
export function buildCompoundBuilding(parent, colliders, getHeightAt, {
  x,
  z,
  w = 14,
  d = 14,
  floors = 2,
  floorHeight = 4,
  wallColor = 0x9aa4ae,
  trimColor = 0x454e59
}) {
  const baseY = getHeightAt(x, z);
  const totalH = floors * floorHeight;
  const wallT = 0.7;

  // Foundation slab
  addBlock(parent, colliders, {
    x, y: baseY - 0.5, z, w: w + 0.8, h: 0.7, d: d + 0.8, color: trimColor, solid: true
  });

  // North & South walls (with central doorway gap on ground floor)
  const sideSegW = (w - 3.6) / 2;
  for (const dir of [-1, 1]) {
    const wz = z + dir * (d / 2 - wallT / 2);
    // Ground floor left & right segments leaving 3.6m doorway
    addBlock(parent, colliders, {
      x: x - w / 2 + sideSegW / 2, y: baseY, z: wz, w: sideSegW, h: floorHeight, d: wallT, color: wallColor
    });
    addBlock(parent, colliders, {
      x: x + w / 2 - sideSegW / 2, y: baseY, z: wz, w: sideSegW, h: floorHeight, d: wallT, color: wallColor
    });
    // Upper floors solid wall
    if (floors > 1) {
      addBlock(parent, colliders, {
        x, y: baseY + floorHeight, z: wz, w, h: totalH - floorHeight, d: wallT, color: wallColor
      });
    }
  }

  // East & West solid walls
  for (const dir of [-1, 1]) {
    const wx = x + dir * (w / 2 - wallT / 2);
    addBlock(parent, colliders, {
      x: wx, y: baseY, z, w: wallT, h: totalH, d: d - wallT * 2, color: wallColor
    });
  }

  // Roof slab + parapet
  addBlock(parent, colliders, {
    x, y: baseY + totalH, z, w: w + 0.6, h: 0.5, d: d + 0.6, color: trimColor
  });

  // Glass window bands on upper floor (non-solid visual detail)
  if (floors > 1) {
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x6ec3e8,
      emissive: 0x1e4e68,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.7
    });
    for (const dir of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 1.15, 0.15), winMat);
      win.position.set(x, baseY + floorHeight + 1.8, z + dir * (d / 2 + 0.04));
      parent.add(win);
    }
  }
}

/**
 * Build a smooth organic tree (cylindrical trunk + rounded foliage spheres — non-blocky).
 */
export function buildTree(parent, colliders, getHeightAt, x, z, scale = 1, jungle = false) {
  const y = getHeightAt(x, z);
  const trunkH = 3.6 * scale;
  const trunkR = 0.32 * scale;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.88 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(trunkR * 0.72, trunkR, trunkH, 7), trunkMat);
  trunk.position.set(x, y + trunkH / 2, z);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  parent.add(trunk);

  if (colliders) {
    colliders.push({
      minX: x - trunkR,
      maxX: x + trunkR,
      minY: y,
      maxY: y + trunkH,
      minZ: z - trunkR,
      maxZ: z + trunkR,
      mesh: trunk
    });
  }

  const leafColor = jungle ? 0x225a2b : 0x357434;
  const leafTopColor = jungle ? 0x2f7539 : 0x4a8f45;
  const leafMat1 = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.78 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: leafTopColor, roughness: 0.75 });

  const mainCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.1 * scale, 1), leafMat1);
  mainCrown.scale.set(1.1, 0.85, 1.1);
  mainCrown.position.set(x, y + trunkH + 0.8 * scale, z);
  mainCrown.castShadow = true;
  parent.add(mainCrown);

  const upperCrown = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45 * scale, 1), leafMat2);
  upperCrown.position.set(x + 0.4 * scale, y + trunkH + 2.2 * scale, z - 0.2 * scale);
  upperCrown.castShadow = true;
  parent.add(upperCrown);
}

/**
 * Build tactical shipping container or crate cover.
 */
export function buildContainer(parent, colliders, getHeightAt, x, z, rotY = 0, color = 0xb84c2a) {
  const y = getHeightAt(x, z);
  addBlock(parent, colliders, {
    x, y, z, w: 3.0, h: 2.9, d: 6.5, color, rotY, metalness: 0.35, roughness: 0.6
  });
}

/**
 * Build Airfield hangar with curved arch roof.
 */
export function buildHangar(parent, colliders, getHeightAt, x, z) {
  const y = getHeightAt(x, z);
  const w = 24;
  const d = 32;
  const h = 8.5;
  addBlock(parent, colliders, { x: x - w / 2 + 0.6, y, z, w: 1.2, h, d, color: 0x55606e });
  addBlock(parent, colliders, { x: x + w / 2 - 0.6, y, z, w: 1.2, h, d, color: 0x55606e });

  const archGeo = new THREE.CylinderGeometry(w / 2 + 0.4, w / 2 + 0.4, d, 14, 1, false, 0, Math.PI);
  archGeo.rotateZ(Math.PI / 2);
  archGeo.rotateY(Math.PI / 2);
  const archMat = new THREE.MeshStandardMaterial({
    color: 0xc97b28,
    roughness: 0.45,
    metalness: 0.35,
    side: THREE.DoubleSide
  });
  const arch = new THREE.Mesh(archGeo, archMat);
  arch.position.set(x, y + h - 0.2, z);
  arch.scale.set(1, 0.42, 1);
  arch.castShadow = true;
  arch.receiveShadow = true;
  parent.add(arch);
}

/**
 * Build Industrial Plant crane & fuel tanks.
 */
export function buildIndustrialLandmark(parent, colliders, getHeightAt, x, z) {
  const y = getHeightAt(x, z);
  // Twin fuel tanks
  const tankMat = new THREE.MeshStandardMaterial({ color: 0xc2c8ce, metalness: 0.45, roughness: 0.4 });
  for (const offset of [-10, 10]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 11, 14), tankMat);
    tank.position.set(x + offset, y + 5.5, z - 12);
    tank.castShadow = true;
    tank.receiveShadow = true;
    parent.add(tank);
    colliders.push({
      minX: x + offset - 5, maxX: x + offset + 5,
      minY: y, maxY: y + 11,
      minZ: z - 17, maxZ: z - 7,
      mesh: tank
    });
  }
  // Tower Crane
  addBlock(parent, colliders, { x: x + 22, y, z: z + 8, w: 2.4, h: 24, d: 2.4, color: 0xe29d26 });
  addBlock(parent, null, { x: x + 12, y: y + 22, z: z + 8, w: 28, h: 1.6, d: 2.0, color: 0xe29d26, solid: false });
}

/**
 * Build Central Bridge at E4 spanning the river channel.
 */
export function buildCentralBridge(parent, colliders, centerX, centerZ) {
  const deckY = 2.4;
  const bridgeLen = 96; // spans Z across the river
  const bridgeW = 14;

  // Main deck
  addBlock(parent, colliders, {
    x: centerX, y: deckY - 0.8, z: centerZ, w: bridgeW, h: 0.8, d: bridgeLen, color: 0x5c646d, solid: true
  });

  // Approach ramps north and south
  for (const dir of [-1, 1]) {
    const rampGeom = new THREE.BoxGeometry(bridgeW, 0.8, 16);
    const rampMat = new THREE.MeshStandardMaterial({ color: 0x535a63, roughness: 0.85 });
    const ramp = new THREE.Mesh(rampGeom, rampMat);
    ramp.position.set(centerX, 1.0, centerZ + dir * (bridgeLen / 2 + 7.2));
    ramp.rotation.x = dir * 0.16;
    ramp.receiveShadow = true;
    parent.add(ramp);
  }

  // Bridge side trusses & tactical cover blocks on the deck
  for (const side of [-1, 1]) {
    const railX = centerX + side * (bridgeW / 2 - 0.45);
    addBlock(parent, colliders, {
      x: railX, y: deckY, z: centerZ, w: 0.9, h: 1.3, d: bridgeLen, color: 0xb84b39
    });
    // Overhead arch towers
    for (const tz of [-24, 0, 24]) {
      addBlock(parent, colliders, {
        x: railX, y: deckY, z: centerZ + tz, w: 1.4, h: 8.5, d: 1.4, color: 0x993a2b
      });
    }
  }
  // Overhead crossbeams
  for (const tz of [-24, 0, 24]) {
    addBlock(parent, null, {
      x: centerX, y: deckY + 7.5, z: centerZ + tz, w: bridgeW, h: 1.0, d: 1.2, color: 0xb84b39, solid: false
    });
  }

  // Abandoned cover crates along the bridge choke point
  addBlock(parent, colliders, { x: centerX - 3, y: deckY, z: centerZ - 14, w: 2.2, h: 1.5, d: 2.8, color: 0x7c6244 });
  addBlock(parent, colliders, { x: centerX + 3.2, y: deckY, z: centerZ + 12, w: 2.4, h: 1.6, d: 3.2, color: 0x566b78 });
}
