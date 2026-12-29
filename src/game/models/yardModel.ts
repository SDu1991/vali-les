import * as THREE from 'three';
import { TAU } from '../core/math.ts';
import { distanceToPath, groundHeight } from '../world/terrain.ts';
import { YARD, signPosts } from '../world/yard.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';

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

function buildGrindstone(b: ModelBuilder): void {
  const { x, z } = YARD.grindstone;
  for (const dx of [-0.5, 0.5]) {
    b.box([0.12, 1.1, 0.12], [x + dx, 0.5, z - 0.3], WOOD_DARK, [0.3, 0, 0]);
    b.box([0.12, 1.1, 0.12], [x + dx, 0.5, z + 0.3], WOOD_DARK, [-0.3, 0, 0]);
  }
  b.cylinder(0.52, 0.24, [x, 1.02, z], 0xd2d0c6, [0, 0, HALF_PI], 40);
  b.cylinder(0.05, 1.4, [x, 1.02, z], 0x8a8d93, [0, 0, HALF_PI], 16);
  b.box([0.05, 0.4, 0.05], [x + 0.7, 1.2, z], 0x8a8d93);
  for (const dx of [-0.85, 0.85]) b.box([0.09, 2.1, 0.09], [x + dx, 1.05, z], WOOD_DARK);
}

function buildFuel(b: ModelBuilder): void {
  const { x, z } = YARD.fuel;
  b.box([0.9, 1.7, 0.7], [x, 0.85, z], 0xf08a7a);
  b.box([0.7, 0.45, 0.05], [x, 1.35, z + 0.36], PAPER);
  b.cylinder(0.42, 1.1, [x + 1.4, 0.55, z - 0.2], 0x86c490);
  b.cylinder(0.42, 1.1, [x + 1.5, 0.55, z + 0.8], 0x86afdb);
  b.cylinder(0.05, 1, [x - 0.52, 0.8, z + 0.2], 0x666a72, [0.2, 0, 0]);
}

/** Изба лесоруба. */
function buildCabin(b: ModelBuilder): void {
  const { x, z } = YARD.cabin;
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
}

/** Доска заказов. */
function buildOrders(b: ModelBuilder): void {
  const { x, z } = YARD.orders;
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
  // Поленья сложены шалашом и обуглились к середине.
  const char = new THREE.Color(0x4a3d3a);
  const fresh = new THREE.Color(0xa67f66);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    b.cylinder(
      0.075, 0.95, [Math.cos(a) * 0.24, 0.32, Math.sin(a) * 0.24],
      (x, _y, z) => char.clone().lerp(fresh, Math.min(1, Math.max(0, Math.hypot(x, z) * 2.4 - 0.35))),
      [0, -a, 0.72], 14,
    );
  }
}

/** Колодец: каменное кольцо, ворот с верёвкой, крыша и ведро. */
function buildWell(b: ModelBuilder): void {
  const { x, z } = YARD.well;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + (row % 2) / 2) / 12) * TAU;
      const stone = [0xb9bdb8, 0xa9afae, 0xc7c8c1][(i * 5 + row) % 3]!;
      b.box([0.36, 0.27, 0.27], [x + Math.cos(a) * 0.72, 0.15 + row * 0.26, z + Math.sin(a) * 0.72], stone, [0, -a + HALF_PI, 0], 0.07);
    }
  }
  b.cylinder(0.6, 0.04, [x, 0.55, z], 0x5f93a8, undefined, 40);
  for (const dx of [-0.82, 0.82]) b.box([0.13, 2.1, 0.13], [x + dx, 1.05, z], WOOD_DARK);
  b.cylinder(0.09, 1.7, [x, 1.5, z], WOOD, [0, 0, HALF_PI], 20);
  b.cylinder(0.12, 0.45, [x, 1.5, z], 0xe5d1a6, [0, 0, HALF_PI], 20);
  b.box([0.05, 0.3, 0.05], [x + 1, 1.62, z], METAL);
  b.box([0.2, 0.05, 0.05], [x + 1.1, 1.78, z], METAL);
  b.cylinder(0.012, 0.42, [x, 1.25, z], 0xe5d1a6, undefined, 8);
  b.cylinder([0.17, 0.13], 0.28, [x, 0.93, z], 0xb98a62, undefined, 28);
  b.cylinder(0.175, 0.03, [x, 0.99, z], METAL, undefined, 28);
  for (const side of [-1, 1]) b.box([2.2, 0.08, 1], [x, 2.28, z + side * 0.4], 0xe8897a, [side * 0.6, 0, 0]);
}

/** Брёвна вокруг костра, чтобы посидеть, и колода. */
function buildSeats(b: ModelBuilder): void {
  for (const a of [2.2, 3.9]) {
    b.cylinder(0.27, 2.2, [Math.cos(a) * 2.9, 0.27, Math.sin(a) * 2.9], WOOD, [0, -a + HALF_PI, HALF_PI]);
  }
  b.cylinder([0.45, 0.5], 0.6, [-5, 0.3, -3.2], WOOD_DARK, undefined, 28);
}

/** Забор четырьмя кусками по сторонам света и столбы указателей. */
function buildFenceAndPosts(): THREE.BufferGeometry[] {
  const quarters = Array.from({ length: 4 }, () => new ModelBuilder());
  const at = (x: number, z: number): ModelBuilder => quarters[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)]!;
  const radius = 24.5;
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * TAU;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    const southGate = a > 0.95 && a < 2.1;
    if (southGate || distanceToPath(x, z) < 4) continue;
    const y = groundHeight(x, z);
    const b = at(x, z);
    b.box([0.17, 1.2, 0.17], [x, y + 0.5, z], WOOD_DARK);
    b.box([4.6, 0.12, 0.08], [x, y + 0.75, z], WOOD, [0, -a + HALF_PI, 0]);
  }
  for (const post of signPosts) {
    at(post.x, post.z).box([0.16, 2.5, 0.16], [post.x, post.y + 1.2, post.z], WOOD_DARK);
  }
  return quarters.map((builder) => builder.build());
}

/** Двор из отдельных построек: те, что за спиной, видеокарта не рисует. */
export function makeYard(): THREE.BufferGeometry[] {
  const parts = [buildShop, buildSawmill, buildGrindstone, buildFuel, buildCabin, buildOrders, buildCampfire, buildSeats, buildWell];
  const single = (build: (b: ModelBuilder) => void): THREE.BufferGeometry => {
    const builder = new ModelBuilder();
    build(builder);
    return builder.build();
  };
  return [...parts.map(single), ...buildFenceAndPosts()];
}

/** Костёр, который можно развести в лесу. */
export function makeCampfire(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  buildCampfire(builder);
  return builder.build();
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
