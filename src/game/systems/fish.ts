import { FISH, fishKind, type FishId, type FishKind, type WaterId } from '../../data/fish.ts';
import { LAKES, RIVERS, TARN } from '../../data/waters.ts';
import { ZONE } from '../../data/zones.ts';
import { sounds } from '../core/audio.ts';
import { TAU, approach, clamp, pick, randomRange } from '../core/math.ts';
import { groundHeight, riverLines, waterDepth, waterLevelAt, zoneAt } from '../world/terrain.ts';
import { cave } from './caves.ts';
import { burst } from './particles.ts';
import { player } from './player.ts';
import { swim } from './swimming.ts';

/** Жизнь рыб: стаи бродят на своей глубине, пугаются пловца и всплесков, иногда выпрыгивают. */

export interface Fish {
  kind: FishKind;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** Во сколько раз длиннее или короче модели, м. */
  length: number;
  speed: number;
  /** Место в стае. */
  offset: { x: number; y: number; z: number };
  /** hooked: рыбой управляет fishing.ts. leap: летит над водой. */
  state: 'school' | 'hooked' | 'leap';
  vy: number;
  scare: number;
}

interface School {
  kind: FishKind;
  water: WaterId;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
  timer: number;
  fish: Fish[];
}

/** Рыбы живут только вокруг игрока: дальше их всё равно не видно. */
const REACH = 46;
const MAX_SCHOOLS = 9;
const MAX_FISH = 44;

export const schools: School[] = [];
/** Рыба на крючке: она не из стаи. */
export const loner: { fish: Fish | null } = { fish: null };

/** Какой водоём в точке карты. */
export function waterAt(x: number, z: number): WaterId | null {
  if (waterDepth(x, z) < 0.3) return null;
  if (Math.hypot(x - TARN.x, z - TARN.z) < TARN.radius * 1.3) return 'Небесное';
  const lake = LAKES.find((l) => Math.hypot(x - l.x, z - l.z) < l.radius * 1.25);
  if (lake) return lake.name as WaterId;
  for (const [i, line] of riverLines.entries()) {
    const reach = RIVERS[i]!.half + 2;
    if (line.some((p) => Math.abs(p.x - x) < reach && Math.abs(p.z - z) < reach)) return RIVERS[i]!.name as WaterId;
  }
  return zoneAt(x, z) === ZONE.swamp ? 'болото' : null;
}

/** Виды, которым подходит это место: водоём и глубина. */
export const fishOf = (water: WaterId, depth: number): FishKind[] =>
  FISH.filter((kind) => kind.waters.includes(water) && depth > kind.depth[0]);

export function pickWeighted<T>(items: T[], weight: (item: T) => number): T | null {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let roll = Math.random() * total;
  return items.find((item) => (roll -= weight(item)) <= 0) ?? items.at(-1) ?? null;
}

const suitable = (kind: FishKind, water: WaterId, x: number, z: number): boolean =>
  waterDepth(x, z) > Math.max(0.75, kind.depth[0]) && waterAt(x, z) === water;

/** Глубина, на которой рыба держится в этом месте. */
function levelFor(kind: FishKind, x: number, z: number): number {
  const top = waterLevelAt(x, z);
  const bottom = groundHeight(x, z);
  const want = top - randomRange(kind.depth[0], kind.depth[1]);
  return clamp(want, bottom + 0.25 + kind.length * 0.2, top - 0.3 - kind.length * 0.15);
}

export function createFish(kind: FishKind, x: number, y: number, z: number, size = randomRange(0.8, 1.25)): Fish {
  return {
    kind, x, y, z, yaw: Math.random() * TAU, pitch: 0, length: kind.length * size, speed: kind.speed * 0.4,
    offset: { x: randomRange(-1, 1), y: randomRange(-1, 1), z: randomRange(-1, 1) }, state: 'school', vy: 0, scare: 0,
  };
}

let untilSpawn = 0;
let untilLeap = 12;
let count = 0;

export function resetFish(): void {
  schools.length = 0;
  loner.fish = null;
}

/** Всплеск или пловец: рыбы ближе radius бросаются врассыпную. */
export function startle(x: number, z: number, radius: number): void {
  for (const school of schools) {
    for (const fish of school.fish) if (Math.hypot(fish.x - x, fish.z - z) < radius) fish.scare = randomRange(1, 2.2);
  }
}

export function updateFish(dt: number): void {
  untilSpawn -= dt;
  if (untilSpawn < 0) {
    untilSpawn = 0.3;
    for (let i = schools.length - 1; i >= 0; i--) {
      if (cave.inside || Math.hypot(schools[i]!.x - player.x, schools[i]!.z - player.z) > REACH + 8) schools.splice(i, 1);
    }
    count = schools.reduce((sum, { fish }) => sum + fish.length, 0);
    if (!cave.inside && schools.length < MAX_SCHOOLS && count < MAX_FISH) for (let i = 0; i < 3; i++) spawnSchool();
  }
  if (!schools.length) return;
  for (const school of schools) updateSchool(school, dt);
  untilLeap -= dt;
  if (untilLeap < 0) {
    untilLeap = randomRange(9, 26);
    leap();
  }
}

function spawnSchool(): void {
  const angle = Math.random() * TAU;
  // Не возникаем на глазах у пловца: за туманом воды.
  const distance = randomRange(swim.under > 0.5 ? 20 : 9, REACH);
  const x = player.x + Math.cos(angle) * distance;
  const z = player.z + Math.sin(angle) * distance;
  const depth = waterDepth(x, z);
  if (depth < 0.8) return;
  const water = waterAt(x, z);
  if (!water) return;
  const kind = pickWeighted(fishOf(water, depth), (k) => k.common ** 0.75);
  if (!kind) return;
  const y = levelFor(kind, x, z);
  const size = Math.round(randomRange(kind.school[0], kind.school[1]));
  const school: School = { kind, water, x, y, z, targetX: x, targetZ: z, timer: 0, fish: [] };
  const width = 0.35 + kind.length * Math.sqrt(size) * 0.9;
  for (let i = 0; i < size; i++) {
    const fish = createFish(kind, x, y, z);
    fish.offset.x *= width;
    fish.offset.z *= width;
    fish.offset.y *= Math.min(0.7, width * 0.4);
    fish.x += fish.offset.x;
    fish.z += fish.offset.z;
    fish.y += fish.offset.y;
    school.fish.push(fish);
  }
  schools.push(school);
}

function updateSchool(school: School, dt: number): void {
  const { kind } = school;
  school.timer -= dt;
  const dx = school.targetX - school.x;
  const dz = school.targetZ - school.z;
  const left = Math.hypot(dx, dz);
  if (left < 0.6 || school.timer < 0) {
    // Щука и сом подолгу стоят в засаде, остальные всё время в пути.
    school.timer = kind.school[1] === 1 ? randomRange(6, 16) : randomRange(5, 11);
    for (let i = 0; i < 6; i++) {
      const angle = Math.random() * TAU;
      const far = randomRange(4, 13);
      const x = school.x + Math.cos(angle) * far;
      const z = school.z + Math.sin(angle) * far;
      if (!suitable(kind, school.water, x, z)) continue;
      Object.assign(school, { targetX: x, targetZ: z });
      break;
    }
  } else {
    const step = Math.min(left, kind.speed * 0.38 * dt);
    school.x += (dx / left) * step;
    school.z += (dz / left) * step;
  }
  const floor = groundHeight(school.x, school.z);
  const top = waterLevelAt(school.x, school.z);
  const want = clamp(top - (kind.depth[0] + kind.depth[1]) / 2, floor + 0.35, top - 0.4);
  school.y = approach(school.y, want, 0.25, dt);
  for (const fish of school.fish) {
    if (fish.state === 'leap') fly(fish, dt);
    else follow(fish, school, dt);
  }
}

function follow(fish: Fish, school: School, dt: number): void {
  const { kind } = fish;
  let goalX = school.x + fish.offset.x;
  let goalY = school.y + fish.offset.y;
  let goalZ = school.z + fish.offset.z;
  const px = fish.x - player.x;
  const py = fish.y - player.y - 1;
  const pz = fish.z - player.z;
  const near = Math.hypot(px, py, pz);
  // Плывущий или бредущий по воде человек пугает, стоящий на берегу нет.
  if (near < (player.speed > 1 ? 3.6 : 1.7) && player.y < waterLevelAt(fish.x, fish.z) - 0.3) fish.scare = Math.max(fish.scare, 1.1);
  let pace = kind.speed * 0.45;
  if (fish.scare > 0) {
    fish.scare -= dt;
    pace = kind.speed * 2.3;
    const away = Math.hypot(px, pz) || 1;
    goalX = fish.x + (px / away) * 4 + fish.offset.x;
    goalZ = fish.z + (pz / away) * 4 + fish.offset.z;
    goalY = fish.y - 0.5;
  }
  const dx = goalX - fish.x;
  const dz = goalZ - fish.z;
  const flat = Math.hypot(dx, dz);
  const eager = clamp(flat / 0.9, 0.16, 1.6);
  turn(fish, Math.atan2(-dx, -dz), fish.scare > 0 ? 9 : flat > 0.25 ? 2.4 : 0.35, dt);
  fish.speed = approach(fish.speed, pace * eager, fish.scare > 0 ? 9 : 2, dt);
  const nextX = fish.x - Math.sin(fish.yaw) * fish.speed * dt;
  const nextZ = fish.z - Math.cos(fish.yaw) * fish.speed * dt;
  const top = waterLevelAt(nextX, nextZ) - 0.22 - fish.length * 0.18;
  const bottom = groundHeight(nextX, nextZ) + 0.12 + fish.length * 0.18;
  if (bottom < top) {
    fish.x = nextX;
    fish.z = nextZ;
  } else turn(fish, Math.atan2(-(school.x - fish.x), -(school.z - fish.z)), 8, dt); // Мель: разворачивается к стае.
  const y = clamp(goalY, bottom, Math.max(bottom, top));
  const before = fish.y;
  fish.y = approach(fish.y, y, 1.3, dt);
  fish.pitch = approach(fish.pitch, clamp(((fish.y - before) / Math.max(dt, 1e-3)) * 0.5, -0.5, 0.5), 5, dt);
}

export function turn(fish: Fish, goal: number, rate: number, dt: number): void {
  const difference = Math.atan2(Math.sin(goal - fish.yaw), Math.cos(goal - fish.yaw));
  fish.yaw += difference * Math.min(1, rate * dt);
}

/** Рыба выпрыгивает за мошкой. */
function leap(): void {
  const ready = schools.flatMap(({ fish }) => fish).filter((fish) => {
    const top = waterLevelAt(fish.x, fish.z);
    return fish.state === 'school' && top - fish.y < 2.4 && fish.length < 1 && Math.hypot(fish.x - player.x, fish.z - player.z) < 32;
  });
  if (!ready.length || swim.under > 0.5) return;
  const fish = pick(ready);
  fish.state = 'leap';
  fish.y = waterLevelAt(fish.x, fish.z);
  fish.vy = randomRange(2.6, 3.6);
  splashAt(fish.x, fish.z, 0.25);
}

function fly(fish: Fish, dt: number): void {
  fish.vy -= 9.5 * dt;
  fish.y += fish.vy * dt;
  fish.x -= Math.sin(fish.yaw) * 1.6 * dt;
  fish.z -= Math.cos(fish.yaw) * 1.6 * dt;
  fish.pitch = clamp(fish.vy * 0.35, -1.2, 1.2);
  if (fish.vy < 0 && fish.y < waterLevelAt(fish.x, fish.z) - 0.1) {
    fish.state = 'school';
    splashAt(fish.x, fish.z, 0.3);
  }
}

export function splashAt(x: number, z: number, size: number): void {
  const y = waterLevelAt(x, z);
  sounds.splash(size, { x, y, z });
  burst(x, y + 0.05, z, { count: Math.round(8 + size * 20), color: [0xf2fbfa, 0xcfe6e2], size: 0.03 + size * 0.05, speed: 1.4 + size * 1.6, life: 0.6, spread: 0.08 + size * 0.15 });
}

/** Сколько рыб этого вида видно рядом с точкой: там и клюёт охотнее. */
export const fishNear = (id: FishId, x: number, z: number, radius: number): number =>
  schools.reduce((sum, school) => sum + (school.kind.id === id && Math.hypot(school.x - x, school.z - z) < radius ? school.fish.length : 0), 0);

/** Забирает рыбу из ближайшей стаи или пускает новую из глубины: она пойдёт к крючку. */
export function callFish(id: FishId, x: number, z: number, size: number): Fish {
  const kind = fishKind(id);
  let best: { school: School; fish: Fish; distance: number } | null = null;
  for (const school of schools) {
    if (school.kind.id !== id) continue;
    for (const fish of school.fish) {
      const distance = Math.hypot(fish.x - x, fish.z - z);
      if (fish.state === 'school' && distance < 12 && distance < (best?.distance ?? Infinity)) best = { school, fish, distance };
    }
  }
  let fish: Fish;
  if (best) {
    best.school.fish.splice(best.school.fish.indexOf(best.fish), 1);
    fish = best.fish;
  } else {
    const angle = Math.random() * TAU;
    let far = 6;
    while (far > 1 && waterDepth(x + Math.cos(angle) * far, z + Math.sin(angle) * far) < 0.8) far--;
    const fx = x + Math.cos(angle) * far;
    const fz = z + Math.sin(angle) * far;
    fish = createFish(kind, fx, Math.max(groundHeight(fx, fz) + 0.3, waterLevelAt(fx, fz) - 3), fz);
  }
  fish.state = 'hooked';
  fish.length = kind.length * size;
  loner.fish = fish;
  return fish;
}

/** Отпускает рыбу: она уходит в глубину. */
export function releaseFish(): void {
  const { fish } = loner;
  loner.fish = null;
  if (!fish) return;
  fish.state = 'school';
  fish.scare = 2;
  const water = waterAt(fish.x, fish.z);
  if (water) schools.push({ kind: fish.kind, water, x: fish.x, y: fish.y, z: fish.z, targetX: fish.x, targetZ: fish.z, timer: 0, fish: [fish] });
}
