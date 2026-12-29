import * as THREE from 'three';
import { SPECIES, type Species } from '../../data/species.ts';
import { TAU, hash2, seededRandom } from '../core/math.ts';
import { ModelBuilder, UP, transform, type Paint } from './ModelBuilder.ts';

/** Готовые цвета и модели одной породы. */
export interface TreeModel {
  colors: {
    bark: THREE.Color;
    barkDark: THREE.Color;
    birchMark: THREE.Color;
    wood: THREE.Color;
    heartwood: THREE.Color;
  };
  /** Только крона: нужна, когда ствол уже рубят и он рисуется отдельно. */
  crown: THREE.BufferGeometry;
  /** Дерево целиком вблизи. */
  detailed: THREE.BufferGeometry;
  /** Упрощённое дерево вдали. */
  simple: THREE.BufferGeometry;
}

/** Радиус ствола на высоте y: внизу расширяется к корням, вверху сужается. */
export function trunkRadius(sp: Species, y: number): number {
  const flare = sp.shape === 'grandpa' ? 0.55 : 0.34;
  const roots = 1 + flare * Math.exp((-y * 1.9) / Math.max(0.6, sp.radius * 1.6));
  return sp.radius * roots * (1 - 0.6 * Math.min(1, y / sp.height));
}

/** На какой высоте ствол кончается внутри кроны. */
export function trunkTop(sp: Species): number {
  const part =
    sp.shape === 'conifer' || sp.shape === 'larch' || sp.shape === 'dead'
      ? 0.95
      : sp.shape === 'broad' ? 0.72 : 0.86;
  return sp.height * part;
}

function makeColors(sp: Species): TreeModel['colors'] {
  return {
    bark: new THREE.Color(sp.barkColor),
    barkDark: new THREE.Color(sp.barkColor).multiplyScalar(0.7),
    birchMark: new THREE.Color(0x2a2622),
    wood: new THREE.Color(sp.woodColor),
    heartwood: new THREE.Color(sp.woodColor).multiplyScalar(0.72),
  };
}

/** Цвет коры на высоте y и под углом angle: полосы, у берёзы чёрные отметины. */
export function barkColor(
  sp: Species, colors: TreeModel['colors'], y: number, angle: number,
): THREE.Color {
  if (sp.birchBark) {
    const mark = hash2(Math.floor(y * 5.5), Math.floor(angle * 1.3) + 3);
    return mark > 0.74 || y < 0.22 ? colors.birchMark : colors.bark;
  }
  if (sp.shape === 'pine' && y < sp.height * 0.3) return colors.barkDark;
  return Math.floor(angle * 2.55) & 1 ? colors.bark : colors.barkDark;
}

/** Строит крону. simple включает грубый вариант для дальних деревьев. */
function buildCrown(sp: Species, builder: ModelBuilder, simple: boolean): void {
  const random = seededRandom(sp.name.length * 77 + sp.logWeight);
  const leaves = sp.leafColors.map((c) => new THREE.Color(c));
  const leaf = (): THREE.Color => leaves[Math.floor(random() * leaves.length)]!;
  const H = sp.height;
  const W = sp.crownWidth;
  const R = sp.radius;

  /** Комок листвы: помятый шар, снизу темнее. */
  const blob = (x: number, y: number, z: number, size: number, squash: number): void => {
    const shape = new THREE.IcosahedronGeometry(size, simple ? 0 : 1);
    const p = shape.getAttribute('position');
    const dents = new Map<string, number>();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join();
      const dent = dents.get(key) ?? 0.84 + random() * 0.32;
      dents.set(key, dent);
      p.setXYZ(i, p.getX(i) * dent, p.getY(i) * dent * squash, p.getZ(i) * dent);
    }
    const color = leaf();
    const shadow = color.clone().multiplyScalar(0.72);
    const matrix = transform(x, y, z, 0, random() * 6, 0);
    builder.add(shape, matrix, (_x, py) => (py < y - size * squash * 0.25 ? shadow : color), 0.09);
  };

  /** Ярус хвои: конус с рваным краем. */
  const tier = (y: number, radius: number, height: number, paint: Paint): void => {
    const shape = new THREE.ConeGeometry(radius, height, simple ? 6 : 9);
    const p = shape.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) >= 0 || Math.hypot(p.getX(i), p.getZ(i)) <= radius * 0.5) continue;
      const angle = Math.atan2(p.getZ(i), p.getX(i));
      const ragged = 0.82 + 0.3 * hash2(Math.round(angle * 4 + 20), Math.round(y * 9));
      p.setXYZ(
        i, p.getX(i) * ragged, p.getY(i) - (ragged - 0.9) * height * 0.35, p.getZ(i) * ragged,
      );
    }
    const matrix = transform(random() * 0.1, y + height / 2, random() * 0.1, 0, random() * 6, 0);
    builder.add(shape, matrix, paint, 0.1);
  };

  const branch = (y: number, angle: number, length: number, thickness: number, rise = 0.5): void => {
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const direction = new THREE.Vector3(dx, rise, dz).normalize();
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(dx * length * 0.45, y + length * rise * 0.45, dz * length * 0.45),
      new THREE.Quaternion().setFromUnitVectors(UP, direction),
      new THREE.Vector3(1, 1, 1),
    );
    const shape = new THREE.CylinderGeometry(thickness * 0.4, thickness, length, simple ? 3 : 5);
    builder.add(shape, matrix, sp.barkColor);
  };

  switch (sp.shape) {
    case 'broad':
      for (let i = 0; i < 4; i++) branch(H * (0.38 + i * 0.07), i * 1.7, W * 1.1, R * 0.36, 0.8);
      blob(0, H * 0.84, 0, W * 0.92, 1.05);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + random();
        const y = H * (0.58 + random() * 0.16);
        blob(Math.cos(a) * W * 0.62, y, Math.sin(a) * W * 0.62, W * (0.62 + random() * 0.18), 0.85);
      }
      break;
    case 'pine':
      for (let i = 0; i < 4; i++) branch(H * (0.6 + i * 0.07), i * 2.1, W, R * 0.3, 0.45);
      blob(0, H * 0.93, 0, W * 0.75, 0.62);
      for (let i = 0; i < 4; i++) {
        const a = i * 1.8 + random();
        blob(Math.cos(a) * W * 0.7, H * (0.68 + i * 0.055), Math.sin(a) * W * 0.7, W * 0.62, 0.5);
      }
      break;
    case 'conifer': {
      const snow = new THREE.Color(0xf2f7fa);
      for (let i = 0; i < 6; i++) {
        const k = i / 6;
        const y = H * (0.17 + k * 0.7);
        const height = H * 0.25;
        const color = leaf();
        const snowy: Paint = (px, py, pz) =>
          py > y + height * 0.3 && hash2(Math.round(px * 2), Math.round(pz * 2)) > 0.35 ? snow : color;
        tier(y, W * (1 - k * 0.8), height, sp.snowy ? snowy : color);
      }
      break;
    }
    case 'larch':
      for (let i = 0; i < 7; i++) {
        const k = i / 7;
        tier(H * (0.24 + k * 0.65), W * (1 - k * 0.78) * (i & 1 ? 0.8 : 1), H * 0.17, leaf());
      }
      break;
    case 'dead':
      for (let i = 0; i < 7; i++) {
        branch(H * (0.35 + i * 0.08), i * 2.4, W * (1.1 - i * 0.09), R * 0.4, 0.55);
      }
      branch(H * 0.87, 1, 1.2, R * 0.4, 1.5);
      break;
    case 'sequoia':
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const k = i / 9;
        const reach = W * (1 - k * 0.62);
        branch(H * (0.42 + k * 0.5), a, reach, R * 0.16, 0.1);
        const y = H * (0.46 + k * 0.5);
        blob(Math.cos(a) * reach * 0.7, y, Math.sin(a) * reach * 0.7, W * (0.58 - k * 0.2), 0.62);
      }
      blob(0, H * 0.99, 0, W * 0.5, 1.3);
      break;
    case 'grandpa':
      for (let i = 0; i < 8; i++) {
        branch(H * (0.3 + i * 0.045), i * 2.48, W * 1.05, R * 0.36, 0.5 + i * 0.05);
      }
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785;
        blob(Math.cos(a) * W * 0.72, H * (0.6 + (i & 1) * 0.09), Math.sin(a) * W * 0.72, W * 0.42, 0.7);
      }
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.5;
        blob(Math.cos(a) * W * 0.32, H * 0.82, Math.sin(a) * W * 0.32, W * 0.42, 0.75);
      }
      blob(0, H * 0.95, 0, W * 0.36, 0.8);
      break;
  }
}

/** Гладкий ствол целого дерева. */
function buildTrunk(sp: Species, colors: TreeModel['colors'], builder: ModelBuilder, sides: number): void {
  let levels = [0, 0.35, 1, 2, sp.height * 0.3, sp.height * 0.5, trunkTop(sp)];
  if (sp.birchBark && sides > 5) {
    // Берёзе нужны частые уровни, иначе чёрные отметины растянутся в полосы.
    levels = [...Array.from({ length: 16 }, (_, i) => i * 0.25), sp.height * 0.5, trunkTop(sp)];
  }
  const points: number[] = [];
  const point = (y: number, side: number): [number, number, number] => {
    const angle = (side / sides) * TAU;
    const r = trunkRadius(sp, y);
    return [Math.cos(angle) * r, y, Math.sin(angle) * r];
  };
  for (let i = 0; i < levels.length - 1; i++) {
    for (let side = 0; side < sides; side++) {
      const a = point(levels[i]!, side);
      const b = point(levels[i]!, side + 1);
      const c = point(levels[i + 1]!, side);
      const d = point(levels[i + 1]!, side + 1);
      points.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  builder.add(shape, null, (x, y, z) => barkColor(sp, colors, y, Math.atan2(z, x) + Math.PI), 0.08);
}

function buildModel(sp: Species): TreeModel {
  const colors = makeColors(sp);

  const crownOnly = new ModelBuilder();
  buildCrown(sp, crownOnly, false);

  const detailed = new ModelBuilder();
  buildCrown(sp, detailed, false);
  buildTrunk(sp, colors, detailed, 8);

  const simple = new ModelBuilder();
  buildCrown(sp, simple, true);
  buildTrunk(sp, colors, simple, 5);

  return { colors, crown: crownOnly.build(), detailed: detailed.build(), simple: simple.build() };
}

export const TREE_MODELS: TreeModel[] = SPECIES.map(buildModel);
