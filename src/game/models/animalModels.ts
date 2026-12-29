import * as THREE from 'three';
import { ANIMALS, type AnimalId } from '../../data/animals.ts';
import { clamp, smoothstep } from '../core/math.ts';
import { ModelBuilder, transform, type Paint } from './ModelBuilder.ts';

/**
 * Модели зверей. Каждая состоит из частей, которые двигаются отдельно:
 * туловище, голова, хвост и лапы. Нос всегда смотрит в сторону −z.
 */

type Vec = [number, number, number];

export interface AnimalPart {
  geometry: THREE.BufferGeometry;
  /** Точка, вокруг которой часть поворачивается. */
  pivot: Vec;
}

export interface AnimalLeg extends AnimalPart {
  /** Сдвиг шага: лапы по диагонали идут вместе. */
  phase: number;
  front: boolean;
}

export interface AnimalModel {
  body: AnimalPart;
  head: AnimalPart;
  tail: AnimalPart | null;
  legs: AnimalLeg[];
}

const color = (hex: number): THREE.Color => new THREE.Color(hex);

/** Мех: спина одного цвета, живот светлее, переход мягкий. */
function fur(back: number, belly: number, low: number, high: number): Paint {
  const top = color(back);
  const bottom = color(belly);
  const light = top.clone().lerp(color(0xffffff), 0.14);
  return (_x, y) => {
    const t = clamp((y - low) / (high - low), 0, 1);
    return bottom.clone().lerp(top, smoothstep(0.12, 0.5, t)).lerp(light, smoothstep(0.7, 1, t));
  };
}

/** Туловище-«груша»: радиусы задаются от крупа к груди. */
function torso(length: number, radii: number[], width: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    [0, ...radii, 0].map((r, i, all) => {
      const t = i / (all.length - 1);
      // Концы сдвигаем к краям, чтобы туловище было круглым, а не острым.
      const eased = 0.5 - Math.cos(t * Math.PI) / 2;
      return new THREE.Vector3(r, (eased - 0.5) * length, 0);
    }),
  );
  const profile = curve.getPoints(26).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const shape = new THREE.LatheGeometry(profile, 26);
  shape.rotateX(-Math.PI / 2);
  shape.scale(width, 1, 1);
  return shape;
}

interface QuadrupedOptions {
  length: number;
  /** Высота лап. */
  leg: number;
  legRadius: number;
  /** Толщина туловища: круп, середина, грудь. */
  radii: [number, number, number];
  width?: number;
  back: number;
  belly: number;
  /** Цвет лап внизу. */
  socks: number;
  head: { size: number; lift: number; forward: number };
  neck?: number;
  /** Насколько торс наклонён грудью вверх. */
  tilt?: number;
}

/** Общая заготовка четвероногого. Голову и хвост каждый зверь рисует сам. */
function quadruped(o: QuadrupedOptions): { body: ModelBuilder; legs: AnimalLeg[]; headPivot: Vec; center: number } {
  const middle = o.radii[1];
  const center = o.leg + middle * 0.72;
  const paint = fur(o.back, o.belly, center - middle, center + middle);
  const body = new ModelBuilder().add(
    torso(o.length, o.radii, o.width ?? 0.92), transform(0, center, 0, o.tilt ?? 0), paint, 0,
  );
  const headPivot: Vec = [0, center + o.head.lift, -o.length / 2 - o.head.forward];
  // Шея соединяет грудь с головой.
  const chest = new THREE.Vector3(0, center + o.radii[2] * 0.25, -o.length * 0.33);
  const neck = new THREE.Vector3(...headPivot).sub(chest);
  const thickness = o.neck ?? o.head.size * 0.72;
  body.add(
    new THREE.CapsuleGeometry(thickness, neck.length(), 10, 20),
    new THREE.Matrix4().compose(
      chest.clone().addScaledVector(neck, 0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), neck.clone().normalize()),
      new THREE.Vector3(1, 1, 1),
    ),
    paint, 0,
  );

  const upper = color(o.back);
  const socks = color(o.socks);
  const height = o.leg + middle * 0.35;
  const legs = ([[-1, true], [1, true], [-1, false], [1, false]] as const).map(([side, front]): AnimalLeg => {
    const r = o.legRadius;
    const thigh = front ? 1.5 : 1.95;
    const leg = new ModelBuilder()
      .add(
        new THREE.LatheGeometry(
          [[0, -height], [r * 1.05, -height + r * 0.1], [r * 1.1, -height + r], [r * 0.82, -height * 0.7],
            [r * 0.95, -height * 0.45], [r * thigh, -height * 0.12], [r * thigh * 0.9, r * 0.6], [0, r * 1.4]]
            .map(([x, y]) => new THREE.Vector2(x, y)),
          14,
        ),
        null, (_x, y) => socks.clone().lerp(upper, smoothstep(-height * 0.75, -height * 0.4, y)), 0,
      )
      // Стопа чуть вытянута вперёд.
      .ball(r * 1.15, [0, -height + r * 0.7, -r * 0.45], o.socks, [1, 0.62, 1.35]);
    const x = side * middle * (o.width ?? 0.92) * 0.58;
    const z = front ? -o.length * 0.3 : o.length * 0.3;
    return {
      geometry: leg.build(), pivot: [x, height, z], front,
      phase: (side < 0) === front ? 0 : Math.PI,
    };
  });
  return { body, legs, headPivot, center };
}

/** Глаза, нос и мордочка: у всех зверей устроены одинаково, отличаются размером. */
function face(
  b: ModelBuilder, size: number,
  o: { fur: Paint; muzzle: number; snout: number; snoutWidth?: number; nose?: number; eye?: number; cheeks?: boolean },
): ModelBuilder {
  const width = o.snoutWidth ?? 0.5;
  const front = -size * 0.82 - o.snout;
  b.ball(size, [0, 0, 0], o.fur, [0.95, 0.94, 1]);
  b.add(
    new THREE.CapsuleGeometry(size * width, o.snout, 10, 18),
    transform(0, -size * 0.22, -size * 0.62 - o.snout / 2, Math.PI / 2), o.muzzle, 0,
  );
  b.ball(size * 0.19 * (width / 0.5), [0, -size * 0.12, front - size * 0.2], o.nose ?? 0x5b4b4e, [1.25, 0.85, 0.8]);
  const eye = size * (o.eye ?? 0.15);
  for (const side of [-1, 1]) {
    b.ball(eye, [side * size * 0.52, size * 0.2, -size * 0.72], 0x4a3f44, [0.85, 1.15, 0.8]);
    b.ball(eye * 0.34, [side * size * 0.52 + eye * 0.2, size * 0.2 + eye * 0.5, -size * 0.72 - eye * 0.68], 0xffffff);
    if (o.cheeks) b.ball(size * 0.15, [side * size * 0.66, -size * 0.16, -size * 0.6], 0xffb9a8, [0.7, 0.6, 0.7]);
  }
  return b;
}

/** Острые уши лисы и волка. */
function pointedEars(b: ModelBuilder, size: number, height: number, outer: Paint, inner: number): void {
  for (const side of [-1, 1]) {
    const place = (scale: number, z: number, paint: Paint): void => {
      const profile = [[0, 0], [0.42, 0.04], [0.4, 0.3], [0.22, 0.72], [0.06, 0.98], [0, 1]];
      const shape = new THREE.LatheGeometry(
        profile.map(([r, h]) => new THREE.Vector2(r! * height * 0.8 * scale, h! * height * scale)), 16,
      );
      b.add(shape, transform(side * size * 0.52, size * 0.62, z, -0.1, 0, -side * 0.22, new THREE.Vector3(1, 1, 0.45)), paint, 0);
    };
    place(1, 0, outer);
    place(0.68, -height * 0.13, inner);
  }
}

function roundEars(b: ModelBuilder, size: number, radius: number, outer: Paint, inner: number): void {
  for (const side of [-1, 1]) {
    b.ball(radius, [side * size * 0.72, size * 0.72, size * 0.05], outer, [1, 1, 0.55]);
    b.ball(radius * 0.62, [side * size * 0.72, size * 0.72, size * 0.05 - radius * 0.38], inner, [1, 1, 0.4]);
  }
}

/** Рога: ствол и отростки из капсул. */
function antlers(b: ModelBuilder, size: number, scale: number, tines: number, paint: number): void {
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * size * 0.35, size * 0.75, 0),
      new THREE.Vector3(side * scale * 0.5, size + scale * 0.35, scale * 0.12),
      new THREE.Vector3(side * scale * 0.62, size + scale * 0.75, scale * 0.02),
      new THREE.Vector3(side * scale * 0.42, size + scale * 1.05, -scale * 0.18),
    ]);
    b.add(new THREE.TubeGeometry(curve, 20, scale * 0.055, 10), null, paint, 0);
    b.ball(scale * 0.055, curve.getPoint(1).toArray() as Vec, paint);
    for (let i = 0; i < tines; i++) {
      const start = curve.getPoint(0.3 + (i / tines) * 0.6);
      const end = start.clone().add(new THREE.Vector3(side * scale * 0.05, scale * 0.24, -scale * 0.24));
      const tine = new THREE.CatmullRomCurve3([start, start.clone().lerp(end, 0.5).setZ(end.z * 0.7 + start.z * 0.3), end]);
      b.add(new THREE.TubeGeometry(tine, 10, scale * 0.036, 8), null, paint, 0);
      b.ball(scale * 0.036, end.toArray() as Vec, paint);
    }
  }
}

function fluffyTail(length: number, radius: number, base: number, tip: number): THREE.BufferGeometry {
  const start = color(base);
  const end = color(tip);
  const profile = [[0, 0], [0.3, 0.03], [0.55, 0.2], [1, 0.55], [0.82, 0.8], [0.3, 0.96], [0, 1]];
  const shape = new THREE.LatheGeometry(
    new THREE.SplineCurve(profile.map(([r, h]) => new THREE.Vector2(r! * radius, h! * length)))
      .getPoints(24).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 18,
  );
  return new ModelBuilder().add(
    shape, transform(0, 0, 0, Math.PI / 2 + 0.35),
    (_x, _y, z) => start.clone().lerp(end, smoothstep(0.62, 0.78, z / length)), 0,
  ).build();
}

const HEAD_AT_ORIGIN: Vec = [0, 0, 0];

const BUILDERS: Record<AnimalId, () => AnimalModel> = {
  hare() {
    const back = 0xd8c0a4;
    const q = quadruped({
      length: 0.56, leg: 0.13, legRadius: 0.045, radii: [0.19, 0.19, 0.13], back, belly: 0xfff6e8,
      socks: 0xf3e4d0, head: { size: 0.135, lift: 0.17, forward: 0.02 }, tilt: 0.18,
    });
    const head = face(new ModelBuilder(), 0.135, {
      fur: fur(back, 0xfff1e0, -0.13, 0.13), muzzle: 0xfff6e8, snout: 0.02, nose: 0xf2a08f, eye: 0.19, cheeks: true,
    });
    for (const side of [-1, 1]) {
      const matrix = (z: number, scale: number): THREE.Matrix4 =>
        transform(side * 0.055, 0.27, 0.02 + z, 0.12, 0, -side * 0.16, new THREE.Vector3(scale, scale, scale * 0.5));
      head.add(new THREE.CapsuleGeometry(0.042, 0.23, 10, 18), matrix(0, 1), back, 0);
      head.add(new THREE.CapsuleGeometry(0.026, 0.2, 10, 18), matrix(-0.016, 0.95), 0xffc7b8, 0);
    }
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: new ModelBuilder().ball(0.075, [0, 0, 0.03], 0xffffff).build(), pivot: [0, q.center + 0.03, 0.29] },
    };
  },

  hedgehog() {
    const q = quadruped({
      length: 0.4, leg: 0.06, legRadius: 0.028, radii: [0.14, 0.17, 0.12], back: 0xa98d78, belly: 0xf5dfc6,
      socks: 0xe2bd9f, head: { size: 0.095, lift: -0.01, forward: 0.0 },
    });
    // Иголки: ряды мягких шипов по спине.
    const dark = color(0x8a705f);
    const tip = color(0xf6e6cd);
    for (let ring = 0; ring < 8; ring++) {
      const z = -0.13 + ring * 0.042;
      const radius = 0.165 * Math.sqrt(Math.max(0.08, 1 - ((z - 0.02) / 0.215) ** 2));
      for (let i = 0; i < 13; i++) {
        const a = -0.25 + (i / 12) * (Math.PI + 0.5) + (ring % 2) * 0.12;
        const direction = new THREE.Vector3(Math.cos(a) * 0.92, Math.sin(a), 0.55).normalize();
        const matrix = new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * radius * 0.95, q.center + Math.sin(a) * radius, z).addScaledVector(direction, 0.028),
          new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction),
          new THREE.Vector3(1, 1, 1),
        );
        const spike = new THREE.ConeGeometry(0.019, 0.085, 7, 2, true);
        const base = new THREE.Vector3(0, q.center, z);
        q.body.add(spike, matrix, (x, y, sz) => {
          const d = base.distanceTo(new THREE.Vector3(x, y, sz));
          return dark.clone().lerp(tip, smoothstep(radius, radius + 0.06, d));
        }, 0);
      }
    }
    const head = face(new ModelBuilder(), 0.095, {
      fur: 0xf0d3b5, muzzle: 0xf5dfc6, snout: 0.05, snoutWidth: 0.36, eye: 0.18, cheeks: true,
    });
    roundEars(head, 0.095, 0.032, 0xd9b697, 0xffc7b8);
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot }, tail: null,
    };
  },

  squirrel() {
    const back = 0xf0a474;
    const q = quadruped({
      length: 0.34, leg: 0.08, legRadius: 0.028, radii: [0.125, 0.11, 0.08], back, belly: 0xfff3e4,
      socks: 0xe08f60, head: { size: 0.092, lift: 0.13, forward: -0.02 }, tilt: 0.3,
    });
    const head = face(new ModelBuilder(), 0.092, {
      fur: fur(back, 0xfff3e4, -0.09, 0.09), muzzle: 0xfff3e4, snout: 0.015, nose: 0x8a5f55, eye: 0.21, cheeks: true,
    });
    pointedEars(head, 0.092, 0.095, back, 0xffd0bb);
    // Хвост изгибается над спиной.
    const tail = new ModelBuilder();
    const light = color(0xffcf9e);
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const a = 0.35 + t * 2.4;
      const p: Vec = [0, 0.02 + Math.sin(a * 0.72) * 0.27 * t + t * 0.13, 0.05 + Math.sin(a) * 0.15];
      tail.ball(0.055 + Math.sin(t * Math.PI) * 0.045, p, color(back).lerp(light, t * 0.6), [0.85, 1.1, 0.95]);
    }
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: tail.build(), pivot: [0, q.center - 0.02, 0.15] },
    };
  },

  fox() {
    const back = 0xf59a63;
    const q = quadruped({
      length: 0.82, leg: 0.27, legRadius: 0.045, radii: [0.16, 0.155, 0.17], back, belly: 0xfff4e6,
      socks: 0x6d5650, head: { size: 0.155, lift: 0.2, forward: 0.06 }, neck: 0.1,
    });
    q.body.ball(0.12, [0, q.center + 0.02, -0.38], 0xfff4e6, [0.9, 1.1, 0.8]);
    const head = face(new ModelBuilder(), 0.155, {
      fur: fur(back, 0xfff4e6, -0.15, 0.12), muzzle: 0xfff4e6, snout: 0.12, snoutWidth: 0.34, eye: 0.14,
    });
    pointedEars(head, 0.155, 0.17, (_x, y) => color(back).lerp(color(0x6d5650), smoothstep(0.2, 0.26, y)), 0xfff0e2);
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: fluffyTail(0.62, 0.115, back, 0xfffaf2), pivot: [0, q.center + 0.04, 0.38] },
    };
  },

  deer() {
    const back = 0xd9a577;
    const q = quadruped({
      length: 1.3, leg: 0.72, legRadius: 0.06, radii: [0.27, 0.26, 0.29], width: 0.82, back, belly: 0xfff0de,
      socks: 0x9b7862, head: { size: 0.165, lift: 0.62, forward: 0.16 }, neck: 0.125,
    });
    // Пятнышки на спине.
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      const a = 0.75 + (i % 4) * 0.16;
      const z = -0.3 + Math.floor(i / 2) * 0.1;
      q.body.ball(0.03, [side * Math.cos(a) * 0.215, q.center + Math.sin(a) * 0.262, z], 0xfff5e6, [1, 0.6, 1.2], [0, 0, side * -0.7]);
    }
    const head = face(new ModelBuilder(), 0.165, {
      fur: back, muzzle: 0xf3d9bd, snout: 0.17, snoutWidth: 0.42, eye: 0.17,
    });
    for (const side of [-1, 1]) {
      head.ball(0.1, [side * 0.21, 0.1, 0.03], back, [1.25, 0.55, 0.4], [0, 0, side * 0.35]);
      head.ball(0.07, [side * 0.215, 0.1, 0.0], 0xffdcc6, [1.2, 0.5, 0.3], [0, 0, side * 0.35]);
    }
    antlers(head, 0.165, 0.5, 3, 0xe8d2b4);
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: new ModelBuilder().ball(0.075, [0, -0.05, 0.03], 0xfff8ee, [0.8, 1.5, 0.7]).build(), pivot: [0, q.center + 0.12, 0.62] },
    };
  },

  boar() {
    const back = 0x94796a;
    const q = quadruped({
      length: 1.15, leg: 0.3, legRadius: 0.065, radii: [0.29, 0.34, 0.37], width: 0.86, back, belly: 0xbda08e,
      socks: 0x6b5850, head: { size: 0.26, lift: 0.02, forward: 0.02 }, neck: 0.24,
    });
    // Щетина вдоль хребта.
    for (let i = 0; i < 15; i++) {
      const z = -0.5 + i * 0.062;
      q.body.ball(0.05, [0, q.center + 0.33 - Math.abs(z + 0.12) * 0.16, z], 0x6f5a50, [0.55, 1.35, 0.8], [0.5, 0, 0]);
    }
    const head = face(new ModelBuilder(), 0.26, {
      fur: back, muzzle: 0xb79a89, snout: 0.26, snoutWidth: 0.44, nose: 0xe7a898, eye: 0.09,
    });
    head.cylinder(0.1, 0.04, [0, -0.045, -0.53], 0xe7a898, [Math.PI / 2, 0, 0], 24);
    for (const side of [-1, 1]) {
      head.ball(0.017, [side * 0.035, -0.04, -0.556], 0x7d5a54);
      head.add(new THREE.ConeGeometry(0.022, 0.12, 12), transform(side * 0.115, -0.05, -0.42, -0.25, 0, -side * 0.35), 0xfffaf0, 0);
    }
    pointedEars(head, 0.26, 0.17, back, 0xd9b3a2);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.03, 0.02, 0.1), new THREE.Vector3(-0.02, -0.06, 0.15), new THREE.Vector3(0.01, -0.13, 0.13),
    ]);
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: {
        geometry: new ModelBuilder().add(new THREE.TubeGeometry(curve, 16, 0.016, 8), null, 0x7d665b, 0).ball(0.03, [0.01, -0.14, 0.13], 0x6b5850).build(),
        pivot: [0, q.center + 0.1, 0.55],
      },
    };
  },

  frog() {
    const back = 0x9ad27c;
    const paint = fur(back, 0xf6f7d0, 0.02, 0.24);
    const body = new ModelBuilder()
      .ball(0.15, [0, 0.13, 0.02], paint, [0.95, 0.78, 1.15], [0.28, 0, 0])
      .ball(0.05, [-0.06, 0.2, 0.1], 0x7dbb62, [1, 0.35, 1])
      .ball(0.035, [0.05, 0.215, 0.06], 0x7dbb62, [1, 0.35, 1]);
    const head = new ModelBuilder()
      .ball(0.115, [0, 0, 0], fur(back, 0xf6f7d0, -0.08, 0.06), [1.12, 0.72, 0.95])
      .add(new THREE.TorusGeometry(0.085, 0.006, 8, 26, Math.PI), transform(0, -0.005, -0.045, Math.PI / 2 + 0.25, 0, Math.PI), 0x5f9150, 0);
    for (const side of [-1, 1]) {
      head.ball(0.043, [side * 0.07, 0.075, -0.03], back);
      head.ball(0.033, [side * 0.074, 0.083, -0.055], 0xfffbe6);
      head.ball(0.02, [side * 0.077, 0.084, -0.077], 0x4a3f44);
      head.ball(0.016, [side * 0.1, -0.02, -0.07], 0xffb9a8, [1, 0.7, 0.6]);
    }
    const legs = ([[-1, true], [1, true], [-1, false], [1, false]] as const).map(([side, front]): AnimalLeg => ({
      geometry: (front
        ? new ModelBuilder()
            .add(new THREE.CapsuleGeometry(0.02, 0.07, 8, 12), transform(side * 0.02, -0.04, 0, 0, 0, side * 0.3), back, 0)
            .ball(0.03, [side * 0.035, -0.088, -0.02], back, [1.2, 0.35, 1.4])
        : new ModelBuilder()
            .ball(0.058, [side * 0.03, -0.02, 0], back, [0.7, 0.8, 1.35], [0.4, 0, 0])
            .ball(0.036, [side * 0.055, -0.088, -0.035], back, [0.9, 0.35, 2])
      ).build(),
      pivot: [side * 0.1, 0.1, front ? -0.08 : 0.1], front, phase: 0,
    }));
    return {
      body: { geometry: body.build(), pivot: HEAD_AT_ORIGIN }, legs, tail: null,
      head: { geometry: head.build(), pivot: [0, 0.19, -0.12] },
    };
  },

  duck() {
    const back = 0xc9a98c;
    const body = new ModelBuilder()
      .add(torso(0.58, [0.09, 0.17, 0.16], 0.95), transform(0, 0.1, 0, 0.1), fur(back, 0xf5e8d6, -0.06, 0.24), 0)
      .ball(0.13, [0, 0.13, -0.2], 0xb98a72, [1, 1.05, 0.9]);
    for (const side of [-1, 1]) {
      body.ball(0.15, [side * 0.13, 0.15, 0.05], 0xb7967a, [0.35, 0.7, 1.35], [0.12, side * 0.08, 0]);
      body.ball(0.05, [side * 0.165, 0.15, 0.1], 0x86a9e0, [0.3, 0.7, 1.5], [0.12, side * 0.08, 0]);
    }
    // Селезень: зелёная голова и белый воротничок.
    const green = 0x74b58c;
    const head = new ModelBuilder()
      .add(new THREE.CapsuleGeometry(0.055, 0.12, 10, 18), transform(0, -0.1, 0.02, 0.2), green, 0)
      .add(new THREE.TorusGeometry(0.056, 0.013, 10, 26), transform(0, -0.13, 0.026, Math.PI / 2 + 0.2), 0xffffff, 0)
      .ball(0.09, [0, 0, 0], green, [0.94, 0.95, 1.05])
      .ball(0.05, [0, -0.02, -0.12], 0xffc46b, [1, 0.42, 1.5]);
    for (const side of [-1, 1]) {
      head.ball(0.015, [side * 0.068, 0.022, -0.045], 0x4a3f44);
      head.ball(0.005, [side * 0.074, 0.03, -0.055], 0xffffff);
    }
    const tail = new ModelBuilder().ball(0.07, [0, 0.03, 0.06], 0xf5e8d6, [0.9, 0.4, 1.3], [-0.5, 0, 0]);
    return {
      body: { geometry: body.build(), pivot: HEAD_AT_ORIGIN }, legs: [],
      head: { geometry: head.build(), pivot: [0, 0.36, -0.25] },
      tail: { geometry: tail.build(), pivot: [0, 0.14, 0.25] },
    };
  },

  beaver() {
    const back = 0xb08061;
    const q = quadruped({
      length: 0.7, leg: 0.1, legRadius: 0.05, radii: [0.24, 0.23, 0.17], back, belly: 0xdcb797,
      socks: 0x7d6256, head: { size: 0.165, lift: 0.08, forward: 0.03 },
    });
    const head = face(new ModelBuilder(), 0.165, {
      fur: back, muzzle: 0xdcb797, snout: 0.03, snoutWidth: 0.58, eye: 0.13, cheeks: true,
    });
    roundEars(head, 0.165, 0.045, back, 0xffc7b8);
    head.box([0.034, 0.07, 0.02], [-0.018, -0.13, -0.2], 0xffffff);
    head.box([0.034, 0.07, 0.02], [0.018, -0.13, -0.2], 0xffffff);
    // Хвост-лопатка с насечками.
    const tail = new ModelBuilder().ball(0.2, [0, 0, 0.2], 0x8d7166, [0.62, 0.14, 1.15]);
    for (let i = 0; i < 6; i++) tail.box([0.17, 0.012, 0.012], [0, 0.026, 0.08 + i * 0.045], 0x745b52);
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: tail.build(), pivot: [0, q.center - 0.08, 0.3] },
    };
  },

  wolf() {
    const back = 0xa3adb8;
    const q = quadruped({
      length: 1.12, leg: 0.42, legRadius: 0.058, radii: [0.2, 0.205, 0.245], back, belly: 0xf4f3ef,
      socks: 0xe2e3e2, head: { size: 0.19, lift: 0.24, forward: 0.1 }, neck: 0.16,
    });
    q.body.ball(0.18, [0, q.center + 0.03, -0.5], 0xf4f3ef, [0.95, 1.15, 0.8]);
    const head = face(new ModelBuilder(), 0.19, {
      fur: fur(back, 0xf4f3ef, -0.19, 0.16), muzzle: 0xf4f3ef, snout: 0.16, snoutWidth: 0.38, eye: 0.12,
    });
    pointedEars(head, 0.19, 0.16, 0x8f99a5, 0xe9dcd6);
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: fluffyTail(0.58, 0.095, back, 0x7f8995), pivot: [0, q.center + 0.05, 0.52] },
    };
  },

  bear() {
    const back = 0xab7f63;
    const q = quadruped({
      length: 1.75, leg: 0.46, legRadius: 0.15, radii: [0.48, 0.53, 0.5], back, belly: 0xc79c7d,
      socks: 0x8c6853, head: { size: 0.33, lift: 0.32, forward: 0.1 }, neck: 0.3,
    });
    q.body.ball(0.3, [0, q.center + 0.36, -0.42], back, [1.2, 0.75, 1.1]);
    const head = face(new ModelBuilder(), 0.33, {
      fur: back, muzzle: 0xe5c4a4, snout: 0.13, snoutWidth: 0.46, eye: 0.09,
    });
    roundEars(head, 0.33, 0.115, back, 0xe5c4a4);
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: new ModelBuilder().ball(0.1, [0, 0, 0.03], back).build(), pivot: [0, q.center + 0.2, 0.85] },
    };
  },

  moose() {
    const back = 0x9b7a67;
    const q = quadruped({
      length: 1.95, leg: 1.12, legRadius: 0.092, radii: [0.39, 0.43, 0.49], width: 0.8, back, belly: 0xb99a85,
      socks: 0xd8c7b6, head: { size: 0.25, lift: 0.5, forward: 0.28 }, neck: 0.24,
    });
    q.body.ball(0.36, [0, q.center + 0.34, -0.52], 0x866858, [0.8, 0.75, 1.2]);
    const head = face(new ModelBuilder(), 0.25, {
      fur: back, muzzle: 0xb99a85, snout: 0.4, snoutWidth: 0.6, nose: 0x6d564e, eye: 0.09,
    });
    head.ball(0.075, [0, -0.32, -0.2], 0x866858, [0.6, 1.7, 0.7]);
    for (const side of [-1, 1]) {
      head.ball(0.12, [side * 0.27, 0.1, 0.06], back, [1.3, 0.5, 0.4], [0, 0, side * 0.3]);
      // Рога-лопаты с пальцами.
      head.add(new THREE.CapsuleGeometry(0.045, 0.24, 8, 14), transform(side * 0.27, 0.27, 0.02, 0, 0, -side * 1.15), 0xe3c9a8, 0);
      head.ball(0.27, [side * 0.62, 0.43, 0.02], 0xe3c9a8, [1.05, 0.22, 0.8], [0, 0, side * 0.62]);
      for (let i = 0; i < 6; i++) {
        const a = -1.15 + i * 0.46;
        const base: Vec = [side * (0.66 + Math.cos(a) * 0.2), 0.5 + Math.cos(a) * 0.14, 0.02 + Math.sin(a) * 0.2];
        head.add(new THREE.CapsuleGeometry(0.032, 0.13, 8, 12), transform(...base, Math.sin(a) * 0.7, 0, -side * (0.35 + Math.cos(a) * 0.3)), 0xf0dabd, 0);
      }
    }
    return {
      body: { geometry: q.body.build(), pivot: HEAD_AT_ORIGIN }, legs: q.legs,
      head: { geometry: head.build(), pivot: q.headPivot },
      tail: { geometry: new ModelBuilder().ball(0.08, [0, -0.06, 0.02], back, [0.8, 1.5, 0.7]).build(), pivot: [0, q.center + 0.15, 0.93] },
    };
  },
};

export const ANIMAL_MODELS: AnimalModel[] = ANIMALS.map(({ id }) => BUILDERS[id]());

/** Собирает зверя в неподвижной позе: так он позирует для журнала. */
export function posedAnimal(model: AnimalModel, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  for (const part of [model.body, model.head, model.tail, ...model.legs]) {
    if (!part) continue;
    const mesh = new THREE.Mesh(part.geometry, material);
    mesh.position.set(...part.pivot);
    group.add(mesh);
  }
  return group;
}

