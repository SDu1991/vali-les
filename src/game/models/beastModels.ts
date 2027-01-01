import * as THREE from 'three';
import type { LegendId } from '../../data/animals.ts';
import type { DogId } from '../../data/dogs.ts';
import { TAU, smoothstep } from '../core/math.ts';
import { HEAD_AT_ORIGIN, color, face, fluffyTail, fur, pointedEars, quadruped, type AnimalModel, type AnimalPart } from './animalParts.ts';
import { ModelBuilder, transform, type Paint } from './ModelBuilder.ts';

/** Собаки и легендарные звери. */

/* ---------- Собаки ---------- */

function floppyEars(b: ModelBuilder, size: number, length: number, paint: number): void {
  for (const side of [-1, 1]) {
    b.ball(size * 0.34, [side * size * 0.8, size * 0.36, size * 0.02], paint, [0.5, 0.7, 0.8], [0, 0, side * 0.5]);
    b.ball(size * 0.36, [side * size * 0.98, size * 0.36 - length * 0.5, -size * 0.05], paint, [0.34, 1.25, 0.82], [0.1, 0, side * 0.16]);
  }
}

const COLLARS: Record<DogId, number> = { laika: 0xe2554c, retriever: 0x4f8fc4, shepherd: 0xffb04a, mastiff: 0x7a4a9c };

const DOG_BUILDERS: Record<DogId, () => AnimalModel> = {
  laika() {
    const back = 0x6d6a6c;
    const q = quadruped({
      length: 0.86, leg: 0.36, legRadius: 0.046, radii: [0.155, 0.16, 0.195], back, belly: 0xfaf6ee, socks: 0xfaf6ee,
      head: { size: 0.155, lift: 0.25, forward: 0.05 }, neck: 0.125,
    });
    q.body.ball(0.15, [0, q.center + 0.03, -0.37], 0xffffff, [0.95, 1.15, 0.85]);
    const head = face(new ModelBuilder(), 0.155, { fur: fur(back, 0xffffff, -0.12, 0.12), muzzle: 0xffffff, snout: 0.095, snoutWidth: 0.4, eye: 0.13 });
    for (const side of [-1, 1]) head.ball(0.03, [side * 0.062, 0.085, -0.115], 0xffffff, [1.1, 0.7, 0.6]);
    pointedEars(head, 0.155, 0.13, 0x565356, 0xf0c9bb);
    // Хвост калачиком лежит на спине.
    const tail = new ModelBuilder();
    for (let i = 0; i < 20; i++) {
      const a = -0.9 + (i / 19) * 4.4;
      tail.ball(0.062 - i * 0.0011, [0.02 + i * 0.0015, 0.115 + Math.sin(a) * 0.105, -0.045 + Math.cos(a) * 0.105], i > 13 ? 0xffffff : back, [0.9, 1, 1]);
    }
    return pack(q, head, { geometry: tail.build(), pivot: [0, q.center + 0.08, 0.37] });
  },
  retriever() {
    const back = 0xd9a45c;
    const q = quadruped({
      length: 0.96, leg: 0.36, legRadius: 0.052, radii: [0.175, 0.18, 0.215], back, belly: 0xf6dfae, socks: 0xe6bd7c,
      head: { size: 0.17, lift: 0.22, forward: 0.06 }, neck: 0.14,
    });
    q.body.ball(0.17, [0, q.center, -0.42], 0xf0cf94, [0.95, 1.2, 0.8]);
    const head = face(new ModelBuilder(), 0.17, { fur: fur(back, 0xf0cf94, -0.15, 0.12), muzzle: 0xf0cf94, snout: 0.1, snoutWidth: 0.48, eye: 0.13 });
    floppyEars(head, 0.17, 0.16, 0xb97f3e);
    head.ball(0.032, [0, -0.085, -0.225], 0xf08a86, [0.9, 0.35, 1.5], [0.3, 0, 0]);
    return pack(q, head, { geometry: fluffyTail(0.5, 0.085, back, 0xf6dfae), pivot: [0, q.center + 0.05, 0.43] });
  },
  shepherd() {
    const tan = 0xc08a4c;
    const q = quadruped({
      length: 1.04, leg: 0.43, legRadius: 0.053, radii: [0.175, 0.19, 0.225], back: tan, belly: 0xe2bd84, socks: 0xcf9a5a,
      head: { size: 0.168, lift: 0.27, forward: 0.08 }, neck: 0.14,
    });
    // Чёрный чепрак на спине.
    q.body.ball(0.2, [0, q.center + 0.05, 0.02], 0x2f2b2b, [0.95, 0.84, 1.95]);
    const mask: Paint = (_x, y, z) => color(tan).lerp(color(0x332d2c), Math.max(smoothstep(0.06, 0.14, y), smoothstep(-0.1, -0.2, z) * 0.7));
    const head = face(new ModelBuilder(), 0.168, { fur: mask, muzzle: 0x3a3231, snout: 0.13, snoutWidth: 0.4, eye: 0.12 });
    pointedEars(head, 0.168, 0.17, 0x332d2c, 0xd9a98c);
    return pack(q, head, { geometry: fluffyTail(0.54, 0.075, 0x3a3231, 0xa8743c), pivot: [0, q.center + 0.02, 0.46] });
  },
  mastiff() {
    const back = 0xe6dcc8;
    const q = quadruped({
      length: 1.25, leg: 0.5, legRadius: 0.082, radii: [0.25, 0.26, 0.31], back, belly: 0xfaf4e6, socks: 0xf6eedc,
      head: { size: 0.235, lift: 0.28, forward: 0.07 }, neck: 0.2,
    });
    for (let i = 0; i < 26; i++) {
      // Лохматая шерсть клоками.
      const a = (i / 26) * TAU * 3;
      q.body.ball(0.11, [Math.cos(a) * 0.17, q.center + 0.02 + Math.sin(a) * 0.15, -0.46 + (i / 25) * 0.86], i % 3 ? 0xeee5d3 : 0xe0d6c0, [0.9, 0.8, 1.9]);
    }
    const head = face(new ModelBuilder(), 0.235, { fur: fur(0x9a9186, 0xf3ebda, -0.2, 0.15), muzzle: 0xe9dfcc, snout: 0.1, snoutWidth: 0.56, eye: 0.085 });
    floppyEars(head, 0.235, 0.15, 0x7d756b);
    return pack(q, head, { geometry: fluffyTail(0.56, 0.095, back, 0xfaf4e6), pivot: [0, q.center + 0.04, 0.55] });
  },
};

const pack = (q: ReturnType<typeof quadruped>, head: ModelBuilder, tail: AnimalPart): AnimalModel => ({
  body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs, head: { geometry: head.build(), pivot: q.headPivot }, tail,
});

/** Размер головы нужен ошейнику. */
const NECKS: Record<DogId, [radius: number, drop: number, back: number, tilt: number]> = {
  laika: [0.135, 0.13, 0.1, 0.75], retriever: [0.152, 0.12, 0.12, 0.85], shepherd: [0.152, 0.14, 0.13, 0.8], mastiff: [0.215, 0.14, 0.15, 0.9],
};

const dogs = new Map<DogId, AnimalModel>();
export function dogModel(id: DogId): AnimalModel {
  let model = dogs.get(id);
  if (!model) {
    model = DOG_BUILDERS[id]();
    const [radius, drop, back, tilt] = NECKS[id];
    // Ошейник с медалью висит на голове, чтобы поворачиваться вместе с ней.
    const collar = new ModelBuilder()
      .add(new THREE.TorusGeometry(radius, 0.018, 10, 30), transform(0, -drop, back, tilt), COLLARS[id], 0)
      .cylinder(0.03, 0.01, [0, -drop - radius * 0.78, back - radius * 0.72], 0xffd24a, [Math.PI / 2 - 0.2, 0, 0], 18).build();
    model.head.geometry = merge(model.head.geometry, collar);
    dogs.set(id, model);
  }
  return model;
}

/** Склеивает две модели в одну. */
function merge(a: THREE.BufferGeometry, b: THREE.BufferGeometry): THREE.BufferGeometry {
  const result = new THREE.BufferGeometry();
  const first = a.index ? a.toNonIndexed() : a;
  const second = b.index ? b.toNonIndexed() : b;
  for (const name of ['position', 'normal', 'color']) {
    const x = first.getAttribute(name).array as Float32Array;
    const y = second.getAttribute(name).array as Float32Array;
    const data = new Float32Array(x.length + y.length);
    data.set(x);
    data.set(y, x.length);
    result.setAttribute(name, new THREE.BufferAttribute(data, 3));
  }
  result.computeBoundingSphere();
  return result;
}

/* ---------- Легенды ---------- */

/** Светится в темноте и не зависит от солнца. */
export const beastGlow = new THREE.MeshBasicMaterial({ vertexColors: true });

/** Увеличенная и перекрашенная копия: тёмное становится dark, светлое light. */
function reborn(part: AnimalPart, size: number, dark: number, light: number): AnimalPart {
  const geometry = part.geometry.clone();
  geometry.scale(size, size, size);
  const colors = geometry.getAttribute('color');
  const low = color(dark);
  const high = color(light);
  const c = new THREE.Color();
  for (let i = 0; i < colors.count; i++) {
    const tone = colors.getX(i) * 0.35 + colors.getY(i) * 0.45 + colors.getZ(i) * 0.2;
    c.lerpColors(low, high, smoothstep(0.04, 0.95, tone));
    colors.setXYZ(i, c.r, c.g, c.b);
  }
  geometry.computeBoundingSphere();
  return { geometry, pivot: part.pivot.map((v) => v * size) as [number, number, number] };
}

interface Rebirth {
  size: number;
  dark: number;
  light: number;
  /** Размер головы обычного зверя: по нему ставим глаза. */
  head: number;
  eyes: number;
  body?: (b: ModelBuilder, size: number) => void;
  face?: (b: ModelBuilder, size: number) => void;
  glow?: (size: number) => NonNullable<AnimalModel['glow']>;
}

const spikes = (b: ModelBuilder, count: number, at: (t: number, side: number) => [number, number, number], length: number, radius: number, paint: Paint, lean: number): void => {
  for (let i = 0; i < count; i++) {
    for (const side of [-1, 0, 1]) {
      const t = i / (count - 1);
      const shape = new THREE.ConeGeometry(radius, length * (0.7 + Math.sin(i * 2.3 + side) * 0.3), 7);
      b.add(shape, transform(...at(t, side), lean, 0, -side * 0.75), paint, 0.06);
    }
  }
};

const REBIRTHS: Record<LegendId, Rebirth> = {
  whiteWolf: {
    size: 1.55, dark: 0x7f95ad, light: 0xffffff, head: 0.19, eyes: 0x6fd6ff,
    body(b, s) {
      // Ледяная грива.
      const ice: Paint = (_x, y) => color(0x9fd4f2).lerp(color(0xffffff), smoothstep(0.7 * s, 1.05 * s, y));
      spikes(b, 6, (t, side) => [side * 0.13 * s, (0.9 - t * 0.12 + (side ? -0.05 : 0.02)) * s, (-0.6 + t * 0.62) * s], 0.24 * s, 0.034 * s, ice, 0.85);
    },
    face(b, s) {
      for (const side of [-1, 1]) b.add(new THREE.ConeGeometry(0.014 * s, 0.085 * s, 9), transform(side * 0.045 * s, -0.115 * s, -0.27 * s, Math.PI), 0xffffff, 0);
      b.box([0.012 * s, 0.13 * s, 0.01 * s], [0.085 * s, 0.03 * s, -0.16 * s], 0x6c7f93, [0.25, 0, 0.3]);
    },
  },
  oldBear: {
    size: 1.5, dark: 0x181517, light: 0x6a574c, head: 0.33, eyes: 0xffb52e,
    body(b, s) {
      // На спине мох, грибы и пара берёзок.
      for (let i = 0; i < 34; i++) {
        const a = -0.9 + ((i * 0.618) % 1) * 1.8;
        const z = -0.6 + (i / 33) * 1.25;
        const r = 0.52 - Math.abs(z) * 0.12;
        b.ball(0.13 * s, [Math.sin(a) * r * s, (0.84 + Math.cos(a) * r) * s, z * s], i % 3 ? 0x5f8a3c : 0x8fb04e, [1.25, 0.45, 1.1], [0, 0, -a]);
      }
      for (const [x, z, h] of [[0.12, 0.25, 0.62], [-0.16, 0.05, 0.48]] as const) {
        b.cylinder([0.012 * s, 0.022 * s], h * s, [x * s, (1.34 + h / 2) * s, z * s], 0xf3efe6, [0.1, 0, x], 8);
        for (let k = 0; k < 7; k++) b.ball(0.085 * s, [(x + Math.cos(k * 2.4) * 0.09) * s, (1.34 + h * (0.55 + k * 0.08)) * s, (z + Math.sin(k * 2.4) * 0.09) * s], k % 2 ? 0x9ccb5a : 0xb9dc74, [1.2, 0.7, 1]);
      }
      for (const [x, z] of [[-0.3, 0.35], [-0.24, 0.45], [0.33, -0.15]] as const) {
        b.cylinder(0.022 * s, 0.1 * s, [x * s, 1.28 * s, z * s], 0xfff3dc, undefined, 10).ball(0.06 * s, [x * s, 1.34 * s, z * s], 0xd9533f, [1, 0.6, 1]);
      }
    },
    face(b, s) {
      for (const k of [-1, 0, 1]) b.box([0.014 * s, 0.2 * s, 0.012 * s], [(0.16 + k * 0.035) * s, 0.06 * s, (-0.285 + Math.abs(k) * 0.008) * s], 0xb98a7a, [0.2, 0.3, 0.25]);
    },
  },
  ironBoar: {
    size: 1.55, dark: 0x2b2627, light: 0x93766a, head: 0.26, eyes: 0xff4a2a,
    body(b, s) {
      // Кованые пластины с заклёпками.
      for (let i = 0; i < 6; i++) {
        const z = -0.42 + i * 0.155;
        for (const side of [-1, 1]) {
          const at: [number, number, number] = [side * 0.17 * s, (0.8 - Math.abs(z + 0.1) * 0.12) * s, z * s];
          b.box([0.3 * s, 0.035 * s, 0.17 * s], at, i % 2 ? 0x7f8a92 : 0x98a4ac, [0.12, 0, -side * 0.62], 0.08);
          b.ball(0.016 * s, [at[0] + side * 0.1 * s, at[1] - 0.045 * s, at[2]], 0xd8b06a).ball(0.016 * s, [at[0] - side * 0.07 * s, at[1] + 0.07 * s, at[2]], 0xd8b06a);
        }
        b.add(new THREE.ConeGeometry(0.035 * s, 0.17 * s, 8), transform(0, 0.97 * s - Math.abs(z + 0.1) * 0.16 * s, z * s, 0.35), 0x5f6a72, 0.05);
      }
      // Чей-то топор, который так и остался.
      b.cylinder(0.018 * s, 0.5 * s, [0.3 * s, 0.98 * s, 0.25 * s], 0x8a5f3c, [0.3, 0, -0.9], 10).box([0.05 * s, 0.13 * s, 0.1 * s], [0.14 * s, 0.84 * s, 0.22 * s], 0xa8b4bb, [0.3, 0, -0.9]);
    },
    face(b, s) {
      for (const side of [-1, 1]) {
        const tusk = new THREE.CatmullRomCurve3([[0.1, -0.09, -0.36], [0.2, -0.1, -0.47], [0.235, 0.02, -0.55], [0.19, 0.14, -0.56]].map(([x, y, z]) => new THREE.Vector3(side * x! * s, y! * s, z! * s)));
        b.add(new THREE.TubeGeometry(tusk, 16, 0.03 * s, 9), null, (_x, y) => color(0xcfd6da).lerp(color(0xfff6e0), smoothstep(-0.05 * s, 0.1 * s, y)), 0);
        b.ball(0.03 * s, [side * 0.19 * s, 0.14 * s, -0.56 * s], 0xfff6e0);
      }
      b.box([0.24 * s, 0.17 * s, 0.03 * s], [0, 0.14 * s, -0.22 * s], 0x87939b, [-0.45, 0, 0]);
    },
  },
  moonMoose: {
    size: 1.35, dark: 0x2f3a66, light: 0xe3ebff, head: 0.25, eyes: 0xe9f4ff,
    glow(s) {
      const b = new ModelBuilder();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 6; i++) {
          const a = -1.15 + i * 0.46;
          b.ball(0.05 * s, [side * (0.74 + Math.cos(a) * 0.24) * s, (0.62 + Math.cos(a) * 0.19) * s, (0.02 + Math.sin(a) * 0.27) * s], i % 2 ? 0xdbe9ff : 0xffffff);
        }
        // Полумесяц между пальцами рога.
        b.add(new THREE.TorusGeometry(0.13 * s, 0.026 * s, 8, 26, Math.PI * 1.2), transform(side * 0.6 * s, 0.5 * s, 0.02 * s, Math.PI / 2, side * 0.6, side), 0xfff7d0, 0);
        for (let k = 0; k < 4; k++) b.ball(0.018 * s, [side * (0.42 + k * 0.13) * s, (0.24 - Math.sin(k * 1.5) * 0.06) * s, 0.02 * s], 0xbfd4ff);
      }
      return [{ on: 'head', geometry: b.build() }];
    },
  },
  fireFox: {
    size: 1.45, dark: 0x7a1f0c, light: 0xffc44a, head: 0.155, eyes: 0xfff2a0,
    glow(s) {
      const b = new ModelBuilder();
      for (let i = 0; i < 24; i++) {
        const t = i / 23;
        const a = i * 2.4;
        const r = Math.sin(t * Math.PI) * 0.075;
        b.add(new THREE.ConeGeometry((0.05 - t * 0.02) * s, (0.17 + Math.sin(i * 1.7) * 0.04) * s, 6),
          transform(Math.cos(a) * r * s, (-0.02 - t * 0.15 + Math.sin(a) * r) * s, (0.24 + t * 0.42) * s, Math.PI / 2 + 0.35 + Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35),
          [0xffe27a, 0xffa12e, 0xff6a1e][i % 3]!, 0);
      }
      return [{ on: 'tail', geometry: b.build() }];
    },
  },
};

/** Делает из обычного зверя легендарного: крупнее, другой масти, со своими приметами. */
export function makeLegend(id: LegendId, base: AnimalModel): AnimalModel {
  const { size, dark, light, head, eyes, body, face: details, glow } = REBIRTHS[id];
  const model: AnimalModel = {
    body: reborn(base.body, size, dark, light), head: reborn(base.head, size, dark, light),
    tail: base.tail && reborn(base.tail, size, dark, light),
    legs: base.legs.map((leg) => ({ ...leg, ...reborn(leg, size, dark, light) })),
  };
  if (body) {
    const b = new ModelBuilder();
    body(b, size);
    model.body.geometry = merge(model.body.geometry, b.build());
  }
  if (details) {
    const b = new ModelBuilder();
    details(b, size);
    model.head.geometry = merge(model.head.geometry, b.build());
  }
  const look = new ModelBuilder();
  const eye = head * 0.14 * size;
  for (const side of [-1, 1]) look.ball(eye, [side * head * 0.56 * size, head * 0.2 * size, -head * 0.78 * size], eyes, [1, 0.8, 0.8]);
  model.glow = [{ on: 'head', geometry: look.build() }, ...(glow?.(size) ?? [])];
  return model;
}
