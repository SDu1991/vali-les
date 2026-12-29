import { CAVE_HALLS, CAVE_NODES } from '../../data/caves.ts';
import { WORMS, type WormId } from '../../data/worms.ts';
import { TAU, seededRandom } from '../core/math.ts';
import { caveDistance, caveWaterDepth, tunnels } from './caves.ts';
import { groundHeight } from './terrain.ts';

/** Что стоит, висит и ползает в пещерах. Места выбираются один раз и всегда одинаковы. */

export type DecorKind = 'stalactite' | 'stalagmite' | 'shroom' | 'crystal' | 'bones' | 'rubble';

export interface CaveSpot {
  x: number;
  y: number;
  z: number;
  /** Куда смотрит поверхность. */
  nx: number;
  ny: number;
  nz: number;
  size: number;
  turn: number;
}

export interface Decor extends CaveSpot {
  kind: DecorKind;
}

export interface CaveWorm extends CaveSpot {
  key: number;
  worm: WormId;
}

/** Свет от грибов и кристаллов. */
export interface Glow {
  x: number;
  y: number;
  z: number;
  color: [number, number, number];
}

export const decor: Decor[] = [];
export const caveWorms: CaveWorm[] = [];
export const glows: Glow[] = [];

const random = seededRandom(8086);

/** Летит от точки внутри хода, пока не упрётся в стену. */
function reachWall(x: number, y: number, z: number, dx: number, dy: number, dz: number): CaveSpot | null {
  for (let t = 0.4; t < 16; t += 0.3) {
    const px = x + dx * t;
    const py = y + dy * t;
    const pz = z + dz * t;
    if (caveDistance(px, py, pz) < 0) continue;
    if (groundHeight(px, pz) - py < 1.5) return null; // Вылетели наружу через вход.
    let near = t - 0.3;
    let far = t;
    for (let i = 0; i < 6; i++) {
      const middle = (near + far) / 2;
      if (caveDistance(x + dx * middle, y + dy * middle, z + dz * middle) < 0) near = middle;
      else far = middle;
    }
    const wx = x + dx * near;
    const wy = y + dy * near;
    const wz = z + dz * near;
    const e = 0.18;
    const nx = caveDistance(wx - e, wy, wz) - caveDistance(wx + e, wy, wz);
    const ny = caveDistance(wx, wy - e, wz) - caveDistance(wx, wy + e, wz);
    const nz = caveDistance(wx, wy, wz - e) - caveDistance(wx, wy, wz + e);
    const length = Math.hypot(nx, ny, nz) || 1;
    return { x: wx, y: wy, z: wz, nx: nx / length, ny: ny / length, nz: nz / length, size: 1, turn: random() * TAU };
  }
  return null;
}

function addGlow(spot: CaveSpot, color: Glow['color']): void {
  if (glows.some((g) => Math.hypot(g.x - spot.x, g.y - spot.y, g.z - spot.z) < 6.5)) return;
  glows.push({ x: spot.x + spot.nx * 0.5, y: spot.y + spot.ny * 0.5, z: spot.z + spot.nz * 0.5, color });
}

const totalWeight = WORMS.reduce((sum, w) => sum + w.weight, 0);
function pickWorm(): WormId {
  let roll = random() * totalWeight;
  return WORMS.find((w) => (roll -= w.weight) <= 0)?.id ?? 'rainGiant';
}

/** Ставит что-нибудь на поверхность: выбор зависит от того, пол это, стена или потолок. */
function furnish(x: number, y: number, z: number, reach: number, hall: string | null): void {
  const angle = random() * TAU;
  const tilt = random();
  const up = tilt < 0.3 ? 1 : tilt < 0.78 ? -1 : 0;
  const flat = up ? 0.75 * random() : 1;
  const dy = up ? up * (0.6 + random() * 0.4) : random() * 0.8 - 0.5;
  const length = Math.hypot(flat, dy);
  const spot = reachWall(x, y, z, (Math.cos(angle) * flat) / length, dy / length, (Math.sin(angle) * flat) / length);
  if (!spot || caveWaterDepth(spot.x, spot.y, spot.z) > -0.1) return;
  const roll = random();
  if (spot.ny < -0.45) {
    decor.push({ ...spot, kind: 'stalactite', size: (0.45 + random() * 0.8) * Math.min(1.7, reach / 3) });
    return;
  }
  const crystals = hall === 'crystal' ? 0.5 : hall === 'nest' ? 0.12 : 0.05;
  const shrooms = hall === 'lake' ? 0.42 : 0.24;
  if (roll < crystals) {
    decor.push({ ...spot, kind: 'crystal', size: (0.5 + random() * 0.9) * (hall === 'crystal' ? 1.5 : 1) });
    addGlow(spot, [1, 0.42, 0.75]);
  } else if (roll < crystals + shrooms) {
    decor.push({ ...spot, kind: 'shroom', size: 0.6 + random() * 0.8 });
    addGlow(spot, random() < 0.6 ? [0.3, 0.95, 0.8] : [0.5, 0.6, 1]);
  } else if (spot.ny > 0.55) {
    // Червяки любят гнездо и сырость у озера.
    const worms = hall === 'nest' ? 0.75 : hall === 'lake' ? 0.5 : 0.36;
    if (random() < worms) {
      caveWorms.push({ ...spot, key: caveWorms.length, worm: hall === 'crystal' && random() < 0.35 ? 'crystalWorm' : pickWorm(), size: 0.85 + random() * 0.5 });
    } else if (random() < 0.62) decor.push({ ...spot, kind: 'stalagmite', size: (0.35 + random() * 0.7) * Math.min(1.7, reach / 3) });
    else decor.push({ ...spot, kind: random() < 0.25 ? 'bones' : 'rubble', size: 0.6 + random() * 0.8 });
  }
}

for (const { a, b, rough } of tunnels) {
  const length = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  for (let s = rough ? 1 : 9; s < length; s += 1.05) {
    const t = s / length;
    furnish(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, Math.min(a.r, b.r), null);
  }
}
for (const { node } of CAVE_HALLS) {
  const { x, y, z, r } = CAVE_NODES[node]!;
  for (let i = 0; i < r * 13; i++) {
    const angle = random() * TAU;
    const away = random() * r * 0.45;
    furnish(x + Math.cos(angle) * away, y, z + Math.sin(angle) * away, r, node);
  }
}
