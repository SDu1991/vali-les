import { PLACES, PLACE_RADIUS } from '../../data/places.ts';
import { LAKES, RIVERS, STREAMS, TARN, type Lake, type River } from '../../data/waters.ts';
import { ZONE } from '../../data/zones.ts';
import { TAU, clamp, lerp, noise, perlin, seededRandom, smoothstep } from '../core/math.ts';

/**
 * Рельеф и границы лесов. Здесь только расчёты, без Three.js:
 * любая система может спросить высоту земли или узнать, какой лес в точке (x, z).
 * Ось x смотрит на восток, ось z на юг, двор стоит в точке (0, 0).
 */

/** Половина размера карты: она идёт от -540 до 540 м. */
export const WORLD_HALF = 540;
/** Дальше этого расстояния от двора не пройти. */
export const PLAY_RADIUS = 505;
/** Здесь кончаются старые леса и начинаются дальние земли: горы, скалы, озёра и чаща. */
const OLD_RADIUS = 292;
export const WATER_LEVEL = -1.15;

export const GIANTS_CENTER = { x: 150, z: -150 };
export const GRANDPA_POSITION = { x: -160, z: -158 };

/** Тропы от двора: угол, длина и лес, к которому тропа ведёт. */
export const PATHS = [
  { angle: 0, length: 474, zone: ZONE.pines },
  { angle: Math.PI / 2, length: 322, zone: ZONE.swamp },
  { angle: Math.PI, length: 470, zone: ZONE.oaks },
  { angle: -Math.PI / 2, length: 470, zone: ZONE.north },
  { angle: -Math.PI / 4, length: 440, zone: ZONE.giants },
  { angle: -Math.PI * 0.752, length: 214, zone: ZONE.grandpa },
];

/** Радиус кольцевой тропы: она соединяет все дальние земли. */
export const RING = 305;

/** Насколько тропа номер i отклоняется вбок на расстоянии r от двора, м. */
const bendOf = (r: number, i: number): number => Math.sin(r * 0.035 + i * 1.7) * 9 * smoothstep(28, 90, r);
export const pathWiggle = (angle: number, r: number): number => bendOf(r, PATHS.findIndex((path) => path.angle === angle));

/** Расстояние до ближайшей тропы (99, если она далеко). */
export function distanceToPath(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 20) return 99;
  const angle = Math.atan2(z, x);
  // Кольцевая тропа вокруг старых лесов.
  let nearest = Math.min(99, Math.abs(r - RING - Math.sin(angle * 5 + 1) * 7));
  PATHS.forEach((path, i) => {
    let delta = angle - path.angle;
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    if (Math.abs(delta) > 1 || r > path.length + 60) return;
    // Тропа слегка виляет: отклоняем её синусом.
    const wiggle = bendOf(r, i);
    nearest = Math.min(nearest, Math.hypot(r * Math.sin(delta) - wiggle, Math.max(0, r - path.length)));
  });
  return nearest;
}

/** Углы дальних земель. Чаща занимает всё остальное. */
const MOUNTAINS = { from: -2.12, to: -0.42 };
const ROCKS_END = 0.78;
const LAKES_END = 2.42;

/** Насколько точка принадлежит горам, скалам и озёрному краю, 0…1. Границы плавные. */
function outerShares(x: number, z: number, r: number): { mountains: number; rocks: number; lakes: number } {
  const angle = Math.atan2(z, x) + (noise(x * 0.012, z * 0.012 + 5) - 0.5) * 0.3;
  const between = (from: number, to: number): number => smoothstep(from - 0.09, from + 0.09, angle) * (1 - smoothstep(to - 0.09, to + 0.09, angle));
  return {
    mountains: between(MOUNTAINS.from, MOUNTAINS.to) * smoothstep(OLD_RADIUS + 6, 372, r),
    rocks: between(MOUNTAINS.to, ROCKS_END) * smoothstep(OLD_RADIUS + 10, 338, r),
    lakes: between(ROCKS_END, LAKES_END) * smoothstep(OLD_RADIUS - 8, 326, r),
  };
}

/** Номер леса (индекс в ZONES) в точке карты. */
export function zoneAt(x: number, z: number): number {
  // Шум делает границы лесов неровными.
  const wx = x + (noise(x * 0.02 + 9, z * 0.02) - 0.5) * 46;
  const wz = z + (noise(x * 0.02, z * 0.02 + 31) - 0.5) * 46;
  if (Math.hypot(wx - GIANTS_CENTER.x, wz - GIANTS_CENTER.z) < 74) return ZONE.giants;
  if (Math.hypot(wx - GRANDPA_POSITION.x, wz - GRANDPA_POSITION.z) < 52) return ZONE.grandpa;
  if (Math.hypot(wx, wz) < 74) return ZONE.meadow;
  const angle = Math.atan2(wz, wx);
  if (Math.hypot(wx, wz) > OLD_RADIUS + 14) {
    if (angle > MOUNTAINS.from && angle <= MOUNTAINS.to) return ZONE.mountains;
    if (angle > MOUNTAINS.to && angle <= ROCKS_END) return ZONE.rocks;
    if (angle > ROCKS_END && angle <= LAKES_END) return ZONE.lakes;
    return ZONE.thicket;
  }
  if (angle > -Math.PI / 4 && angle <= Math.PI / 4) return ZONE.pines;
  if (angle > Math.PI / 4 && angle <= Math.PI * 0.75) return ZONE.swamp;
  if (angle > -Math.PI * 0.75 && angle <= -Math.PI / 4) return ZONE.north;
  return ZONE.oaks;
}

/** Ниже этой высоты вне водоёмов земля не опускается, иначе яма считалась бы прудом. */
const DRY_FLOOR = -0.95;

interface Pit {
  x: number;
  z: number;
  radius: number;
  depth: number;
}

/** Ямы: старые воронки и просевшая земля. */
export const PITS: Pit[] = (() => {
  const random = seededRandom(4242);
  return Array.from({ length: 250 }, () => {
    const angle = random() * TAU;
    const distance = 60 + Math.sqrt(random()) * (PLAY_RADIUS - 75);
    return {
      x: Math.cos(angle) * distance, z: Math.sin(angle) * distance,
      radius: 3.6 + random() * 4.2, depth: 0.9 + random() * 1.5,
    };
  });
})();

/** Ямы разложены по клеткам карты, чтобы не перебирать все для каждой точки. */
const PIT_CELL = 24;
const pitCells = new Map<number, Pit[]>();
const pitKey = (x: number, z: number): number => Math.floor((x + WORLD_HALF) / PIT_CELL) * 100 + Math.floor((z + WORLD_HALF) / PIT_CELL);
for (const pit of PITS) {
  const keys = new Set<number>();
  for (const dx of [-12, 12]) for (const dz of [-12, 12]) keys.add(pitKey(pit.x + dx, pit.z + dz));
  for (const key of keys) pitCells.set(key, [...(pitCells.get(key) ?? []), pit]);
}

/** Мелкий рельеф поверх больших холмов. */
function ruggedness(x: number, z: number): number {
  // Гребень шума превращается в извилистый овраг.
  const ridge = crest(x * 0.015 + 50, z * 0.015 + 9);
  let h = -2.6 * smoothstep(0.88, 0.985, ridge);
  // Склоны покруче и кочки.
  h += (noise(x * 0.06 + 3, z * 0.06 + 70) - 0.5) * 2.6 + (noise(x * 0.19, z * 0.19 + 20) - 0.5) * 0.75;
  for (const pit of pitCells.get(pitKey(x, z)) ?? []) {
    const d = Math.hypot(x - pit.x, z - pit.z) / pit.radius;
    if (d > 1.5) continue;
    // Чаша с невысоким валиком по краю.
    h += -pit.depth * (1 - smoothstep(0, 1, d)) + 0.32 * Math.exp(-((d - 1.08) ** 2) * 26);
  }
  return h;
}

/** Гребень: 1 на хребте, 0 в долине. */
const crest = (x: number, z: number): number => 1 - Math.min(1, Math.abs(perlin(x, z)) * 1.25);

/** Хребты с перевалом: у тропы горы расступаются. */
function mountainHeight(x: number, z: number, path: number): number {
  // Искажаем координаты: хребты изгибаются и ветвятся.
  const bendX = x + perlin(x * 0.011 + 3, z * 0.011) * 26;
  const bendZ = z + perlin(x * 0.011, z * 0.011 + 40) * 26;
  const big = crest(bendX * 0.0088 + 11, bendZ * 0.0088 + 3.4);
  const small = crest(bendX * 0.023 + 4, bendZ * 0.023 + 60);
  const peak = big ** 2 * (0.62 + 0.38 * small);
  const gap = 0.22 + 0.78 * smoothstep(5, 46, path);
  return 7 + (62 * peak + 8 * small * small) * gap + (noise(x * 0.075, z * 0.075) - 0.5) * 3.2;
}

/** Каменные уступы: ровные полки и крутые обрывы между ними. */
function plateauHeight(x: number, z: number, path: number): number {
  const level = (perlin(x * 0.0085 + 31, z * 0.0085 + 8) * 0.5 + 0.5) * 4.4 + perlin(x * 0.034 + 2, z * 0.034) * 0.55;
  const shelf = Math.floor(level) + smoothstep(0.7, 1, level - Math.floor(level));
  // У тропы вместо обрывов пологий подъём.
  const height = lerp(level, shelf, smoothstep(4, 15, path));
  return 1 + height * 5 + (noise(x * 0.13, z * 0.13 + 44) - 0.5) * 1.3;
}

/** Высота по формуле, без рек и озёр. Медленная, поэтому ниже она один раз считается для сетки. */
function computeHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const hills = smoothstep(26, 95, r);
  let h =
    ((noise(x * 0.013, z * 0.013) - 0.42) * 15 + (noise(x * 0.045 + 5, z * 0.045) - 0.5) * 3.2) *
    hills;
  // Север выше остальных.
  h += smoothstep(100, 270, -z) * 9;
  // На юге низина с водой.
  const swamp = smoothstep(70, 125, z - Math.abs(x) * 0.75) * (1 - smoothstep(278, 316, r));
  const swampHeight = (noise(x * 0.07, z * 0.07 + 3) - 0.56) * 3.4 - 0.55;
  h = lerp(Math.max(h, -0.35 + h * 0.06), swampHeight, swamp);
  // Тропа через топь не уходит под воду.
  const path = distanceToPath(x, z);
  if (path < 9) h = lerp(h, swamp > 0.2 ? Math.max(h, -0.55) : h, 1 - path / 9);

  const { mountains, rocks, lakes } = outerShares(x, z, r);
  // Овраги, кочки и ямы. У тропы и во дворе земля остаётся ровной.
  const wild =
    smoothstep(5, 13, path) * smoothstep(34, 60, r) * (1 - swamp) * (1 - mountains) * (1 - rocks) * (1 - lakes * 0.75);
  if (wild > 0) h += ruggedness(x, z) * wild;
  if (lakes > 0) h = lerp(h, 0.3 + noise(x * 0.022 + 70, z * 0.022) * 4.4 + noise(x * 0.07, z * 0.07 + 9) * 0.9, lakes);
  if (rocks > 0) h = lerp(h, plateauHeight(x, z, path), rocks);
  if (mountains > 0) h = lerp(h, mountainHeight(x, z, path), mountains);
  if (swamp < 0.02) h = Math.max(DRY_FLOOR, h);
  // Каменный вал по краю карты.
  return h + Math.max(0, (Math.min(r, WORLD_HALF) - PLAY_RADIUS + 6) / 26) ** 2 * 13;
}

/** Сетка высот из клеток по 2.5 м. */
export const CELL_SIZE = 2.5;
export const GRID_CELLS = (WORLD_HALF * 2) / CELL_SIZE;
const ROW = GRID_CELLS + 1;
export const heights = new Float32Array(ROW * ROW);
for (let j = 0; j <= GRID_CELLS; j++) {
  for (let i = 0; i <= GRID_CELLS; i++) {
    heights[j * ROW + i] = computeHeight(i * CELL_SIZE - WORLD_HALF, j * CELL_SIZE - WORLD_HALF);
  }
}

/** Вызывает visit для узлов сетки не дальше radius от точки. */
function forNodes(x: number, z: number, radius: number, visit: (k: number, distance: number) => void): void {
  const node = (v: number): number => Math.round((v + WORLD_HALF) / CELL_SIZE);
  for (let j = Math.max(0, node(z - radius)); j <= Math.min(GRID_CELLS, node(z + radius)); j++) {
    for (let i = Math.max(0, node(x - radius)); i <= Math.min(GRID_CELLS, node(x + radius)); i++) {
      const distance = Math.hypot(i * CELL_SIZE - WORLD_HALF - x, j * CELL_SIZE - WORLD_HALF - z);
      if (distance <= radius) visit(j * ROW + i, distance);
    }
  }
}

/* ---------- Реки, озёра и ручьи ---------- */

/** Уровень воды в ручьях и горном озере. В остальных местах −∞: там действует общий WATER_LEVEL. */
const localWater = new Float32Array(ROW * ROW).fill(-Infinity);

/** Ломаная превращается в извилистое русло с точкой через каждые step метров. */
function meander(points: [number, number][], step: number, amplitude: number, seed: number): { x: number; z: number }[] {
  const list: { x: number; z: number }[] = [];
  let walked = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i]!;
    const [bx, bz] = points[i + 1]!;
    const length = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d < length; d += step, walked += step) {
      const t = d / length;
      const bend = Math.sin(walked * 0.045 + seed) * amplitude + Math.sin(walked * 0.017 + seed * 2) * amplitude * 0.8;
      list.push({ x: lerp(ax, bx, t) - ((bz - az) / length) * bend, z: lerp(az, bz, t) + ((bx - ax) / length) * bend });
    }
  }
  return list;
}

/** Берег: сколько метров от воды склон поднимается до обычной высоты. */
const BANK = 17;

/** Середины русел рек, точка через каждые 2.5 м. */
export const riverLines = RIVERS.map(({ points }, i) => meander(points, 2.5, 6, i));

function carveRiver({ half }: River, index: number): void {
  const nearest = new Map<number, number>();
  for (const { x, z } of riverLines[index]!) {
    forNodes(x, z, half + BANK, (k, distance) => {
      if (distance < (nearest.get(k) ?? Infinity)) nearest.set(k, distance);
    });
  }
  for (const [k, distance] of nearest) {
    const land = heights[k]!;
    if (distance < half) {
      heights[k] = Math.min(land, WATER_LEVEL - 0.15 - 1.5 * (1 - (distance / half) ** 2));
    } else {
      const t = (distance - half) / BANK;
      heights[k] = Math.min(land, lerp(WATER_LEVEL - 0.1, Math.max(land, WATER_LEVEL + 0.4), t * t * (3 - 2 * t)));
    }
  }
}

/** Берег озера неровный, с заливами и мысами: расстояние от середины до воды. */
const shoreOf = ({ x, radius }: Lake, nx: number, nz: number): number => radius * (0.72 + noise(nx * 0.035 + x, nz * 0.035) * 0.5);

function carveLake(lake: Lake, level = WATER_LEVEL, raise = false): void {
  const { x, z, radius, shallow: depth } = lake;
  forNodes(x, z, radius * 1.25 + BANK + (raise ? 45 : 0), (k, distance) => {
    const nx = (k % ROW) * CELL_SIZE - WORLD_HALF;
    const nz = Math.floor(k / ROW) * CELL_SIZE - WORLD_HALF;
    const shore = shoreOf(lake, nx, nz);
    const land = heights[k]!;
    if (distance < shore) {
      heights[k] = level - 0.2 - depth * (1 - (distance / shore) ** 2) ** 0.8;
    } else {
      const t = Math.min(1, (distance - shore) / BANK);
      if (raise && distance > shore + BANK) {
        // Чаша озера снаружи пологая, как насыпь.
        heights[k] = Math.max(land, level + 0.3 - (distance - shore - BANK) * 0.55);
        return;
      }
      const edge = lerp(level + 0.05, Math.max(land, level + 0.3), t * t * (3 - 2 * t));
      heights[k] = raise ? edge : Math.min(land, edge);
    }
    if (raise && distance < shore + 3) localWater[k] = level;
  });
}

export interface StreamPoint {
  x: number;
  /** Высота воды. */
  y: number;
  z: number;
}

/** Ручей ищет дорогу вниз: тянется к устью, но охотнее течёт под уклон. */
function runStream(from: [number, number], to: [number, number]): StreamPoint[] {
  const list: StreamPoint[] = [];
  let [x, z] = from;
  let dx = 0;
  let dz = 0;
  let level = Infinity;
  let closest = Infinity;
  /** Застрял в котловине: сколько ещё шагов идти напролом. */
  let stubborn = 0;
  let stuck = 0;
  for (let i = 0; i < 500; i++) {
    const ground = groundHeight(x, z);
    level = Math.min(level - 0.012, ground - 0.42);
    level = Math.max(level, WATER_LEVEL + 0.02);
    list.push({ x, y: level, z });
    const left = Math.hypot(to[0] - x, to[1] - z);
    // Добежал до реки или озера.
    if (left < 4 || (i > 8 && ground < WATER_LEVEL - 0.1)) break;
    const slopeX = groundHeight(x + 3, z) - groundHeight(x - 3, z);
    const slopeZ = groundHeight(x, z + 3) - groundHeight(x, z - 3);
    const steep = Math.hypot(slopeX, slopeZ) || 1;
    if (left < closest - 0.5) {
      closest = left;
      stuck = 0;
    } else if (++stuck > 7) {
      stubborn = 22;
      stuck = 0;
    }
    const pull = stubborn-- > 0 ? 0 : Math.min(0.68, steep * 0.3);
    const wantX = ((to[0] - x) / left) * (1.05 - pull) - (slopeX / steep) * pull + Math.sin(i * 0.31) * 0.28;
    const wantZ = ((to[1] - z) / left) * (1.05 - pull) - (slopeZ / steep) * pull + Math.cos(i * 0.27) * 0.28;
    dx = dx * 0.6 + wantX * 0.4;
    dz = dz * 0.6 + wantZ * 0.4;
    const length = Math.hypot(dx, dz) || 1;
    x += (dx / length) * 2;
    z += (dz / length) * 2;
  }
  return list;
}

function carveStream(points: StreamPoint[]): void {
  const nearest = new Map<number, { distance: number; y: number }>();
  for (const { x, y, z } of points) {
    forNodes(x, z, 30, (k, distance) => {
      if (distance < (nearest.get(k)?.distance ?? Infinity)) nearest.set(k, { distance, y });
    });
  }
  for (const [k, { distance, y }] of nearest) {
    const land = heights[k]!;
    if (land < WATER_LEVEL) continue; // Устье уже в реке.
    // Чем глубже врезан ручей, тем шире ущелье.
    const t = clamp((distance - 1.7) / clamp((land - y) * 1.25, 8, 28), 0, 1);
    heights[k] = Math.min(land, lerp(y - 0.4, Math.max(land, y + 0.2), Math.sqrt(t) * 0.35 + t * 0.65));
    if (distance < 3.4) localWater[k] = Math.max(localWater[k]!, y);
  }
}

RIVERS.forEach(carveRiver);
for (const lake of LAKES) carveLake(lake);
carveLake(TARN, TARN.level, true);
/** Русла ручьёв: по ним сцена строит ленты бегущей воды. */
export const streams: StreamPoint[][] = STREAMS.map(({ from, to }) => {
  const points = runStream(from, to);
  carveStream(points);
  return points;
});

/** Броды: там, где тропа пересекает реку, по колено. */
for (let k = 0; k < heights.length; k++) {
  if (heights[k]! > WATER_LEVEL - 0.3) continue;
  const x = (k % ROW) * CELL_SIZE - WORLD_HALF;
  const z = Math.floor(k / ROW) * CELL_SIZE - WORLD_HALF;
  if (Math.hypot(x, z) < 240) continue;
  const path = distanceToPath(x, z);
  if (path < 7) heights[k] = lerp(Math.max(heights[k]!, WATER_LEVEL - 0.3), heights[k]!, smoothstep(2.6, 7, path));
}

/** Площадки под постройками ровные. */
for (const { x, z, kind } of PLACES) {
  const radius = PLACE_RADIUS[kind];
  const level = Math.max(WATER_LEVEL + 0.7, groundHeight(x, z));
  forNodes(x, z, radius + 9, (k, distance) => {
    heights[k] = lerp(level, heights[k]!, smoothstep(radius, radius + 9, distance));
  });
}

/* ---------- Глубина ---------- */

/** Рельеф с мелкой водой. По нему сажаем лес: берега остаются прежними, как бы глубоко ни ушло дно. */
const shallowHeights = heights.slice();

/** Неровное дно: гряды и ямы. */
const bedNoise = (x: number, z: number): number => noise(x * 0.11 + 13, z * 0.11 + 27) * 0.7 + noise(x * 0.31, z * 0.31 + 5) * 0.3;

/** Опускает дно в узле до нужной глубины. У самого берега и на бродах остаётся мелко. */
function deepen(k: number, x: number, z: number, level: number, depth: number): void {
  const land = heights[k]!;
  const offshore = smoothstep(level - 0.3, level - 1.1, land);
  const ford = Math.hypot(x, z) < 240 ? 1 : smoothstep(3, 12, distanceToPath(x, z));
  if (offshore * ford > 0) heights[k] = Math.min(land, lerp(land, level - depth, offshore * ford));
}

const nodeX = (k: number): number => (k % ROW) * CELL_SIZE - WORLD_HALF;
const nodeZ = (k: number): number => Math.floor(k / ROW) * CELL_SIZE - WORLD_HALF;

for (const lake of [...LAKES, TARN]) {
  const level = lake === TARN ? TARN.level : WATER_LEVEL;
  forNodes(lake.x, lake.z, lake.radius * 1.25, (k, distance) => {
    const x = nodeX(k);
    const z = nodeZ(k);
    const inside = 1 - (distance / shoreOf(lake, x, z)) ** 2;
    if (inside <= 0) return;
    // Сначала отмель, потом свал, а по глубине тянутся гряды.
    const shelf = 0.2 * smoothstep(0, 0.25, inside) + 0.8 * smoothstep(0.2, 0.85, inside);
    deepen(k, x, z, level, lake.depth * shelf * (0.78 + bedNoise(x, z) * 0.36));
  });
}
RIVERS.forEach(({ half, depth: [shallow, pool] }, index) => {
  const nearest = new Map<number, number>();
  for (const { x, z } of riverLines[index]!) {
    forNodes(x, z, half, (k, distance) => nearest.set(k, Math.min(distance, nearest.get(k) ?? Infinity)));
  }
  for (const [k, distance] of nearest) {
    const x = nodeX(k);
    const z = nodeZ(k);
    // Перекаты сменяются омутами.
    const depth = lerp(shallow, pool, smoothstep(0.42, 0.72, noise(x * 0.021 + 7, z * 0.021 + index * 50)));
    deepen(k, x, z, WATER_LEVEL, depth * (1 - (distance / half) ** 2) ** 0.7 * (0.85 + bedNoise(x, z) * 0.3));
  }
});

/** Уровень воды в точке: у ручьёв и горного озера он свой. Есть ли там вода, решает высота земли. */
export function waterLevelAt(x: number, z: number): number {
  const i = clamp(Math.round((x + WORLD_HALF) / CELL_SIZE), 0, GRID_CELLS);
  const j = clamp(Math.round((z + WORLD_HALF) / CELL_SIZE), 0, GRID_CELLS);
  return Math.max(WATER_LEVEL, localWater[j * ROW + i]!);
}

/** Сколько воды над землёй, м. Ноль и меньше значит сухо. */
export const waterDepth = (x: number, z: number): number => waterLevelAt(x, z) - groundHeight(x, z);

/** Крутизна склона: 1 это 45 градусов. */
export const slopeAt = (x: number, z: number, height = groundHeight): number =>
  Math.hypot(height(x + 1.5, z) - height(x - 1.5, z), height(x, z + 1.5) - height(x, z - 1.5)) / 3;

/** Высота берега без глубины: для посадки леса. */
export const shoreHeight = (x: number, z: number): number => heightIn(shallowHeights, x, z);

/** Высота земли в точке. */
export function groundHeight(x: number, z: number): number {
  return heightIn(heights, x, z);
}

/** Считает по тем же треугольникам, из которых сделана модель земли. */
function heightIn(grid: Float32Array, x: number, z: number): number {
  let u = clamp((x + WORLD_HALF) / CELL_SIZE, 0, GRID_CELLS - 0.001);
  let v = clamp((z + WORLD_HALF) / CELL_SIZE, 0, GRID_CELLS - 0.001);
  const i = Math.floor(u);
  const j = Math.floor(v);
  u -= i;
  v -= j;
  const topLeft = grid[j * ROW + i]!;
  const topRight = grid[j * ROW + i + 1]!;
  const bottomLeft = grid[(j + 1) * ROW + i]!;
  const bottomRight = grid[(j + 1) * ROW + i + 1]!;
  return u + v < 1
    ? topLeft + (topRight - topLeft) * u + (bottomLeft - topLeft) * v
    : bottomRight + (bottomLeft - bottomRight) * (1 - u) + (topRight - bottomRight) * (1 - v);
}
