import * as THREE from 'three';
import { SPECIES } from '../../data/species.ts';
import type { Cargo } from '../../store/save.ts';
import { randomRange } from '../core/math.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';
import { TREE_MODELS, barkColor } from './treeModels.ts';

/** Бревно с корой по бокам и двухцветными торцами. offset сдвигает рисунок коры. */
export function makeLog(
  species: number, radiusBottom: number, radiusTop: number, length: number, offset: number,
): THREE.BufferGeometry {
  const sp = SPECIES[species]!;
  const { colors } = TREE_MODELS[species]!;
  const builder = new ModelBuilder();
  const rows = Math.max(3, Math.round(length / 0.35));
  builder.add(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, length, 14, rows, true),
    null,
    (x, y, z) => barkColor(sp, colors, y + offset, Math.atan2(z, x) + Math.PI),
    0.08,
  );
  for (const end of [-1, 1]) {
    const r = end < 0 ? radiusBottom : radiusTop;
    for (const [inner, outer, color] of [[0, 0.5, colors.heartwood], [0.5, 1, colors.wood]] as const) {
      builder.add(
        new THREE.RingGeometry(r * inner + 0.0001, r * outer, 14),
        transform(0, (end * length) / 2, 0, (-end * Math.PI) / 2),
        color, 0.04,
      );
    }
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

/** Брёвна в прицепе. */
export function makeTrailerLoad(cargo: Cargo, bigTrailer: boolean): THREE.BufferGeometry | null {
  const limit = bigTrailer ? 30 : 18;
  const length = bigTrailer ? 3 : 2.1;
  const builder = new ModelBuilder();
  let index = 0;
  for (const [species, stack] of Object.entries(cargo)) {
    const { barkColor: bark, woodColor: wood } = SPECIES[Number(species)]!;
    for (let i = 0; i < stack.count && index < limit; i++, index++) {
      const row = Math.floor(index / 6);
      const x = -0.5 + (index % 6) * 0.2 + (row & 1) * 0.06;
      const y = 0.78 + row * 0.23;
      builder.cylinder(0.13, length, [x, y, randomRange(-0.06, 0.06)], bark, [Math.PI / 2, 0, 0], 7);
      builder.cylinder(0.105, length + 0.16, [x, y, 0], wood, [Math.PI / 2, 0, 0], 7);
    }
  }
  return index ? builder.build() : null;
}

export function makeFind(color: number): THREE.BufferGeometry {
  return new ModelBuilder().add(new THREE.OctahedronGeometry(0.24, 1), null, color, 0.15).build();
}

export function makeAcorn(): THREE.BufferGeometry {
  return new ModelBuilder()
    .add(
      new THREE.SphereGeometry(0.42, 12, 9),
      transform(0, 0, 0, 0, 0, 0, new THREE.Vector3(1, 1.3, 1)), 0xffc22e,
    )
    .add(new THREE.SphereGeometry(0.47, 12, 6, 0, 7, 0, 1.4), transform(0, 0.2, 0), 0x8a5a26)
    .build();
}
