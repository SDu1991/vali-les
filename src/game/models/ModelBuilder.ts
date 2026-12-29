import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SOLID_UV, leafRect, type LeafKind } from './leafAtlas.ts';

export const UP = new THREE.Vector3(0, 1, 0);
const UNIT = new THREE.Vector3(1, 1, 1);
const LEAF_GAIN = 1.55;

/** Матрица «сдвиг + поворот + масштаб». */
export function transform(
  x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, scale: THREE.Vector3 = UNIT,
): THREE.Matrix4 {
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rotation, scale);
}

/**
 * Сглаживает форму: склеивает вершины в одной точке и усредняет их нормали.
 * Нужно после того, как мы помяли или вытянули готовую фигуру.
 */
export function smoothShape(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const source = shape.getAttribute('position');
  const oldIndex = shape.index;
  const corners = oldIndex ? oldIndex.count : source.count;
  // Ключ точки это её координаты с точностью до миллиметра, упакованные в одно число.
  const pack = (value: number): number => Math.round(value * 1000) + 40000;
  const numbers = new Map<number, number>();
  const positions: number[] = [];
  const index = new Uint32Array(corners);
  for (let i = 0; i < corners; i++) {
    const k = oldIndex ? oldIndex.getX(i) : i;
    const x = source.getX(k);
    const y = source.getY(k);
    const z = source.getZ(k);
    const key = (pack(x) * 80001 + pack(y)) * 80001 + pack(z);
    let number = numbers.get(key);
    if (number === undefined) {
      number = positions.length / 3;
      numbers.set(key, number);
      positions.push(x, y, z);
    }
    index[i] = number;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setIndex(new THREE.BufferAttribute(index, 1));
  merged.computeVertexNormals();
  return merged;
}

/** Цилиндр со скруглёнными краями: у предметов в мультфильме не бывает острых кромок. */
export function roundedCylinder(
  top: number, bottom: number, height: number, sides = 20,
): THREE.BufferGeometry {
  const bevel = Math.min(top || bottom, bottom || top, height) * 0.22;
  const half = height / 2;
  const profile: [number, number][] = [[0, -half]];
  const edge = (radius: number, y: number, direction: 1 | -1): [number, number][] => {
    const b = Math.min(bevel, radius);
    // Три точки по дуге между торцом и боком.
    return [0, 0.5, 1].map((t) => {
      const angle = (t * Math.PI) / 2;
      return [radius - b + Math.sin(angle) * b, y + direction * (b - Math.cos(angle) * b)];
    });
  };
  profile.push([Math.max(0, bottom - bevel * 1.6), -half], ...edge(bottom, -half, 1));
  profile.push(...edge(top, half, -1).reverse(), [Math.max(0, top - bevel * 1.6), half], [0, half]);
  return new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides);
}

/** Цвет: число 0xRRGGBB, готовый Color или функция от точки на поверхности. */
export type Paint =
  | number
  | THREE.Color
  | ((x: number, y: number, z: number) => THREE.Color);

/**
 * Собирает модель из простых фигур в одну геометрию.
 * Цвет хранится прямо в вершинах, поэтому всему двору хватает одного материала,
 * а между вершинами цвет плавно перетекает.
 */
export class ModelBuilder {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private bark: number[] = [];

  /**
   * leaves: модель пользуется картинкой с листьями.
   * bark: у поверхности есть кора. Число это количество мха от 0 до 1, null значит «гладкая».
   */
  constructor(private readonly options: { leaves?: boolean; bark?: boolean } = {}) {}

  /** Количество мха на следующих деталях или null, если у них нет коры. */
  mossiness: number | null = null;

  /** Плоская веточка из картинки с листьями. Выгибается вниз под своим весом. */
  sprig(
    kind: LeafKind, base: THREE.Vector3, direction: THREE.Vector3, facing: THREE.Vector3,
    size: { length: number; width: number; droop?: number; segments?: number },
    normal: THREE.Vector3, paint: (t: number) => THREE.Color,
  ): this {
    const { length, width, droop = 0, segments = 1 } = size;
    const rect = leafRect(kind);
    const side = new THREE.Vector3().crossVectors(direction, facing).normalize().multiplyScalar(width / 2);
    const point = (t: number, edge: number): THREE.Vector3 =>
      base.clone().addScaledVector(direction, length * t).addScaledVector(side, edge)
        .setY(base.y + direction.y * length * t + side.y * edge - droop * t * t);
    for (let i = 0; i < segments; i++) {
      const t0 = i / segments;
      const t1 = (i + 1) / segments;
      for (const [t, edge] of [[t0, -1], [t0, 1], [t1, -1], [t1, -1], [t0, 1], [t1, 1]] as const) {
        const p = point(t, edge);
        const c = paint(t);
        this.positions.push(p.x, p.y, p.z);
        this.normals.push(normal.x, normal.y, normal.z);
        // Картинка листьев серая, поэтому цвет вершин берём с запасом яркости.
        this.colors.push(c.r * LEAF_GAIN, c.g * LEAF_GAIN, c.b * LEAF_GAIN);
        this.uvs.push(edge < 0 ? rect.left : rect.right, rect.base + (rect.tip - rect.base) * t);
      }
    }
    return this;
  }

  /** jitter слегка меняет яркость всей детали, чтобы одинаковые доски не сливались. */
  add(shape: THREE.BufferGeometry, matrix: THREE.Matrix4 | null, paint: Paint, jitter = 0.05): this {
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (matrix) geometry.applyMatrix4(matrix);
    const p = geometry.getAttribute('position');
    const n = geometry.getAttribute('normal');
    const solid = typeof paint === 'function' ? null : new THREE.Color(paint);
    const shade = 1 + (Math.random() - 0.5) * 2 * jitter;

    for (let i = 0; i < p.count; i++) {
      const color = solid ?? (paint as (x: number, y: number, z: number) => THREE.Color)(
        p.getX(i), p.getY(i), p.getZ(i),
      );
      this.positions.push(p.getX(i), p.getY(i), p.getZ(i));
      this.normals.push(n.getX(i), n.getY(i), n.getZ(i));
      this.colors.push(color.r * shade, color.g * shade, color.b * shade);
      if (this.options.leaves) this.uvs.push(...SOLID_UV);
      if (this.options.bark) this.bark.push(this.mossiness === null ? 0 : 1 + this.mossiness);
    }
    return this;
  }

  /** Коробка со скруглёнными углами. */
  box(
    size: [number, number, number], position: [number, number, number], paint: Paint,
    rotation: [number, number, number] = [0, 0, 0], jitter?: number,
  ): this {
    const radius = Math.min(0.14, Math.min(...size) * 0.32);
    return this.add(
      new RoundedBoxGeometry(...size, 2, radius), transform(...position, ...rotation), paint, jitter,
    );
  }

  cylinder(
    radii: number | [top: number, bottom: number], height: number,
    position: [number, number, number], paint: Paint,
    rotation: [number, number, number] = [0, 0, 0], sides = 20, jitter?: number,
  ): this {
    const [top, bottom] = typeof radii === 'number' ? [radii, radii] : radii;
    return this.add(
      roundedCylinder(top, bottom, height, sides), transform(...position, ...rotation), paint, jitter,
    );
  }

  /** Шар, который можно сплющить или вытянуть. */
  ball(
    radius: number, position: [number, number, number], paint: Paint,
    scale: [number, number, number] = [1, 1, 1], rotation: [number, number, number] = [0, 0, 0],
  ): this {
    const matrix = transform(...position, ...rotation, new THREE.Vector3(...scale));
    // Маленьким шарикам хватает меньше полигонов.
    const detail = radius < 0.03 ? 8 : radius < 0.09 ? 13 : 22;
    return this.add(new THREE.SphereGeometry(radius, detail, Math.round(detail * 0.7)), matrix, paint);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    if (this.options.leaves) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    if (this.options.bark) geometry.setAttribute('aBark', new THREE.Float32BufferAttribute(this.bark, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
