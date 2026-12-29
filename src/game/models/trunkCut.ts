import * as THREE from 'three';
import { SPECIES } from '../../data/species.ts';
import { TAU, clamp, hash2, lerp } from '../core/math.ts';
import type { Tree } from '../world/forest.ts';
import { TREE_MODELS, barkColor, trunkRadius, trunkTop } from './treeModels.ts';

/**
 * Ствол, который можно вырубать в любом месте.
 *
 * Ствол это стопка колец (levels), в каждом кольце 16 точек со своим радиусом.
 * Удар уменьшает радиусы точек со стороны игрока, и в стволе появляется настоящий вырез.
 */

const SIDES = 16;
const angleOf = (side: number): number => (side / SIDES) * TAU;

export interface TrunkCut {
  levels: number[];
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
  for (let y = 0.36; y < top; y += giant ? 0.12 : 0.085) levels.push(y);
  const end = trunkTop(sp) * tree.scale;
  for (let k = 1; k <= 4; k++) levels.push(lerp(top, end, k / 4));

  const original = levels.map((y) => trunkRadius(sp, y / tree.scale) * tree.scale);
  const vertexCount = (levels.length - 1) * SIDES * 6;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, end / 2, 0), end);

  const cut: TrunkCut = {
    levels,
    original,
    radii: original.map((r) => new Float32Array(SIDES).fill(r)),
    progress: 0,
    cutHeight: 0,
    geometry,
  };
  refreshGeometry(tree, cut);
  return cut;
}

/** Записывает боковую поверхность между уровнями from и to в массивы вершин и цветов. */
function writeWall(
  tree: Tree, cut: TrunkCut, from: number, to: number, positions: Float32Array, colors: Float32Array,
): void {
  const sp = SPECIES[tree.species]!;
  const palette = TREE_MODELS[tree.species]!.colors;
  const color = new THREE.Color();
  let vertex = 0;
  for (let j = from; j < to; j++) {
    const low = cut.levels[j]!;
    const high = cut.levels[j + 1]!;
    for (let side = 0; side < SIDES; side++) {
      const next = (side + 1) % SIDES;
      const a1 = angleOf(side);
      const a2 = angleOf(side + 1);
      const r1 = cut.radii[j]![side]!;
      const r2 = cut.radii[j]![next]!;
      const r3 = cut.radii[j + 1]![side]!;
      const r4 = cut.radii[j + 1]![next]!;
      const p1 = [Math.cos(a1) * r1, low, Math.sin(a1) * r1];
      const p2 = [Math.cos(a2) * r2, low, Math.sin(a2) * r2];
      const p3 = [Math.cos(a1) * r3, high, Math.sin(a1) * r3];
      const p4 = [Math.cos(a2) * r4, high, Math.sin(a2) * r4];
      positions.set([...p1, ...p3, ...p2, ...p2, ...p3, ...p4], vertex * 3);

      // Нетронутое место красим корой, вырез древесиной, самую глубину сердцевиной.
      const intact = (r1 + r2 + r3 + r4) / (2 * (cut.original[j]! + cut.original[j + 1]!));
      if (intact > 0.965) color.copy(barkColor(sp, palette, low / tree.scale, a1));
      else color.copy(intact < 0.4 ? palette.heartwood : palette.wood);
      color.multiplyScalar(0.93 + hash2(j * 31 + side, tree.id) * 0.14);
      for (let k = 0; k < 6; k++) colors.set([color.r, color.g, color.b], (vertex + k) * 3);
      vertex += 6;
    }
  }
}

export function refreshGeometry(tree: Tree, cut: TrunkCut): void {
  const position = cut.geometry.getAttribute('position');
  const color = cut.geometry.getAttribute('color');
  writeWall(
    tree, cut, 0, cut.levels.length - 1,
    position.array as Float32Array, color.array as Float32Array,
  );
  position.needsUpdate = true;
  color.needsUpdate = true;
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
  for (let j = 3; j < levels.length - 4; j++) {
    if (Math.abs(levels[j]! - aimed) < Math.abs(levels[row]! - aimed)) row = j;
  }
  cut.cutHeight = levels[row]!;

  const side = Math.round((((angle + TAU) % TAU) / TAU) * SIDES) % SIDES;
  const alreadyCut = original[row]! - radii[row]![side]!;
  const newDepth = Math.min(alreadyCut + depth, 0.97 * original[row]!);
  // Топор делает клин, пила узкую щель.
  const halfHeight = isSaw ? 0.1 : 0.13 + newDepth * (tree.radius > 0.8 ? 0.35 : 0.6);

  let progress = 0;
  for (let j = 2; j < levels.length - 4; j++) {
    const falloff = 1 - Math.abs(levels[j]! - cut.cutHeight) / halfHeight;
    if (falloff <= 0) continue;
    const rowDepth = newDepth * (isSaw ? 1 : falloff);
    const ring = radii[j]!;
    const base = original[j]!;
    let area = 0;
    for (let k = 0; k < SIDES; k++) {
      // Плоский срез: чем дальше точка в сторону от удара, тем меньше с неё снимается.
      const facing = Math.cos(angleOf(k) - angle);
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
  for (let j = 3; j < cut.levels.length - 4; j++) {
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
  const count = (to - from) * SIDES * 6;
  const wallPositions = new Float32Array(count * 3);
  const wallColors = new Float32Array(count * 3);
  writeWall(tree, cut, from, to, wallPositions, wallColors);
  const positions = [...wallPositions];
  const colors = [...wallColors];
  const { wood, heartwood } = TREE_MODELS[tree.species]!.colors;

  const addCap = (level: number, faceUp: boolean): void => {
    const y = cut.levels[level]!;
    const point = (side: number, part: number): number[] => {
      const r = cut.radii[level]![side % SIDES]! * part;
      return [Math.cos(angleOf(side)) * r, y, Math.sin(angleOf(side)) * r];
    };
    for (let side = 0; side < SIDES; side++) {
      for (const [inner, outer, color] of [[0, 0.55, heartwood], [0.55, 1, wood]] as const) {
        const a = point(side, inner);
        const b = point(side + 1, inner);
        const c = point(side, outer);
        const d = point(side + 1, outer);
        positions.push(...(faceUp ? [a, b, c, b, d, c] : [a, c, b, b, c, d]).flat());
        for (let k = 0; k < 6; k++) colors.push(color.r, color.g, color.b);
      }
    }
  };
  if (capTop) addCap(to, true);
  if (capBottom) addCap(from, false);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
