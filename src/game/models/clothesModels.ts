import * as THREE from 'three';
import { CLOTHES, type ClothesId } from '../../data/clothes.ts';
import { TAU, hash2 } from '../core/math.ts';
import { ModelBuilder, transform, type Paint } from './ModelBuilder.ts';

/** Одежда на картинках в лавке и рюкзаке. Высота около полутора метров. */

const FUR = 0xfaf1df;

/** Пятна маскировки. */
const patches = (base: number, spots: number[]): Paint => {
  const colors = [base, ...spots].map((c) => new THREE.Color(c));
  return (x, y, z) => {
    const n = Math.sin(x * 6 + y * 3) + Math.sin(y * 7 - z * 4) + Math.sin(z * 8 + x * 5);
    return colors[n > 0.9 ? 1 : n < -0.8 ? 2 : 0]!;
  };
};

function jacket(b: ModelBuilder, paint: Paint, trim: Paint, collar: number): void {
  b.box([0.95, 1.2, 0.5], [0, 0, 0], paint);
  for (const side of [-1, 1]) {
    b.box([0.38, 1, 0.38], [side * 0.65, 0.08, 0], paint, [0, 0, side * 0.32]);
    b.box([0.4, 0.14, 0.4], [side * 0.82, -0.4, 0], trim, [0, 0, side * 0.32]);
    b.box([0.26, 0.05, 0.05], [side * 0.24, -0.28, 0.25], trim);
  }
  b.box([0.09, 1.2, 0.53], [0, 0, 0.01], trim).box([1, 0.14, 0.54], [0, -0.58, 0], trim);
  b.add(new THREE.TorusGeometry(0.28, 0.1, 14, 32), transform(0, 0.62, 0, Math.PI / 2), collar);
  for (let i = 0; i < 4; i++) b.ball(0.035, [0.09, 0.36 - i * 0.25, 0.27], 0xffd98a);
}

function mitten(b: ModelBuilder, x: number, paint: Paint, cuff: Paint, fingers: boolean): void {
  const side = Math.sign(x);
  b.box([0.42, 0.46, 0.2], [x, 0, 0], paint);
  if (fingers) for (let i = 0; i < 4; i++) b.box([0.09, 0.34, 0.12], [x - 0.15 + i * 0.1, 0.36 - Math.abs(i - 1.5) * 0.03, 0], paint);
  else b.ball(0.21, [x, 0.24, 0], paint, [1, 1.05, 0.48]);
  b.box([0.12, 0.32, 0.13], [x - side * 0.27, 0.08, 0], paint, [0, 0, side * 0.5]).box([0.47, 0.2, 0.26], [x, -0.28, 0], cuff);
}

const build: Record<ClothesId, (b: ModelBuilder) => void> = {
  coat: (b) => jacket(b, 0xc79a6c, FUR, FUR),
  leather: (b) => jacket(b, 0x7c5a45, 0x5a4035, 0x96705a),
  camo: (b) => jacket(b, patches(0x8ea56c, [0x5f7a4a, 0xb9ab7a]), 0x5f7a4a, 0x6f8a55),
  leshy(b) {
    jacket(b, patches(0x5f7a4a, [0x86a45a, 0x4a5a3a]), 0x4a5a3a, 0x7a9a55);
    for (let i = 0; i < 70; i++) {
      const y = 0.55 - (i / 70) * 1.15;
      const a = i * 2.4;
      b.ball(0.09, [Math.cos(a) * 0.48, y, Math.sin(a) * 0.27], i % 3 ? 0x7fa05a : i % 2 ? 0xa3b56a : 0x5c7a44, [0.6, 1.5, 0.35], [0.3, -a, hash2(i, 4) - 0.5]);
    }
  },
  ushanka(b) {
    b.ball(0.5, [0, 0.1, 0], 0x8f7a68, [1, 0.85, 1]).box([0.75, 0.32, 0.16], [0, 0.18, 0.44], 0xb9a593, [-0.12, 0, 0]);
    for (const x of [-1, 1]) b.box([0.14, 0.56, 0.42], [x * 0.5, -0.2, 0], 0xb9a593, [0, 0, x * 0.14]).cylinder(0.015, 0.3, [x * 0.55, -0.55, 0], 0x5a4a40);
    b.ball(0.07, [0, 0.22, 0.53], 0xe2554c);
  },
  helmet(b) {
    b.ball(0.5, [0, 0, 0], 0xffb04a, [1, 0.82, 1.12]).cylinder(0.56, 0.06, [0, -0.06, 0.05], 0xf09a35, undefined, 40);
    for (const x of [-0.16, 0, 0.16]) b.box([0.05, 0.05, 0.9], [x, 0.38 - Math.abs(x) * 0.25, 0], 0xf09a35);
    b.box([0.6, 0.06, 0.3], [0, -0.08, 0.6], 0xf09a35, [0.15, 0, 0]);
  },
  furHat(b) {
    b.cylinder([0.46, 0.5], 0.42, [0, 0.05, 0], 0x9a6f4d, undefined, 36).cylinder(0.54, 0.2, [0, -0.12, 0], 0xc09a72, undefined, 36);
    for (let i = 0; i < 6; i++) b.ball(0.13, [0.42 + i * 0.03, -0.1 - i * 0.14, -0.28], i % 2 ? 0x5a4438 : 0xc09a72, [0.8, 1, 0.8]);
  },
  gloves(b) {
    for (const x of [-0.34, 0.34]) mitten(b, x, 0xe0b45c, 0x8a6a45, true);
  },
  mittens(b) {
    const knit: Paint = (x, y) => new THREE.Color(Math.sin(y * 40 + Math.abs(Math.sin(x * 20)) * 2) > 0.3 ? 0xf6ead8 : 0xd96a5e);
    for (const x of [-0.34, 0.34]) mitten(b, x, knit, 0xf6ead8, false);
  },
  bracers(b) {
    for (const x of [-0.34, 0.34]) {
      mitten(b, x, 0x5d4a40, 0x7a8790, true);
      for (let i = 0; i < 5; i++) b.ball(0.025, [x + Math.cos((i / 5) * TAU) * 0.2, -0.28, 0.14], 0xd8e0e4);
    }
  },
};

export function clothesModels(): { id: ClothesId; geometry: THREE.BufferGeometry }[] {
  return CLOTHES.map(({ id }) => {
    const builder = new ModelBuilder();
    build[id](builder);
    return { id, geometry: builder.build() };
  });
}
