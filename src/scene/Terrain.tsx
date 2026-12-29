import { useMemo } from 'react';
import {
  BufferAttribute, BufferGeometry, CanvasTexture, MeshLambertMaterial, SRGBColorSpace,
} from 'three';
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
  const material = new MeshLambertMaterial({ map });
  // Добавляем мелкую зернистость вблизи: сама картинка земли довольно грубая.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGround;
        float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float speck = grain(floor(vGround.xz * 3.0)) * 0.5 + grain(floor(vGround.xz * 9.0)) * 0.5;
        diffuseColor.rgb *= 0.9 + speck * 0.2;`,
      );
  };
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
          color={0x3e5242} specular={0x99aa99} shininess={90} transparent opacity={0.78}
        />
      </mesh>
    </>
  );
}
