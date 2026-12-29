import * as THREE from 'three';
import { TAU } from '../core/math.ts';
import { YARD } from '../world/yard.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';

const HALF_PI = Math.PI / 2;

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

/** Кострище, куча опилок у приёмки и вода в колодце: их не сломать. */
export function makeYard(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  buildCampfire(builder);
  builder.ball(1.5, [YARD.sawmill.x + 5.6, 0, YARD.sawmill.z - 1.2], 0xf8e3b5, [1, 0.62, 1]);
  builder.cylinder(0.6, 0.04, [YARD.well.x, 0.55, YARD.well.z], 0x5f93a8, undefined, 40);
  return builder.build();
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
