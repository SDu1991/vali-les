import * as THREE from 'three';
import { SPECIES } from '../../data/species.ts';
import { TAU, clamp, lerp, smoothstep } from '../core/math.ts';
import type { Tree } from '../world/forest.ts';
import { TREE_MODELS, barkColor, ringColor, trunkRadius, trunkTop, type WoodColors } from './treeModels.ts';

/**
 * Ствол, который можно вырубать в любом месте.
 *
 * Ствол это стопка колец (levels), в каждом кольце 36 точек со своим радиусом.
 * Удар уменьшает радиусы точек со стороны игрока, и в стволе появляется настоящий вырез.
 */

const SIDES = 36;
/** На сколько полос делится торец: по ним плавно рисуются годовые кольца. */
const CAP_BANDS = 14;
const angleOf = (side: number): number => (side / SIDES) * TAU;

export interface TrunkCut {
  levels: number[];
  /** Номер последнего уровня, до которого можно достать инструментом. */
  reachable: number;
  /** radii[уровень][сторона] */
  radii: Float32Array[];
  /** Радиусы нетронутого ствола. */
  original: number[];
  /** 0 это целый ствол, 1 это пора падать. */
  progress: number;
  cutHeight: number;
  geometry: THREE.BufferGeometry;
}

export function createTrunkCut(tree: Tree): TrunkCut {
  const sp = SPECIES[tree.species]!;
  const giant = tree.radius > 0.8;
  const levels = [0, 0.14, 0.28];
  // Там, куда можно ударить, кольца стоят часто, выше редко.
  const top = giant ? 2.5 : 2.1;
  for (let y = 0.36; y < top; y += giant ? 0.1 : 0.06) levels.push(y);
  const reachable = levels.length - 1;
  const end = trunkTop(sp) * tree.scale;
  const rest = Math.max(4, Math.round((end - top) / (sp.birchBark ? 0.16 : 0.6)));
  for (let k = 1; k <= rest; k++) levels.push(lerp(top, end, k / rest));

  const original = levels.map((y) => trunkRadius(sp, y / tree.scale) * tree.scale);
  const vertexCount = (levels.length - 1) * SIDES * 6;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  geometry.setAttribute('aBark', new THREE.BufferAttribute(new Float32Array(vertexCount), 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, end / 2, 0), end);

  const cut: TrunkCut = {
    levels,
    reachable,
    original,
    radii: original.map((r) => new Float32Array(SIDES).fill(r)),
    progress: 0,
    cutHeight: 0,
    geometry,
  };
  refreshGeometry(tree, cut);
  return cut;
}

interface WallArrays {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  /** Где кора (1 плюс доля мха), а где гладкий срез (0). */
  bark: Float32Array;
}

/** Точка на поверхности ствола: уровень level, сторона side. */
function wallPoint(cut: TrunkCut, level: number, side: number, out: THREE.Vector3): THREE.Vector3 {
  const s = (side + SIDES) % SIDES;
  const r = cut.radii[level]![s]!;
  return out.set(Math.cos(angleOf(s)) * r, cut.levels[level]!, Math.sin(angleOf(s)) * r);
}

const left = new THREE.Vector3();
const right = new THREE.Vector3();
const below = new THREE.Vector3();
const above = new THREE.Vector3();

/** Нормаль считаем по соседним точкам, поэтому и кора, и вырез выглядят гладкими. */
function wallNormal(cut: TrunkCut, level: number, side: number): THREE.Vector3 {
  wallPoint(cut, level, side - 1, left);
  wallPoint(cut, level, side + 1, right);
  wallPoint(cut, Math.max(0, level - 1), side, below);
  wallPoint(cut, Math.min(cut.levels.length - 1, level + 1), side, above);
  return above.clone().sub(below).cross(right.clone().sub(left)).normalize();
}

/** Цвет внутри выреза: у коры светлый, к середине ствола теплее и темнее. */
const cutColor = (palette: WoodColors, intact: number): THREE.Color =>
  palette.wood.clone()
    .lerp(palette.heartwood, 1 - smoothstep(0.6, 0.97, intact) * 0.8)
    .multiplyScalar(0.8 + 0.2 * smoothstep(0.3, 0.95, intact));

/** Записывает боковую поверхность между уровнями from и to в массивы вершин. */
function writeWall(tree: Tree, cut: TrunkCut, from: number, to: number, arrays: WallArrays): void {
  const sp = SPECIES[tree.species]!;
  const { colors: palette, moss } = TREE_MODELS[tree.species]!;
  const point = new THREE.Vector3();

  // Сначала готовим каждую точку сетки, потом собираем из них треугольники.
  const grid = Array.from({ length: to - from + 1 }, (_, row) =>
    Array.from({ length: SIDES }, (_unused, side) => {
      const level = from + row;
      const y = cut.levels[level]!;
      const intact = cut.radii[level]![side]! / cut.original[level]!;
      return {
        position: wallPoint(cut, level, side, point).toArray(),
        normal: wallNormal(cut, level, side).toArray(),
        intact,
        wood: cutColor(palette, intact).toArray(),
        surface: intact > 0.975
          ? barkColor(sp, palette, y / tree.scale, angleOf(side)).toArray()
          : cutColor(palette, intact).toArray(),
      };
    }),
  );

  let vertex = 0;
  for (let row = 0; row < to - from; row++) {
    for (let side = 0; side < SIDES; side++) {
      const next = (side + 1) % SIDES;
      const a = grid[row]![side]!;
      const b = grid[row]![next]!;
      const c = grid[row + 1]![side]!;
      const d = grid[row + 1]![next]!;
      // Крутая ступенька выреза это целиком древесина, а пологий край плавно переходит в кору.
      const depths = [a.intact, b.intact, c.intact, d.intact];
      const isLedge = Math.max(...depths) - Math.min(...depths) > 0.24;
      for (const corner of [a, c, b, b, c, d]) {
        arrays.positions.set(corner.position, vertex * 3);
        arrays.normals.set(corner.normal, vertex * 3);
        arrays.colors.set(isLedge ? corner.wood : corner.surface, vertex * 3);
        arrays.bark[vertex] = isLedge || Math.min(...depths) < 0.975 ? 0 : 1 + moss;
        vertex++;
      }
    }
  }
}

export function refreshGeometry(tree: Tree, cut: TrunkCut): void {
  const position = cut.geometry.getAttribute('position');
  const normal = cut.geometry.getAttribute('normal');
  const color = cut.geometry.getAttribute('color');
  const bark = cut.geometry.getAttribute('aBark');
  writeWall(tree, cut, 0, cut.levels.length - 1, {
    positions: position.array as Float32Array,
    normals: normal.array as Float32Array,
    colors: color.array as Float32Array,
    bark: bark.array as Float32Array,
  });
  position.needsUpdate = normal.needsUpdate = color.needsUpdate = bark.needsUpdate = true;
}

/**
 * Вырезает кусок ствола. height и angle показывают, куда пришёлся удар,
 * depth насколько глубоко вошло лезвие в этот раз.
 */
export function carve(
  tree: Tree, cut: TrunkCut, height: number, angle: number, depth: number, isSaw: boolean,
): void {
  const { levels, radii, original } = cut;
  // Помогаем игроку: удар рядом с прежним вырезом попадает в него.
  const snap = isSaw ? 0.5 : 0.34;
  const aimed = cut.progress > 0 && Math.abs(cut.cutHeight - height) < snap ? cut.cutHeight : height;

  let row = 3;
  for (let j = 3; j < cut.reachable; j++) {
    if (Math.abs(levels[j]! - aimed) < Math.abs(levels[row]! - aimed)) row = j;
  }
  cut.cutHeight = levels[row]!;

  const side = Math.round((((angle + TAU) % TAU) / TAU) * SIDES) % SIDES;
  // Режем точно напротив точки сетки. Иначе тонкий срез проходит между точками,
  // ничего не снимает, и твёрдое дерево невозможно свалить.
  const cutAngle = angleOf(side);
  const alreadyCut = original[row]! - radii[row]![side]!;
  const newDepth = Math.min(alreadyCut + depth, 0.97 * original[row]!);
  // Топор делает клин, пила узкую щель.
  const halfHeight = isSaw ? 0.1 : 0.13 + newDepth * (tree.radius > 0.8 ? 0.35 : 0.6);

  let progress = 0;
  for (let j = 2; j < cut.reachable; j++) {
    const falloff = 1 - Math.abs(levels[j]! - cut.cutHeight) / halfHeight;
    if (falloff <= 0) continue;
    const rowDepth = newDepth * (isSaw ? 1 : falloff);
    const ring = radii[j]!;
    const base = original[j]!;
    let area = 0;
    for (let k = 0; k < SIDES; k++) {
      // Плоский срез: чем дальше точка в сторону от удара, тем меньше с неё снимается.
      const facing = Math.cos(angleOf(k) - cutAngle);
      if (facing > 0.02) ring[k] = Math.min(ring[k]!, Math.max(0.02, (base - rowDepth) / facing));
      area += ring[k]! ** 2;
    }
    const removed = 1 - area / SIDES / base ** 2;
    const through = (base - ring[side]!) / (0.93 * base);
    progress = Math.max(progress, removed / 0.4, through);
  }
  cut.progress = clamp(Math.max(cut.progress, progress), 0, 1);
  refreshGeometry(tree, cut);
}

/** Номер самого тонкого уровня: по нему ствол и ломается. */
export function thinnestLevel(cut: TrunkCut): number {
  let best = 3;
  let smallest = Infinity;
  for (let j = 3; j < cut.reachable; j++) {
    const area = cut.radii[j]!.reduce((sum, r) => sum + r * r, 0) / cut.original[j]! ** 2;
    if (area < smallest) {
      smallest = area;
      best = j;
    }
  }
  return best;
}

/** Отрезает от ствола часть между уровнями: так получаются пень и падающий верх. */
export function slicePart(
  tree: Tree, cut: TrunkCut, from: number, to: number, capTop: boolean, capBottom: boolean,
): THREE.BufferGeometry {
  const size = (to - from) * SIDES * 6 * 3;
  const wall: WallArrays = {
    positions: new Float32Array(size), normals: new Float32Array(size), colors: new Float32Array(size),
    bark: new Float32Array(size / 3),
  };
  writeWall(tree, cut, from, to, wall);
  const positions = [...wall.positions];
  const normals = [...wall.normals];
  const colors = [...wall.colors];
  const bark = [...wall.bark];
  const palette = TREE_MODELS[tree.species]!.colors;

  /** Срез с годовыми кольцами. */
  const addCap = (level: number, faceUp: boolean): void => {
    const y = cut.levels[level]!;
    const push = (side: number, part: number): void => {
      const r = cut.radii[level]![side % SIDES]! * part;
      positions.push(Math.cos(angleOf(side)) * r, y, Math.sin(angleOf(side)) * r);
      normals.push(0, faceUp ? 1 : -1, 0);
      colors.push(...ringColor(palette, part).toArray());
      bark.push(0);
    };
    for (let side = 0; side < SIDES; side++) {
      for (let band = 0; band < CAP_BANDS; band++) {
        const inner = band / CAP_BANDS;
        const outer = (band + 1) / CAP_BANDS;
        const a = [side, inner] as const;
        const b = [side + 1, inner] as const;
        const c = [side, outer] as const;
        const d = [side + 1, outer] as const;
        for (const corner of faceUp ? [a, b, c, b, d, c] : [a, c, b, b, c, d]) push(...corner);
      }
    }
  };
  if (capTop) addCap(to, true);
  if (capBottom) addCap(from, false);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aBark', new THREE.Float32BufferAttribute(bark, 1));
  return geometry;
}
