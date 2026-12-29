import * as THREE from 'three';
import { SAWS } from '../../data/tools.ts';
import { smoothstep } from '../core/math.ts';
import { ModelBuilder, smoothShape, transform } from './ModelBuilder.ts';

const DARK = 0x5d656f;
const HALF_PI = Math.PI / 2;

/** Внешний вид четырёх топоров. */
const AXE_LOOK = [
  { handle: 0xc89d70, metal: 0xa3b1bb, edge: 0xeaf1f5, length: 0.72, blade: 0.85 },
  { handle: 0xe8c28d, metal: 0xc6d4dc, edge: 0xfbfeff, length: 0.76, blade: 1 },
  { handle: 0xf2cc96, metal: 0x8491a0, edge: 0xfbfeff, length: 0.86, blade: 1.16 },
  { handle: 0x917463, metal: 0x97a5b3, edge: 0xfff0cc, length: 0.88, blade: 1.12 },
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
  const shape = new THREE.ExtrudeGeometry(outline, {
    depth: 0.014, curveSegments: 16, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.007, bevelSegments: 4,
  });
  shape.translate(0, 0, -0.007);
  if (mirrored) shape.rotateY(Math.PI);
  const metalColor = new THREE.Color(metal);
  const edgeColor = new THREE.Color(edge);
  // Ближе к лезвию металл светлее, он заточен.
  builder.add(
    smoothShape(shape), transform(0, y, 0),
    (x) => metalColor.clone().lerp(edgeColor, smoothstep(0.12 * size, 0.24 * size, Math.abs(x))), 0,
  );
}

export function makeAxe(level: number): THREE.BufferGeometry {
  const { handle, metal, edge, length, blade } = AXE_LOOK[level]!;
  const headY = length - 0.05;
  const builder = new ModelBuilder();
  builder.cylinder([0.021, 0.026], length, [0, length / 2, 0], handle, undefined, 24, 0.04);
  builder.cylinder([0.03, 0.026], 0.06, [0, 0.03, 0], handle, undefined, 24);
  if (level > 1) {
    builder.cylinder(0.029, 0.2, [0, 0.16, 0], level === 2 ? 0xee8878 : 0xffd98a, undefined, 24);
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
    .cylinder(0.075, 0.05, [0.115, 0.02, 0.02], 0xfdf9f3, side, 32)
    // Верхняя ручка.
    .box([0.03, 0.03, 0.3], [0, 0.24, 0.03], DARK)
    .box([0.03, 0.12, 0.03], [0, 0.19, -0.12], DARK)
    .box([0.03, 0.12, 0.03], [0, 0.19, 0.17], DARK)
    // Задняя ручка и щиток.
    .box([0.05, 0.05, 0.2], [0, 0.02, 0.24], DARK)
    .box([0.05, 0.15, 0.05], [0, -0.03, 0.32], DARK)
    .box([0.2, 0.12, 0.02], [0, 0.17, -0.21], DARK, [0.25, 0, 0])
    .cylinder(0.03, 0.1, [0.1, -0.06, -0.12], 0xcad4d9, side, 18)
    // Шина.
    .box([0.018, 0.1, L], [-0.03, 0, -0.16 - L / 2], 0xeef3f6, undefined, 0.02)
    .cylinder(0.05, 0.018, [-0.03, 0, -0.16 - L], 0xeef3f6, side, 32, 0.02)
    .box([0.02, 0.03, L * 0.7], [-0.03, 0, -0.2 - L / 2], color);
  if (level === 3) body.box([0.202, 0.05, 0.2], [0, -0.03, 0], 0xffab74);

  const chain = new ModelBuilder();
  for (let i = 0; i < Math.round(L / 0.05); i++) {
    for (const edge of [-1, 1]) {
      chain.box([0.026, 0.02, 0.024], [-0.03, edge * 0.057, -0.17 - i * 0.05], 0x737b84);
    }
  }
  return { body: body.build(), chain: chain.build() };
}

/** Рука в мягком клетчатом рукаве: ладонь, четыре пальца и большой палец. */
export function makeArm(): THREE.BufferGeometry {
  const base = new THREE.Color(0xee8878);
  const stripe = new THREE.Color(0xc9655f);
  const thread = new THREE.Color(0xffd9bd);
  const SKIN = 0xf8cba6;

  /** Плавная полоса клетки: 1 в середине, 0 по краям. */
  const band = (value: number, sharpness = 1): number =>
    smoothstep(0.5 - 0.18 * sharpness, 0.5 + 0.18 * sharpness, 0.5 + 0.5 * Math.sin(value));

  // Рукав из мягких складок.
  const profile = Array.from({ length: 44 }, (_, i) => {
    const t = i / 43;
    const folds = Math.sin(t * 34) * 0.0022 + Math.sin(t * 13 + 1) * 0.002;
    const cuff = 1 - smoothstep(0, 0.035, 1 - t) < 0.02 ? 0 : -0.012 * (1 - smoothstep(0, 0.035, 1 - t));
    return new THREE.Vector2(0.083 - t * 0.034 + folds + cuff, -0.55 + t * 1.1);
  });
  const builder = new ModelBuilder().add(
    new THREE.LatheGeometry(profile, 36), transform(0, -0.57, 0),
    (x, y, z) => {
      const around = band(Math.atan2(z, x) * 5);
      const along = band(y * 46);
      const color = base.clone().lerp(stripe, (around + along) * 0.42);
      const line = band(y * 46 + Math.PI, 0.3) * (1 - around);
      return color.lerp(thread, line * 0.22);
    },
    0,
  );
  // Манжета, ладонь и пальцы.
  builder.add(new THREE.TorusGeometry(0.047, 0.012, 12, 32), transform(0, -0.03, 0, Math.PI / 2), 0xd9766d, 0);
  builder.ball(0.054, [0, 0.012, 0], SKIN, [1, 1.05, 0.95]);
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.CapsuleGeometry(0.0155, 0.034, 6, 14);
    builder.add(finger, transform(0.03 - i * 0.021, 0.048 - Math.abs(i - 1.4) * 0.004, 0.026, 1.1, 0, 0), SKIN, 0.02);
  }
  builder.add(new THREE.CapsuleGeometry(0.0165, 0.036, 6, 14), transform(0.05, 0.02, 0.012, 0.5, 0, -0.7), SKIN, 0.02);
  return builder.build();
}
