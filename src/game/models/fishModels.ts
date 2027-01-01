import * as THREE from 'three';
import type { FishId } from '../../data/fish.ts';
import { clamp, smoothstep } from '../core/math.ts';
import { ModelBuilder, type Paint } from './ModelBuilder.ts';
import { waterTime } from './waterModels.ts';

/** Модели рыб длиной 1 м, нос смотрит в сторону −z. Хвостом виляет шейдер. */

interface Look {
  /** Высота тела от головы к хвосту, доли длины. */
  shape: number[];
  /** Толщина относительно высоты. */
  width: number;
  back: number;
  side: number;
  belly: number;
  fins: number;
  /** Рисунок на боках. */
  pattern?: 'stripes' | 'spots' | 'redSpots' | 'net' | 'bars';
  mark?: number;
  /** Спинной плавник: где начинается, длина и высота. */
  dorsal: [from: number, length: number, height: number];
  tail: number;
  whiskers?: number;
  glow?: boolean;
}

const LOOKS: Record<FishId, Look> = {
  roach: { shape: [0.05, 0.13, 0.15, 0.13, 0.07, 0.04], width: 0.42, back: 0x5f7f86, side: 0xd5dfe0, belly: 0xffffff, fins: 0xe87b52, dorsal: [0.42, 0.14, 0.1], tail: 0.16 },
  perch: { shape: [0.05, 0.14, 0.16, 0.12, 0.07, 0.04], width: 0.5, back: 0x4f6b3a, side: 0xa9b964, belly: 0xf6efcf, fins: 0xe8683c, pattern: 'bars', mark: 0x2f4127, dorsal: [0.28, 0.34, 0.13], tail: 0.14 },
  crucian: { shape: [0.06, 0.17, 0.2, 0.17, 0.09, 0.05], width: 0.44, back: 0x8f7436, side: 0xd8b152, belly: 0xf4dd98, fins: 0xb98a3e, pattern: 'net', mark: 0xb18b3c, dorsal: [0.32, 0.3, 0.1], tail: 0.14 },
  loach: { shape: [0.035, 0.05, 0.052, 0.05, 0.045, 0.035], width: 0.85, back: 0x6b5531, side: 0xc79d4e, belly: 0xe9c98a, fins: 0x9a7a44, pattern: 'stripes', mark: 0x3c2f1e, dorsal: [0.56, 0.1, 0.05], tail: 0.09, whiskers: 4 },
  grayling: { shape: [0.05, 0.11, 0.13, 0.11, 0.07, 0.04], width: 0.5, back: 0x3f5668, side: 0x93a9b4, belly: 0xe7e6dc, fins: 0x8a5a86, pattern: 'spots', mark: 0x2b3944, dorsal: [0.28, 0.32, 0.2], tail: 0.15 },
  bream: { shape: [0.06, 0.19, 0.235, 0.19, 0.09, 0.045], width: 0.3, back: 0x6b6347, side: 0xbfae7d, belly: 0xf3ead0, fins: 0x5c5a52, dorsal: [0.44, 0.13, 0.15], tail: 0.19 },
  tench: { shape: [0.07, 0.15, 0.17, 0.155, 0.11, 0.08], width: 0.52, back: 0x3e5230, side: 0x7f8f3c, belly: 0xd8c46a, fins: 0x46503a, dorsal: [0.44, 0.13, 0.12], tail: 0.13, whiskers: 2 },
  trout: { shape: [0.05, 0.11, 0.125, 0.11, 0.07, 0.045], width: 0.55, back: 0x5c6236, side: 0xc4b06a, belly: 0xfff0c9, fins: 0xd98a4a, pattern: 'redSpots', mark: 0xd9452f, dorsal: [0.42, 0.14, 0.1], tail: 0.13 },
  whitefish: { shape: [0.04, 0.11, 0.13, 0.11, 0.065, 0.035], width: 0.46, back: 0x4c6d80, side: 0xdbe7ec, belly: 0xffffff, fins: 0x7f95a0, dorsal: [0.42, 0.12, 0.12], tail: 0.17 },
  pike: { shape: [0.045, 0.08, 0.1, 0.1, 0.085, 0.045], width: 0.6, back: 0x3d5230, side: 0x7d8f4c, belly: 0xf0ead0, fins: 0xb0693c, pattern: 'spots', mark: 0xd8d68f, dorsal: [0.7, 0.13, 0.1], tail: 0.14 },
  zander: { shape: [0.045, 0.1, 0.12, 0.105, 0.07, 0.04], width: 0.55, back: 0x55614f, side: 0xaab39a, belly: 0xf7f4ea, fins: 0x8d9484, pattern: 'bars', mark: 0x49533f, dorsal: [0.3, 0.4, 0.11], tail: 0.14 },
  char: { shape: [0.05, 0.11, 0.125, 0.11, 0.07, 0.04], width: 0.55, back: 0x2f4f63, side: 0x6d8b94, belly: 0xf07a4a, fins: 0xef6b45, pattern: 'spots', mark: 0xf9c9b5, dorsal: [0.42, 0.13, 0.11], tail: 0.14 },
  catfish: { shape: [0.1, 0.13, 0.125, 0.09, 0.06, 0.03], width: 0.95, back: 0x35372f, side: 0x5b5a48, belly: 0xd9cfb4, fins: 0x3d3d34, pattern: 'net', mark: 0x3c3d33, dorsal: [0.34, 0.06, 0.06], tail: 0.07, whiskers: 6 },
  taimen: { shape: [0.055, 0.1, 0.115, 0.105, 0.075, 0.045], width: 0.6, back: 0x4d4a3e, side: 0xa8917c, belly: 0xf1e6d8, fins: 0xb9402c, pattern: 'spots', mark: 0x2f2b26, dorsal: [0.46, 0.13, 0.1], tail: 0.15 },
  goldfish: { shape: [0.06, 0.17, 0.2, 0.16, 0.08, 0.05], width: 0.6, back: 0xff9a2e, side: 0xffc63a, belly: 0xfff0b0, fins: 0xffb13a, pattern: 'net', mark: 0xffe27a, dorsal: [0.3, 0.3, 0.17], tail: 0.34, glow: true },
};

const LENGTH = 0.84;

function paintOf({ back, side, belly, pattern, mark, shape }: Look): Paint {
  const colors = { back: new THREE.Color(back), side: new THREE.Color(side), belly: new THREE.Color(belly), mark: new THREE.Color(mark ?? back) };
  const tall = Math.max(...shape);
  return (_x, y, z) => {
    const h = clamp(y / tall, -1, 1);
    const color = colors.belly.clone().lerp(colors.side, smoothstep(-0.75, -0.25, h)).lerp(colors.back, smoothstep(0.15, 0.75, h));
    const t = z / LENGTH + 0.5;
    if (t < 0.2 || t > 0.95 || h < -0.5) return color;
    let amount = 0;
    if (pattern === 'bars') amount = smoothstep(0.25, 0.7, Math.sin(t * 34)) * smoothstep(-0.5, 0.1, h);
    else if (pattern === 'stripes') amount = smoothstep(0.3, 0.5, 1 - Math.abs(h) * 2.2);
    else if (pattern === 'net') amount = Math.max(0, Math.sin(t * 90 + h * 9) * Math.sin(t * 90 - h * 9)) * 0.55;
    else if (pattern) amount = smoothstep(0.55, 0.85, Math.sin(t * 57 + Math.floor(h * 4) * 2.4) * Math.cos(h * 12.5)) * (pattern === 'redSpots' ? 1 : 0.8);
    return color.lerp(colors.mark, amount);
  };
}

/** Плоский плавник по контуру. Точки в плоскости y, z. */
function fin(points: [y: number, z: number][], paint: number, x = 0, tilt = 0): { shape: THREE.BufferGeometry; paint: Paint } {
  const outline = new THREE.Shape(points.map(([y, z]) => new THREE.Vector2(z, y)));
  const shape = new THREE.ShapeGeometry(outline, 6);
  shape.rotateY(-Math.PI / 2);
  shape.rotateZ(tilt);
  shape.translate(x, 0, 0);
  const color = new THREE.Color(paint);
  return { shape, paint: (_x, y, z) => color.clone().multiplyScalar(0.85 + 0.3 * Math.abs(Math.sin((y + z) * 60))) };
}

export function makeFish(id: FishId): THREE.BufferGeometry {
  const look = LOOKS[id];
  const at = (t: number): number => (t - 0.5) * LENGTH;
  const b = new ModelBuilder();
  // Морда округлая: в первых сантиметрах тело быстро набирает высоту.
  const places = [0.045, 0.2, 0.38, 0.6, 0.8, 0.95];
  const curve = new THREE.SplineCurve([
    new THREE.Vector2(0.006, 0), new THREE.Vector2(look.shape[0]! * 0.62, 0.012),
    ...look.shape.map((r, i) => new THREE.Vector2(r * (i ? 1 : 1.12), places[i]!)), new THREE.Vector2(0.015, 1),
  ]);
  const profile = curve.getPoints(30).map((p) => new THREE.Vector2(Math.max(0, p.x), (p.y - 0.5) * LENGTH));
  const body = new THREE.LatheGeometry(profile, 16);
  body.rotateX(Math.PI / 2);
  body.scale(look.width, 1, 1);
  b.add(body, null, paintOf(look), 0);

  const radiusAt = (t: number): number => {
    // Кривая идёт неравномерно, поэтому ищем ближайшую точку по длине тела.
    const z = at(clamp(t, 0, 1));
    return profile.reduce((best, p) => (Math.abs(p.y - z) < Math.abs(best.y - z) ? p : best)).x;
  };
  const add = (points: [number, number][], x = 0, tilt = 0): void => {
    const { shape, paint } = fin(points, look.fins, x, tilt);
    b.add(shape, null, paint, 0);
  };
  // Хвост.
  const end = LENGTH / 2 - 0.03;
  const { tail } = look;
  const soft = id === 'catfish' || id === 'loach' || id === 'tench';
  add(soft
    ? [[0.03, end], [tail * 0.8, end + tail * 0.5], [tail * 0.7, end + tail], [0, end + tail * 1.25], [-tail * 0.7, end + tail], [-tail * 0.8, end + tail * 0.5], [-0.03, end]]
    : [[0.03, end], [tail * 0.95, end + tail * 1.05], [tail * 0.5, end + tail * 0.95], [0, end + tail * 0.5], [-tail * 0.5, end + tail * 0.95], [-tail * 0.95, end + tail * 1.05], [-0.03, end]]);
  // Спинной, анальный и жировой плавники.
  const [from, length, height] = look.dorsal;
  const top = (t: number): number => radiusAt(t) * 0.92;
  add([[top(from), at(from)], [top(from) + height * 0.9, at(from + length * 0.22)], [top(from + length * 0.5) + height * 0.75, at(from + length * 0.6)], [top(from + length) + height * 0.25, at(from + length * 1.1)], [top(from + length), at(from + length)]]);
  const low = id === 'catfish' ? [0.45, 0.46] as const : [0.68, 0.12] as const;
  add([[-top(low[0]), at(low[0])], [-top(low[0]) - 0.07, at(low[0] + low[1] * 0.4)], [-top(low[0] + low[1]) - 0.03, at(low[0] + low[1] * 1.1)], [-top(low[0] + low[1]), at(low[0] + low[1])]]);
  // Грудные плавники.
  for (const side of [-1, 1]) {
    add([[0, at(0.26)], [-0.02, at(0.4)], [-0.1, at(0.41)], [-0.06, at(0.3)]], side * radiusAt(0.27) * look.width * 0.85, side * 0.7);
    const eye: [number, number, number] = [side * radiusAt(0.1) * look.width * 0.86, radiusAt(0.1) * 0.28, at(0.1)];
    const size = id === 'zander' ? 0.026 : id === 'catfish' ? 0.012 : 0.019;
    b.ball(size, eye, id === 'zander' ? 0xf3f0c0 : 0xffe9a8).ball(size * 0.62, [eye[0] + side * size * 0.55, eye[1], eye[2]], 0x15181a);
  }
  for (let i = 0; i < (look.whiskers ?? 0); i++) {
    const side = i % 2 ? 1 : -1;
    const long = id === 'catfish' && i < 2;
    b.cylinder([0.002, 0.006], long ? 0.3 : 0.07, [side * (long ? 0.14 : 0.03), long ? 0.02 : -0.05, at(0.03) + (long ? 0.06 : -0.01)], look.back, [long ? 0.5 : 0.3, 0, side * (long ? -1.15 : 0.4)], 5);
  }
  return b.build();
}

/** Чешуя блестит, тело изгибается волной к хвосту. */
function swimming(options: THREE.MeshPhongMaterialParameters): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0x8a9aa0, shininess: 42, ...options });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWater = waterTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWater;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float pace = 7.5 / max(0.5, sqrt(length(instanceMatrix[0].xyz) * 2.2));
          float along = position.z + 0.3;
          transformed.x += sin(uWater * pace + instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 1.3 - along * 5.0) * max(0.0, along) * max(0.0, along) * 0.17;
        #endif`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.22;');
  };
  return material;
}
export const fishMaterial = swimming({});
export const goldMaterial = swimming({ emissive: 0xb06a10, shininess: 90, specular: 0xfff0b0 });
goldMaterial.customProgramCacheKey = fishMaterial.customProgramCacheKey = () => 'fish';

const shapes = new Map<FishId, THREE.BufferGeometry>();
export function fishModel(id: FishId): THREE.BufferGeometry {
  let shape = shapes.get(id);
  if (!shape) shapes.set(id, (shape = makeFish(id)));
  return shape;
}
export const fishSkin = (id: FishId): THREE.Material => (LOOKS[id].glow ? goldMaterial : fishMaterial);

/** Поплавок и крючок. */
export const makeFloat = (): THREE.BufferGeometry =>
  new ModelBuilder()
    .ball(0.055, [0, 0.01, 0], (_x, y) => new THREE.Color(y > 0.008 ? 0xe2463c : 0xffffff), [1, 1.15, 1])
    .cylinder(0.007, 0.16, [0, 0.11, 0], 0xffd24a, undefined, 8)
    .cylinder(0.006, 0.08, [0, -0.09, 0], 0x5a4a3a, undefined, 8)
    .build();
