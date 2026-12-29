import { NEIGHBOURS, SHIPYARD } from '../../data/neighbours.ts';
import { SP, SPECIES } from '../../data/species.ts';
import { isCut } from './caves.ts';
import { isNearPlace } from '../../data/places.ts';
import { ZONE, ZONES } from '../../data/zones.ts';
import { TAU, noise, seededRandom } from '../core/math.ts';
import { forEachTreeNear } from './forest.ts';
import { GRANDPA_POSITION, PLAY_RADIUS, distanceToPath, groundHeight, slopeAt, waterDepth, zoneAt } from './terrain.ts';

/** Валуны, поваленные стволы и старые пни: всё, обо что можно споткнуться в лесу. */

export interface Boulder {
  x: number; y: number; z: number;
  size: number;
  /** Сплющенность и поворот делают камни разными. */
  flat: number;
  yaw: number;
  seed: number;
}

export interface OldLog {
  x: number; y: number; z: number;
  yaw: number;
  tilt: number;
  length: number;
  radius: number;
  species: number;
}

export interface OldStump {
  x: number; y: number; z: number;
  height: number;
  radius: number;
  species: number;
  /** cut: спилен ровно; broken: сломан ветром. */
  kind: 'cut' | 'broken';
}

/** Круг, сквозь который нельзя пройти. На верх можно запрыгнуть. */
export interface Obstacle {
  x: number;
  z: number;
  radius: number;
  top: number;
}

const random = seededRandom(31337);
const between = (a: number, b: number): number => a + random() * (b - a);

/** Свободно ли место: не на тропе, не в воде и не внутри дерева. */
function isFree(x: number, z: number, radius: number): boolean {
  const r = Math.hypot(x, z);
  if (r < 34 || r > PLAY_RADIUS - 8 || isNearPlace(x, z, radius + 1.5) || isCut(x, z, radius + 1) || distanceToPath(x, z) < radius + 2) return false;
  if (Math.hypot(x - GRANDPA_POSITION.x, z - GRANDPA_POSITION.z) < 15) return false;
  if (waterDepth(x, z) > 0.3) return false;
  let free = true;
  forEachTreeNear(x, z, radius + 3, (tree) => {
    if (Math.hypot(tree.x - x, tree.z - z) < tree.radius + radius + 0.25) free = false;
  });
  return free;
}

function scatter<T>(count: number, radius: number, create: (x: number, z: number) => T | null): T[] {
  const list: T[] = [];
  for (let attempt = 0; attempt < count * 14 && list.length < count; attempt++) {
    const angle = random() * TAU;
    const distance = 36 + Math.sqrt(random()) * (PLAY_RADIUS - 46);
    const x = Math.cos(angle) * distance;
    const z = Math.sin(angle) * distance;
    if (!isFree(x, z, radius)) continue;
    const item = create(x, z);
    if (item) list.push(item);
  }
  return list;
}

const treesOf = (x: number, z: number): number => {
  const common = ZONES[zoneAt(x, z)]!.mix.map(([species]) => species).filter((s) => s !== SP.sequoia);
  return common[Math.floor(random() * common.length)] ?? SP.spruce;
};

/** Насколько каменист каждый лес: доля удачных попыток поставить валун. */
const ROCKINESS: Record<number, number> = {
  [ZONE.north]: 0.6, [ZONE.giants]: 0.6, [ZONE.mountains]: 0.95, [ZONE.rocks]: 1.1, [ZONE.lakes]: 0.25, [ZONE.swamp]: 0.2,
};

export const boulders: Boulder[] = scatter(1400, 1.1, (x, z) => {
  const zone = zoneAt(x, z);
  const rockiness = ROCKINESS[zone] ?? 0.42;
  // Камни любят собираться в россыпи.
  if (noise(x * 0.03 + 11, z * 0.03) < 0.85 - rockiness * 0.75) return null;
  const wild = zone === ZONE.mountains || zone === ZONE.rocks;
  const roll = random();
  const size = wild && roll < 0.14 ? between(2.4, 5) : roll < 0.2 ? between(1.3, 2.3) : between(0.35, 1.1);
  if (size > 1.5 && distanceToPath(x, z) < size + 2.5) return null;
  return { x, z, y: groundHeight(x, z), size, flat: between(0.55, 0.95), yaw: random() * TAU, seed: random() };
});

export const oldLogs: OldLog[] = scatter(330, 1.2, (x, z) => {
  const species = treesOf(x, z);
  const length = between(3.2, 7.5);
  const radius = Math.min(0.42, SPECIES[species]!.radius * between(0.75, 1.1));
  const yaw = random() * TAU;
  const dx = Math.sin(yaw) * length * 0.5;
  const dz = Math.cos(yaw) * length * 0.5;
  const a = groundHeight(x - dx, z - dz);
  const b = groundHeight(x + dx, z + dz);
  if (slopeAt(x, z) > 0.6 || Math.abs(a - b) > length * 0.45 || distanceToPath(x + dx, z + dz) < 1.5 || distanceToPath(x - dx, z - dz) < 1.5) return null;
  const y = Math.max((a + b) / 2, groundHeight(x, z)) + radius * 0.62;
  return { x, y, z, yaw, tilt: Math.atan2(b - a, length), length, radius, species };
});

export const oldStumps: OldStump[] = scatter(430, 0.5, (x, z) => {
  const species = treesOf(x, z);
  const kind = random() < 0.58 ? 'cut' : 'broken';
  return {
    x, z, y: groundHeight(x, z) - 0.05, species, kind,
    radius: SPECIES[species]!.radius * between(0.9, 1.3),
    height: kind === 'cut' ? between(0.3, 0.75) : between(0.9, 2.9),
  };
});

const CELL = 8;
const grid = new Map<string, Obstacle[]>();
const keyOf = (x: number, z: number): string => `${Math.floor(x / CELL)}_${Math.floor(z / CELL)}`;

function addObstacle(obstacle: Obstacle): void {
  const key = keyOf(obstacle.x, obstacle.z);
  const list = grid.get(key);
  if (list) list.push(obstacle);
  else grid.set(key, [obstacle]);
}

for (const { x, y, z, size, flat } of boulders) {
  if (size > 0.45) addObstacle({ x, z, radius: size * 0.85, top: y + size * flat * 0.85 });
}
for (const log of oldLogs) {
  // Ствол заменяем цепочкой кругов.
  const count = Math.ceil(log.length / (log.radius * 1.6));
  for (let i = 0; i < count; i++) {
    const along = ((i + 0.5) / count - 0.5) * log.length;
    addObstacle({
      x: log.x + Math.sin(log.yaw) * along, z: log.z + Math.cos(log.yaw) * along,
      radius: log.radius, top: log.y + Math.sin(log.tilt) * along + log.radius * 0.95,
    });
  }
}
for (const { x, y, z, radius, height } of oldStumps) addObstacle({ x, z, radius: radius * 1.05, top: y + height });

// Соседи и стройка ковчега.
for (const { x, z } of NEIGHBOURS) addObstacle({ x, z, radius: 0.42, top: groundHeight(x, z) + 1.9 });
for (let i = -2; i <= 2; i++) {
  addObstacle({
    x: SHIPYARD.x + Math.sin(SHIPYARD.yaw) * i * 2.7, z: SHIPYARD.z + Math.cos(SHIPYARD.yaw) * i * 2.7,
    radius: i ? 2.1 : 2.6, top: groundHeight(SHIPYARD.x, SHIPYARD.z) + 3.4,
  });
}

export function forEachObstacleNear(x: number, z: number, visit: (obstacle: Obstacle) => void): void {
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) grid.get(keyOf(x + i * CELL, z + j * CELL))?.forEach(visit);
  }
}

/** Высота препятствия под ногами, если игрок стоит на нём, иначе −∞. */
export function standingHeight(x: number, y: number, z: number): number {
  let height = -Infinity;
  forEachObstacleNear(x, z, (o) => {
    if (y > o.top - 0.3 && Math.hypot(o.x - x, o.z - z) < o.radius + 0.12) height = Math.max(height, o.top);
  });
  return height;
}
