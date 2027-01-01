import * as THREE from 'three';
import type { SupplyId } from '../../data/survival.ts';
import { TAU, hash2 } from '../core/math.ts';
import { isWorm, type WormId } from '../../data/worms.ts';
import { makeWorm } from './wormModels.ts';
import { ModelBuilder, transform, type Paint } from './ModelBuilder.ts';

/** Модели припасов: для рюкзака, лавки, костра и предметов на земле. Размер около полуметра. */

const HALF_PI = Math.PI / 2;

/** Кусок мяса на косточке. */
function meat(b: ModelBuilder, flesh: number, streak: number, bone: number): void {
  const base = new THREE.Color(flesh);
  const second = new THREE.Color(streak);
  const paint: Paint = (x, y, z) =>
    base.clone().lerp(second, Math.max(0, Math.sin(x * 26 + Math.sin(y * 17) * 2 + z * 9)) * 0.75);
  b.ball(0.2, [0, 0.04, 0], paint, [1.25, 0.95, 0.85], [0, 0, 0.5]);
  b.ball(0.15, [-0.12, -0.05, 0.02], paint, [1.1, 1, 0.9]);
  b.cylinder(0.032, 0.34, [0.27, 0.17, 0], bone, [0, 0, -1.05], 14);
  b.ball(0.05, [0.4, 0.27, 0.025], bone);
  b.ball(0.05, [0.43, 0.22, -0.025], bone);
}

/** Фляга не припас, но её тоже подносят ко рту. */
type ModelId = SupplyId | 'flask';
type OwnModel = Exclude<ModelId, WormId>;

const build: Record<OwnModel, (b: ModelBuilder) => void> = {
  flask(b) {
    b.ball(0.24, [0, 0, 0], 0x8aa98a, [1, 1.1, 0.45]);
    b.cylinder(0.06, 0.12, [0, 0.29, 0], 0xc3ccd0);
    b.add(new THREE.TorusGeometry(0.25, 0.018, 10, 36), transform(0, 0, 0, 0, 0, 0, new THREE.Vector3(1, 1.1, 1)), 0x8c6a4f);
  },
  berries(b) {
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const r = 0.05 + Math.sqrt(i) * 0.055;
      b.ball(0.075, [Math.cos(a) * r, 0.05 + hash2(i, 3) * 0.12, Math.sin(a) * r], i % 3 ? 0xe04b52 : 0xb93348);
    }
    b.ball(0.15, [-0.2, 0.04, 0.1], 0x7fb765, [1.2, 0.16, 0.7], [0, 0.5, 0.2]);
    b.ball(0.15, [0.2, 0.04, -0.1], 0x6aa556, [1.2, 0.16, 0.7], [0, 0.6, -0.2]);
  },
  mushrooms(b) {
    for (const [x, s] of [[-0.12, 1], [0.17, 0.72]] as const) {
      b.cylinder([0.06 * s, 0.085 * s], 0.26 * s, [x, 0.13 * s, 0], 0xf6ead2);
      b.ball(0.18 * s, [x, 0.28 * s, 0], 0xb0764c, [1, 0.62, 1]);
    }
  },
  toadstool(b) {
    b.cylinder([0.05, 0.075], 0.32, [0, 0.16, 0], 0xfbf4e6);
    b.ball(0.2, [0, 0.34, 0], 0xe2483f, [1, 0.62, 1]);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const h = i % 2 ? 0.75 : 0.4;
      b.ball(0.028, [Math.cos(a) * 0.2 * Math.cos(h), 0.34 + Math.sin(h) * 0.13, Math.sin(a) * 0.2 * Math.cos(h)], 0xffffff);
    }
  },
  rawMeat: (b) => meat(b, 0xd9605e, 0xf4b0a2, 0xfbf2e2),
  friedMeat: (b) => meat(b, 0x9a5730, 0x6b361d, 0xf3e2c6),
  rawFish: (b) => fillet(b, 0xf2a68e, 0xfbe3d8, 0x8fa3ab),
  friedFish: (b) => fillet(b, 0xd99a4a, 0xf3cf8a, 0x8a5a30),
  earthworm(b) {
    b.cylinder([0.19, 0.16], 0.2, [0, 0.1, 0], 0xb7c0c4, undefined, 32).cylinder(0.175, 0.02, [0, 0.19, 0], 0x5a4030, undefined, 28);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.3;
      const points = Array.from({ length: 6 }, (_, k) => new THREE.Vector3(Math.cos(a) * 0.1 + Math.sin(k * 1.3 + i) * 0.05, 0.2 + Math.sin(k * 1.1 + i) * 0.03, Math.sin(a) * 0.1 + (k - 2.5) * 0.045));
      b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 18, 0.017, 7), null, i % 2 ? 0xd98a80 : 0xc4736c);
    }
  },
  burntMeat: (b) => meat(b, 0x3b2f2b, 0x221b19, 0x8d8073),
  bread(b) {
    const crust = new THREE.Color(0xc98a4b);
    const flour = new THREE.Color(0xf0cf97);
    b.ball(0.24, [0, 0.12, 0], (x) => crust.clone().lerp(flour, Math.max(0, Math.sin(x * 34)) * 0.8), [1.45, 0.75, 0.85]);
  },
  stew(b) {
    b.cylinder(0.2, 0.3, [0, 0.15, 0], 0xc9d2d6, undefined, 36);
    b.cylinder(0.204, 0.19, [0, 0.15, 0], 0xd9574a, undefined, 36);
    b.cylinder(0.206, 0.05, [0, 0.15, 0], 0xffe3a6, undefined, 36);
  },
  bandage(b) {
    b.cylinder(0.17, 0.24, [0, 0.17, 0], 0xfdfaf2, [HALF_PI, 0, 0], 36);
    b.cylinder(0.055, 0.25, [0, 0.17, 0], 0xd8d2c4, [HALF_PI, 0, 0], 20);
    b.box([0.3, 0.02, 0.24], [0.16, 0.01, 0], 0xfdfaf2);
    b.box([0.1, 0.03, 0.01], [0, 0.345, 0.06], 0xe2554c);
  },
  medkit(b) {
    b.box([0.56, 0.36, 0.2], [0, 0.18, 0], 0xf5f1e8, undefined, 0.05);
    b.box([0.2, 0.06, 0.03], [0, 0.18, 0.1], 0xe2554c);
    b.box([0.06, 0.2, 0.03], [0, 0.18, 0.1], 0xe2554c);
    b.add(new THREE.TorusGeometry(0.08, 0.018, 10, 24, Math.PI), transform(0, 0.36, 0), 0xb9b3a6);
  },
  coal(b) {
    b.box([0.42, 0.03, 0.24], [0, 0.02, 0], 0xf3efe4);
    for (let i = 0; i < 10; i++) {
      b.cylinder(0.035, 0.03, [-0.15 + (i % 5) * 0.075, 0.05, i < 5 ? -0.05 : 0.05], 0x3d4045, undefined, 18);
    }
  },
  matches(b) {
    b.box([0.34, 0.09, 0.22], [0, 0.05, 0], 0xf0c25e);
    b.box([0.345, 0.05, 0.225], [0, 0.05, 0], 0x8c5a43);
    for (let i = 0; i < 4; i++) {
      const z = -0.08 + i * 0.05;
      b.box([0.2, 0.014, 0.014], [0.22 + i * 0.012, 0.11, z], 0xf2d9a8, [0, i * 0.12 - 0.2, 0]);
      b.ball(0.016, [0.33 + i * 0.012, 0.11, z + 0.01 - i * 0.012], 0xdf5548);
    }
  },
  cartridges(b) {
    for (let i = 0; i < 5; i++) {
      const x = -0.2 + i * 0.1;
      const z = i % 2 ? 0.07 : -0.05;
      b.cylinder(0.043, 0.24, [x, 0.17, z], 0xd9574a, undefined, 24).cylinder(0.047, 0.08, [x, 0.04, z], 0xe9bd5b, undefined, 24);
      b.cylinder(0.03, 0.02, [x, 0.295, z], 0xf3e4c8, undefined, 18);
    }
  },
  sapling(b) {
    b.cylinder([0.13, 0.1], 0.17, [0, 0.085, 0], 0xc98f62, undefined, 28);
    b.cylinder(0.115, 0.02, [0, 0.17, 0], 0x6b4a35, undefined, 24);
    b.cylinder([0.012, 0.018], 0.36, [0, 0.34, 0], 0x9b7657, undefined, 10);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4;
      b.ball(0.075, [Math.cos(a) * 0.08, 0.34 + i * 0.035, Math.sin(a) * 0.08], i % 2 ? 0x9fd06f : 0x7fb765, [1.3, 0.4, 0.8], [0, -a, 0.4]);
    }
  },
  stick(b) {
    for (let i = 0; i < 6; i++) {
      b.cylinder(
        [0.022, 0.03], 0.7, [0, 0.05 + (i > 2 ? 0.05 : 0), (i % 3) * 0.055 - 0.055], i % 2 ? 0x9b7657 : 0x85634a,
        [0, hash2(i, 9) * 0.3 - 0.15, HALF_PI], 10,
      );
    }
    b.cylinder(0.075, 0.05, [0, 0.07, 0], 0xe6c893, [0, 0, HALF_PI], 20);
  },
};

/** Кусок рыбы с кожей и белыми прослойками. */
function fillet(b: ModelBuilder, flesh: number, line: number, skin: number): void {
  const main = new THREE.Color(flesh);
  const light = new THREE.Color(line);
  b.ball(0.24, [0, 0.06, 0], (x, y) => (y < 0.03 ? new THREE.Color(skin) : main.clone().lerp(light, Math.max(0, Math.sin(x * 62 + Math.abs(y) * 30)) * 0.8)), [1.5, 0.42, 0.72]);
}

const ready = new Map<ModelId, THREE.BufferGeometry>();

/** Геометрия общая для всех одинаковых предметов, уничтожать её нельзя. */
export function supplyModel(id: ModelId): THREE.BufferGeometry {
  let geometry = ready.get(id);
  if (!geometry) {
    if (isWorm(id)) geometry = makeWorm(id, 0.85);
    else {
      const builder = new ModelBuilder();
      build[id](builder);
      geometry = builder.build();
    }
    ready.set(id, geometry);
  }
  return geometry;
}
