import type { BufferGeometry } from 'three';
import { ModelBuilder } from './ModelBuilder.ts';

const RED = 0xd8412a;
const DARK = 0x24282b;
const HALF_PI = Math.PI / 2;

export const WHEEL_RADIUS = 0.34;
export const WHEEL_POSITIONS: [number, number, number][] = [
  [-0.55, WHEEL_RADIUS, -0.65], [0.55, WHEEL_RADIUS, -0.65],
  [-0.55, WHEEL_RADIUS, 0.65], [0.55, WHEEL_RADIUS, 0.65],
];

export function makeQuadBody(): BufferGeometry {
  const builder = new ModelBuilder()
    .box([0.7, 0.3, 1.5], [0, 0.72, 0], DARK)
    .box([0.62, 0.26, 0.6], [0, 0.93, -0.5], RED)
    .box([0.55, 0.16, 0.8], [0, 0.98, 0.25], 0x3a3f42)
    .box([1.25, 0.08, 0.55], [0, 0.88, -0.68], RED, [0.12, 0, 0])
    .box([1.25, 0.08, 0.55], [0, 0.88, 0.68], RED, [-0.12, 0, 0])
    .cylinder(0.03, 0.75, [0, 1.28, -0.38], DARK, [0, 0, HALF_PI], 6)
    .cylinder(0.03, 0.4, [0, 1.12, -0.44], DARK, [0.3, 0, 0], 6);
  for (const side of [-1, 1]) {
    builder.cylinder([0.085, 0.07], 0.08, [side * 0.3, 0.95, -0.98], 0xfff2b0, [HALF_PI, 0, 0]);
    builder.cylinder(0.045, 0.14, [side * 0.36, 1.28, -0.38], 0xff6a13, [0, 0, HALF_PI], 6);
  }
  return builder.build();
}

export function makeWheel(): BufferGeometry {
  return new ModelBuilder()
    .cylinder(WHEEL_RADIUS, 0.28, [0, 0, 0], 0x2b2b2b, [0, 0, HALF_PI], 12)
    .cylinder(0.15, 0.3, [0, 0, 0], 0xb9c2c6, [0, 0, HALF_PI])
    .box([0.29, 0.1, 0.68], [0, 0, 0], 0x1c1c1c)
    .build();
}

export function makeTrailer(big: boolean): BufferGeometry {
  const length = big ? 3.3 : 2.3;
  const builder = new ModelBuilder().box([1.35, 0.1, length], [0, 0.62, 0], 0x9c6b3f);
  for (const side of [-1, 1]) {
    for (const z of [-1, 0, 1]) {
      builder.box([0.08, 0.75, 0.08], [side * 0.66, 0.95, z * length * 0.42], 0x4b555a);
    }
    for (const z of big ? [-0.45, 0.45] : [0]) {
      builder.cylinder(0.36, 0.2, [side * 0.8, 0.36, z], 0x2b2b2b, [0, 0, HALF_PI], 12);
    }
  }
  return builder.box([0.09, 0.09, 1.3], [0, 0.55, -length / 2 - 0.5], 0x4b555a).build();
}
