import * as THREE from 'three';
import { clock } from '../core/clock.ts';
import { TAU, seededRandom } from '../core/math.ts';
import { ModelBuilder } from './ModelBuilder.ts';
import { solidMaterial, stoneMaterial } from './materials.ts';
import type { WaterPlantName } from '../world/waterPlants.ts';

/** Растения и камни под водой. */

export const waterTime = { value: 0 };
export const updateWaterTime = (): void => void (waterTime.value = clock.time);

/** Водоросли качаются целиком, верхушка сильнее. */
export const weedMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
weedMaterial.onBeforeCompile = (shader) => {
  shader.uniforms.uWater = waterTime;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uWater;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 root = instanceMatrix[3].xz;
        float bend = position.y * position.y * 0.07 + position.y * 0.05;
        transformed.x += sin(uWater * 1.1 + root.x * 0.5 + position.y * 1.3) * bend;
        transformed.z += cos(uWater * 0.9 + root.y * 0.5 + position.y * 1.1) * bend;
        // Заросли расступаются перед пловцом, а не лезут в глаза.
        vec3 place = (instanceMatrix * vec4(transformed, 1.0)).xyz;
        vec2 away = place.xz - cameraPosition.xz;
        float close = 1.0 - smoothstep(0.5, 1.9, length(vec3(away, (place.y - cameraPosition.y) * 0.5)));
        transformed.xz += (normalize(away + 0.001) * close * 1.5 / length(instanceMatrix[0].xyz)) * mat2(instanceMatrix[0].xz / length(instanceMatrix[0].xyz), instanceMatrix[2].xz / length(instanceMatrix[0].xyz));
      #endif`);
  // Собственное слабое свечение, чтобы в глубине цвет не чернел.
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.16;');
};

/** Ленты от дна вверх. */
function weeds(count: number, height: number, width: number, steps: number, root: number, tip: number, seed: number, leafy: boolean): THREE.BufferGeometry {
  const random = seededRandom(seed);
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const low = new THREE.Color(root);
  const high = new THREE.Color(tip);
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const angle = random() * TAU;
    const spread = random() * 0.3;
    const x = Math.cos(angle) * spread;
    const z = Math.sin(angle) * spread;
    const tall = height * (0.55 + random() * 0.45);
    const turn = random() * TAU;
    const leanX = (random() - 0.5) * 0.4;
    const leanZ = (random() - 0.5) * 0.4;
    const first = positions.length / 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      // Волнистый край: лента широкая в середине и сходит на нет.
      const half = (width / 2) * (1 - t ** 3) * (leafy ? 0.55 + Math.abs(Math.sin(t * 15)) * 0.75 : 1);
      const twist = turn + t * (leafy ? 1.7 : 0.5);
      for (const side of [-1, 1]) {
        positions.push(x + leanX * t * t * tall * 0.4 + Math.cos(twist) * half * side, t * tall, z + leanZ * t * t * tall * 0.4 + Math.sin(twist) * half * side);
        color.lerpColors(low, high, t).multiplyScalar(0.85 + random() * 0.25);
        colors.push(color.r, color.g, color.b);
      }
      if (s < steps) {
        const k = first + s * 2;
        index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function lily(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  for (const [x, z, r, turn] of [[0, 0, 0.3, 0.4], [0.5, 0.16, 0.22, 2], [0.12, 0.47, 0.25, 4]] as const) {
    const leaf = new THREE.CircleGeometry(r, 26, turn, TAU - 0.5);
    leaf.rotateX(-Math.PI / 2);
    b.add(leaf, new THREE.Matrix4().makeTranslation(x, 0.005, z), (px, _y, pz) => new THREE.Color(0x4f9a52).lerp(new THREE.Color(0x8fca6a), Math.hypot(px - x, pz - z) / r), 0.05);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    b.ball(0.055, [Math.cos(a) * 0.055, 0.07, Math.sin(a) * 0.055], i % 2 ? 0xffffff : 0xffe1ec, [0.55, 1.35, 0.55], [Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6]);
  }
  return b.ball(0.032, [0, 0.08, 0], 0xffcf5a).build();
}

function stone(): THREE.BufferGeometry {
  const shape = new THREE.IcosahedronGeometry(0.42, 3);
  const p = shape.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + Math.sin(x * 7 + y * 4) * 0.08 + Math.sin(z * 8 - y * 5) * 0.08;
    p.setXYZ(i, x * k * 1.25, y * k * 0.75 + 0.1, z * k);
  }
  shape.computeVertexNormals();
  return new ModelBuilder({ bark: true }).add(shape, null, 0x8a9088, 0).build();
}

function sunkLog(): THREE.BufferGeometry {
  return new ModelBuilder()
    .cylinder([0.17, 0.22], 2.9, [0, 0.14, 0], 0x5f5544, [0, 0, Math.PI / 2 - 0.05], 14)
    .cylinder([0.05, 0.07], 0.7, [0.5, 0.42, 0.1], 0x6a5f4c, [0.5, 0, 0.5], 8)
    .ball(0.16, [-0.7, 0.3, 0.05], 0x4f7a4a, [1.7, 0.35, 1])
    .build();
}

/** Речная ракушка: приоткрыта, внутри блестит. */
function shell(): THREE.BufferGeometry {
  const b = new ModelBuilder();
  b.ball(0.16, [0, 0.045, 0], 0x8c7a92, [1.25, 0.32, 0.95]).ball(0.155, [0, 0.11, -0.03], 0xa794ac, [1.25, 0.3, 0.95], [-0.5, 0, 0]);
  b.ball(0.13, [0, 0.068, 0.03], 0xf6dff0, [1.2, 0.25, 0.85]).ball(0.036, [0, 0.11, 0.05], 0xffffff);
  return b.build();
}

export const WATER_MODELS: Record<WaterPlantName, [THREE.BufferGeometry, THREE.Material]> = {
  kelp: [weeds(6, 2.7, 0.2, 11, 0x2f5f3a, 0x9fc25a, 4, true), weedMaterial],
  seagrass: [weeds(13, 0.62, 0.035, 4, 0x3d6b3c, 0xa9cf6c, 9, false), weedMaterial],
  lily: [lily(), solidMaterial],
  stone: [stone(), stoneMaterial],
  sunkLog: [sunkLog(), solidMaterial],
  shell: [shell(), solidMaterial],
};
