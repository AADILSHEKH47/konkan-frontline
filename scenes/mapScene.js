import * as THREE from 'three';
import {
  MAP_SIZE,
  MAP_HALF,
  ROAD_WIDTH,
  WATER_LEVEL,
  MAIN_ROADS,
  MAP_ZONES
} from '../scripts/constants.js';
import {
  addBlock,
  buildCompoundBuilding,
  buildTree,
  buildContainer,
  buildHangar,
  buildIndustrialLandmark,
  buildCentralBridge
} from '../prefabs/buildingPrefab.js';

/**
 * Deterministic procedural height function for Konkan Frontline.
 * Terrain shares: ~40% land/jungle, ~25% urban flats, ~20% mountains, ~15% river/coast water.
 */
export function sampleTerrainHeight(x, z) {
  // Base gentle coastal rolling hills
  let h =
    Math.sin(x * 0.012) * Math.cos(z * 0.011) * 2.2 +
    Math.sin(x * 0.028 + 1.1) * Math.sin(z * 0.024) * 0.9 +
    1.1;

  // River channel running through central band (under Central Bridge at E4: x=60, z=-60)
  // Curves gently from west coast to east bay
  const riverCenterZ = -60 + Math.sin(x * 0.008) * 35;
  const distToRiver = Math.abs(z - riverCenterZ);
  if (distToRiver < 34) {
    const t = 1 - distToRiver / 34;
    h -= t * t * 4.4;
  }

  // Northern bay water around Fishing Village (D1-D2) and Port City docks (G1-H1)
  if (z < -390) {
    const t = Math.min(1, (-390 - z) / 80);
    h -= t * 3.5;
  }

  // Mountain Base & Southern Ridge (C7: x=-180, z=300 and surrounding southern highlands)
  const dMtn = Math.hypot(x - -180, z - 300);
  if (dMtn < 145) {
    const t = 1 - dMtn / 145;
    h += Math.pow(t, 1.4) * 16;
  }
  // Secondary mountain ridge along southwest/south
  const dRidge = Math.hypot(x - -50, z - 370);
  if (dRidge < 130) {
    const t = 1 - dRidge / 130;
    h += Math.pow(t, 1.5) * 12;
  }

  // Flatten urban pads for clean building placement
  const flattenZones = [
    { x: 300, z: -300, r: 95, target: 1.4 },  // Port City
    { x: 380, z: 120, r: 115, target: 1.8 },  // Airfield
    { x: 100, z: 100, r: 85, target: 1.6 },   // Industrial Plant
    { x: -180, z: 300, r: 48, target: 14.2 }  // Mountain Base plateau
  ];
  for (const pad of flattenZones) {
    const dist = Math.hypot(x - pad.x, z - pad.z);
    if (dist < pad.r) {
      const blend = Math.min(1, (1 - dist / pad.r) * 1.6);
      h = THREE.MathUtils.lerp(h, pad.target, blend);
    }
  }

  return h;
}

/**
 * Determine terrain biome color at (x, z, y) for vertex-colored blockout clarity.
 */
function sampleBiomeColor(x, z, y) {
  if (y < WATER_LEVEL + 0.15) return new THREE.Color(0xc2b280); // sandy riverbed/shore
  if (y > 9.5) return new THREE.Color(0x6d685f); // rocky mountain ridge

  // Desert Outpost (west / northwest A3-A4, B1-B2)
  if (x < -210 && z < 80) {
    return new THREE.Color(0xc8a464);
  }
  // Port City, Airfield, Industrial urban concrete tint
  const inUrban =
    Math.hypot(x - 300, z - -300) < 110 ||
    Math.hypot(x - 380, z - 120) < 125 ||
    Math.hypot(x - 100, z - 100) < 95;
  if (inUrban) {
    return new THREE.Color(0x68717a);
  }
  // Jungle Ruins dense deep green
  if (Math.hypot(x - -300, z - 240) < 125) {
    return new THREE.Color(0x326239);
  }
  // Default lush Konkan coastal grassland
  return new THREE.Color(0x4b7c47);
}

export class MapScene {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.colliders = [];
    this.zoneMarkers = [];
    this.scene.add(this.group);

    this._buildLighting();
    this._buildTerrainAndWater();
    this._buildRoads();
    this._buildAllZones();
    this._buildPerimeterBoundary();
  }

  /**
   * Returns walkable ground elevation at (x, z), including Central Bridge deck & ramps.
   */
  getHeightAt(x, z) {
    let h = sampleTerrainHeight(x, z);

    // Central Bridge walkable deck & approach ramps (at E4: x=60, z=-60)
    const bx = 60;
    const bz = -60;
    if (Math.abs(x - bx) <= 7.2) {
      const dz = Math.abs(z - bz);
      if (dz <= 48) {
        return Math.max(h, 2.4);
      }
      if (dz <= 64) {
        const t = 1 - (dz - 48) / 16;
        const rampY = THREE.MathUtils.lerp(sampleTerrainHeight(bx, bz + Math.sign(z - bz) * 64), 2.4, t);
        return Math.max(h, rampY);
      }
    }

    // Prevent sinking below shallow water floor
    return Math.max(h, WATER_LEVEL - 0.8);
  }

  _buildLighting() {
    this.scene.background = new THREE.Color(0x74b3e0);
    this.scene.fog = new THREE.FogExp2(0xa5cce3, 0.00125);

    const hemi = new THREE.HemisphereLight(0xdff2ff, 0x3b4d36, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe6bd, 1.65);
    sun.position.set(220, 310, 140);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 900;
    const d = 320;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    this.sunLight = sun;
    this.scene.add(sun);
  }

  _buildTerrainAndWater() {
    const segs = 128;
    const geom = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, segs, segs);
    geom.rotateX(-Math.PI / 2);

    const pos = geom.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTerrainHeight(x, z);
      pos.setY(i, y);

      const c = sampleBiomeColor(x, z, y);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02
    });
    const terrain = new THREE.Mesh(geom, terrainMat);
    terrain.receiveShadow = true;
    this.group.add(terrain);

    // Water plane (central river + northern bay + outer ocean border)
    const waterGeom = new THREE.PlaneGeometry(MAP_SIZE + 400, MAP_SIZE + 400);
    waterGeom.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x1d6d86,
      roughness: 0.2,
      metalness: 0.35,
      transparent: true,
      opacity: 0.84
    });
    const water = new THREE.Mesh(waterGeom, waterMat);
    water.position.y = WATER_LEVEL;
    water.receiveShadow = true;
    this.group.add(water);
  }

  _buildRoads() {
    const roadMat = new THREE.MeshStandardMaterial({
      color: 0x383e45,
      roughness: 0.9
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xe6b84c,
      roughness: 0.6
    });

    for (const road of MAIN_ROADS) {
      for (let i = 0; i < road.points.length - 1; i++) {
        const a = road.points[i];
        const b = road.points[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        const angle = Math.atan2(dx, dz);
        const cx = (a.x + b.x) / 2;
        const cz = (a.z + b.z) / 2;

        // Skip placing asphalt directly over the Central Bridge water gap (bridge deck covers it)
        const steps = Math.max(2, Math.ceil(len / 12));
        const segLen = len / steps;
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps;
          const sx = THREE.MathUtils.lerp(a.x, b.x, t);
          const sz = THREE.MathUtils.lerp(a.z, b.z, t);
          const sy = sampleTerrainHeight(sx, sz);
          if (sy < WATER_LEVEL + 0.1) continue;

          const seg = new THREE.Mesh(
            new THREE.BoxGeometry(ROAD_WIDTH, 0.16, segLen + 0.6),
            roadMat
          );
          seg.position.set(sx, sy + 0.06, sz);
          seg.rotation.y = angle;
          seg.receiveShadow = true;
          this.group.add(seg);

          if (s % 2 === 0) {
            const stripe = new THREE.Mesh(
              new THREE.BoxGeometry(0.28, 0.18, segLen * 0.5),
              stripeMat
            );
            stripe.position.set(sx, sy + 0.08, sz);
            stripe.rotation.y = angle;
            this.group.add(stripe);
          }
        }
      }
    }
  }

  _buildAllZones() {
    const h = (x, z) => sampleTerrainHeight(x, z);

    // 1. PORT CITY (G1-H3): Tall urban buildings & dock containers
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: 280, z: -310, w: 18, d: 18, floors: 4, wallColor: 0x8ea0b2, trimColor: 0x354656
    });
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: 335, z: -290, w: 16, d: 20, floors: 5, wallColor: 0x9aa8b6, trimColor: 0x2d3c4a
    });
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: 295, z: -255, w: 15, d: 14, floors: 3, wallColor: 0x7a8d9e, trimColor: 0x354656
    });
    buildContainer(this.group, this.colliders, h, 260, -355, 0, 0xc85432);
    buildContainer(this.group, this.colliders, h, 272, -355, 0.1, 0x2e6f95);
    buildContainer(this.group, this.colliders, h, 325, -350, Math.PI / 2, 0xd49b35);

    // 2. AIRFIELD (H4-H6, G6): Runway, twin hangars, ATC tower
    const afY = h(380, 120);
    addBlock(this.group, null, {
      x: 380, y: afY - 0.1, z: 120, w: 22, d: 190, color: 0x2a2f36, solid: false
    });
    // Runway centerline dashes
    for (let rz = 40; rz <= 200; rz += 20) {
      addBlock(this.group, null, {
        x: 380, y: afY + 0.02, z: rz, w: 1.2, h: 0.08, d: 8, color: 0xf1f5f9, solid: false
      });
    }
    buildHangar(this.group, this.colliders, h, 342, 85);
    buildHangar(this.group, this.colliders, h, 342, 155);
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: 416, z: 105, w: 12, d: 12, floors: 4, wallColor: 0xb9c2cc, trimColor: 0xc97b28
    });
    buildContainer(this.group, this.colliders, h, 412, 145, 0.4, 0x4b7043);

    // 3. INDUSTRIAL PLANT (E5-E6, F5): Tanks, crane, warehouses
    buildIndustrialLandmark(this.group, this.colliders, h, 100, 100);
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: 82, z: 125, w: 18, d: 14, floors: 2, wallColor: 0x7d766f, trimColor: 0x99582a
    });
    buildContainer(this.group, this.colliders, h, 126, 122, 0, 0x99582a);
    buildContainer(this.group, this.colliders, h, 126, 134, 0, 0x4f5d75);

    // 4. MOUNTAIN BASE (C7): Bunker, helipad, fortified walls
    const mbY = h(-180, 300);
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: -185, z: 292, w: 18, d: 14, floors: 2, wallColor: 0x62676d, trimColor: 0x3b4046
    });
    // Helipad slab
    addBlock(this.group, this.colliders, {
      x: -158, y: mbY - 0.1, z: 312, w: 16, h: 0.4, d: 16, color: 0x4a5058
    });
    addBlock(this.group, null, {
      x: -158, y: mbY + 0.31, z: 312, w: 7, h: 0.08, d: 1.5, color: 0xf4c430, solid: false
    });
    addBlock(this.group, this.colliders, {
      x: -206, y: mbY, z: 315, w: 2.5, h: 2.2, d: 18, color: 0x555b62
    });

    // 5. JUNGLE RUINS (B6-B7): Stone pillars, ruined walls, dense trees
    const ruinCoords = [
      { x: -300, z: 240, w: 12, d: 2 },
      { x: -314, z: 225, w: 2, d: 14 },
      { x: -286, z: 255, w: 2, d: 14 },
      { x: -275, z: 222, w: 10, d: 2 },
      { x: -322, z: 262, w: 10, d: 2 }
    ];
    for (const r of ruinCoords) {
      addBlock(this.group, this.colliders, {
        x: r.x, y: h(r.x, r.z), z: r.z, w: r.w, h: 3.4, d: r.d, color: 0x6e7363
      });
    }
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const rad = 24 + (i % 4) * 20;
      const tx = -300 + Math.cos(ang) * rad;
      const tz = 240 + Math.sin(ang) * rad;
      buildTree(this.group, this.colliders, h, tx, tz, 1.1 + (i % 3) * 0.25, true);
    }

    // 6. FISHING VILLAGE (D1-D2, E2): Wooden stilt huts & piers
    const huts = [
      { x: -55, z: -345 },
      { x: -30, z: -355 },
      { x: -5, z: -340 },
      { x: 20, z: -355 }
    ];
    for (const hut of huts) {
      buildCompoundBuilding(this.group, this.colliders, h, {
        x: hut.x, z: hut.z, w: 8, d: 8, floors: 1, floorHeight: 3.2, wallColor: 0x8f6b47, trimColor: 0x5c3d24
      });
    }
    // Wooden pier extending into northern bay
    addBlock(this.group, this.colliders, {
      x: -25, y: WATER_LEVEL + 0.8, z: -388, w: 5, h: 0.4, d: 28, color: 0x6b4b2f
    });

    // 7. CENTRAL BRIDGE (E4): Choke point over river
    buildCentralBridge(this.group, this.colliders, 60, -60);

    // 8. DESERT OUTPOST (A3-A4, B1-B2): Outpost compounds & arid rocks
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: -365, z: -185, w: 14, d: 14, floors: 2, wallColor: 0xc29b68, trimColor: 0x8a643b
    });
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: -335, z: -290, w: 12, d: 10, floors: 1, wallColor: 0xb88f5a, trimColor: 0x7a562d
    });
    buildCompoundBuilding(this.group, this.colliders, h, {
      x: -380, z: -115, w: 12, d: 12, floors: 2, wallColor: 0xc9a372, trimColor: 0x8a643b
    });
    for (let i = 0; i < 12; i++) {
      const rx = -410 + ((i * 37) % 140);
      const rz = -320 + ((i * 53) % 280);
      addBlock(this.group, this.colliders, {
        x: rx, y: h(rx, rz), z: rz, w: 3.5, h: 2.2, d: 3.2, color: 0xa68353, rotY: i * 0.5
      });
    }

    // Scattered Konkan palm/coastal trees & roadside cover across central grasslands
    const scatterCoords = [
      [-120, -180], [-80, -140], [160, -190], [210, -120],
      [-140, 40], [-95, 115], [190, 210], [240, 260],
      [-20, 175], [30, -210], [140, -20], [-210, 110]
    ];
    scatterCoords.forEach(([tx, tz], idx) => {
      const ty = h(tx, tz);
      if (ty > WATER_LEVEL + 0.4) {
        buildTree(this.group, this.colliders, h, tx, tz, 1.0 + (idx % 2) * 0.3, false);
      }
    });

    // Roadside tactical cover crates near Central Bridge approaches (E4) for immediate firefights
    addBlock(this.group, this.colliders, { x: 48, y: h(48, 8), z: 8, w: 2.5, h: 1.6, d: 2.5, color: 0x6c584c });
    addBlock(this.group, this.colliders, { x: 72, y: h(72, 16), z: 16, w: 2.5, h: 1.6, d: 2.5, color: 0x4a5759 });
    addBlock(this.group, this.colliders, { x: 52, y: h(52, -125), z: -125, w: 3.0, h: 1.7, d: 2.2, color: 0x6c584c });
  }

  _buildPerimeterBoundary() {
    // Low visual sea-wall / perimeter buoys marking the playable 960x960 boundary
    const half = MAP_HALF - 4;
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xd14f45, roughness: 0.7 });
    const thickness = 2;
    const height = 3;
    const segments = [
      { x: 0, z: -half, w: MAP_SIZE, d: thickness },
      { x: 0, z: half, w: MAP_SIZE, d: thickness },
      { x: -half, z: 0, w: thickness, d: MAP_SIZE },
      { x: half, z: 0, w: thickness, d: MAP_SIZE }
    ];
    for (const s of segments) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(s.w, height, s.d), wallMat);
      mesh.position.set(s.x, WATER_LEVEL + height / 2, s.z);
      this.group.add(mesh);
    }
  }

  /**
   * Find closest named zone to (x, z) for HUD display.
   */
  getZoneAt(x, z) {
    let best = MAP_ZONES[0];
    let bestScore = Infinity;
    for (const zDef of MAP_ZONES) {
      const dist = Math.hypot(x - zDef.center.x, z - zDef.center.z);
      if (dist < zDef.radius) return zDef;
      if (dist < bestScore) {
        bestScore = dist;
        best = zDef;
      }
    }
    return bestScore < 200 ? best : { name: 'Konkan Wilds', gridLabel: '', lootTier: 'LOW' };
  }
}
