import { CylinderGeometry, Matrix4, Quaternion, TorusGeometry, Vector3, type BufferGeometry } from 'three';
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

/** Середина колеса в координатах тачки: вокруг неё тачка приподнимается. */
export const CART_WHEEL = { y: 0.2, z: -0.72, radius: 0.2 };
/** Правая ручка в координатах тачки. */
export const CART_HANDLE = { x: 0.29, y: 0.66, z: 0.82 };

/** Ручная тачка: корыто на раме, две ручки, ножки. Колесо отдельно, оно крутится. */
export function makeCartBody(): BufferGeometry {
  const TUB = 0x86b98a;
  const RIM = 0x6fa076;
  const POLE = 0xc99a6b;
  const builder = new ModelBuilder();
  /** Круглая палка от точки до точки. */
  const pole = (from: [number, number, number], to: [number, number, number], radius: number, color: number): void => {
    const a = new Vector3(...from);
    const along = new Vector3(...to).sub(a);
    const matrix = new Matrix4().compose(
      a.clone().addScaledVector(along, 0.5),
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.clone().normalize()), new Vector3(1, 1, 1),
    );
    builder.add(new CylinderGeometry(radius, radius, along.length(), 14), matrix, color);
  };
  for (const side of [-1, 1]) {
    pole([side * 0.09, 0.2, -0.74], [side * 0.29, 0.66, 0.9], 0.024, POLE);
    pole([side * 0.286, 0.645, 0.74], [side * 0.29, 0.662, 0.92], 0.033, 0xff9d6b);
    pole([side * 0.2, 0.44, 0.2], [side * 0.27, 0.01, 0.34], 0.02, 0x727d8a);
    // Бока корыта расходятся кверху.
    builder.box([0.035, 0.36, 0.98], [side * 0.315, 0.66, -0.06], TUB, [0, 0, side * -0.3]);
    builder.box([0.055, 0.045, 1.06], [side * 0.372, 0.835, -0.06], RIM);
  }
  pole([-0.27, 0.05, 0.33], [0.27, 0.05, 0.33], 0.015, 0x727d8a);
  pole([-0.1, 0.2, -0.72], [0.1, 0.2, -0.72], 0.018, 0x727d8a);
  builder.box([0.54, 0.04, 0.9], [0, 0.49, -0.06], TUB);
  builder.box([0.66, 0.36, 0.035], [0, 0.66, 0.44], TUB, [0.18, 0, 0]);
  builder.box([0.66, 0.38, 0.035], [0, 0.66, -0.57], TUB, [-0.36, 0, 0]);
  builder.box([0.76, 0.045, 0.055], [0, 0.835, 0.475], RIM);
  builder.box([0.76, 0.045, 0.055], [0, 0.835, -0.64], RIM);
  return builder.build();
}

export function makeCartWheel(): BufferGeometry {
  const builder = new ModelBuilder()
    .add(new TorusGeometry(0.152, 0.048, 14, 32), transform(0, 0, 0, 0, HALF_PI, 0), 0x646971, 0)
    .cylinder(0.04, 0.12, [0, 0, 0], 0xff9d6b, [0, 0, HALF_PI], 18);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    builder.box([0.025, 0.13, 0.03], [0, Math.cos(a) * 0.08, Math.sin(a) * 0.08], 0xd8e2e7, [a, 0, 0]);
  }
  return builder.build();
}
