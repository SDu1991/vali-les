import * as THREE from 'three';
import type { DecorKind } from '../world/caveDecor.ts';
import { TAU, noise3, seededRandom } from '../core/math.ts';
import { ModelBuilder, smoothShape, transform } from './ModelBuilder.ts';

/** Каменные сосульки, грибы, кристаллы и кости. Основание в нуле, растут вдоль +y. */

const STONE = new THREE.Color(0x9a8a7c);
const PALE = new THREE.Color(0xd8cbb8);

/** Сосулька: конус с наплывами. */
function icicle(b: ModelBuilder, height: number, radius: number, x: number, z: number, seed: number): void {
  const profile = Array.from({ length: 18 }, (_, i) => {
    const t = i / 17;
    const swell = 1 + Math.sin(t * 21 + seed) * 0.09 * (1 - t);
    return new THREE.Vector2(Math.max(0.004, radius * (1 - t) ** 1.35 * swell + radius * 0.1 * (1 - t)), t * height);
  });
  const shape = new THREE.LatheGeometry(profile, 11);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 0.84 + noise3(p.getX(i) * 6 + seed, p.getY(i) * 3, p.getZ(i) * 6) * 0.32;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  b.add(smoothShape(shape), transform(x, -0.06, z), (_x, y) => STONE.clone().lerp(PALE, Math.min(1, y / height + Math.sin(y * 30) * 0.12)), 0);
}

const build: Record<DecorKind, (b: ModelBuilder) => void> = {
  stalactite(b) {
    icicle(b, 1.5, 0.2, 0, 0, 1);
    icicle(b, 0.85, 0.13, 0.27, 0.08, 4);
    icicle(b, 0.6, 0.1, -0.17, 0.2, 7);
    icicle(b, 0.42, 0.08, -0.1, -0.24, 9);
  },
  stalagmite(b) {
    icicle(b, 1, 0.3, 0, 0, 2);
    icicle(b, 0.5, 0.2, 0.36, 0.12, 5);
    icicle(b, 0.32, 0.16, -0.26, 0.22, 8);
  },
  shroom(b) {
    const random = seededRandom(12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + random();
      const r = i ? 0.1 + random() * 0.17 : 0;
      const h = 0.16 + random() * 0.24;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      b.cylinder([0.013, 0.02], h, [x, h / 2, z], 0xd6fff2, undefined, 8);
      b.ball(0.055 + h * 0.17, [x, h, z], i % 2 ? 0x5fe8cf : 0x8ab4ff, [1, 0.62, 1]);
    }
  },
  crystal(b) {
    const random = seededRandom(5);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      const lean = i ? 0.25 + random() * 0.55 : 0;
      const h = i ? 0.3 + random() * 0.45 : 0.95;
      const shape = new THREE.CylinderGeometry(0.004, h * 0.13 + 0.03, h * 0.35, 6, 1).translate(0, h * 0.82, 0);
      const stem = new THREE.CylinderGeometry(h * 0.13 + 0.03, h * 0.1 + 0.02, h * 0.66, 6, 1).translate(0, h * 0.315, 0);
      const place = transform(Math.cos(a) * 0.07 * Math.min(i, 1), -0.03, Math.sin(a) * 0.07 * Math.min(i, 1), Math.sin(a) * lean, 0, -Math.cos(a) * lean);
      const color = new THREE.Color(i % 3 === 0 ? 0xff9ad2 : i % 3 === 1 ? 0xd48aff : 0xffc4e4);
      b.add(stem, place, color).add(shape, place, color.clone().lerp(new THREE.Color(0xffffff), 0.35));
    }
  },
  bones(b) {
    for (const [x, z, a, l] of [[0, 0, 0.3, 0.5], [0.12, 0.2, 1.4, 0.4], [-0.2, 0.12, -0.7, 0.34]] as const) {
      const dx = Math.cos(a) * l * 0.5;
      const dz = Math.sin(a) * l * 0.5;
      b.cylinder(0.02, l, [x, 0.035, z], 0xf1e8d4, [0, -a, Math.PI / 2], 10);
      for (const side of [-1, 1]) b.ball(0.034, [x + dx * side, 0.045, z + dz * side + 0.015], 0xf1e8d4).ball(0.034, [x + dx * side, 0.045, z + dz * side - 0.02], 0xf1e8d4);
    }
    b.ball(0.095, [-0.06, 0.09, -0.2], 0xf4ecd9, [1.25, 0.95, 1]);
    for (const s of [-1, 1]) b.ball(0.026, [0.035, 0.105, -0.2 + s * 0.045], 0x2b2624);
  },
  rubble(b) {
    const random = seededRandom(31);
    for (let i = 0; i < 6; i++) {
      const size = 0.07 + random() * 0.15;
      const shape = new THREE.IcosahedronGeometry(size, 1);
      const p = shape.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const s = 0.75 + noise3(p.getX(k) * 9 + i * 7, p.getY(k) * 9, p.getZ(k) * 9) * 0.5;
        p.setXYZ(k, p.getX(k) * s, p.getY(k) * s * 0.75, p.getZ(k) * s);
      }
      b.add(smoothShape(shape), transform((random() - 0.5) * 0.8, size * 0.35, (random() - 0.5) * 0.8, 0, random() * 6), STONE.clone().multiplyScalar(0.7 + random() * 0.5));
    }
  },
};

export function caveModel(kind: DecorKind): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  build[kind](builder);
  return builder.build();
}
