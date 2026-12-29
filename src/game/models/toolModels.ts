import * as THREE from 'three';
import type { ClothesId } from '../../data/clothes.ts';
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

/** Длины плеча и предплечья и расстояние от рукояти до запястья, м. */
export const ARM = { upper: 0.4, fore: 0.38, wrist: 0.062 };
export const SKIN = 0xf8cba6;

/** Как выглядит рукав: клетчатая рубашка или то, что надето поверх. */
export interface SleeveLook {
  base: number;
  second: number;
  thread: number;
  cuff: number;
  pattern: 'plaid' | 'plain' | 'spots';
  /** Толщина рукава. */
  bulk: number;
}

const SHIRT: SleeveLook = { base: 0xee8878, second: 0xc9655f, thread: 0xffd9bd, cuff: 0xd9766d, pattern: 'plaid', bulk: 1 };
const SLEEVES: Partial<Record<ClothesId, SleeveLook>> = {
  coat: { base: 0xc79a6c, second: 0xb0835a, thread: 0xd9b48a, cuff: 0xfaf1df, pattern: 'plain', bulk: 1.2 },
  leather: { base: 0x7c5a45, second: 0x5f4334, thread: 0x9a745c, cuff: 0x5a4035, pattern: 'plain', bulk: 1.08 },
  camo: { base: 0x8ea56c, second: 0x5f7a4a, thread: 0xb9ab7a, cuff: 0x5f7a4a, pattern: 'spots', bulk: 1.08 },
  leshy: { base: 0x5f7a4a, second: 0x86a45a, thread: 0x4a5a3a, cuff: 0x7a9a55, pattern: 'spots', bulk: 1.18 },
};
export const sleeveLook = (body: ClothesId | undefined): SleeveLook => (body && SLEEVES[body]) || SHIRT;

/** Рукав вдоль оси y: от 0 до length. */
function sleeve(builder: ModelBuilder, look: SleeveLook, length: number, from: number, to: number, folds: number): void {
  const base = new THREE.Color(look.base);
  const second = new THREE.Color(look.second);
  const thread = new THREE.Color(look.thread);
  /** Плавная полоса клетки: 1 в середине, 0 по краям. */
  const band = (value: number, sharpness = 1): number =>
    smoothstep(0.5 - 0.18 * sharpness, 0.5 + 0.18 * sharpness, 0.5 + 0.5 * Math.sin(value));
  const profile = Array.from({ length: 34 }, (_, i) => {
    const t = i / 33;
    // Складки гуще у локтя.
    const crease = Math.sin(t * folds) * 0.0026 + Math.sin(t * folds * 0.41 + 1) * 0.0024;
    return new THREE.Vector2((from + (to - from) * t + crease) * look.bulk, t * length);
  });
  builder.add(new THREE.LatheGeometry(profile, 28), null, (x, y, z) => {
    const angle = Math.atan2(z, x);
    if (look.pattern === 'plain') return base.clone().lerp(second, 0.5 + 0.5 * Math.sin(y * 60 + Math.sin(angle * 3) * 2));
    if (look.pattern === 'spots') {
      const n = Math.sin(angle * 2 + y * 17) + Math.sin(y * 29 - angle * 3);
      return base.clone().lerp(n > 0 ? second : thread, smoothstep(0.35, 0.6, Math.abs(n)));
    }
    const around = band(angle * 5);
    const along = band(y * 46);
    const color = base.clone().lerp(second, (around + along) * 0.42);
    const line = band(y * 46 + Math.PI, 0.3) * (1 - around);
    return color.lerp(thread, line * 0.22);
  }, 0);
}

/** Плечо: от сустава до локтя. */
export function makeUpperArm(look: SleeveLook = SHIRT): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  sleeve(builder, look, ARM.upper, 0.088, 0.07, 26);
  builder.ball(0.071 * look.bulk, [0, ARM.upper, 0], new THREE.Color(look.base).lerp(new THREE.Color(look.second), 0.4));
  return builder.build();
}

/** Предплечье: от локтя до запястья, на конце манжета. */
export function makeForearm(look: SleeveLook = SHIRT, skin = SKIN): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  const cuff = ARM.fore - 0.045;
  sleeve(builder, look, cuff, 0.069, 0.047, 34);
  builder.add(new THREE.TorusGeometry(0.045 * look.bulk, 0.012 * look.bulk ** 2, 12, 30), transform(0, cuff, 0, HALF_PI), look.cuff, 0);
  builder.cylinder([0.029, 0.036], 0.085, [0, ARM.fore - 0.015, 0], skin, undefined, 22);
  return builder.build();
}

/** Кулак, сжавший рукоять. Рукоять идёт вдоль y, запястье со стороны +z. side: 1 правая, −1 левая. */
export function makeFist(side: 1 | -1, skin = SKIN): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  builder.ball(0.047, [0, 0, 0.034], skin, [0.92, 1.1, 0.72]);
  // Большой бугор у основания большого пальца.
  builder.ball(0.026, [-side * 0.028, 0.022, 0.03], skin, [1, 1.2, 1]);
  const finger = (y: number, radius: number, thickness: number, arc: number, start: number, direction: number, lift = 0): void => {
    const points = Array.from({ length: 9 }, (_, i) => {
      const a = start + direction * arc * (i / 8);
      return new THREE.Vector3(Math.sin(a) * radius, y + lift * (i / 8), Math.cos(a) * radius);
    });
    const shape = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 14, thickness, 10, false);
    builder.add(shape, null, skin, 0.015);
    const tip = points.at(-1)!;
    builder.ball(thickness * 1.02, [tip.x, tip.y, tip.z], skin);
    builder.ball(thickness * 1.1, [points[0]!.x, points[0]!.y, points[0]!.z], skin);
  };
  // Четыре пальца обходят рукоять с внешней стороны, большой навстречу им.
  for (let i = 0; i < 4; i++) finger(0.03 - i * 0.0215, 0.037, 0.0125 - (i === 3 ? 0.0018 : 0), 3.6 - i * 0.08, side * 0.75, side);
  finger(0.04, 0.036, 0.0135, 2.1, -side * 0.55, -side, -0.012);
  return builder.build();
}

/** Раскрытая ладонь: тянется за ягодой. Пальцы смотрят вдоль y, запястье со стороны +z. */
export function makePalm(skin = SKIN): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  builder.ball(0.047, [0, 0.01, 0.025], skin, [0.95, 1.15, 0.55]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.021;
    const length = 0.05 - Math.abs(i - 1.3) * 0.007;
    builder.add(new THREE.CapsuleGeometry(0.0115, length, 6, 12), transform(x, 0.055 + length / 2, 0.012, -0.32, 0, -x * 3), skin, 0.015);
  }
  builder.add(new THREE.CapsuleGeometry(0.0135, 0.04, 6, 12), transform(0.05, 0.022, 0.008, -0.3, 0, -0.85), skin, 0.015);
  return builder.build();
}

/** Факел: ветка, обмотанная тряпкой. Рука держит его около нуля. */
export function makeTorch(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  builder.cylinder([0.02, 0.017], 0.46, [0, 0.06, 0], 0x8a6548, undefined, 14);
  for (let i = 0; i < 4; i++) builder.add(new THREE.TorusGeometry(0.029, 0.013, 8, 20), transform(0, 0.21 + i * 0.022, 0, HALF_PI + 0.16 * (i % 2 ? 1 : -1)), i % 2 ? 0x5a4a40 : 0x75604e);
  builder.ball(0.036, [0, 0.29, 0], 0x3a2f2a, [1, 1.2, 1]);
  return builder.build();
}

/** Пламя факела: несколько вложенных языков. */
export function makeFlame(): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  const tongue = (radius: number, height: number, x: number, z: number, color: number): void => {
    const profile = Array.from({ length: 12 }, (_, i) => {
      const t = i / 11;
      return new THREE.Vector2(Math.max(0.0005, Math.sin((t * 0.86 + 0.14) * Math.PI) * radius * (1.15 - t * 0.6)), t * height - 0.03);
    });
    builder.add(new THREE.LatheGeometry(profile, 14), transform(x, 0, z), color, 0);
  };
  tongue(0.052, 0.21, 0, 0, 0xff7a2a);
  tongue(0.036, 0.16, 0.014, 0.01, 0xffa53c);
  tongue(0.024, 0.1, 0, 0, 0xffe08a);
  return builder.build();
}
