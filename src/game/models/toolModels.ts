import * as THREE from 'three';
import { SAWS } from '../../data/tools.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';

const DARK = 0x24282b;
const HALF_PI = Math.PI / 2;

/** Внешний вид четырёх топоров. */
const AXE_LOOK = [
  { handle: 0x9a7448, metal: 0x8a6a56, edge: 0xb39a86, length: 0.72, blade: 0.85 },
  { handle: 0xc99a5c, metal: 0x9fb0b8, edge: 0xeaf2f5, length: 0.76, blade: 1 },
  { handle: 0xd8a45e, metal: 0x434c52, edge: 0xeaf2f5, length: 0.86, blade: 1.16 },
  { handle: 0x3a2a22, metal: 0x59636a, edge: 0xffe3a0, length: 0.88, blade: 1.12 },
];

function addBlade(
  builder: ModelBuilder, size: number, y: number, mirrored: boolean, metal: number, edge: number,
): void {
  const outline = new THREE.Shape();
  outline.moveTo(0, 0.055 * size);
  outline.lineTo(-0.12 * size, 0.075 * size);
  outline.quadraticCurveTo(-0.2 * size, 0.13 * size, -0.235 * size, 0.15 * size);
  outline.quadraticCurveTo(-0.285 * size, 0, -0.235 * size, -0.16 * size);
  outline.quadraticCurveTo(-0.18 * size, -0.1 * size, -0.11 * size, -0.07 * size);
  outline.lineTo(0, -0.055 * size);
  const shape = new THREE.ExtrudeGeometry(outline, { depth: 0.034, bevelEnabled: false, curveSegments: 5 });
  shape.translate(0, 0, -0.017);
  if (mirrored) shape.rotateY(Math.PI);
  const metalColor = new THREE.Color(metal);
  const edgeColor = new THREE.Color(edge);
  // Ближе к лезвию металл светлее, он заточен.
  builder.add(
    shape, transform(0, y, 0), (x) => (Math.abs(x) > 0.185 * size ? edgeColor : metalColor), 0.03,
  );
}

export function makeAxe(level: number): THREE.BufferGeometry {
  const { handle, metal, edge, length, blade } = AXE_LOOK[level]!;
  const headY = length - 0.05;
  const builder = new ModelBuilder();
  builder.cylinder([0.021, 0.026], length, [0, length / 2, 0], handle, undefined, 7, 0.04);
  builder.cylinder([0.03, 0.026], 0.06, [0, 0.03, 0], handle, undefined, 7);
  if (level > 1) {
    builder.cylinder(0.029, 0.2, [0, 0.16, 0], level === 2 ? 0xc23b22 : 0xffc22e, undefined, 7);
  }
  builder.box([0.075, 0.13 * blade, 0.06], [0.012, headY, 0], metal, undefined, 0.03);
  addBlade(builder, blade, headY, false, metal, edge);
  if (level === 3) addBlade(builder, blade, headY, true, metal, edge);
  else builder.box([0.05, 0.09 * blade, 0.055], [0.06, headY, 0], metal, undefined, 0.03);
  return builder.build();
}

/** level начинается с 1, как в сохранении. */
export function makeSaw(level: number): { body: THREE.BufferGeometry; chain: THREE.BufferGeometry } {
  const { color, bladeLength: L } = SAWS[level - 1]!;
  const side: [number, number, number] = [0, 0, HALF_PI];
  const body = new ModelBuilder()
    .box([0.2, 0.19, 0.32], [0, 0, 0], color, undefined, 0.04)
    .box([0.17, 0.1, 0.24], [0, 0.13, 0.01], color, undefined, 0.04)
    .cylinder(0.075, 0.05, [0.115, 0.02, 0.02], 0xe9e4da, side, 12)
    // Верхняя ручка.
    .box([0.03, 0.03, 0.3], [0, 0.24, 0.03], DARK)
    .box([0.03, 0.12, 0.03], [0, 0.19, -0.12], DARK)
    .box([0.03, 0.12, 0.03], [0, 0.19, 0.17], DARK)
    // Задняя ручка и щиток.
    .box([0.05, 0.05, 0.2], [0, 0.02, 0.24], DARK)
    .box([0.05, 0.15, 0.05], [0, -0.03, 0.32], DARK)
    .box([0.2, 0.12, 0.02], [0, 0.17, -0.21], DARK, [0.25, 0, 0])
    .cylinder(0.03, 0.1, [0.1, -0.06, -0.12], 0x9aa3a6, side, 6)
    // Шина.
    .box([0.018, 0.1, L], [-0.03, 0, -0.16 - L / 2], 0xd5dcdf, undefined, 0.02)
    .cylinder(0.05, 0.018, [-0.03, 0, -0.16 - L], 0xd5dcdf, side, 12, 0.02)
    .box([0.02, 0.03, L * 0.7], [-0.03, 0, -0.2 - L / 2], color);
  if (level === 3) body.box([0.202, 0.05, 0.2], [0, -0.03, 0], 0xff6a13);

  const chain = new ModelBuilder();
  for (let i = 0; i < Math.round(L / 0.05); i++) {
    for (const edge of [-1, 1]) {
      chain.box([0.026, 0.02, 0.024], [-0.03, edge * 0.057, -0.17 - i * 0.05], 0x3a4044);
    }
  }
  return { body: body.build(), chain: chain.build() };
}

/** Рука в клетчатом рукаве. */
export function makeArm(): THREE.BufferGeometry {
  const red = new THREE.Color(0xd23a22);
  const dark = new THREE.Color(0x8f2418);
  const black = new THREE.Color(0x30100c);
  return new ModelBuilder()
    .add(
      new THREE.CylinderGeometry(0.047, 0.08, 1.1, 9, 15), transform(0, -0.57, 0),
      (x, y, z) => {
        const row = Math.floor(y * 16) & 1;
        const column = Math.floor(Math.atan2(z, x) * 1.6) & 1;
        return row && column ? black : row || column ? dark : red;
      },
      0.03,
    )
    .add(
      new THREE.IcosahedronGeometry(0.056, 1),
      transform(0, 0, 0, 0, 0, 0, new THREE.Vector3(1, 1.1, 0.9)), 0xe0a26e, 0.05,
    )
    .box([0.03, 0.075, 0.05], [0.04, 0.03, 0], 0xe0a26e)
    .build();
}
