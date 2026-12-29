import * as THREE from 'three';
import type { ArtifactId } from '../../data/artifacts.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';

/** Модели артефактов для журнала и для полёта в рюкзак. Размер около полуметра. */

const HALF_PI = Math.PI / 2;
const GOLD = 0xf2c45a;
const STEEL = 0xc6d0d6;

const build: Record<ArtifactId, (b: ModelBuilder) => void> = {
  compass(b) {
    b.cylinder(0.3, 0.09, [0, 0, 0], GOLD, undefined, 40).cylinder(0.25, 0.02, [0, 0.05, 0], 0xfdf8ea, undefined, 40);
    b.box([0.04, 0.02, 0.2], [0, 0.07, -0.1], 0xe2554c, [0, 0, 0]).box([0.04, 0.02, 0.2], [0, 0.07, 0.1], 0x5b6b78);
    b.ball(0.03, [0, 0.08, 0], GOLD).add(new THREE.TorusGeometry(0.06, 0.018, 10, 24), transform(0, 0, -0.35, HALF_PI), GOLD);
  },
  whetstone(b) {
    b.box([0.62, 0.12, 0.2], [0, 0, 0], 0x7fa7b8).box([0.62, 0.05, 0.205], [0, 0.07, 0], 0xb7dbe4);
    b.cylinder(0.05, 0.03, [0.2, 0.1, 0], GOLD);
  },
  shawl(b) {
    for (let i = 0; i < 5; i++) {
      b.box([0.62 - i * 0.02, 0.055, 0.44 - i * 0.02], [0, i * 0.05, 0], i & 1 ? 0xf4ede2 : 0xd97a6c);
    }
    for (let i = 0; i < 9; i++) b.cylinder(0.012, 0.1, [-0.28 + i * 0.07, 0.03, 0.26], 0xf4ede2, [0.8, 0, 0], 8);
  },
  horseshoe(b) {
    b.add(new THREE.TorusGeometry(0.24, 0.055, 14, 40, Math.PI * 1.45), transform(0, 0, 0, 0, 0, -Math.PI * 0.225), 0xe8eef2);
    for (let i = 0; i < 6; i++) {
      const a = -0.3 + i * 0.75;
      b.ball(0.022, [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.05], 0x8b97a0);
    }
  },
  minerMap(b) {
    b.box([0.62, 0.02, 0.44], [0, 0, 0], 0xf0dcae).cylinder(0.04, 0.46, [-0.31, 0.02, 0], 0xe2c88e, [HALF_PI, 0, 0], 20);
    b.cylinder(0.04, 0.46, [0.31, 0.02, 0], 0xe2c88e, [HALF_PI, 0, 0], 20);
    for (let i = 0; i < 6; i++) b.box([0.06, 0.012, 0.018], [-0.2 + i * 0.07, 0.014, Math.sin(i) * 0.09], 0x9a6f4a, [0, i * 0.4, 0]);
    b.box([0.09, 0.012, 0.022], [0.22, 0.016, 0.06], 0xe2554c, [0, 0.8, 0]).box([0.09, 0.012, 0.022], [0.22, 0.016, 0.06], 0xe2554c, [0, -0.8, 0]);
  },
  wolfCharm(b) {
    b.add(new THREE.TorusGeometry(0.2, 0.014, 10, 40), transform(0, 0.2, 0, 0, 0, 0, new THREE.Vector3(1, 1.2, 1)), 0x7a5a44);
    b.cylinder([0.045, 0.005], 0.28, [0, -0.16, 0], 0xfbf4e2, [0, 0, 0.12], 16).cylinder(0.05, 0.05, [0, 0, 0], STEEL, undefined, 16);
    for (const x of [-0.09, 0.09]) b.ball(0.04, [x, 0, 0], x < 0 ? 0xe2554c : 0x6fb0c9);
  },
  swiftBoots(b) {
    for (const x of [-0.14, 0.14]) {
      b.box([0.17, 0.42, 0.18], [x, 0.2, -0.05], 0xd45f4f).box([0.18, 0.13, 0.36], [x, 0.03, 0.05], 0xd45f4f);
      b.box([0.19, 0.05, 0.2], [x, 0.4, -0.05], GOLD).box([0.19, 0.04, 0.38], [x, -0.05, 0.05], 0x6a4a3c);
      b.ball(0.05, [x, 0.06, 0.25], GOLD);
    }
  },
  amber(b) {
    b.ball(0.24, [0, 0, 0], (_x, y) => new THREE.Color(0xf09a2a).lerp(new THREE.Color(0xffdf7a), Math.max(0, y * 3 + 0.3)), [1.15, 0.85, 0.8]);
    b.ball(0.05, [0.05, 0.12, 0.13], 0xfff3c4);
  },
  springFlask(b) {
    b.ball(0.24, [0, 0, 0], 0x74b9d8, [1, 1.1, 0.5]).cylinder(0.06, 0.13, [0, 0.29, 0], STEEL).ball(0.055, [0, 0.38, 0], 0xf0f8fc);
    b.add(new THREE.TorusGeometry(0.25, 0.02, 10, 36), transform(0, 0, 0, 0, 0, 0, new THREE.Vector3(1, 1.1, 1)), 0xe9f5f9);
  },
  owlFeather(b) {
    b.cylinder([0.008, 0.016], 0.72, [0, 0, 0], 0xf3e6cf, [0, 0, 0.5], 10);
    for (let i = 0; i < 9; i++) {
      const t = -0.2 + i * 0.062;
      const width = 0.12 * Math.sin((i + 1.4) * 0.3);
      b.box([width * 2, 0.07, 0.012], [-t * 0.48, t * 0.88 + 0.03, 0], i & 1 ? 0xb58a62 : 0xe9d3ae, [0, 0, 0.5]);
    }
  },
  bearClaw(b) {
    for (let i = 0; i < 4; i++) {
      b.cylinder([0.052, 0.006], 0.3, [-0.18 + i * 0.12, -0.12 + Math.abs(i - 1.5) * 0.03, 0.04], 0x4a3d38, [0.35, 0, (i - 1.5) * 0.12], 16);
      b.ball(0.06, [-0.18 + i * 0.12, 0.06, 0], 0x8a6248);
    }
    b.box([0.5, 0.05, 0.05], [0, 0.1, 0], 0xb98a62);
  },
  catEye(b) {
    b.ball(0.22, [0, 0, 0], 0x9fd65a, [1.1, 0.9, 0.8]).ball(0.12, [0, 0, 0.12], 0x2b3a2a, [0.3, 1.2, 0.6]);
    b.ball(0.035, [0.06, 0.08, 0.18], 0xffffff);
  },
  heartOfMountain(b) {
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9;
      b.add(new THREE.OctahedronGeometry(0.12 + (i % 3) * 0.03), transform(Math.cos(a) * 0.12, i * 0.03 - 0.05, Math.sin(a) * 0.12, i, a, 0.3, new THREE.Vector3(0.7, 1.8, 0.7)), i & 1 ? 0xe8579a : 0xff9ac4);
    }
    b.ball(0.2, [0, -0.16, 0], 0x7d7a78, [1.2, 0.5, 1.2]);
  },
};

const ready = new Map<ArtifactId, THREE.BufferGeometry>();

export function artifactModel(id: ArtifactId): THREE.BufferGeometry {
  let geometry = ready.get(id);
  if (!geometry) {
    const builder = new ModelBuilder();
    build[id](builder);
    ready.set(id, (geometry = builder.build()));
  }
  return geometry;
}
