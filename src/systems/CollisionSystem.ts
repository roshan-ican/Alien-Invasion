export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export function distSq3(a: Vec3Like, b: Vec3Like): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return dx * dx + dy * dy + dz * dz;
}

export function sphereIntersects(
  a: Vec3Like,
  ra: number,
  b: Vec3Like,
  rb: number,
): boolean {
  const r = ra + rb;
  return distSq3(a, b) <= r * r;
}

/**
 * Shortest distance squared from point P to line segment AB.
 * Used for swept Heat-Ray beam and fast laser bolt collision checks.
 */
export function pointSegmentDistSq(p: Vec3Like, a: Vec3Like, b: Vec3Like): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-8) return distSq3(p, a);

  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  const cz = a.z + abz * t;

  const dx = p.x - cx;
  const dy = p.y - cy;
  const dz = p.z - cz;
  return dx * dx + dy * dy + dz * dz;
}

export function capsuleIntersectsSphere(
  segA: Vec3Like,
  segB: Vec3Like,
  capsuleRadius: number,
  sphereCenter: Vec3Like,
  sphereRadius: number,
): boolean {
  const r = capsuleRadius + sphereRadius;
  return pointSegmentDistSq(sphereCenter, segA, segB) <= r * r;
}

export interface AimTarget {
  id: string;
  position: Vec3Like;
  radius: number;
}

/**
 * Selects the best target inside a forward aim cone (for keyboard-first plasma aim assist).
 */
export function findAimAssistTarget(
  origin: Vec3Like,
  targets: readonly AimTarget[],
  maxAngleRad: number,
  maxDistance = 175,
): AimTarget | null {
  const cosLimit = Math.cos(maxAngleRad);
  let best: AimTarget | null = null;
  let bestScore = -Infinity;

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const dx = t.position.x - origin.x;
    const dy = t.position.y - origin.y;
    const dz = t.position.z - origin.z;
    // Targets must be ahead along -Z
    if (dz >= -2) continue;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > maxDistance || dist < 1e-4) continue;

    // Forward direction is (0, 0, -1), so dot(dir, forward) = -dz / dist
    const cosAngle = -dz / dist;
    if (cosAngle < cosLimit) continue;

    const score = cosAngle * 2.0 - dist / maxDistance;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }

  return best;
}
