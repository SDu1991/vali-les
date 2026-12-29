import { useMemo } from 'react';
import {
  BufferAttribute, BufferGeometry, CanvasTexture, MeshLambertMaterial, SRGBColorSpace,
} from 'three';
import { withSoftLook } from '../game/models/materials.ts';
import { groundMap } from '../game/world/groundMap.ts';
import { CELL_SIZE, GRID_CELLS, WATER_LEVEL, WORLD_HALF, heights } from '../game/world/terrain.ts';

/** Превращает сетку высот в модель земли. */
function createGroundGeometry(): BufferGeometry {
  const row = GRID_CELLS + 1;
  const positions = new Float32Array(row * row * 3);
  const uvs = new Float32Array(row * row * 2);
  const triangles: number[] = [];
  for (let j = 0; j < row; j++) {
    for (let i = 0; i < row; i++) {
      const k = j * row + i;
      positions.set([i * CELL_SIZE - WORLD_HALF, heights[k]!, j * CELL_SIZE - WORLD_HALF], k * 3);
      uvs.set([i / GRID_CELLS, 1 - j / GRID_CELLS], k * 2);
      if (i < GRID_CELLS && j < GRID_CELLS) {
        triangles.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  return geometry;
}

function createGroundMaterial(): MeshLambertMaterial {
  const map = new CanvasTexture(groundMap);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = withSoftLook(new MeshLambertMaterial({ map }), { rim: 0 });
  const softLook = material.onBeforeCompile;
  // Добавляем плавные пятна вблизи: сама картинка земли довольно грубая.
  material.onBeforeCompile = (shader, renderer) => {
    softLook.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGround;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float softNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = smoothstep(0.0, 1.0, fract(p));
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        // Лесная подстилка: крупные пятна почвы, травинки и мелкий мусор.
        float patches = softNoise(vGround.xz * 0.33) * 0.6 + softNoise(vGround.xz * 1.3 + 7.0) * 0.4;
        float litter = softNoise(vGround.xz * 4.7) * 0.55 + softNoise(vGround.xz * 13.0) * 0.45;
        float soil = smoothstep(0.5, 0.78, patches + (litter - 0.5) * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.84, 0.74, 0.62), soil * 0.55);
        diffuseColor.rgb *= 0.88 + litter * 0.2;
        float relief = litter * 0.05 + patches * 0.05;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 dpx = dFdx(-vViewPosition);
        vec3 dpy = dFdy(-vViewPosition);
        vec3 r1 = cross(dpy, normal);
        vec3 r2 = cross(normal, dpx);
        float det = dot(dpx, r1);
        float near = 1.0 - smoothstep(8.0, 30.0, length(vViewPosition));
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2) * near);`,
      );
  };
  material.customProgramCacheKey = () => 'soft-ground';
  return material;
}

export function Terrain() {
  const geometry = useMemo(createGroundGeometry, []);
  const material = useMemo(createGroundMaterial, []);
  return (
    <>
      <mesh geometry={geometry} material={material} receiveShadow />
      {/* Вода видна только в топи: в остальных местах земля выше. */}
      <mesh position={[0, WATER_LEVEL, 190]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[420, 250]} />
        <meshPhongMaterial
          color={0x8cc4bd} specular={0xffffff} shininess={70} transparent opacity={0.72}
          emissive={0x8cc4bd} emissiveIntensity={0.15}
        />
      </mesh>
    </>
  );
}
