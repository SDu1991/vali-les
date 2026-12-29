import * as THREE from 'three';
import { ZONE } from '../../data/zones.ts';
import { TAU, seededRandom } from '../core/math.ts';
import { distanceToPath, groundHeight, zoneAt } from '../world/terrain.ts';
import { YARD, signPosts } from '../world/yard.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';

const WOOD = 0x9c6b3f;
const WOOD_DARK = 0x7d5431;
const METAL = 0x4b555a;
const PAPER = 0xf6f3ec;
const HALF_PI = Math.PI / 2;

/** Бревенчатая стена. alongZ разворачивает её вдоль оси z. */
function logWall(
  b: ModelBuilder, x: number, z: number, length: number, height: number, alongZ = false,
): void {
  for (let row = 0; row < height / 0.42; row++) {
    b.cylinder(
      0.22, length, [x, row * 0.42 + 0.2, z], row & 1 ? WOOD : 0xa9774a,
      [0, alongZ ? HALF_PI : 0, HALF_PI], 7, 0.05,
    );
  }
}

function buildShop(b: ModelBuilder): void {
  const { x, z } = YARD.shop;
  logWall(b, x, z - 2.6, 8, 3.2);
  logWall(b, x - 3.9, z, 5.2, 3.2, true);
  logWall(b, x + 3.9, z, 5.2, 3.2, true);
  logWall(b, x - 3.1, z + 2.6, 1.9, 3.2);
  logWall(b, x + 3.1, z + 2.6, 1.9, 3.2);
  logWall(b, x, z + 2.6, 4.6, 1);
  b.box([5, 0.16, 1.1], [x, 1.12, z + 2.8], 0xd9a866);
  b.box([8, 0.1, 5.2], [x, 0.05, z], WOOD_DARK);
  // Крыша, конёк, фронтоны и труба.
  for (const side of [-1, 1]) {
    b.box([9.4, 0.18, 4], [x, 4.05, z + side * 1.72], 0xb8452a, [side * 0.5, 0, 0]);
    const gable = transform(
      x + side * 3.95, 4, z, 0, (HALF_PI * side) + Math.PI, 0, new THREE.Vector3(0.95, 1, 0.06),
    );
    b.add(new THREE.CylinderGeometry(0.01, 3.1, 1.7, 3), gable, WOOD_DARK);
  }
  b.box([9.4, 0.2, 0.4], [x, 4.98, z], 0x8c3420);
  b.box([0.9, 1.8, 0.9], [x - 2.4, 5, z - 1.2], 0x9b5a48);
  // Ящики и бочка.
  for (let i = 0; i < 4; i++) {
    const position: [number, number, number] =
      [x + 3.2 + (i & 1) * 0.1, 0.25 + (i > 1 ? 0.5 : 0), z + 3.7 + (i % 2) * 0.6];
    b.box([0.5, 0.5, 0.5], position, 0xc79a5a);
  }
  b.cylinder(0.35, 0.9, [x - 4.8, 0.45, z + 3.4], 0x3f6d8a);
}

function buildSawmill(b: ModelBuilder): void {
  const { x, z } = YARD.sawmill;
  for (const dx of [-4, 4]) {
    for (const dz of [-2.6, 2.6]) b.box([0.3, 3.9, 0.3], [x + dx, 1.95, z + dz], WOOD_DARK);
  }
  b.box([9.4, 0.18, 6.8], [x, 4, z], 0x6f7f86, [0.09, 0, 0]);
  b.box([8, 2.6, 0.14], [x, 1.3, z - 2.6], WOOD);
  // Стол с роликами.
  b.box([5.4, 0.24, 1.5], [x, 0.95, z], 0x6d7a80);
  for (const dx of [-2.3, 2.3]) {
    for (const dz of [-0.55, 0.55]) b.box([0.18, 0.95, 0.18], [x + dx, 0.47, z + dz], METAL);
  }
  for (let i = 0; i < 9; i++) {
    b.cylinder(0.07, 1.3, [x - 2.4 + i * 0.6, 1.1, z], 0xb9c2c6, [HALF_PI, 0, 0], 6);
  }
  // Штабель брёвен.
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 4 - row; i++) {
      const color = [0xf1eee6, 0xb5703a, 0x7a6250][(row + i) % 3]!;
      const position: [number, number, number] =
        [x + 2.6, 0.27 + row * 0.45, z - 1.9 + i * 0.54 + row * 0.27];
      b.cylinder(0.26, 2.6, position, color, [0, 0, HALF_PI]);
    }
  }
  // Касса и куча опилок.
  b.box([1.7, 1.1, 0.7], [x - 3, 0.55, z + 2.4], WOOD);
  b.box([0.7, 0.4, 0.5], [x - 3.2, 1.3, z + 2.4], 0x8fa3ad);
  b.add(new THREE.ConeGeometry(1.5, 1.1, 9), transform(x + 5.6, 0.5, z - 1.2), 0xe8c886);
}

function buildSmallThings(b: ModelBuilder): void {
  // Точило.
  let { x, z } = YARD.grindstone;
  for (const dx of [-0.5, 0.5]) {
    b.box([0.12, 1.1, 0.12], [x + dx, 0.5, z - 0.3], WOOD_DARK, [0.3, 0, 0]);
    b.box([0.12, 1.1, 0.12], [x + dx, 0.5, z + 0.3], WOOD_DARK, [-0.3, 0, 0]);
  }
  b.cylinder(0.52, 0.24, [x, 1.02, z], 0xa9a79c, [0, 0, HALF_PI], 16);
  b.cylinder(0.05, 1.4, [x, 1.02, z], 0x4b4b4b, [0, 0, HALF_PI], 6);
  b.box([0.05, 0.4, 0.05], [x + 0.7, 1.2, z], 0x4b4b4b);
  for (const dx of [-0.85, 0.85]) b.box([0.09, 2.1, 0.09], [x + dx, 1.05, z], WOOD_DARK);

  // Бензоколонка.
  ({ x, z } = YARD.fuel);
  b.box([0.9, 1.7, 0.7], [x, 0.85, z], 0xd8412a);
  b.box([0.7, 0.45, 0.05], [x, 1.35, z + 0.36], PAPER);
  b.cylinder(0.42, 1.1, [x + 1.4, 0.55, z - 0.2], 0x3a6e3f);
  b.cylinder(0.42, 1.1, [x + 1.5, 0.55, z + 0.8], 0x2f5a8a);
  b.cylinder(0.05, 1, [x - 0.52, 0.8, z + 0.2], 0x222222, [0.2, 0, 0]);

  // Изба лесоруба.
  ({ x, z } = YARD.cabin);
  logWall(b, x, z - 2.4, 5.6, 2.6);
  logWall(b, x, z + 2.4, 5.6, 2.6);
  logWall(b, x - 2.7, z, 4.8, 2.6, true);
  logWall(b, x + 2.7, z, 4.8, 2.6, true);
  b.box([0.12, 1.9, 1], [x + 2.95, 1, z], 0x4d7a63);
  b.box([0.12, 0.8, 0.8], [x + 2.95, 1.5, z + 1.6], 0xffdf8a);
  for (const side of [-1, 1]) {
    b.box([6.6, 0.18, 3.6], [x, 3.35, z + side * 1.5], 0x4f7a4a, [side * 0.55, 0, 0]);
  }
  b.box([0.7, 1.4, 0.7], [x - 1.4, 4.3, z - 0.7], 0x9b5a48);

  // Доска заказов.
  ({ x, z } = YARD.orders);
  for (const dx of [-1.25, 1.25]) b.box([0.14, 2.2, 0.14], [x + dx, 1.1, z], WOOD_DARK);
  b.box([2.7, 1.5, 0.1], [x, 1.55, z], WOOD);
  for (let i = 0; i < 6; i++) {
    const position: [number, number, number] =
      [x - 0.8 + (i % 3) * 0.78, 1.85 - (i > 2 ? 0.62 : 0), z + 0.07];
    b.box([0.55, 0.45, 0.03], position, i % 2 ? 0xfff8dd : PAPER, [0, 0, ((i % 3) - 1) * 0.08]);
  }
}

function buildCampfire(b: ModelBuilder): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    b.add(
      new THREE.IcosahedronGeometry(0.24, 0),
      transform(Math.cos(a) * 0.8, 0.08, Math.sin(a) * 0.8), 0x8a8a84,
    );
  }
  for (let i = 0; i < 4; i++) b.cylinder(0.09, 1.1, [0, 0.3, 0], 0x4a3020, [0.9, i * 0.8, 0], 6);
  // Два бревна, чтобы посидеть, и колода.
  for (const a of [2.2, 3.9]) {
    b.cylinder(0.27, 2.2, [Math.cos(a) * 2.9, 0.27, Math.sin(a) * 2.9], WOOD, [0, -a + HALF_PI, HALF_PI]);
  }
  b.cylinder([0.45, 0.5], 0.6, [-5, 0.3, -3.2], WOOD_DARK, undefined, 10);
}

function buildFenceAndPosts(b: ModelBuilder): void {
  const radius = 24.5;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    const southGate = a > 0.95 && a < 2.1;
    if (southGate || distanceToPath(x, z) < 4) continue;
    const y = groundHeight(x, z);
    b.box([0.17, 1.2, 0.17], [x, y + 0.5, z], WOOD_DARK);
    b.box([4.6, 0.12, 0.08], [x, y + 0.75, z], WOOD, [0, -a + HALF_PI, 0]);
  }
  for (const post of signPosts) {
    b.box([0.16, 2.5, 0.16], [post.x, post.y + 1.2, post.z], WOOD_DARK);
  }
}

export function makeYard(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  buildShop(builder);
  buildSawmill(builder);
  buildSmallThings(builder);
  buildCampfire(builder);
  buildFenceAndPosts(builder);
  return builder.build();
}

/** Камни и грибы, разбросанные по лесу. */
export function makeForestProps(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  const random = seededRandom(77);
  for (let i = 0; i < 260; i++) {
    const a = random() * TAU;
    const r = 40 + random() * 245;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (distanceToPath(x, z) < 3) continue;
    const zone = zoneAt(x, z);
    if (i % 3) {
      const size = 0.3 + random() * 0.9;
      const matrix = transform(x, groundHeight(x, z) + size * 0.15, z, random(), random() * 6, 0);
      const color = zone === ZONE.north ? 0xcdd6da : 0x85857c;
      builder.add(new THREE.IcosahedronGeometry(size, 0), matrix, color);
      continue;
    }
    for (let k = 0; k < 4; k++) {
      const mx = x + random() * 1.6;
      const mz = z + random() * 1.6;
      const my = groundHeight(mx, mz);
      const size = 0.6 + random() * 0.7;
      const cap = zone === ZONE.swamp ? 0xc9b04a : random() < 0.4 ? 0xc9301c : 0x8a5a30;
      builder.cylinder(
        [0.04 * size, 0.06 * size], 0.22 * size, [mx, my + 0.1 * size, mz], 0xf3ead6, undefined, 5,
      );
      builder.add(
        new THREE.ConeGeometry(0.17 * size, 0.14 * size, 7), transform(mx, my + 0.27 * size, mz), cap,
      );
    }
  }
  return builder.build();
}

export function makeSawDisc(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  builder.cylinder(0.85, 0.05, [0, 0, 0], 0xdfe6e8, [HALF_PI, 0, 0], 20, 0.02);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    builder.box(
      [0.16, 0.16, 0.05], [Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0], 0xaeb9bd, [0, 0, a + 0.5],
    );
  }
  return builder.build();
}

/** Продавец Степаныч. */
export function makeShopkeeper(): THREE.BufferGeometry {
  const builder = new ModelBuilder()
    .cylinder([0.42, 0.5], 1.1, [0, 1.1, 0], 0xc23b22, undefined, 9)
    .box([0.62, 0.9, 0.1], [0, 1.05, 0.42], 0xe9dfc8)
    .add(new THREE.IcosahedronGeometry(0.33, 1), transform(0, 1.98, 0), 0xf0b891)
    // Борода, усы и шапка.
    .box([0.6, 0.42, 0.2], [0, 1.75, 0.2], 0xe9e4da, [0.1, 0, 0])
    .box([0.5, 0.09, 0.1], [0, 1.93, 0.33], 0xe9e4da)
    .cylinder([0.3, 0.36], 0.24, [0, 2.3, 0], 0x5a3b25)
    .box([0.7, 0.12, 0.3], [0, 2.2, 0.2], 0x5a3b25);
  for (const side of [-1, 1]) {
    builder.box([0.07, 0.08, 0.05], [side * 0.12, 2.05, 0.32], 0x1a1a1a);
    builder.cylinder([0.12, 0.1], 0.75, [side * 0.5, 1.25, 0.25], 0xc23b22, [-1, 0, side * 0.2], 6);
  }
  return builder.build();
}

/** Росток, который появляется у костра после финала. */
export function makeSapling(): THREE.BufferGeometry {
  const builder = new ModelBuilder().cylinder([0.04, 0.06], 0.9, [0, 0.45, 0], 0x7a5a36, undefined, 6);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    const matrix = transform(Math.cos(a) * 0.17, 0.7 + i * 0.08, Math.sin(a) * 0.17);
    builder.add(new THREE.IcosahedronGeometry(0.17, 0), matrix, 0xffc22e);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785;
    const matrix = transform(Math.cos(a) * 0.6, 0.06, Math.sin(a) * 0.6);
    builder.add(new THREE.IcosahedronGeometry(0.13, 0), matrix, 0x9a9a92);
  }
  return builder.build();
}

/** Лицо Деда-Дуба: глаза, брови, нос и борода. */
export function makeGrandpaFace(): THREE.BufferGeometry {
  const BEARD = 0xe8e2d2;
  const builder = new ModelBuilder();
  for (const side of [-1, 1]) {
    builder.add(new THREE.SphereGeometry(0.36, 10, 8), transform(side * 0.72, 0.5, 0), 0xfff6df, 0);
    builder.add(new THREE.SphereGeometry(0.17, 8, 6), transform(side * 0.68, 0.46, 0.27), 0x2a1c10, 0);
    builder.box([1, 0.24, 0.36], [side * 0.76, 1.06, 0.1], BEARD, [0, 0, side * 0.3]);
  }
  builder.add(new THREE.ConeGeometry(0.4, 1.1, 6), transform(0, -0.05, 0.26, 0.35), 0x6d5540);
  for (let i = 0; i < 9; i++) {
    const k = (i - 4) / 4;
    const edge = Math.abs(k);
    builder.box(
      [0.42, 1.5 - edge * 0.5, 0.3], [k * 1.05, -1.35 + edge * 0.35, 0.42 - edge * 0.3],
      BEARD, [0, 0, k * 0.3],
    );
  }
  return builder.build();
}
