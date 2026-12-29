import * as THREE from 'three';
import { ZONE } from '../../data/zones.ts';
import { TAU, seededRandom } from '../core/math.ts';
import { distanceToPath, groundHeight, zoneAt } from '../world/terrain.ts';
import { YARD, signPosts } from '../world/yard.ts';
import { ModelBuilder, smoothShape, transform } from './ModelBuilder.ts';

const WOOD = 0xc99a6b;
const WOOD_DARK = 0xa97c57;
const METAL = 0x7f8b94;
const PAPER = 0xf6f3ec;
const HALF_PI = Math.PI / 2;

/** Бревенчатая стена. alongZ разворачивает её вдоль оси z. */
function logWall(
  b: ModelBuilder, x: number, z: number, length: number, height: number, alongZ = false,
): void {
  for (let row = 0; row < height / 0.42; row++) {
    b.cylinder(
      0.22, length, [x, row * 0.42 + 0.2, z], row & 1 ? WOOD : 0xd7aa7b,
      [0, alongZ ? HALF_PI : 0, HALF_PI], 18, 0.05,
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
  b.box([5, 0.16, 1.1], [x, 1.12, z + 2.8], 0xedc48f);
  b.box([8, 0.1, 5.2], [x, 0.05, z], WOOD_DARK);
  // Крыша, конёк, фронтоны и труба.
  for (const side of [-1, 1]) {
    b.box([9.4, 0.18, 4], [x, 4.05, z + side * 1.72], 0xe8897a, [side * 0.5, 0, 0]);
    const gable = transform(
      x + side * 3.95, 4, z, 0, (HALF_PI * side) + Math.PI, 0, new THREE.Vector3(0.95, 1, 0.06),
    );
    b.add(new THREE.CylinderGeometry(0.05, 3.1, 1.7, 3), gable, WOOD_DARK);
  }
  b.box([9.4, 0.2, 0.4], [x, 4.98, z], 0xcf7466);
  b.box([0.9, 1.8, 0.9], [x - 2.4, 5, z - 1.2], 0xcc9685);
  // Ящики и бочка.
  for (let i = 0; i < 4; i++) {
    const position: [number, number, number] =
      [x + 3.2 + (i & 1) * 0.1, 0.25 + (i > 1 ? 0.5 : 0), z + 3.7 + (i % 2) * 0.6];
    b.box([0.5, 0.5, 0.5], position, 0xe2bd85);
  }
  b.cylinder(0.35, 0.9, [x - 4.8, 0.45, z + 3.4], 0x86b5d2);
}

function buildSawmill(b: ModelBuilder): void {
  const { x, z } = YARD.sawmill;
  for (const dx of [-4, 4]) {
    for (const dz of [-2.6, 2.6]) b.box([0.3, 3.9, 0.3], [x + dx, 1.95, z + dz], WOOD_DARK);
  }
  b.box([9.4, 0.18, 6.8], [x, 4, z], 0xa5b9c3, [0.09, 0, 0]);
  b.box([8, 2.6, 0.14], [x, 1.3, z - 2.6], WOOD);
  // Стол с роликами.
  b.box([5.4, 0.24, 1.5], [x, 0.95, z], 0x9dadb6);
  for (const dx of [-2.3, 2.3]) {
    for (const dz of [-0.55, 0.55]) b.box([0.18, 0.95, 0.18], [x + dx, 0.47, z + dz], METAL);
  }
  for (let i = 0; i < 9; i++) {
    b.cylinder(0.07, 1.3, [x - 2.4 + i * 0.6, 1.1, z], 0xd8e2e7, [HALF_PI, 0, 0], 18);
  }
  // Штабель брёвен.
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 4 - row; i++) {
      const color = [0xf1eee6, 0xdba06f, 0xb0927c][(row + i) % 3]!;
      const position: [number, number, number] =
        [x + 2.6, 0.27 + row * 0.45, z - 1.9 + i * 0.54 + row * 0.27];
      b.cylinder(0.26, 2.6, position, color, [0, 0, HALF_PI]);
    }
  }
  // Касса и куча опилок.
  b.box([1.7, 1.1, 0.7], [x - 3, 0.55, z + 2.4], WOOD);
  b.box([0.7, 0.4, 0.5], [x - 3.2, 1.3, z + 2.4], 0xb8cad4);
  b.ball(1.5, [x + 5.6, 0, z - 1.2], 0xf8e3b5, [1, 0.62, 1]);
}

function buildSmallThings(b: ModelBuilder): void {
  // Точило.
  let { x, z } = YARD.grindstone;
  for (const dx of [-0.5, 0.5]) {
    b.box([0.12, 1.1, 0.12], [x + dx, 0.5, z - 0.3], WOOD_DARK, [0.3, 0, 0]);
    b.box([0.12, 1.1, 0.12], [x + dx, 0.5, z + 0.3], WOOD_DARK, [-0.3, 0, 0]);
  }
  b.cylinder(0.52, 0.24, [x, 1.02, z], 0xd2d0c6, [0, 0, HALF_PI], 40);
  b.cylinder(0.05, 1.4, [x, 1.02, z], 0x8a8d93, [0, 0, HALF_PI], 16);
  b.box([0.05, 0.4, 0.05], [x + 0.7, 1.2, z], 0x8a8d93);
  for (const dx of [-0.85, 0.85]) b.box([0.09, 2.1, 0.09], [x + dx, 1.05, z], WOOD_DARK);

  // Бензоколонка.
  ({ x, z } = YARD.fuel);
  b.box([0.9, 1.7, 0.7], [x, 0.85, z], 0xf08a7a);
  b.box([0.7, 0.45, 0.05], [x, 1.35, z + 0.36], PAPER);
  b.cylinder(0.42, 1.1, [x + 1.4, 0.55, z - 0.2], 0x86c490);
  b.cylinder(0.42, 1.1, [x + 1.5, 0.55, z + 0.8], 0x86afdb);
  b.cylinder(0.05, 1, [x - 0.52, 0.8, z + 0.2], 0x666a72, [0.2, 0, 0]);

  // Изба лесоруба.
  ({ x, z } = YARD.cabin);
  logWall(b, x, z - 2.4, 5.6, 2.6);
  logWall(b, x, z + 2.4, 5.6, 2.6);
  logWall(b, x - 2.7, z, 4.8, 2.6, true);
  logWall(b, x + 2.7, z, 4.8, 2.6, true);
  b.box([0.12, 1.9, 1], [x + 2.95, 1, z], 0x8cc4a7);
  b.box([0.12, 0.8, 0.8], [x + 2.95, 1.5, z + 1.6], 0xffecb0);
  for (const side of [-1, 1]) {
    b.box([6.6, 0.18, 3.6], [x, 3.35, z + side * 1.5], 0x94c892, [side * 0.55, 0, 0]);
  }
  b.box([0.7, 1.4, 0.7], [x - 1.4, 4.3, z - 0.7], 0xcc9685);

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
    b.ball(0.24, [Math.cos(a) * 0.8, 0.07, Math.sin(a) * 0.8], 0xc2c2bd, [1.1, 0.75, 0.9], [0, a, 0]);
  }
  for (let i = 0; i < 4; i++) b.cylinder(0.09, 1.1, [0, 0.3, 0], 0x94705c, [0.9, i * 0.8, 0], 16);
  // Два бревна, чтобы посидеть, и колода.
  for (const a of [2.2, 3.9]) {
    b.cylinder(0.27, 2.2, [Math.cos(a) * 2.9, 0.27, Math.sin(a) * 2.9], WOOD, [0, -a + HALF_PI, HALF_PI]);
  }
  b.cylinder([0.45, 0.5], 0.6, [-5, 0.3, -3.2], WOOD_DARK, undefined, 28);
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

/**
 * Камни и грибы, разбросанные по лесу.
 * Поделены на куски по 160 м: видеокарта пропускает те, что за спиной.
 */
export function makeForestProps(): THREE.BufferGeometry[] {
  const builders = new Map<string, ModelBuilder>();
  const random = seededRandom(77);
  for (let i = 0; i < 260; i++) {
    const a = random() * TAU;
    const r = 40 + random() * 245;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (distanceToPath(x, z) < 3) continue;
    const zone = zoneAt(x, z);
    const key = `${Math.floor(x / 160)}_${Math.floor(z / 160)}`;
    const builder = builders.get(key) ?? new ModelBuilder();
    builders.set(key, builder);
    if (i % 3) {
      const size = 0.3 + random() * 0.9;
      const color = zone === ZONE.north ? 0xeef4f7 : 0xbcbeb5;
      builder.add(pebble(size, random() * 20), transform(x, groundHeight(x, z) + size * 0.12, z), color);
      continue;
    }
    for (let k = 0; k < 4; k++) {
      const mx = x + random() * 1.6;
      const mz = z + random() * 1.6;
      const my = groundHeight(mx, mz);
      const size = 0.6 + random() * 0.7;
      const cap = zone === ZONE.swamp ? 0xedda8c : random() < 0.4 ? 0xf28577 : 0xc4946c;
      builder.add(
        new THREE.CylinderGeometry(0.035 * size, 0.055 * size, 0.24 * size, 10, 1, true),
        transform(mx, my + 0.1 * size, mz), 0xfdf5e4,
      );
      builder.add(
        new THREE.SphereGeometry(0.17 * size, 14, 6, 0, TAU, 0, 1.75),
        transform(mx, my + 0.2 * size, mz, 0, 0, 0, new THREE.Vector3(1, 0.8, 1)), cap,
      );
    }
  }
  return [...builders.values()].map((builder) => builder.build());
}

/** Гладкий валун: шар, чуть помятый плавными волнами. */
function pebble(size: number, phase: number): THREE.BufferGeometry {
  const shape = new THREE.IcosahedronGeometry(size, 3);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / size;
    const y = p.getY(i) / size;
    const z = p.getZ(i) / size;
    const k = 1 + 0.16 * Math.sin(x * 2.3 + phase) + 0.12 * Math.sin(z * 2.9 - phase) * Math.cos(y * 2 + phase);
    p.setXYZ(i, x * k * size, y * k * size * 0.72, z * k * size);
  }
  return smoothShape(shape);
}

export function makeSawDisc(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  builder.cylinder(0.85, 0.05, [0, 0, 0], 0xf1f5f7, [HALF_PI, 0, 0], 48, 0.02);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    builder.box(
      [0.16, 0.16, 0.05], [Math.cos(a) * 0.88, Math.sin(a) * 0.88, 0], 0xd3dee3, [0, 0, a + 0.5],
    );
  }
  return builder.build();
}

/** Продавец Степаныч: круглый, в фартуке, с пышной бородой и в шапке. */
export function makeShopkeeper(): THREE.BufferGeometry {
  const SHIRT = 0xee8878;
  const SKIN = 0xfcd3b4;
  const HAIR = 0xfdf9f3;
  const HAT = 0x9a7660;
  const builder = new ModelBuilder()
    .ball(0.52, [0, 1.1, 0], SHIRT, [1, 1.15, 0.92])
    .ball(0.42, [0, 1.02, 0.16], 0xfcf3e0, [0.82, 1.05, 0.92])
    .ball(0.34, [0, 1.98, 0], SKIN)
    // Борода из нескольких мягких прядей, усы, нос и щёки.
    .ball(0.26, [0, 1.72, 0.14], HAIR, [1.1, 1, 0.8])
    .ball(0.17, [-0.17, 1.8, 0.16], HAIR)
    .ball(0.17, [0.17, 1.8, 0.16], HAIR)
    .ball(0.1, [-0.09, 1.9, 0.31], HAIR, [1.3, 0.6, 0.7], [0, 0, 0.25])
    .ball(0.1, [0.09, 1.9, 0.31], HAIR, [1.3, 0.6, 0.7], [0, 0, -0.25])
    .ball(0.065, [0, 1.98, 0.35], 0xf7b596)
    .ball(0.06, [-0.21, 1.96, 0.25], 0xffb8a0, [1, 0.8, 0.5])
    .ball(0.06, [0.21, 1.96, 0.25], 0xffb8a0, [1, 0.8, 0.5])
    // Шапка с отворотом.
    .ball(0.34, [0, 2.2, -0.02], HAT, [1, 0.75, 1])
    .add(new THREE.TorusGeometry(0.3, 0.075, 16, 40), transform(0, 2.17, -0.01, HALF_PI), 0xb18c74);
  for (const side of [-1, 1]) {
    builder.ball(0.042, [side * 0.12, 2.06, 0.3], 0x554c52, [1, 1.25, 0.7]);
    builder.ball(0.013, [side * 0.12 + 0.012, 2.08, 0.332], 0xffffff);
    // Рукава и ладони.
    builder.add(
      new THREE.CapsuleGeometry(0.12, 0.42, 10, 20),
      transform(side * 0.5, 1.25, 0.22, -1, 0, side * 0.2), SHIRT,
    );
    builder.ball(0.11, [side * 0.44, 1.13, 0.52], SKIN);
  }
  return builder.build();
}

/** Росток, который появляется у костра после финала. */
export function makeSapling(): THREE.BufferGeometry {
  const builder = new ModelBuilder().cylinder([0.04, 0.06], 0.9, [0, 0.45, 0], 0xb08c66, undefined, 16);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    const matrix = transform(Math.cos(a) * 0.17, 0.7 + i * 0.08, Math.sin(a) * 0.17);
    builder.add(new THREE.SphereGeometry(0.17, 20, 14), matrix, 0xffd98a);
  }
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785;
    const matrix = transform(Math.cos(a) * 0.6, 0.06, Math.sin(a) * 0.6);
    builder.add(new THREE.SphereGeometry(0.13, 18, 12), matrix, 0xccccc5);
  }
  return builder.build();
}

/** Лицо Деда-Дуба: глаза, брови, нос и борода. */
export function makeGrandpaFace(): THREE.BufferGeometry {
  const BEARD = 0xfdf7eb;
  const builder = new ModelBuilder();
  for (const side of [-1, 1]) {
    builder.add(new THREE.SphereGeometry(0.36, 28, 20), transform(side * 0.72, 0.5, 0), 0xfff6df, 0);
    builder.add(new THREE.SphereGeometry(0.17, 20, 14), transform(side * 0.68, 0.46, 0.27), 0x5f4a3e, 0);
    builder.box([1, 0.24, 0.36], [side * 0.76, 1.06, 0.1], BEARD, [0, 0, side * 0.3]);
  }
  builder.ball(0.36, [0, -0.12, 0.3], 0xb89a7e, [0.85, 1.35, 0.9]);
  for (let i = 0; i < 9; i++) {
    const k = (i - 4) / 4;
    const edge = Math.abs(k);
    builder.ball(
      0.4, [k * 1.05, -1.35 + edge * 0.35, 0.42 - edge * 0.3], BEARD,
      [0.62, 1.9 - edge * 0.6, 0.5], [0, 0, k * 0.3],
    );
  }
  return builder.build();
}
