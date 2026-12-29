import * as THREE from 'three';

export const UP = new THREE.Vector3(0, 1, 0);
const UNIT = new THREE.Vector3(1, 1, 1);

/** Матрица «сдвиг + поворот + масштаб». */
export function transform(
  x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, scale: THREE.Vector3 = UNIT,
): THREE.Matrix4 {
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rotation, scale);
}

/** Цвет: число 0xRRGGBB, готовый Color или функция от центра треугольника. */
export type Paint =
  | number
  | THREE.Color
  | ((x: number, y: number, z: number) => THREE.Color);

/**
 * Собирает модель из простых фигур в одну геометрию.
 * Цвет хранится прямо в вершинах, поэтому всему двору хватает одного материала.
 */
export class ModelBuilder {
  private positions: number[] = [];
  private colors: number[] = [];

  add(shape: THREE.BufferGeometry, matrix: THREE.Matrix4 | null, paint: Paint, jitter = 0.06): this {
    // У каждого треугольника свои вершины: тогда у него может быть свой цвет.
    const geometry = shape.index ? shape.toNonIndexed() : shape;
    if (matrix) geometry.applyMatrix4(matrix);
    const p = geometry.getAttribute('position').array;
    const solid = typeof paint === 'function' ? null : new THREE.Color(paint);
    const center = (i: number): number => (p[i]! + p[i + 3]! + p[i + 6]!) / 3;

    for (let i = 0; i < p.length; i += 9) {
      const color =
        solid ??
        (paint as (x: number, y: number, z: number) => THREE.Color)(center(i), center(i + 1), center(i + 2));
      // Небольшой разброс яркости делает грани живее.
      const shade = 1 + (Math.random() - 0.5) * 2 * jitter;
      for (let k = 0; k < 3; k++) {
        this.positions.push(p[i + k * 3]!, p[i + k * 3 + 1]!, p[i + k * 3 + 2]!);
        this.colors.push(color.r * shade, color.g * shade, color.b * shade);
      }
    }
    return this;
  }

  box(
    size: [number, number, number], position: [number, number, number], paint: Paint,
    rotation: [number, number, number] = [0, 0, 0], jitter?: number,
  ): this {
    return this.add(new THREE.BoxGeometry(...size), transform(...position, ...rotation), paint, jitter);
  }

  cylinder(
    radii: number | [top: number, bottom: number], height: number,
    position: [number, number, number], paint: Paint,
    rotation: [number, number, number] = [0, 0, 0], sides = 8, jitter?: number,
  ): this {
    const [top, bottom] = typeof radii === 'number' ? [radii, radii] : radii;
    return this.add(
      new THREE.CylinderGeometry(top, bottom, height, sides),
      transform(...position, ...rotation), paint, jitter,
    );
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  }
}
