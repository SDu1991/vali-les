import * as THREE from 'three';
import type { LegendId } from '../../data/animals.ts';
import { TAU, smoothstep } from '../core/math.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';

/** Трофеи легендарных зверей. Размер около полуметра. */

const curved = (points: [number, number, number][], radius: number, paint: (t: number) => number, b: ModelBuilder): void => {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    b.ball(radius * (1 - t * 0.82), curve.getPoint(t).toArray() as [number, number, number], paint(t));
  }
};

const BUILD: Record<LegendId, (b: ModelBuilder) => void> = {
  whiteWolf(b) {
    curved([[-0.16, 0.05, 0], [-0.1, 0.24, 0], [0.06, 0.36, 0], [0.24, 0.36, 0]], 0.085, (t) => (t < 0.2 ? 0xcfe6f5 : 0xffffff), b);
    b.add(new THREE.TorusGeometry(0.085, 0.022, 10, 24), transform(-0.155, 0.08, 0, Math.PI / 2, 0.2), 0x6fb8e0);
  },
  oldBear(b) {
    b.ball(0.34, [0, 0.1, 0], (x, _y, z) => new THREE.Color(0x3a2c26).lerp(new THREE.Color(0x6b8f45), smoothstep(0.1, 0.5, Math.sin(x * 21) * Math.cos(z * 17))), [1.2, 0.34, 1]);
    for (let i = 0; i < 6; i++) b.ball(0.06, [Math.cos((i / 6) * TAU) * 0.3, 0.16, Math.sin((i / 6) * TAU) * 0.24], i % 2 ? 0x8fb04e : 0x5f8a3c, [1.3, 0.6, 1.2]);
  },
  ironBoar(b) {
    curved([[-0.2, 0.04, 0], [0.04, 0.06, 0], [0.22, 0.2, 0], [0.2, 0.42, 0]], 0.08, (t) => (t < 0.3 ? 0x7f8a92 : 0xfff2d8), b);
    for (const x of [-0.14, -0.05]) b.add(new THREE.TorusGeometry(0.078, 0.016, 8, 22), transform(x, 0.05, 0, 0, Math.PI / 2), 0xd8b06a);
  },
  moonMoose(b) {
    b.ball(0.26, [0.06, 0.2, 0], 0xdfe9ff, [1.1, 0.75, 0.2]);
    for (let i = 0; i < 5; i++) b.ball(0.045, [-0.1 + i * 0.1, 0.42 + Math.sin(i * 1.3) * 0.04, 0], 0xffffff, [0.8, 2.3, 0.8]);
    b.cylinder([0.05, 0.06], 0.24, [-0.24, 0.1, 0], 0xb9c8ee, [0, 0, 1], 14);
  },
  fireFox(b) {
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      b.ball(0.05 + Math.sin(t * Math.PI) * 0.09, [-0.26 + t * 0.5, 0.12 + Math.sin(t * 2.4) * 0.12, 0], t > 0.7 ? 0xfff0a0 : t > 0.35 ? 0xffa53a : 0xe2602a);
    }
  },
};

export function makeTrophy(id: LegendId): THREE.BufferGeometry {
  const b = new ModelBuilder();
  BUILD[id](b);
  return b.build();
}
