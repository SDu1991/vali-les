import * as THREE from 'three';
import { SPECIES } from '../../data/species.ts';
import type { Cargo } from '../../store/save.ts';
import { randomRange } from '../core/math.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';
import { TREE_MODELS, barkColor, ringColor } from './treeModels.ts';

/** Бревно с корой по бокам и двухцветными торцами. offset сдвигает рисунок коры. */
export function makeLog(
  species: number, radiusBottom: number, radiusTop: number, length: number, offset: number,
): THREE.BufferGeometry {
  const sp = SPECIES[species]!;
  const { colors } = TREE_MODELS[species]!;
  const builder = new ModelBuilder({ bark: true });
  builder.mossiness = TREE_MODELS[species]!.moss * 0.4;
  const rows = Math.max(5, Math.round(length / (sp.birchBark ? 0.1 : 0.25)));
  builder.add(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 32, rows, true),
    null,
    (x, y, z) => barkColor(sp, colors, y + offset, Math.atan2(z, x)),
    0.03,
  );
  builder.mossiness = null;
  for (const end of [-1, 1]) {
    const r = end < 0 ? radiusBottom : radiusTop;
    builder.add(
      new THREE.RingGeometry(0.0001, r, 32, 14),
      transform(0, (end * length) / 2, 0, (-end * Math.PI) / 2),
      (x, _y, z) => ringColor(colors, Math.hypot(x, z) / r), 0.02,
    );
  }
  return builder.build();
}

/** Маленькое бревно, которое летит на приёмку при продаже. Одно на породу. */
const saleLogs = new Map<number, THREE.BufferGeometry>();
export function getSaleLog(species: number): THREE.BufferGeometry {
  let geometry = saleLogs.get(species);
  if (!geometry) {
    const { barkColor: bark, woodColor: wood } = SPECIES[species]!;
    geometry = new ModelBuilder()
      .cylinder([0.15, 0.17], 1.3, [0, 0, 0], bark)
      .cylinder(0.13, 1.31, [0, 0, 0], wood)
      .build();
    saleLogs.set(species, geometry);
  }
  return geometry;
}

interface Stacking {
  /** Сколько брёвен показывать и сколько в ряду. */
  limit: number;
  row: number;
  length: number;
  radius: number;
  /** Высота нижнего ряда. */
  floor: number;
  z?: number;
}

/** Штабель из груза: лежит вдоль машины, ряды в шахматном порядке. */
function stackLogs(cargo: Cargo, { limit, row: perRow, length, radius, floor, z = 0 }: Stacking): THREE.BufferGeometry | null {
  const builder = new ModelBuilder();
  const step = radius * 1.54;
  let index = 0;
  for (const [species, stack] of Object.entries(cargo)) {
    const { barkColor: bark, woodColor: wood } = SPECIES[Number(species)]!;
    for (let i = 0; i < stack.count && index < limit; i++, index++) {
      const row = Math.floor(index / perRow);
      const x = ((index % perRow) - (perRow - 1) / 2) * step + (row & 1 ? step * 0.3 : 0);
      const y = floor + row * radius * 1.77;
      builder.cylinder(radius, length, [x, y, z + randomRange(-0.05, 0.05)], bark, [Math.PI / 2, 0, 0], 16);
      builder.cylinder(radius * 0.81, length + 0.14, [x, y, z], wood, [Math.PI / 2, 0, 0], 16);
    }
  }
  return index ? builder.build() : null;
}

/** Брёвна в прицепе. */
export const makeTrailerLoad = (cargo: Cargo, bigTrailer: boolean): THREE.BufferGeometry | null =>
  stackLogs(cargo, { limit: bigTrailer ? 30 : 18, row: 6, length: bigTrailer ? 3 : 2.1, radius: 0.13, floor: 0.78 });

/** Брёвна в ручной тачке. */
export const makeCartLoad = (cargo: Cargo): THREE.BufferGeometry | null =>
  stackLogs(cargo, { limit: 14, row: 4, length: 1.25, radius: 0.092, floor: 0.6, z: -0.08 });

export function makeFind(color: number): THREE.BufferGeometry {
  return new ModelBuilder().add(new THREE.IcosahedronGeometry(0.24, 5), null, color).build();
}

export function makeAcorn(): THREE.BufferGeometry {
  return new ModelBuilder()
    .add(
      new THREE.SphereGeometry(0.42, 32, 24),
      transform(0, 0, 0, 0, 0, 0, new THREE.Vector3(1, 1.3, 1)), 0xffd36b,
    )
    .add(new THREE.SphereGeometry(0.47, 32, 14, 0, 7, 0, 1.4), transform(0, 0.2, 0), 0xb98557)
    .build();
}
