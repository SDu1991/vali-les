import * as THREE from 'three';
import { SPECIES } from '../../data/species.ts';
import { TAU, noise, seededRandom } from '../core/math.ts';
import { oldLogs, oldStumps, type OldLog, type OldStump } from '../world/obstacles.ts';
import { ModelBuilder, smoothShape } from './ModelBuilder.ts';
import { TREE_MODELS, barkColor, ringColor } from './treeModels.ts';

/** Формы валунов, а также поваленные стволы и пни, склеенные в куски карты по 80 м. */

const CHUNK = 80;

/** Квадрат карты с буреломом. Модель строится, только когда игрок подходит. */
export interface PropsChunk {
  x: number;
  z: number;
  build: () => THREE.BufferGeometry;
}

/** Валун: шар, помятый крупным шумом, с парой плоских сколов. */
function boulderShape(seed: number, detail: number): THREE.BufferGeometry {
  const shape = new THREE.IcosahedronGeometry(1, detail);
  const random = seededRandom(Math.floor(seed * 1000));
  const cuts = Array.from({ length: 4 }, () => {
    const direction = new THREE.Vector3(random() - 0.5, random() - 0.25, random() - 0.5).normalize();
    return { direction, depth: 0.68 + random() * 0.22 };
  });
  const p = shape.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const bumps =
      noise(v.x * 1.6 + seed, v.z * 1.6 + v.y * 1.3) * 0.42 + noise(v.x * 4 + seed, v.y * 4 + v.z * 3) * 0.13;
    v.multiplyScalar(0.78 + bumps);
    for (const { direction, depth } of cuts) {
      const over = v.dot(direction) - depth;
      if (over > 0) v.addScaledVector(direction, -over * 0.8);
    }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return smoothShape(shape);
}

function addStump(builder: ModelBuilder, stump: OldStump, random: () => number): void {
  const sp = SPECIES[stump.species]!;
  const { colors, moss } = TREE_MODELS[stump.species]!;
  const { radius, height } = stump;
  const sides = 16;
  const jag = Array.from({ length: sides }, () => random());
  const top = (side: number): number => {
    if (stump.kind === 'cut') return height + Math.cos((side / sides) * TAU) * 0.03;
    // Сломанный ствол торчит щепками, одна сторона выше другой.
    return height * (0.72 + 0.2 * Math.cos((side / sides) * TAU + 1)) + jag[side % sides]! * 0.42;
  };
  const rows = 6;
  const wall = new THREE.CylinderGeometry(1, 1, 1, sides, rows, true);
  const p = wall.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const row = 1 - Math.floor(i / (sides + 1)) / rows;
    const side = i % (sides + 1);
    const angle = (side / sides) * TAU;
    const r = radius * (1 + 0.42 * Math.exp(-row * height * 3)) * (0.96 + 0.08 * noise(side * 0.9 + stump.x, row * 3));
    p.setXYZ(i, Math.cos(angle) * r, row * top(side), Math.sin(angle) * r);
  }
  const place = new THREE.Matrix4().makeTranslation(stump.x, stump.y, stump.z);
  builder.mossiness = Math.min(1, moss + 0.35);
  // Цвет считаем в своих координатах пня, поэтому вычитаем его положение.
  builder.add(smoothShape(wall.toNonIndexed()), place, (x, y, z) =>
    barkColor(sp, colors, y - stump.y + 0.4, Math.atan2(z - stump.z, x - stump.x)).multiplyScalar(0.86), 0.04);

  builder.mossiness = null;
  const rings = 5;
  const positions: number[] = [];
  const point = (side: number, ring: number): number[] => {
    const t = ring / rings;
    const angle = (side / sides) * TAU;
    const dip = stump.kind === 'broken' ? (1 - t) * 0.22 : 0;
    const y = top(side) * t + (stump.kind === 'cut' ? height : height * 0.72) * (1 - t) - dip;
    return [Math.cos(angle) * radius * t * 0.98, y, Math.sin(angle) * radius * t * 0.98];
  };
  for (let side = 0; side < sides; side++) {
    for (let ring = 0; ring < rings; ring++) {
      const [a, b, c, d] = [point(side, ring), point(side + 1, ring), point(side, ring + 1), point(side + 1, ring + 1)];
      positions.push(...a!, ...b!, ...c!, ...b!, ...d!, ...c!);
    }
  }
  const cap = new THREE.BufferGeometry();
  cap.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  // Старый срез сереет и темнеет.
  const grey = new THREE.Color(0x9a8d7c);
  builder.add(smoothShape(cap), place, (x, _y, z) =>
    ringColor(colors, Math.hypot(x - stump.x, z - stump.z) / radius).lerp(grey, 0.42), 0.05);

  // Корни пня берём у живого дерева той же породы.
  builder.mossiness = Math.min(1, moss + 0.35);
  const scale = radius / sp.radius;
  const roots = TREE_MODELS[stump.species]!.simpleRoots.clone();
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(stump.x, stump.y, stump.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * TAU),
    new THREE.Vector3(scale, scale * 0.8, scale),
  );
  builder.add(roots, matrix, new THREE.Color(sp.barkColor).multiplyScalar(0.72), 0.03);
}

/** Восемь разных валунов размером в метр: подробных для близких и простых для дальних. */
export function makeBoulders(): { near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] {
  const shape = (seed: number, detail: number): THREE.BufferGeometry =>
    new ModelBuilder({ bark: true }).add(boulderShape(seed, detail), null, 0xffffff, 0).build();
  return Array.from({ length: 8 }, (_, i) => ({ near: shape(i * 4.7 + 1, 6), far: shape(i * 4.7 + 1, 2) }));
}

/** Поваленный ствол с обломанными сучьями. */
function addLog(builder: ModelBuilder, log: OldLog, random: () => number): void {
  const sp = SPECIES[log.species]!;
  const { colors, moss } = TREE_MODELS[log.species]!;
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(log.x, log.y, log.z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - log.tilt, log.yaw, 0, 'YXZ')),
    new THREE.Vector3(1, 1, 1),
  );
  const inverse = matrix.clone().invert();
  const local = new THREE.Vector3();
  const seed = random() * 50;
  const shape = new THREE.CylinderGeometry(log.radius * 0.82, log.radius, log.length, 14, 8, true);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const k = 0.93 + 0.14 * noise(p.getX(i) * 4 + seed, p.getY(i) * 1.1 + p.getZ(i) * 4);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  builder.mossiness = Math.min(1, moss + 0.4);
  builder.add(smoothShape(shape), matrix, (x, y, z) => {
    local.set(x, y, z).applyMatrix4(inverse);
    return barkColor(sp, colors, local.y + 6, Math.atan2(local.z, local.x)).multiplyScalar(0.84);
  }, 0.04);
  builder.mossiness = null;
  for (const end of [-1, 1]) {
    const r = end < 0 ? log.radius : log.radius * 0.82;
    const cap = new THREE.RingGeometry(0.0001, r * 0.98, 14, 5);
    cap.rotateX((-end * Math.PI) / 2);
    cap.translate(0, (end * log.length) / 2, 0);
    builder.add(cap, matrix, (x, y, z) => {
      local.set(x, y, z).applyMatrix4(inverse);
      return ringColor(colors, Math.hypot(local.x, local.z) / r).multiplyScalar(0.72);
    }, 0.03);
  }
  // Обломанные сучья.
  builder.mossiness = moss;
  for (let i = 0; i < 4; i++) {
    const along = (random() - 0.5) * log.length * 0.8;
    const angle = random() * TAU;
    const length = 0.25 + random() * 0.7;
    const direction = new THREE.Vector3(Math.cos(angle), 0.5, Math.sin(angle)).normalize();
    const stub = new THREE.CylinderGeometry(0.02, 0.05, length, 7, 1);
    const place = new THREE.Matrix4().compose(
      new THREE.Vector3(0, along, 0).addScaledVector(direction, log.radius * 0.7 + length / 2),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction), new THREE.Vector3(1, 1, 1),
    ).premultiply(matrix);
    builder.add(stub, place, sp.barkColor);
  }
}

/** Поваленные стволы и старые пни, разложенные по квадратам. */
export function makeForestProps(): PropsChunk[] {
  const chunks = new Map<string, { x: number; z: number; logs: OldLog[]; stumps: OldStump[] }>();
  const at = (x: number, z: number) => {
    const i = Math.floor(x / CHUNK);
    const j = Math.floor(z / CHUNK);
    const key = `${i}_${j}`;
    let chunk = chunks.get(key);
    if (!chunk) chunks.set(key, (chunk = { x: (i + 0.5) * CHUNK, z: (j + 0.5) * CHUNK, logs: [], stumps: [] }));
    return chunk;
  };
  for (const log of oldLogs) at(log.x, log.z).logs.push(log);
  for (const stump of oldStumps) at(stump.x, stump.z).stumps.push(stump);
  return [...chunks.values()].map(({ x, z, logs, stumps }, i) => ({
    x, z,
    build() {
      const random = seededRandom(515 + i);
      const builder = new ModelBuilder({ bark: true });
      for (const log of logs) addLog(builder, log, random);
      for (const stump of stumps) addStump(builder, stump, random);
      return builder.build();
    },
  }));
}
