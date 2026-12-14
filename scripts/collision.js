import * as THREE from 'three';
import { MAP_HALF } from './constants.js';

/**
 * Resolve horizontal movement against world bounds & AABB colliders (with step-up support).
 */
export function moveWithCollisions(pos, dx, dz, radius, height, colliders, getHeightAt) {
  const bound = MAP_HALF - 6;

  // Try X axis
  let nextX = THREE.MathUtils.clamp(pos.x + dx, -bound, bound);
  if (!collidesHorizontal(nextX, pos.z, pos.y, radius, height, colliders)) {
    pos.x = nextX;
  }

  // Try Z axis
  let nextZ = THREE.MathUtils.clamp(pos.z + dz, -bound, bound);
  if (!collidesHorizontal(pos.x, nextZ, pos.y, radius, height, colliders)) {
    pos.z = nextZ;
  }

  const groundY = getHeightAt(pos.x, pos.z);
  return groundY;
}

function collidesHorizontal(x, z, y, radius, height, colliders) {
  const stepTolerance = 0.65; // allow walking onto low curbs/bridge ramps
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (y + stepTolerance >= c.maxY || y + height <= c.minY) continue;
    if (
      x + radius > c.minX &&
      x - radius < c.maxX &&
      z + radius > c.minZ &&
      z - radius < c.maxZ
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Ray-AABB intersection test for fast shooting occlusion checks against colliders.
 * Returns closest hit distance <= maxDist, or null.
 */
export function raycastColliders(origin, dir, maxDist, colliders) {
  let closest = maxDist;
  let hit = false;

  const invX = dir.x !== 0 ? 1 / dir.x : 1e9;
  const invY = dir.y !== 0 ? 1 / dir.y : 1e9;
  const invZ = dir.z !== 0 ? 1 / dir.z : 1e9;

  for (let i = 0; i < colliders.length; i++) {
    const b = colliders[i];
    const t1 = (b.minX - origin.x) * invX;
    const t2 = (b.maxX - origin.x) * invX;
    const t3 = (b.minY - origin.y) * invY;
    const t4 = (b.maxY - origin.y) * invY;
    const t5 = (b.minZ - origin.z) * invZ;
    const t6 = (b.maxZ - origin.z) * invZ;

    const tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4), Math.min(t5, t6));
    const tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4), Math.max(t5, t6));

    if (tmax >= 0 && tmin <= tmax && tmin >= 0 && tmin < closest) {
      closest = tmin;
      hit = true;
    }
  }

  return hit ? closest : null;
}
