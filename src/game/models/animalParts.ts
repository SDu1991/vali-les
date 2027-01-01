import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math.ts';
import { ModelBuilder, transform, type Paint } from './ModelBuilder.ts';

/** Заготовки для зверей и собак: туловище, лапы, морда, уши, рога и хвосты. */

export type Vec = [number, number, number];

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
  /** Светящиеся части: глаза и рога легендарных зверей. */
  glow?: { on: 'head' | 'body' | 'tail'; geometry: THREE.BufferGeometry }[];
}

export const color = (hex: number): THREE.Color => new THREE.Color(hex);

/** Мех: спина одного цвета, живот светлее, переход мягкий. */
export function fur(back: number, belly: number, low: number, high: number): Paint {
  const top = color(back);
  const bottom = color(belly);
  const light = top.clone().lerp(color(0xffffff), 0.14);
  return (_x, y) => {
    const t = clamp((y - low) / (high - low), 0, 1);
    return bottom.clone().lerp(top, smoothstep(0.12, 0.5, t)).lerp(light, smoothstep(0.7, 1, t));
  };
}

/** Туловище-«груша»: радиусы задаются от крупа к груди. */
export function torso(length: number, radii: number[], width: number): THREE.BufferGeometry {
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

export interface QuadrupedOptions {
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
export function quadruped(o: QuadrupedOptions): { body: ModelBuilder; legs: AnimalLeg[]; headPivot: Vec; center: number } {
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
export function face(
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
export function pointedEars(b: ModelBuilder, size: number, height: number, outer: Paint, inner: number): void {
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

export function roundEars(b: ModelBuilder, size: number, radius: number, outer: Paint, inner: number): void {
  for (const side of [-1, 1]) {
    b.ball(radius, [side * size * 0.72, size * 0.72, size * 0.05], outer, [1, 1, 0.55]);
    b.ball(radius * 0.62, [side * size * 0.72, size * 0.72, size * 0.05 - radius * 0.38], inner, [1, 1, 0.4]);
  }
}

/** Рога: ствол и отростки из капсул. */
export function antlers(b: ModelBuilder, size: number, scale: number, tines: number, paint: number): void {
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

export function fluffyTail(length: number, radius: number, base: number, tip: number): THREE.BufferGeometry {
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

export const HEAD_AT_ORIGIN: Vec = [0, 0, 0];
