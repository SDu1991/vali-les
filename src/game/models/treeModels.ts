import * as THREE from 'three';
import { SPECIES, type Species } from '../../data/species.ts';
import { TAU, clamp, noise, seededRandom, smoothstep } from '../core/math.ts';
import { LEAF, type LeafKind } from './leafAtlas.ts';
import { ModelBuilder, UP, smoothShape, transform } from './ModelBuilder.ts';

/** Дерево на одном расстоянии: ствол с ветками и листва рисуются разными материалами. */
export interface TreeShape {
  wood: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry | null;
}

/** Готовые цвета и модели одной породы. */
export interface TreeModel {
  colors: WoodColors;
  /** Сколько мха на коре, 0…1. */
  moss: number;
  /** Крона без ствола: нужна, когда ствол уже рубят и он рисуется отдельно. */
  crown: TreeShape;
  roots: THREE.BufferGeometry;
  /** Корни попроще для старых пней. */
  simpleRoots: THREE.BufferGeometry;
  near: TreeShape;
  middle: TreeShape;
  far: TreeShape;
}

export interface WoodColors {
  bark: THREE.Color;
  barkDark: THREE.Color;
  birchMark: THREE.Color;
  wood: THREE.Color;
  heartwood: THREE.Color;
}

/** Сколько деталей рисовать в зависимости от расстояния. */
interface Detail {
  /** Веточек с листьями на одном комке кроны, 0 значит «просто гладкий шар». */
  sprigs: number;
  sprigSize: number;
  /** Подробность шара в середине комка: 20 × (n + 1)² треугольников. */
  core: number;
  /** Ярусов еловых лап, лап в ярусе и изгибов у каждой. */
  whorls: number;
  boughs: number;
  boughSegments: number;
  branchSides: number;
  /** Мелкие веточки на толстых ветках. */
  twigs: boolean;
  trunkSides: number;
  /** Через сколько метров по высоте ставить кольца ствола. */
  trunkStep: number;
}

const NEAR: Detail = {
  sprigs: 58, sprigSize: 0.66, core: 2, whorls: 24, boughs: 9, boughSegments: 3,
  branchSides: 8, twigs: true, trunkSides: 18, trunkStep: 0.45,
};
const MIDDLE: Detail = {
  sprigs: 18, sprigSize: 0.95, core: 1, whorls: 15, boughs: 7, boughSegments: 1,
  branchSides: 5, twigs: false, trunkSides: 10, trunkStep: 1,
};
const FAR: Detail = {
  sprigs: 6, sprigSize: 1.25, core: 1, whorls: 9, boughs: 5, boughSegments: 1,
  branchSides: 3, twigs: false, trunkSides: 6, trunkStep: 3,
};

const LEAF_OF: Partial<Record<string, LeafKind>> = {
  maple: LEAF.maple, oak: LEAF.oak, grandpa: LEAF.oak, ash: LEAF.pointed, alder: LEAF.pointed,
  pine: LEAF.pine, sequoia: LEAF.pine,
};
/** Мох: много в топи и дубраве, почти нет на берёзе. */
const MOSS_OF: Partial<Record<string, number>> = {
  aspen: 0.35, birch: 0.12, alder: 0.9, pine: 0.4, spruce: 0.55, maple: 0.6, ash: 0.55,
  larch: 0.45, oak: 0.95, cedar: 0.6, bogOak: 0.7, sequoia: 0.6, grandpa: 1,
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

/** Строит крону: ветки уходят в wood, листва в leaves. */
function buildCrown(sp: Species, wood: ModelBuilder, leaves: ModelBuilder, detail: Detail): void {
  const random = seededRandom(sp.name.length * 77 + sp.logWeight);
  const palette = sp.leafColors.map((c) => new THREE.Color(c));
  const leaf = (): THREE.Color => palette[Math.floor(random() * palette.length)]!.clone();
  const kind = LEAF_OF[sp.id] ?? LEAF.small;
  const H = sp.height;
  const W = sp.crownWidth;
  const R = sp.radius;
  const sunny = new THREE.Color(0xfff0b8);
  const cool = new THREE.Color(0x51707c);

  /** Комок листвы: тёмная середина, а снаружи веточки с настоящими листьями. */
  const blob = (x: number, y: number, z: number, size: number, squash: number): void => {
    const center = new THREE.Vector3(x, y, z);
    const base = leaf();
    const tone = (height: number, random01: number): THREE.Color => {
      const t = clamp(height * 0.5 + 0.5, 0, 1);
      const color = base.clone().multiplyScalar(0.62 + t * 0.42);
      color.lerp(cool, (1 - t) * 0.16).lerp(sunny, smoothstep(0.6, 1, t) * 0.2);
      return color.multiplyScalar(0.88 + random01 * 0.26);
    };
    const inner = detail.sprigs > 8 ? 0.8 : 0.96;
    const core = new THREE.IcosahedronGeometry(size * inner, detail.core);
    core.scale(1, squash, 1);
    leaves.add(
      smoothShape(core), transform(x, y, z),
      (_x, py) => tone((py - y) / (size * squash), 0.3).multiplyScalar(detail.sprigs > 8 ? 0.7 : 0.94), 0.04,
    );
    for (let i = 0; i < detail.sprigs; i++) {
      // Спираль Фибоначчи раскладывает веточки по шару равномерно.
      const h = 1 - (2 * (i + 0.5)) / detail.sprigs;
      const a = i * 2.39996 + random() * 0.7;
      const flat = Math.sqrt(1 - h * h);
      const out = new THREE.Vector3(Math.cos(a) * flat, h, Math.sin(a) * flat);
      const direction = out.clone().add(
        new THREE.Vector3(random() - 0.5, random() * 0.5 - 0.35, random() - 0.5).multiplyScalar(1.1),
      ).normalize();
      const length = Math.min(1.5, size * detail.sprigSize) * (0.8 + random() * 0.45);
      const start = center.clone().add(out.clone().multiply(new THREE.Vector3(1, squash, 1)).multiplyScalar(size * 0.62));
      const facing = new THREE.Vector3(random() - 0.5, random() - 0.2, random() - 0.5).add(out).normalize();
      const color = tone(h, random());
      leaves.sprig(
        kind, start, direction, facing, { length, width: length * 0.95, droop: length * 0.14 },
        out, (t) => color.clone().multiplyScalar(0.8 + t * 0.26),
      );
    }
  };

  /** Ель и лиственница: ярусы пушистых лап, свисающих под своим весом. */
  const conifer = (from: number, to: number, width: number, droop: number, snowy = false): void => {
    const snow = new THREE.Color(0xfbfdff);
    for (let i = 0; i < detail.whorls; i++) {
      const t = i / (detail.whorls - 1);
      const y = H * (from + (to - from) * t);
      const reach = width * Math.pow(1 - t, 0.82) + 0.22;
      const count = Math.max(4, Math.round(detail.boughs * (1 - t * 0.35)));
      const base = leaf();
      for (let k = 0; k < count; k++) {
        const a = (k / count) * TAU + i * 1.9 + random() * 0.4;
        const length = reach * (0.7 + random() * 0.45);
        const lift = (random() - 0.5) * H * 0.045;
        const direction = new THREE.Vector3(Math.cos(a), 0.12 + t * 0.55, Math.sin(a)).normalize();
        const normal = new THREE.Vector3(Math.cos(a) * 0.55, 0.85, Math.sin(a) * 0.55).normalize();
        const color = base.clone().multiplyScalar(0.72 + t * 0.26 + random() * 0.14);
        const white = snowy ? 0.45 + random() * 0.5 : 0;
        const fan = detail.boughSegments > 1 ? 1 : 1.3;
        const needles = (u: number): THREE.Color =>
          color.clone().multiplyScalar(0.62 + u * 0.5).lerp(sunny, u * 0.12).lerp(snow, white * smoothstep(0.15, 0.8, u));
        const start = new THREE.Vector3(0, y + lift, 0);
        const size = { length, width: length * fan, droop: length * droop * (1 - t * 0.6), segments: detail.boughSegments };
        leaves.sprig(LEAF.bough, start, direction, UP, size, normal, needles);
        // Вторая лапа стоит ребром: без неё сбоку дерево казалось бы стопкой блинов.
        const sideways = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
        leaves.sprig(
          LEAF.bough, start.clone().setY(start.y - length * 0.06), direction, sideways,
          { ...size, length: length * 0.94, width: Math.min(length * 0.75, H * 0.13) }, normal,
          (u) => needles(u).multiplyScalar(0.84),
        );
      }
    }
    // Тёмная середина, чтобы дерево не просвечивало насквозь.
    const core = new THREE.ConeGeometry(width * 0.2, H * (to - from), detail.boughSegments > 1 ? 12 : 7, 3, true);
    const dark = palette[0]!.clone().multiplyScalar(0.3).lerp(new THREE.Color(sp.barkColor), 0.15);
    leaves.add(core, transform(0, H * (from + (to - from) / 2), 0), dark, 0);
  };

  const limb = (start: THREE.Vector3, direction: THREE.Vector3, length: number, thickness: number): void => {
    const matrix = new THREE.Matrix4().compose(
      start.clone().addScaledVector(direction, length / 2),
      new THREE.Quaternion().setFromUnitVectors(UP, direction), new THREE.Vector3(1, 1, 1),
    );
    const shape = new THREE.CylinderGeometry(thickness * 0.38, thickness, length, detail.branchSides, 1, true);
    wood.add(shape, matrix, sp.barkColor);
  };

  const branch = (y: number, angle: number, length: number, thickness: number, rise = 0.5): void => {
    const direction = new THREE.Vector3(Math.cos(angle), rise, Math.sin(angle)).normalize();
    const start = new THREE.Vector3(0, y, 0);
    limb(start, direction, length, thickness);
    if (!detail.twigs) return;
    for (let i = 0; i < 4; i++) {
      const at = start.clone().addScaledVector(direction, length * (0.45 + i * 0.15));
      const twist = new THREE.Vector3(random() - 0.5, 0.35 + random() * 0.4, random() - 0.5).multiplyScalar(1.7);
      limb(at, direction.clone().add(twist).normalize(), length * (0.42 - i * 0.05), thickness * 0.34);
    }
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
      conifer(0.13, 0.99, W, 0.34, sp.snowy);
      break;
    case 'larch':
      conifer(0.2, 0.99, W, 0.24);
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

/** Корни расходятся от ствола и ныряют в землю. */
function buildRoots(sp: Species, colors: WoodColors, builder: ModelBuilder, sides: number): void {
  const random = seededRandom(sp.logPrice * 13 + 7);
  const count = sp.radius > 1 ? 9 : 6;
  const r = trunkRadius(sp, 0);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + random() * 0.7;
    const reach = r * (1.5 + random() * 0.8) + 0.12;
    const bend = (random() - 0.5) * 0.9;
    const at = (distance: number, turn: number, y: number): THREE.Vector3 =>
      new THREE.Vector3(Math.cos(a + turn) * distance, y, Math.sin(a + turn) * distance);
    // У великанов корни шире, но не выше человеческого роста.
    const thickness = Math.min(0.42, r * (0.27 + random() * 0.1));
    const curve = new THREE.CatmullRomCurve3([
      at(r * 0.62, 0, Math.min(1.7, r * 1.5 + 0.08)), at(r * 0.95, 0, Math.min(0.85, r * 0.62)), at(r + reach * 0.4, bend * 0.4, thickness * 0.5),
      at(r + reach * 0.75, bend * 0.8, -0.02), at(r + reach, bend, -0.16),
    ]);
    const shape = new THREE.TubeGeometry(curve, 9, thickness, sides, false);
    // Сужаем корень к концу.
    const p = shape.getAttribute('position');
    const ring = sides + 1;
    for (let k = 0; k < p.count; k++) {
      const t = Math.floor(k / ring) / 9;
      const middle = curve.getPointAt(t);
      const k2 = 1 - t * 0.68;
      p.setXYZ(
        k, middle.x + (p.getX(k) - middle.x) * k2, middle.y + (p.getY(k) - middle.y) * k2,
        middle.z + (p.getZ(k) - middle.z) * k2,
      );
    }
    builder.add(shape, null, (x, y, z) => barkColor(sp, colors, Math.max(0.5, y + 0.5), Math.atan2(z, x)), 0.04);
  }
}

function buildModel(sp: Species): TreeModel {
  const colors = makeColors(sp);
  const moss = MOSS_OF[sp.id] ?? 0.4;
  const shape = (detail: Detail, withTrunk: boolean): TreeShape => {
    const wood = new ModelBuilder({ bark: true });
    wood.mossiness = moss;
    const leaves = new ModelBuilder({ leaves: true });
    buildCrown(sp, wood, leaves, detail);
    if (withTrunk) {
      buildTrunk(sp, colors, wood, detail);
      if (detail !== FAR) buildRoots(sp, colors, wood, detail === NEAR ? 8 : 5);
    }
    return { wood: wood.build(), leaves: sp.shape === 'dead' ? null : leaves.build() };
  };
  const roots = (sides: number): THREE.BufferGeometry => {
    const builder = new ModelBuilder({ bark: true });
    builder.mossiness = moss;
    buildRoots(sp, colors, builder, sides);
    return builder.build();
  };
  return {
    colors, moss, crown: shape(NEAR, false), roots: roots(8), simpleRoots: roots(4),
    near: shape(NEAR, true), middle: shape(MIDDLE, true), far: shape(FAR, true),
  };
}

export const TREE_MODELS: TreeModel[] = SPECIES.map(buildModel);
