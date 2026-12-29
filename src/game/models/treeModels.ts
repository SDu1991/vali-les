import * as THREE from 'three';
import { SPECIES, type Species } from '../../data/species.ts';
import { TAU, clamp, noise, seededRandom, smoothstep } from '../core/math.ts';
import { ModelBuilder, UP, smoothShape, transform } from './ModelBuilder.ts';

/** Готовые цвета и модели одной породы. */
export interface TreeModel {
  colors: WoodColors;
  /** Только крона: нужна, когда ствол уже рубят и он рисуется отдельно. */
  crown: THREE.BufferGeometry;
  /** Дерево целиком: вблизи, на среднем расстоянии и вдали. */
  near: THREE.BufferGeometry;
  middle: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
}

export interface WoodColors {
  bark: THREE.Color;
  barkDark: THREE.Color;
  birchMark: THREE.Color;
  wood: THREE.Color;
  heartwood: THREE.Color;
}

/** Сколько полигонов тратить на дерево в зависимости от расстояния. */
interface Detail {
  /** Подробность шаров листвы: 20 × (n + 1)² треугольников. */
  blob: number;
  /** Сторон у яруса хвои и его профиль: [доля радиуса, доля высоты]. */
  tierSides: number;
  tierProfile: [number, number][];
  branchSides: number;
  trunkSides: number;
  /** Через сколько метров по высоте ставить кольца ствола. */
  trunkStep: number;
}

const NEAR: Detail = {
  blob: 3, tierSides: 28, branchSides: 9, trunkSides: 20, trunkStep: 0.4,
  tierProfile: [
    [0, 1], [0.1, 0.94], [0.3, 0.68], [0.55, 0.4], [0.8, 0.17], [0.96, 0.03], [1, -0.03],
    [0.94, -0.07], [0.7, 0.02], [0.35, 0.12], [0, 0.15],
  ],
};
const MIDDLE: Detail = {
  blob: 2, tierSides: 15, branchSides: 5, trunkSides: 10, trunkStep: 1,
  tierProfile: [[0, 1], [0.3, 0.68], [0.75, 0.21], [1, -0.03], [0.7, 0.02], [0, 0.15]],
};
const FAR: Detail = {
  blob: 1, tierSides: 9, branchSides: 3, trunkSides: 6, trunkStep: 3,
  tierProfile: [[0, 1], [0.5, 0.44], [1, -0.03], [0, 0.12]],
};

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

function makeColors(sp: Species): WoodColors {
  return {
    bark: new THREE.Color(sp.barkColor),
    barkDark: new THREE.Color(sp.barkColor).multiplyScalar(0.78),
    birchMark: new THREE.Color(0x5b5350),
    wood: new THREE.Color(sp.woodColor),
    // Сердцевина цвета карамели: вырез хорошо виден даже на белой берёзе.
    heartwood: new THREE.Color(sp.woodColor).multiply(new THREE.Color(0xf6d2a8)),
  };
}

/** Цвет коры в точке: мягкие продольные полосы, у берёзы тёмные чёрточки. */
export function barkColor(sp: Species, colors: WoodColors, y: number, angle: number): THREE.Color {
  const x = Math.cos(angle);
  const z = Math.sin(angle);
  const color = colors.bark.clone();
  if (sp.birchBark) {
    // Вытянутый по кругу шум: отметины получаются широкие и низкие.
    const mark = noise(x * 1.5 + 20 + y * 0.4, z * 1.5 + y * 4.6 + 40);
    color.lerp(colors.birchMark, smoothstep(0.66, 0.76, mark) * 0.9);
    return color.lerp(colors.birchMark, 0.75 * (1 - smoothstep(0.02, 0.35, y)));
  }
  const streak = noise(x * 3.4 + 20, z * 3.4 + y * 0.55 + 40);
  color.lerp(colors.barkDark, smoothstep(0.35, 0.75, streak));
  // У земли кора темнее.
  return color.multiplyScalar(0.86 + 0.14 * smoothstep(0, 0.9, y));
}

/** Цвет среза: светлая древесина с годовыми кольцами. t это доля радиуса. */
export function ringColor(colors: WoodColors, t: number): THREE.Color {
  const rings = 0.5 + 0.5 * Math.cos(t * TAU * 5);
  const depth = 0.35 * rings + 0.55 * (1 - smoothstep(0.1, 0.55, t));
  return colors.wood.clone().lerp(colors.heartwood, clamp(depth, 0, 1));
}

/** Строит крону. */
function buildCrown(sp: Species, builder: ModelBuilder, detail: Detail): void {
  const random = seededRandom(sp.name.length * 77 + sp.logWeight);
  const leaves = sp.leafColors.map((c) => new THREE.Color(c));
  const leaf = (): THREE.Color => leaves[Math.floor(random() * leaves.length)]!.clone();
  const H = sp.height;
  const W = sp.crownWidth;
  const R = sp.radius;

  /** Пышный комок листвы: шар с мягкими буграми, сверху светлее, снизу темнее. */
  const blob = (x: number, y: number, z: number, size: number, squash: number): void => {
    const shape = new THREE.IcosahedronGeometry(size, detail.blob);
    const p = shape.getAttribute('position');
    const phase = random() * 20;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).divideScalar(size);
      const bumps =
        Math.sin(v.x * 4.2 + phase) * Math.sin(v.y * 4.6 + phase * 1.7) * Math.sin(v.z * 4.4 - phase) +
        // Мелкие бугры видны только вблизи, на грубой модели они выглядели бы гранями.
        (detail === NEAR ? 0.45 : 0) *
          Math.sin(v.x * 8 - phase) * Math.sin(v.z * 8 + phase) * Math.cos(v.y * 7);
      v.multiplyScalar(size * (1 + bumps * (detail === NEAR ? 0.13 : 0.08)));
      p.setXYZ(i, v.x, v.y * squash, v.z);
    }
    const color = leaf();
    const shade = color.clone().multiplyScalar(0.74).lerp(new THREE.Color(0x6f86a8), 0.1);
    const light = color.clone().lerp(new THREE.Color(0xfff6cf), 0.28);
    const half = size * squash;
    builder.add(smoothShape(shape), transform(x, y, z), (_x, py) => {
      const t = clamp((py - y + half) / (2 * half), 0, 1);
      return t < 0.55
        ? shade.clone().lerp(color, smoothstep(0, 0.55, t))
        : color.clone().lerp(light, smoothstep(0.55, 1, t));
    }, 0.04);
  };

  /** Ярус хвои: юбочка с волнистым краем, который загибается вниз. */
  const tier = (y: number, radius: number, height: number, snowy = false): void => {
    // LatheGeometry ждёт точки снизу вверх, иначе фигура вывернется наизнанку.
    const profile = detail.tierProfile
      .map(([r, h]) => new THREE.Vector2(r * radius, h * height))
      .reverse();
    const shape = new THREE.LatheGeometry(profile, detail.tierSides);
    const p = shape.getAttribute('position');
    const waves = 7 + Math.floor(random() * 3);
    const phase = random() * TAU;
    for (let i = 0; i < p.count; i++) {
      const r = Math.hypot(p.getX(i), p.getZ(i)) / radius;
      const angle = Math.atan2(p.getZ(i), p.getX(i));
      const wave = Math.cos(angle * waves + phase) * r * r;
      const k = 1 + wave * 0.1;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) - wave * height * 0.07, p.getZ(i) * k);
    }
    const color = leaf();
    const shade = color.clone().multiplyScalar(0.7);
    const light = color.clone().lerp(new THREE.Color(0xf4ffd9), 0.26);
    const snow = new THREE.Color(0xfbfdff);
    builder.add(smoothShape(shape), transform(0, y, 0, 0, random() * 6), (px, py, pz) => {
      const h = (py - y) / height;
      const r = Math.hypot(px, pz) / radius;
      const base = h < 0.12 && r < 0.9 ? shade.clone() : shade.clone().lerp(light, smoothstep(0, 1, 0.35 + r * 0.55));
      if (!snowy) return base;
      const patch = noise(px * 1.3 + 30, pz * 1.3 + y + 30);
      return base.lerp(snow, smoothstep(0.32, 0.6, patch + h * 0.5) * (h > 0.02 ? 1 : 0));
    }, 0.04);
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
    const shape = new THREE.CylinderGeometry(thickness * 0.35, thickness, length, detail.branchSides);
    builder.add(shape, matrix, sp.barkColor);
  };

  switch (sp.shape) {
    case 'broad':
      for (let i = 0; i < 4; i++) branch(H * (0.38 + i * 0.07), i * 1.7, W * 1.1, R * 0.36, 0.8);
      blob(0, H * 0.83, 0, W * 0.95, 1);
      blob(W * 0.15, H * 0.95, -W * 0.1, W * 0.6, 0.9);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.257 + random() * 0.6;
        const y = H * (0.6 + random() * 0.15);
        blob(Math.cos(a) * W * 0.64, y, Math.sin(a) * W * 0.64, W * (0.6 + random() * 0.16), 0.88);
      }
      break;
    case 'pine':
      for (let i = 0; i < 5; i++) branch(H * (0.58 + i * 0.06), i * 2.1, W, R * 0.3, 0.45);
      blob(0, H * 0.94, 0, W * 0.78, 0.66);
      for (let i = 0; i < 5; i++) {
        const a = i * 1.8 + random();
        blob(Math.cos(a) * W * 0.7, H * (0.67 + i * 0.05), Math.sin(a) * W * 0.7, W * 0.64, 0.55);
      }
      break;
    case 'conifer':
      for (let i = 0; i < 7; i++) {
        const k = i / 7;
        tier(H * (0.15 + k * 0.72), W * (1 - k * 0.8), H * 0.25, sp.snowy);
      }
      break;
    case 'larch':
      for (let i = 0; i < 8; i++) {
        const k = i / 8;
        tier(H * (0.22 + k * 0.67), W * (1 - k * 0.78) * (i & 1 ? 0.84 : 1), H * 0.17);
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
        blob(Math.cos(a) * reach * 0.7, y, Math.sin(a) * reach * 0.7, W * (0.62 - k * 0.2), 0.66);
      }
      blob(0, H * 0.99, 0, W * 0.5, 1.3);
      break;
    case 'grandpa':
      for (let i = 0; i < 8; i++) {
        branch(H * (0.3 + i * 0.045), i * 2.48, W * 1.05, R * 0.36, 0.5 + i * 0.05);
      }
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698;
        blob(Math.cos(a) * W * 0.72, H * (0.6 + (i & 1) * 0.09), Math.sin(a) * W * 0.72, W * 0.42, 0.72);
      }
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.5;
        blob(Math.cos(a) * W * 0.32, H * 0.82, Math.sin(a) * W * 0.32, W * 0.42, 0.78);
      }
      blob(0, H * 0.95, 0, W * 0.36, 0.85);
      break;
  }
}

/** Гладкий ствол целого дерева. */
function buildTrunk(sp: Species, colors: WoodColors, builder: ModelBuilder, detail: Detail): void {
  const top = trunkTop(sp);
  const sides = detail.trunkSides;
  const levels = [0, 0.2, 0.45];
  // Берёзе нужны частые кольца, иначе чёрточки на коре размажутся.
  const step = sp.birchBark ? detail.trunkStep * 0.35 : detail.trunkStep;
  for (let y = 0.7; y < top - step * 0.5; y += step) levels.push(y);
  levels.push(top);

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
  builder.add(smoothShape(shape), null, (x, y, z) => barkColor(sp, colors, y, Math.atan2(z, x)), 0.03);
}

function buildModel(sp: Species): TreeModel {
  const colors = makeColors(sp);
  const whole = (detail: Detail): THREE.BufferGeometry => {
    const builder = new ModelBuilder();
    buildCrown(sp, builder, detail);
    buildTrunk(sp, colors, builder, detail);
    return builder.build();
  };
  const crown = new ModelBuilder();
  buildCrown(sp, crown, NEAR);
  return {
    colors, crown: crown.build(), near: whole(NEAR), middle: whole(MIDDLE), far: whole(FAR),
  };
}

export const TREE_MODELS: TreeModel[] = SPECIES.map(buildModel);
