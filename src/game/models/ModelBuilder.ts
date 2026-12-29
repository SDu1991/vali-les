import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const UP = new THREE.Vector3(0, 1, 0);
const UNIT = new THREE.Vector3(1, 1, 1);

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
  for (const name of Object.keys(shape.attributes)) {
    if (name !== 'position') shape.deleteAttribute(name);
  }
  const merged = mergeVertices(shape, 1e-3);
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
    geometry.computeBoundingSphere();
    return geometry;
  }
}
