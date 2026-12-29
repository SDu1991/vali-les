import { TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { ModelBuilder, transform } from './ModelBuilder.ts';

const RED = 0xf08a7a;
const DARK = 0x5d656f;
const HALF_PI = Math.PI / 2;

export const WHEEL_RADIUS = 0.34;
export const WHEEL_POSITIONS: [number, number, number][] = [
  [-0.55, WHEEL_RADIUS, -0.65], [0.55, WHEEL_RADIUS, -0.65],
  [-0.55, WHEEL_RADIUS, 0.65], [0.55, WHEEL_RADIUS, 0.65],
];

/** Правая ручка руля в координатах квадроцикла. Левая зеркальна. */
export const HANDLEBAR = { x: 0.36, y: 1.28, z: -0.38 };

export function makeQuadBody(): BufferGeometry {
  const builder = new ModelBuilder()
    .box([0.7, 0.3, 1.5], [0, 0.72, 0], DARK)
    .box([0.62, 0.26, 0.6], [0, 0.93, -0.5], RED)
    .box([0.55, 0.16, 0.8], [0, 0.98, 0.25], 0x7b838c)
    .box([1.25, 0.08, 0.55], [0, 0.88, -0.68], RED, [0.12, 0, 0])
    .box([1.25, 0.08, 0.55], [0, 0.88, 0.68], RED, [-0.12, 0, 0])
    .cylinder(0.03, 0.75, [0, 1.28, -0.38], DARK, [0, 0, HALF_PI], 16)
    .cylinder(0.03, 0.4, [0, 1.12, -0.44], DARK, [0.3, 0, 0], 16);
  for (const side of [-1, 1]) {
    builder.cylinder([0.085, 0.07], 0.08, [side * 0.3, 0.95, -0.98], 0xfff2b0, [HALF_PI, 0, 0]);
    builder.cylinder(0.045, 0.14, [side * 0.36, 1.28, -0.38], 0xffab74, [0, 0, HALF_PI], 16);
  }
  return builder.build();
}

/** Пухлая шина с грунтозацепами. */
export function makeWheel(): BufferGeometry {
  const builder = new ModelBuilder()
    .add(new TorusGeometry(0.225, 0.115, 20, 40), transform(0, 0, 0, 0, HALF_PI, 0, new Vector3(1, 1, 1.25)), 0x646971, 0)
    .cylinder(0.15, 0.22, [0, 0, 0], 0xd8e2e7, [0, 0, HALF_PI], 28)
    .cylinder(0.05, 0.26, [0, 0, 0], 0xf08a7a, [0, 0, HALF_PI], 20);
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    builder.box(
      [0.17, 0.05, 0.06], [0, Math.cos(angle) * 0.325, Math.sin(angle) * 0.325], 0x747982, [angle, 0, 0],
    );
  }
  return builder.build();
}

export function makeTrailer(big: boolean): BufferGeometry {
  const length = big ? 3.3 : 2.3;
  const builder = new ModelBuilder().box([1.35, 0.1, length], [0, 0.62, 0], 0xc99a6b);
  for (const side of [-1, 1]) {
    for (const z of [-1, 0, 1]) {
      builder.box([0.08, 0.75, 0.08], [side * 0.66, 0.95, z * length * 0.42], 0x7f8b94);
    }
    for (const z of big ? [-0.45, 0.45] : [0]) {
      builder.cylinder(0.36, 0.2, [side * 0.8, 0.36, z], 0x646971, [0, 0, HALF_PI], 36);
    }
  }
  return builder.box([0.09, 0.09, 1.3], [0, 0.55, -length / 2 - 0.5], 0x7f8b94).build();
}
