import * as THREE from 'three';
import { PLACES, STAND_HEIGHT, TOWER_HEIGHT, type Place } from '../../data/places.ts';
import type { ArtifactId } from '../../data/artifacts.ts';
import { CAVE_NODES } from '../../data/caves.ts';
import { floorAt, mouths } from './caves.ts';
import { StructureBuilder, barrel, chair, crate, jar, table, type Part, type Structure } from './structures.ts';
import { groundHeight } from './terrain.ts';

/** Заброшенные избы, смотровые вышки и охотничьи засидки. Собраны из таких же деталей, как двор, и тоже ломаются. */

type Vec = [number, number, number];
const HALF_PI = Math.PI / 2;

/** Старое дерево серое от дождей. */
const LOG: [number, number] = [0xb09a7e, 0x9d8a72];
const PLANK = 0xa8937a;
const DARK = 0x7d6a58;
const ROOFS = [0x7f9a6a, 0x9a7f6c, 0x6f8f86, 0x8c8f62];

export type ContainerKind = 'minerChest' | 'chest' | 'cupboard' | 'lookoutBox' | 'hunterBox';

/** Сундук, шкаф или короб, который можно обыскать. */
export interface Container {
  /** Номер в сохранении. */
  key: string;
  kind: ContainerKind;
  name: string;
  /** Индекс места в PLACES. */
  place: number;
  part: Part;
  /** Артефакт именно в этом сундуке. */
  artifact?: ArtifactId;
}

export interface Ladder {
  part: Part;
  /** Где стоят ноги внизу и вверху лестницы и куда сойти наверху. */
  bottom: THREE.Vector3;
  top: THREE.Vector3;
  exit: THREE.Vector3;
  /** Куда смотрит лицо, когда лезешь вверх. */
  yaw: number;
  place: number;
}

export interface Bed {
  part: Part;
  structure: Structure;
}

/** Комната под крышей: внутри тепло и не достанут звери. */
export interface Room {
  structure: Structure;
  x: number;
  z: number;
  y: number;
  sin: number;
  cos: number;
  halfX: number;
  halfZ: number;
}

export const containers: Container[] = [];
export const ladders: Ladder[] = [];
export const beds: Bed[] = [];
export const rooms: Room[] = [];

const chest = (b: StructureBuilder, position: Vec, yaw: number, name: string): Part =>
  b.thing(position, yaw, (m) => {
    m.box([0.95, 0.42, 0.55], [0, 0.21, 0], 0x9a7350).ball(0.29, [0, 0.4, 0], 0xa97f59, [1.62, 0.5, 0.95]);
    for (const dx of [-0.32, 0.32]) m.box([0.07, 0.5, 0.58], [dx, 0.24, 0], 0x6f7a80);
    m.box([0.13, 0.17, 0.05], [0, 0.4, 0.28], 0xffd98a);
  }, { name, health: 3 }, 'chest');

function cupboard(b: StructureBuilder, position: Vec, yaw: number): Part {
  return b.thing(position, yaw, (m) => {
    m.box([0.95, 1.7, 0.45], [0, 0.85, 0], PLANK).box([1.05, 0.08, 0.52], [0, 1.72, 0], DARK);
    for (const dx of [-0.23, 0.23]) {
      m.box([0.42, 1.5, 0.05], [dx, 0.85, 0.23], 0xb7a084);
      m.ball(0.035, [dx * 0.35, 0.9, 0.28], 0xffd98a);
    }
  }, { name: 'Шкаф', health: 3 }, 'cupboard');
}

function buildCabin(place: Place, index: number): void {
  const spot = { x: place.x, y: groundHeight(place.x, place.z), z: place.z, yaw: place.yaw };
  const b = new StructureBuilder(place.name, spot);
  const roof = ROOFS[index % ROOFS.length]!;
  const blanket = [0x8fa6c4, 0xc4938a, 0x9ab08a, 0xc9b27c][index % 4]!;
  // Пол из широких досок, на нём можно стоять.
  for (let i = 0; i < 5; i++) {
    b.box([1.08, 0.12, 4.6], [-2.24 + i * 1.12, 0.06, 0], i & 1 ? PLANK : 0x9c876e, undefined, { name: 'Пол', health: 4, walk: true });
  }
  b.box([1.5, 0.12, 0.7], [0.9, 0.05, 2.85], DARK, undefined, { name: 'Порог', walk: true });
  b.wall(0, -2.4, 5.6, 0, 7, false, LOG);
  b.wall(2.7, 0, 4.8, 0, 7, true, LOG);
  // Окно слева.
  b.wall(-2.7, 0, 4.8, 0, 2, true, LOG);
  b.wall(-2.7, -1.5, 1.8, 2, 5, true, LOG);
  b.wall(-2.7, 1.5, 1.8, 2, 5, true, LOG);
  b.wall(-2.7, 0, 4.8, 5, 7, true, LOG);
  b.box([0.04, 1.2, 1.24], [-2.7, 1.45, 0], 0xcdeef5, undefined, { name: 'Стекло', matter: 'glass', health: 0.3 });
  b.box([0.1, 1.22, 0.07], [-2.7, 1.45, 0], 0xe8e0d0, undefined, { name: 'Рама' });
  // Фасад с дверью.
  b.wall(-1.21, 2.4, 3.18, 0, 5, false, LOG);
  b.wall(2.14, 2.4, 1.32, 0, 5, false, LOG);
  b.wall(0, 2.4, 5.6, 5, 7, false, LOG);
  b.door([0.36, 0.13, 2.4], 0, 1.95, [0x86a98f, 0xa98a6a, 0x7f97ad][index % 3]!, index % 2 === 0);
  for (const side of [-1, 1]) b.roof(0, 3.42, side * 1.5, 6.6, 3.6, side * 0.55, roof, 4);
  for (const side of [-1, 1]) b.gable(side * 2.7, 3.02, 0, 0.2, 3.65, [0xa08b72, DARK]);
  b.box([0.6, 1.3, 0.6], [1.5, 4.25, -0.8], 0xb0948a, undefined, { name: 'Труба', matter: 'stone' });

  // Внутри.
  const bed = b.thing([-1.7, 0.12, -1.6], 0, (m) => m
    .box([1.85, 0.3, 1.1], [0, 0.22, 0], DARK).box([1.76, 0.16, 1.02], [0, 0.42, 0], 0xefe6d2)
    .box([1.2, 0.12, 1.06], [0.26, 0.51, 0], blanket).box([0.4, 0.13, 0.72], [-0.62, 0.54, 0], 0xf7f2e8)
    .box([0.1, 0.8, 1.12], [-0.9, 0.42, 0], PLANK), { name: 'Кровать', health: 3 }, `bed ${blanket}`);
  b.thing([1.75, 0.12, -1.65], 0, (m) => m
    .box([1.05, 0.95, 0.9], [0, 0.48, 0], 0xc9c0b2).box([1.15, 0.1, 1], [0, 0.98, 0], 0x9d9084)
    .box([0.42, 0.36, 0.06], [-0.1, 0.42, 0.45], 0x50565c).box([0.4, 1.7, 0.4], [0.15, 1.85, -0.1], 0xc9c0b2),
  { name: 'Печка', matter: 'stone', health: 5 }, 'stove');
  table(b, -1.7, 1.25, 1.1, 0.75, 0xb7a084, 0.12);
  chair(b, -1.7, 0.55, 0.3, 0xb7a084);
  jar(b, [-1.95, 0.91, 1.3], [0x9ccf9b, 0xe9857a, 0xffcf7d][index % 3]!);
  b.box([1.6, 0.06, 0.26], [0.2, 1.8, -2.06], PLANK, undefined, { name: 'Полка' });
  for (let i = 0; i < 3; i++) jar(b, [-0.3 + i * 0.45, 1.83, -2.06], [0x92bde0, 0xffcf7d, 0xe9857a][(i + index) % 3]!);
  const box = chest(b, [0.15, 0.12, -1.85], 0, 'Сундук');
  const closet = cupboard(b, [2.2, 0.12, 0.35], -HALF_PI);

  // Снаружи: бочка, поленница и ящик.
  barrel(b, -2.4, 3.1, 0x8d7a62);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 5 - row; i++) {
      b.cylinder(0.14, 1, [3.35, 0.15 + row * 0.25, -1.3 + i * 0.29 + row * 0.145], row & 1 ? 0xb99a76 : 0xa88a6a, [0, 0, HALF_PI], 14, { name: 'Полено' });
    }
  }
  crate(b, [-1.6, 0, 3], 0.45, 0.4);

  const structure = b.finish();
  beds.push({ part: bed, structure });
  containers.push(
    { key: `${index}a`, kind: 'chest', name: 'Сундук', place: index, part: box },
    { key: `${index}b`, kind: 'cupboard', name: 'Шкаф', place: index, part: closet },
  );
  rooms.push({ structure, ...spot, sin: Math.sin(place.yaw), cos: Math.cos(place.yaw), halfX: 2.7, halfZ: 2.4 });
}

/** Лестница из двух жердей и перекладин. */
function ladder(b: StructureBuilder, height: number, z: number, lean: number): Part {
  const length = Math.hypot(height, lean);
  return b.thing([0, 0, z], 0, (m) => {
    const tilt = Math.atan2(lean, height);
    const at = (up: number): Vec => [0, up * Math.cos(tilt), -up * Math.sin(tilt)];
    for (const dx of [-0.27, 0.27]) {
      const [, y, dz] = at(length / 2);
      m.box([0.08, length, 0.08], [dx, y, dz], DARK, [-tilt, 0, 0]);
    }
    for (let i = 1; i < length / 0.42; i++) {
      const [, y, dz] = at(i * 0.42);
      m.cylinder(0.028, 0.56, [0, y, dz], 0xb7a084, [0, 0, HALF_PI], 10);
    }
  }, { name: 'Лестница', health: 4 }, `ladder ${height}`);
}

interface TowerShape {
  height: number;
  /** Половина ширины у земли и у помоста. */
  bottom: number;
  top: number;
  levels: number;
  post: number;
  roof: number;
}

function buildTower(place: Place, index: number, shape: TowerShape): void {
  const { height, bottom, top, levels, post } = shape;
  const spot = { x: place.x, y: groundHeight(place.x, place.z), z: place.z, yaw: place.yaw };
  const b = new StructureBuilder(place.name, spot);
  const under = height - 0.32;
  const width = (y: number): number => bottom + (top - bottom) * (y / height);
  const corners: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let level = 0; level < levels; level++) {
    const y0 = (under / levels) * level;
    const y1 = (under / levels) * (level + 1);
    const w0 = width(y0);
    const w1 = width(y1);
    corners.forEach(([sx, sz], i) => {
      const [nx, nz] = corners[(i + 1) % 4]!;
      b.beam([sx * w0, y0, sz * w0], [sx * w1, y1, sz * w1], post, level & 1 ? PLANK : 0x9c876e, { name: 'Опора', health: 4 });
      b.beam([sx * w1, y1 - 0.08, sz * w1], [nx * w1, y1 - 0.08, nz * w1], post * 0.62, DARK, { name: 'Перекладина', health: 2 });
      // Раскосы. Со стороны лестницы их нет, чтобы не мешали лезть.
      if (i !== 2) b.beam([sx * w0, y0 + 0.2, sz * w0], [nx * w1, y1 - 0.2, nz * w1], post * 0.45, DARK, { name: 'Раскос', health: 1.5 });
    });
  }
  // Помост.
  const boards = Math.round(top * 2 / 0.55);
  const edge = top + 0.18;
  for (const x of [-top * 0.6, top * 0.6]) b.beam([x, height - 0.2, -edge], [x, height - 0.2, edge], 0.16, DARK, { name: 'Балка' });
  for (let i = 0; i < boards; i++) {
    const depth = (edge * 2) / boards;
    b.box([edge * 2, 0.1, depth - 0.02], [0, height - 0.05, -edge + depth * (i + 0.5)], i & 1 ? PLANK : 0xb7a084, undefined, { name: 'Доска помоста', health: 3, walk: true });
  }
  // Стойки, перила и крыша.
  const eaves = height + shape.roof;
  for (const [sx, sz] of corners) b.beam([sx * top, height, sz * top], [sx * top, eaves, sz * top], 0.13, DARK, { name: 'Стойка', health: 2 });
  for (const y of [0.5, 1]) {
    b.beam([-top, height + y, -top], [top, height + y, -top], 0.09, PLANK, { name: 'Перила', health: 1.5 });
    for (const side of [-1, 1]) {
      b.beam([side * top, height + y, -top], [side * top, height + y, top], 0.09, PLANK, { name: 'Перила', health: 1.5 });
      b.beam([side * top, height + y, top], [side * 0.48, height + y, top], 0.09, PLANK, { name: 'Перила', health: 1.5 });
    }
  }
  const slab = top + 0.55;
  for (const side of [-1, 1]) {
    b.roof(0, eaves + slab * 0.2, side * slab * 0.48, slab * 2, slab * 1.08, side * 0.42, ROOFS[index % ROOFS.length]!, shape.levels > 1 ? 4 : 2);
  }

  const lean = bottom - top;
  const foot = bottom + 0.42;
  const steps = ladder(b, height + 0.55, foot, lean);
  const box = chest(b, [-top + 0.6, height, -top + 0.5], 0, place.kind === 'tower' ? 'Ящик дозорного' : 'Короб охотника');
  if (place.kind === 'stand') {
    b.thing([0.45, height, -0.35], 0, (m) => m.cylinder([0.2, 0.18], 0.45, [0, 0.225, 0], 0xb99a76, undefined, 20), { name: 'Чурбак', health: 1 }, 'block');
  } else {
    crate(b, [top - 0.5, height, -top + 0.5], 0.5, 0.2);
    chair(b, top - 0.55, 0.2, -HALF_PI, 0xb7a084, height);
  }
  b.finish();
  steps.grounded = false; // Без вышки лестнице не на чем стоять.
  ladders.push({
    part: steps, place: index, yaw: place.yaw,
    bottom: b.toWorld(0, 0.05, foot + 0.42), top: b.toWorld(0, height, foot - lean + 0.42), exit: b.toWorld(0, height, top - 0.45),
  });
  containers.push({ key: `${index}a`, kind: place.kind === 'tower' ? 'lookoutBox' : 'hunterBox', name: box.name, place: index, part: box });
}

PLACES.forEach((place, index) => {
  if (place.kind === 'cabin') buildCabin(place, index);
  else if (place.kind === 'tower') buildTower(place, index, { height: TOWER_HEIGHT, bottom: 2.3, top: 1.65, levels: 3, post: 0.26, roof: 2.15 });
  else if (place.kind === 'stand') buildTower(place, index, { height: STAND_HEIGHT, bottom: 1.35, top: 1.1, levels: 1, post: 0.2, roof: 1.95 });
  else if (place.kind === 'cave') buildPortal(place);
});

/** Крепь у входа в пещеру: два столба, перекладина и фонарь. Лицом наружу, гора за спиной. */
function buildPortal(place: Place): void {
  const { a, b: inner } = mouths.find((mouth) => mouth.name === place.name)!.tunnel;
  /** Насколько ниже пол на этом расстоянии внутрь горы. */
  const drop = (z: number): number => ((inner.y - a.y) / Math.hypot(inner.x - a.x, inner.z - a.z)) * Math.max(0, -z - 3.4);
  const b = new StructureBuilder(place.name, { x: place.x, y: groundHeight(place.x, place.z), z: place.z, yaw: place.yaw });
  for (const z of [-5.2, -8.6]) {
    for (const x of [-1.62, 1.62]) b.beam([x, drop(z) - 0.2, z], [x * 0.93, drop(z) + 2.75, z], 0.26, DARK, { name: 'Крепь', health: 5 });
    b.beam([-2, drop(z) + 2.86, z], [2, drop(z) + 2.86, z], 0.28, 0x9c876e, { name: 'Перекладина', health: 5 });
  }
  for (const x of [-1.1, 0, 1.1]) b.beam([x, drop(-4.9) + 3.06, -4.9], [x, drop(-8.9) + 3.06, -8.9], 0.16, PLANK, { name: 'Доска крепи', health: 3 });
  b.thing([1.62, drop(-5) + 2.1, -4.98], 0, (m) => m
    .box([0.16, 0.24, 0.16], [0, 0, 0], 0xffdf8a).box([0.2, 0.05, 0.2], [0, 0.14, 0], 0x4c545a).box([0.2, 0.05, 0.2], [0, -0.14, 0], 0x4c545a),
  { name: 'Фонарь', matter: 'glass', health: 0.5 }, 'lantern');
  b.finish();
}

/** Сундуки в глубине пещер. */
const CAVE_CHESTS: { node: string; side: [x: number, z: number]; artifact?: ArtifactId }[] = [
  { node: 'store', side: [1.4, 1.2], artifact: 'catEye' },
  { node: 'nest', side: [2.6, 1.5], artifact: 'heartOfMountain' },
  { node: 'nook', side: [-1, 0.9] },
  { node: 'crystal', side: [2.2, -2.4] },
  { node: 'great', side: [-2.4, 2.2] },
];
const cavePlace = PLACES.findIndex((place) => place.kind === 'cave');
for (const { node, side, artifact } of CAVE_CHESTS) {
  const hall = CAVE_NODES[node]!;
  const x = hall.x + side[0];
  const z = hall.z + side[1];
  const b = new StructureBuilder('Сундук старателя', { x, y: floorAt(x, hall.y, z), z, yaw: side[0] });
  const part = chest(b, [0, 0, 0], 0, 'Сундук старателя');
  b.finish().underground = true;
  containers.push({ key: `cave-${node}`, kind: 'minerChest', name: 'Сундук', place: cavePlace, part, artifact });
}
