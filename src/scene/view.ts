import { Frustum, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';

/**
 * Что сейчас видит камера. По этому решению лес, трава и кусты отдают видеокарте
 * только то, что попадает в кадр, и пересобирают списки, только когда камера сдвинулась.
 */

/** Насколько камера может сдвинуться и повернуться, прежде чем списки пересоберутся. */
const MOVE_STEP = 0.7;
const TURN_STEP = 0.045;
/** Запас по краям кадра, градусы: пока списки старые, пустоты по краям не видно. */
const EXTRA_FOV = 8;

export const view = {
  x: 0, y: 0, z: 0,
  /** Растёт при каждом заметном движении камеры. */
  stamp: 0,
};

const frustum = new Frustum();
const wide = new PerspectiveCamera();
const projection = new Matrix4();
const lastPosition = new Vector3(Infinity, 0, 0);
const lastRotation = new Quaternion();
let lastLens = 0;
/** Четыре боковые плоскости кадра: [nx, ny, nz, d] подряд. */
const planes = new Float32Array(16);

/** Вызывается раз в кадр, сразу после того как камера встала на место. */
export function updateView(camera: PerspectiveCamera): void {
  const lens = camera.fov + camera.aspect * 100;
  const still =
    lastPosition.distanceTo(camera.position) < MOVE_STEP &&
    lastRotation.angleTo(camera.quaternion) < TURN_STEP &&
    Math.abs(lens - lastLens) < 0.8;
  if (still) return;
  lastPosition.copy(camera.position);
  lastRotation.copy(camera.quaternion);
  lastLens = lens;

  wide.copy(camera, false);
  wide.fov = camera.fov + EXTRA_FOV;
  wide.updateProjectionMatrix();
  wide.updateMatrixWorld(true);
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse));
  for (let i = 0; i < 4; i++) {
    const { normal, constant } = frustum.planes[i]!;
    planes.set([normal.x, normal.y, normal.z, constant], i * 4);
  }
  view.x = camera.position.x;
  view.y = camera.position.y;
  view.z = camera.position.z;
  view.stamp++;
}

/** Видна ли в кадре сфера. */
export function isInView(x: number, y: number, z: number, radius: number): boolean {
  const reach = -radius - MOVE_STEP;
  for (let i = 0; i < 16; i += 4) {
    if (planes[i]! * x + planes[i + 1]! * y + planes[i + 2]! * z + planes[i + 3]! < reach) return false;
  }
  return true;
}
