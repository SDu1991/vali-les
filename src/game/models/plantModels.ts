import * as THREE from 'three';
import { TAU, clamp, seededRandom, smoothstep } from '../core/math.ts';
import type { PlantName } from '../world/undergrowth.ts';
import { LEAF, type LeafKind } from './leafAtlas.ts';
import { ModelBuilder, UP, smoothShape, transform } from './ModelBuilder.ts';

/** Модели кустов, трав, цветов и грибов. Все рисуются материалом листвы. */

/** Пока true, модели собираются упрощёнными: так они рисуются вдали. */
let simple = false;
const lod = (full: number, light: number): number => (simple ? light : full);

const color = (hex: number): THREE.Color => new THREE.Color(hex);

/** Крошечная бусина: сглаженный двадцатигранник. */
const bead = (radius: number): THREE.BufferGeometry => 
  smoothShape(simple ? new THREE.OctahedronGeometry(radius * 1.1) : new THREE.IcosahedronGeometry(radius, 0));

/** Травяные растения: листья розеткой от земли. */
function rosette(
  b: ModelBuilder, kind: LeafKind, count: number, length: number, width: number,
  rise: number, droop: number, tone: number, seed: number,
): void {
  const random = seededRandom(seed);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + random() * 0.5;
    const l = length * (0.75 + random() * 0.4);
    const direction = new THREE.Vector3(Math.cos(a), rise * (0.8 + random() * 0.5), Math.sin(a)).normalize();
    const c = color(tone).multiplyScalar(0.84 + random() * 0.28);
    b.sprig(
      kind, new THREE.Vector3(0, 0.02, 0), direction, UP,
      { length: l, width: width * l, droop: droop * l, segments: lod(4, 2) },
      new THREE.Vector3(Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3).normalize(),
      (t) => c.clone().multiplyScalar(0.55 + t * 0.55),
    );
  }
}

/** Куст: несколько комков из веточек поверх тёмной середины. */
function bush(b: ModelBuilder, kind: LeafKind, tone: number, width: number, height: number, seed: number): THREE.Vector3[] {
  const random = seededRandom(seed);
  const tips: THREE.Vector3[] = [];
  const core = new THREE.IcosahedronGeometry(width * 0.46, lod(2, 1));
  core.scale(1, height / width, 1);
  b.add(smoothShape(core), transform(0, height * 0.5, 0), color(tone).multiplyScalar(0.5), 0);
  const count = lod(84, 40);
  for (let i = 0; i < count; i++) {
    const h = 1 - (1.65 * (i + 0.5)) / count;
    const a = i * 2.39996 + random() * 0.6;
    const flat = Math.sqrt(1 - h * h);
    const out = new THREE.Vector3(Math.cos(a) * flat, h, Math.sin(a) * flat);
    const start = new THREE.Vector3(out.x * width * 0.42, height * (0.48 + out.y * 0.34), out.z * width * 0.42);
    const direction = out.clone().add(new THREE.Vector3(random() - 0.5, 0.35 + random() * 0.3, random() - 0.5)).normalize();
    const length = lod(0.5, 0.68) * (0.75 + random() * 0.55);
    const c = color(tone).multiplyScalar(0.66 + clamp(h * 0.5 + 0.5, 0, 1) * 0.42 + random() * 0.12);
    b.sprig(kind, start, direction, out, { length, width: length * 0.95, droop: 0.05 }, out, (t) => c.clone().multiplyScalar(0.8 + t * 0.28));
    if (h > -0.3) tips.push(start.addScaledVector(direction, length * 0.72));
  }
  return tips;
}

function stem(b: ModelBuilder, from: THREE.Vector3, to: THREE.Vector3, radius: number, tone: number): void {
  const direction = to.clone().sub(from);
  const matrix = new THREE.Matrix4().compose(
    from.clone().lerp(to, 0.5),
    new THREE.Quaternion().setFromUnitVectors(UP, direction.clone().normalize()), new THREE.Vector3(1, 1, 1),
  );
  b.add(new THREE.CylinderGeometry(radius * 0.7, radius, direction.length(), lod(5, 3), 1, true), matrix, tone, 0);
}

/** Несколько цветов на тонких стеблях. */
function flowers(b: ModelBuilder, count: number, height: number, seed: number, head: (at: THREE.Vector3, r: () => number) => void): void {
  const random = seededRandom(seed);
  for (let i = 0; i < count; i++) {
    const a = random() * TAU;
    const spread = 0.08 + random() * 0.3;
    const base = new THREE.Vector3(Math.cos(a) * spread * 0.6, 0, Math.sin(a) * spread * 0.6);
    const top = new THREE.Vector3(Math.cos(a) * spread, height * (0.7 + random() * 0.45), Math.sin(a) * spread);
    stem(b, base, top, 0.008, 0x86ad63);
    head(top, random);
  }
}

function mushroom(b: ModelBuilder, x: number, z: number, size: number, cap: number, spots: boolean, lean: number): void {
  const place = transform(x, 0, z, lean, 0, lean * 0.6);
  const leg = new THREE.LatheGeometry(
    [[0.055, -0.02], [0.06, 0.04], [0.04, 0.12], [0.036, 0.2]].map(([r, y]) => new THREE.Vector2(r! * size, y! * size)), lod(12, 7),
  );
  b.add(leg, place, 0xfaf0dc, 0);
  const hat = new THREE.LatheGeometry(
    [[0.035, 0.185], [0.13, 0.165], [0.155, 0.185], [0.14, 0.235], [0.08, 0.285], [0, 0.3]]
      .map(([r, y]) => new THREE.Vector2(r! * size, y! * size)), lod(18, 10),
  );
  const top = color(cap);
  const gills = color(0xf6e6c6);
  b.add(hat, place, (_x, y) => gills.clone().lerp(top, smoothstep(0.17 * size, 0.2 * size, y)), 0);
  if (!spots) return;
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const r = 0.03 + (i / 7) * 0.09;
    const matrix = transform(Math.cos(a) * r * size, (0.296 - r * r * 5.2) * size, Math.sin(a) * r * size).premultiply(place);
    b.add(bead(0.018 * size), matrix, 0xfffaf0, 0);
  }
}

function build(draw: (b: ModelBuilder) => void): THREE.BufferGeometry {
  const builder = new ModelBuilder({ leaves: true });
  draw(builder);
  return builder.build();
}

const buildAll = (): Record<PlantName, THREE.BufferGeometry> => ({
  fern: build((b) => {
    rosette(b, LEAF.fern, 11, 0.86, 0.42, 0.95, 0.42, 0x86b866, 1);
    rosette(b, LEAF.fern, 5, 0.6, 0.42, 2, 0.25, 0x9ccb76, 2);
  }),
  bush: build((b) => void bush(b, LEAF.small, 0x93bd6d, 0.95, 1.05, 3)),
  shrub: build((b) => {
    // Молодая поросль: тонкие стволики с листьями на концах.
    const random = seededRandom(4);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + random();
      const top = new THREE.Vector3(Math.cos(a) * 0.42, 0.85 + random() * 0.75, Math.sin(a) * 0.42);
      stem(b, new THREE.Vector3(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), top, 0.018, 0x9c7f66);
      for (let k = 0; k < 7; k++) {
        const at = top.clone().multiplyScalar(0.45 + k * 0.09);
        const direction = new THREE.Vector3(random() - 0.5, 0.35, random() - 0.5).normalize();
        const c = color(0xa3c56f).multiplyScalar(0.8 + random() * 0.3);
        b.sprig(LEAF.pointed, at, direction, UP, { length: 0.42, width: 0.4, droop: 0.08 }, new THREE.Vector3(direction.x, 1, direction.z).normalize(), () => c);
      }
    }
  }),
  berries: build((b) => {
    const tips = bush(b, LEAF.small, 0x7fae69, 0.72, 0.72, 5);
    tips.forEach((tip, i) => {
      if (i % 3) return;
      const random = seededRandom(i + 60);
      for (let k = 0; k < 3; k++) {
        const at = tip.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.7, random() - 0.5).multiplyScalar(0.09));
        b.add(bead(0.034), transform(at.x, at.y, at.z), k === 1 ? 0xff8f86 : 0xe9596a, 0.05);
      }
    });
  }),
  daisies: build((b) => {
    rosette(b, LEAF.pointed, 6, 0.24, 0.5, 0.6, 0.3, 0x9cc877, 6);
    flowers(b, 8, 0.34, 7, (at, random) => {
      const tilt = random() * 0.5;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        const petal = new THREE.CircleGeometry(0.034, lod(5, 3));
        petal.rotateX(-Math.PI / 2);
        petal.scale(1.25, 1, 0.55);
        petal.translate(0.045, 0, 0);
        b.add(petal, transform(at.x, at.y, at.z, tilt, -a, 0), 0xffffff, 0);
      }
      b.add(bead(0.025), transform(at.x, at.y + 0.008, at.z), 0xffd36a, 0);
    });
  }),
  bells: build((b) => {
    rosette(b, LEAF.pointed, 5, 0.26, 0.4, 0.9, 0.3, 0x8fbd72, 8);
    flowers(b, 6, 0.46, 9, (at, random) => {
      const tone = random() < 0.5 ? 0xa99ae8 : 0x8fb4f2;
      for (let i = 0; i < 4; i++) {
        const bell = new THREE.LatheGeometry(
          [[0.004, 0.05], [0.02, 0.045], [0.026, 0.015], [0.038, 0]].map(([r, y]) => new THREE.Vector2(r!, y!)), lod(9, 4),
        );
        const a = i * 1.7;
        b.add(bell, transform(at.x + Math.cos(a) * 0.035, at.y - i * 0.055 - 0.03, at.z + Math.sin(a) * 0.035, 0.25, a, 0), tone, 0.05);
      }
    });
  }),
  clover: build((b) => {
    const random = seededRandom(10);
    for (let i = 0; i < 22; i++) {
      const a = random() * TAU;
      const r = Math.sqrt(random()) * 0.42;
      const y = 0.08 + random() * 0.09;
      const c = color(0x86bd6a).multiplyScalar(0.85 + random() * 0.3);
      for (let k = 0; k < 3; k++) {
        const direction = new THREE.Vector3(Math.cos(a + k * 2.09), 0.25, Math.sin(a + k * 2.09)).normalize();
        const leaf = new THREE.CircleGeometry(0.042, lod(7, 4));
        leaf.rotateX(-Math.PI / 2);
        b.add(leaf, transform(Math.cos(a) * r + direction.x * 0.036, y, Math.sin(a) * r + direction.z * 0.036, 0.2 * direction.z, 0, -0.2 * direction.x), c, 0);
      }
    }
  }),
  reeds: build((b) => {
    const random = seededRandom(11);
    for (let i = 0; i < 9; i++) {
      const a = random() * TAU;
      const r = random() * 0.32;
      const h = 1.25 + random() * 0.65;
      const base = new THREE.Vector3(Math.cos(a) * r, -0.25, Math.sin(a) * r);
      const top = base.clone().add(new THREE.Vector3((random() - 0.5) * 0.25, h, (random() - 0.5) * 0.25));
      stem(b, base, top, 0.012, 0xa6bd78);
      if (i % 2 === 0) {
        const at = base.clone().lerp(top, 0.88);
        b.add(new THREE.CapsuleGeometry(0.033, 0.17, lod(3, 1), lod(8, 5)), transform(at.x, at.y, at.z), 0xa8765a, 0.05);
      }
    }
    for (let i = 0; i < 14; i++) {
      const a = random() * TAU;
      const blade = new THREE.ConeGeometry(0.02, 1.15 + random() * 0.5, lod(4, 3), lod(5, 3), true);
      const p = blade.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const t = clamp(p.getY(k) / 1.4 + 0.5, 0, 1);
        p.setXYZ(k, p.getX(k) + t * t * 0.42, p.getY(k) + 0.4, p.getZ(k) * 0.4);
      }
      b.add(smoothShape(blade), transform(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2, 0, -a, 0), color(0x9cc074).multiplyScalar(0.8 + random() * 0.35), 0);
    }
  }),
  heather: build((b) => {
    const random = seededRandom(12);
    for (let i = 0; i < 15; i++) {
      const a = random() * TAU;
      const r = random() * 0.3;
      const base = new THREE.Vector3(Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5);
      const top = new THREE.Vector3(Math.cos(a) * r, 0.26 + random() * 0.2, Math.sin(a) * r);
      stem(b, base, top, 0.009, 0x8aa06a);
      for (let k = 0; k < 6; k++) {
        const at = base.clone().lerp(top, 0.45 + k * 0.11);
        b.add(bead(0.025 - k * 0.002), transform(at.x, at.y, at.z), k % 2 ? 0xe39ac4 : 0xcf87bb, 0.08);
      }
    }
  }),
  mushrooms: build((b) => {
    mushroom(b, 0, 0, 1.15, 0xd79a66, false, 0.05);
    mushroom(b, 0.2, 0.1, 0.8, 0xe0a873, false, -0.12);
    mushroom(b, -0.13, 0.17, 0.6, 0xc98a58, false, 0.18);
  }),
  toadstools: build((b) => {
    mushroom(b, 0, 0, 1.25, 0xf0665f, true, 0.05);
    mushroom(b, 0.2, -0.12, 0.75, 0xf57b70, true, 0.2);
  }),
  sticks: build((b) => {
    const random = seededRandom(13);
    for (let i = 0; i < 5; i++) {
      const a = random() * TAU;
      const l = 0.35 + random() * 0.55;
      const at = new THREE.Vector3((random() - 0.5) * 0.6, 0.02 + i * 0.012, (random() - 0.5) * 0.6);
      const end = at.clone().add(new THREE.Vector3(Math.cos(a) * l, 0.03, Math.sin(a) * l));
      stem(b, at, end, 0.018, 0x9a7d66);
      stem(b, at.clone().lerp(end, 0.55), at.clone().lerp(end, 0.8).add(new THREE.Vector3(0.09, 0.07, -0.07)), 0.009, 0x9a7d66);
    }
    // Опавшие листья.
    for (let i = 0; i < 12; i++) {
      const leaf = new THREE.CircleGeometry(0.055, lod(6, 4));
      leaf.scale(0.6, 1, 1);
      leaf.rotateX(-Math.PI / 2 + (random() - 0.5) * 0.5);
      b.add(leaf, transform((random() - 0.5) * 1.1, 0.03, (random() - 0.5) * 1.1, 0, random() * TAU, 0), [0xe0a15f, 0xd9b46c, 0xc98060][i % 3]!, 0.08);
    }
  }),
  pebbles: build((b) => {
    const random = seededRandom(14);
    for (let i = 0; i < 7; i++) {
      const size = 0.05 + random() * 0.13;
      const stone = new THREE.IcosahedronGeometry(size, lod(1, 0));
      stone.scale(1.25, 0.65, 1);
      b.add(smoothShape(stone), transform((random() - 0.5) * 0.9, size * 0.2, (random() - 0.5) * 0.9, 0, random() * 6, 0), 0xb9bdb6, 0.09);
    }
  }),
});

export const PLANT_MODELS = buildAll();
simple = true;
export const SIMPLE_PLANT_MODELS = buildAll();
