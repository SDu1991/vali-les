import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Box3, BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, Group, LinearFilter, MeshLambertMaterial, RedFormat,
  SRGBColorSpace, Sphere, Vector3, Vector4,
} from 'three';
import { withSoftLook } from '../game/models/materials.ts';
import { daylight } from '../game/systems/daylight.ts';
import { groundMap } from '../game/world/groundMap.ts';
import { PLOTS, PLOTS_WIDTH, shown, wasteland } from '../game/world/plots.ts';
import { FLOOR_SHARE, mouths } from '../game/world/caves.ts';
import { view } from './view.ts';
import { TARN } from '../data/waters.ts';
import { clock } from '../game/core/clock.ts';
import { CELL_SIZE, GRID_CELLS, WATER_LEVEL, WORLD_HALF, heights } from '../game/world/terrain.ts';

/** Земля разрезана на плитки: то, что за спиной и за туманом, не рисуется. */
const TILES = 18;

/** Превращает сетку высот в плитки. Вершины у них общие, поэтому швов нет. */
function createGroundTiles(): BufferGeometry[] {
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
  const whole = new BufferGeometry();
  whole.setAttribute('position', new BufferAttribute(positions, 3));
  whole.setAttribute('uv', new BufferAttribute(uvs, 2));
  whole.setIndex(triangles);
  whole.computeVertexNormals();

  const tiles: BufferGeometry[] = [];
  const edge = (tile: number): number => Math.round((tile / TILES) * GRID_CELLS);
  for (let ty = 0; ty < TILES; ty++) {
    for (let tx = 0; tx < TILES; tx++) {
      const index: number[] = [];
      const bounds = new Box3();
      for (let j = edge(ty); j < edge(ty + 1); j++) {
        for (let i = edge(tx); i < edge(tx + 1); i++) {
          const at = (j * GRID_CELLS + i) * 6;
          for (let c = 0; c < 6; c++) {
            const k = triangles[at + c]!;
            index.push(k);
            bounds.expandByPoint(corner.fromArray(positions, k * 3));
          }
        }
      }
      const tile = new BufferGeometry();
      for (const name of ['position', 'normal', 'uv']) tile.setAttribute(name, whole.getAttribute(name));
      tile.setIndex(new BufferAttribute(Uint32Array.from(index), 1));
      tile.userData.top = bounds.max.y;
      tile.boundingSphere = bounds.getBoundingSphere(new Sphere());
      tiles.push(tile);
    }
  }
  return tiles;
}
const corner = new Vector3();

/** Время и яркость солнца для бликов на дне. */
const seabed = { uTime: { value: 0 }, uSunUnder: { value: 0.5 } };

/** Крошечная картинка «где пустошь»: один пиксель на участок леса, видеокарта сама сглаживает границы. */
const wasteMap = new DataTexture(new Uint8Array(PLOTS * PLOTS), PLOTS, PLOTS, RedFormat);
wasteMap.magFilter = wasteMap.minFilter = LinearFilter;
let paintedWaste = -1;

function paintWaste(): void {
  if (paintedWaste === wasteland.version) return;
  paintedWaste = wasteland.version;
  const pixels = wasteMap.image.data as Uint8Array;
  for (let i = 0; i < shown.length; i++) pixels[i] = Math.round(shown[i]! * 255);
  wasteMap.needsUpdate = true;
}

/** Плитки, в которых есть вход в пещеру: только у них шейдер вырезает дыру. */
const hasMouth = (tile: BufferGeometry): boolean => {
  if (!tile.boundingBox) tile.computeBoundingBox();
  return mouths.some(({ tunnel: { a } }) => tile.boundingBox!.distanceToPoint(corner.set(a.x, a.y, a.z)) < 16);
};

/** Та же форма входа, что и в world/caves.ts, но на языке видеокарты. */
const CUT_SHADER = /* glsl */ `
  uniform vec4 uMouthFrom[${mouths.length}];
  uniform vec4 uMouthTo[${mouths.length}];
  bool isMouth(vec3 p) {
    for (int i = 0; i < ${mouths.length}; i++) {
      vec4 a = uMouthFrom[i];
      vec4 b = uMouthTo[i];
      vec3 line = b.xyz - a.xyz;
      float t = clamp(dot(p - a.xyz, line) / dot(line, line), 0.0, 1.0);
      float thin = min(a.w, b.w);
      float wide = t < 0.5 ? mix(a.w, thin, smoothstep(0.0, 0.45, t)) : mix(thin, b.w, smoothstep(0.55, 1.0, t));
      vec3 off = p - a.xyz - line * t;
      off.y *= 1.06;
      // Чуть меньше самого хода, чтобы край земли перекрывал стену и не было щели.
      if (length(off) < wide - 0.08 && p.y > a.y + line.y * t - wide * ${FLOOR_SHARE} + 0.02) return true;
    }
    return false;
  }`;

function createGroundMaterial(cut: boolean): MeshLambertMaterial {
  const map = new CanvasTexture(groundMap);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const material = withSoftLook(new MeshLambertMaterial({ map }), { rim: 0 });
  const softLook = material.onBeforeCompile;
  // Добавляем плавные пятна вблизи: сама картинка земли довольно грубая.
  material.onBeforeCompile = (shader, renderer) => {
    softLook.call(material, shader, renderer);
    shader.uniforms.uWaste = { value: wasteMap };
    shader.uniforms.uTime = seabed.uTime;
    shader.uniforms.uSunUnder = seabed.uSunUnder;
    shader.uniforms.uTarn = { value: new Vector4(TARN.x, TARN.z, TARN.radius * 1.3, TARN.level) };
    if (cut) {
      shader.uniforms.uMouthFrom = { value: mouths.map(({ tunnel: { a } }) => new Vector4(a.x, a.y, a.z, a.r)) };
      shader.uniforms.uMouthTo = { value: mouths.map(({ tunnel: { b } }) => new Vector4(b.x, b.y, b.z, b.r)) };
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGround;\nvarying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;\nvUp = normal.y;')
      // Вершины гор видны сквозь дымку издалека.
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvFogDepth *= 1.0 - 0.5 * smoothstep(16.0, 60.0, position.y);');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vGround;
        varying float vUp;
        uniform sampler2D uWaste;
        uniform float uTime;
        uniform vec4 uTarn;
        uniform float uSunUnder;
        ${cut ? CUT_SHADER : ''}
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
        `${cut ? 'if (isMouth(vGround)) discard;' : ''}
        #include <map_fragment>
        // Лесная подстилка: крупные пятна почвы, травинки и мелкий мусор.
        float patches = softNoise(vGround.xz * 0.33) * 0.6 + softNoise(vGround.xz * 1.3 + 7.0) * 0.4;
        float litter = softNoise(vGround.xz * 4.7) * 0.55 + softNoise(vGround.xz * 13.0) * 0.45;
        float soil = smoothstep(0.5, 0.78, patches + (litter - 0.5) * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.84, 0.74, 0.62), soil * 0.55);
        diffuseColor.rgb *= 0.88 + litter * 0.2;
        // Осенью земля рыжеет от листвы.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.36, 0.13) * (0.7 + litter * 0.7), uAutumn * smoothstep(0.35, 0.75, patches) * 0.5);
        // Вырубка: голая сухая земля в трещинах и щепках.
        float waste = texture2D(uWaste, (vGround.xz + ${WORLD_HALF}.0) / ${PLOTS_WIDTH}.0).r;
        waste = smoothstep(0.25, 0.75, waste + (patches - 0.5) * 0.5);
        if (waste > 0.0) {
          float crack = smoothstep(0.05, 0.0, abs(softNoise(vGround.xz * 1.1 + 40.0) - 0.5)) * 0.35;
          vec3 bare = mix(vec3(0.42, 0.29, 0.17), vec3(0.6, 0.45, 0.28), litter) * (1.0 - crack);
          diffuseColor.rgb = mix(diffuseColor.rgb, bare, waste * 0.92);
        }
        float relief = litter * 0.05 + patches * 0.05;
        // Дно: песок на отмели, ил и камни на глубине, а по ним бегут солнечные сети.
        float waterTop = length(vGround.xz - uTarn.xy) < uTarn.z ? uTarn.w : ${WATER_LEVEL.toFixed(2)};
        float sunk = waterTop - vGround.y;
        if (sunk > 0.05) {
          float pebbles = smoothstep(0.52, 0.8, softNoise(vGround.xz * 2.7 + 11.0)) * smoothstep(0.35, 0.7, patches);
          vec3 bed = mix(vec3(0.62, 0.53, 0.36), vec3(0.2, 0.27, 0.2), smoothstep(0.6, 5.0, sunk + (patches - 0.5) * 2.0));
          bed *= 0.78 + litter * 0.4;
          bed = mix(bed, vec3(0.38, 0.4, 0.38) * (0.7 + litter * 0.6), pebbles * 0.8);
          diffuseColor.rgb = mix(diffuseColor.rgb, bed, smoothstep(0.05, 0.6, sunk) * 0.9);
          vec2 net = vGround.xz * 0.85 + vec2(softNoise(vGround.xz * 0.9 + uTime * 0.35), softNoise(vGround.zx * 0.9 - uTime * 0.3)) * 1.5;
          float web = 1.0 - abs(softNoise(net + uTime * 0.16) * 2.0 - 1.0);
          float web2 = 1.0 - abs(softNoise(net * 1.7 - uTime * 0.21 + 5.0) * 2.0 - 1.0);
          float caustic = pow(web * 0.6 + web2 * 0.4, 6.0);
          diffuseColor.rgb += vec3(0.75, 0.95, 0.85) * caustic * uSunUnder * smoothstep(0.1, 0.9, sunk) * exp(-sunk * 0.2);
          relief += pebbles * 0.16;
        }
        // На крутом склоне земля не держится: там голый камень слоями.
        float rock = (1.0 - smoothstep(0.1, 0.8, sunk) * 0.75) * smoothstep(0.83, 0.68, vUp + (patches - 0.5) * 0.14);
        if (rock > 0.0) {
          float layers = softNoise(vec2(vGround.y * 1.15 + patches * 1.6, 3.0)) * 0.6 + softNoise(vec2(vGround.y * 4.2, dot(vGround.xz, vec2(0.35)))) * 0.4;
          vec3 stone = mix(vec3(0.33, 0.31, 0.29), vec3(0.62, 0.59, 0.54), layers) * (0.82 + litter * 0.3);
          // Мелкие сколы видно только вблизи.
          vec2 side = vec2(vGround.x * 0.8 + vGround.z * 0.6, vGround.y + (vGround.z - vGround.x) * 0.25);
          float chips = softNoise(side * vec2(2.6, 6.5)) * 0.6 + softNoise(side * vec2(9.0, 15.0)) * 0.4;
          stone *= 0.72 + chips * 0.52;
          diffuseColor.rgb = mix(diffuseColor.rgb, stone, rock);
          relief += (layers * 0.16 + chips * 0.12) * rock;
        }
        // Снег на вершинах лежит там, где не круто.
        float snow = smoothstep(34.0, 44.0, vGround.y + (patches - 0.5) * 12.0) * smoothstep(0.6, 0.76, vUp);
        // Зимой снег ложится везде и сначала собирается пятнами.
        snow = max(snow, smoothstep(0.35, 0.75, uSnow * 1.25 + (patches - 0.5) * 0.5) * smoothstep(0.5, 0.74, vUp) * step(0.02, uSnow));
        snow *= 1.0 - smoothstep(0.0, 0.25, sunk);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.96) * (0.93 + litter * 0.1), snow);`,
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
  material.customProgramCacheKey = () => (cut ? 'soft-ground-cut' : 'soft-ground');
  return material;
}

export function Terrain() {
  const tiles = useMemo(createGroundTiles, []);
  const group = useRef<Group>(null!);
  const [whole, cut] = useMemo(() => [createGroundMaterial(false), createGroundMaterial(true)], []);
  useFrame(({ camera }) => {
    paintWaste();
    seabed.uTime.value = clock.time % 1000;
    seabed.uSunUnder.value = 0.55 * (1 - daylight.night * 0.85);
    group.current.children.forEach((mesh, i) => {
      const { center, radius } = tiles[i]!.boundingSphere!;
      const distance = Math.hypot(center.x - camera.position.x, center.z - camera.position.z) - radius;
      mesh.visible = !view.deep && distance < daylight.viewDistance + (tiles[i]!.userData.top > 18 ? 190 : 10);
    });
  });
  return (
    <>
      <group ref={group}>
        {tiles.map((tile, i) => (
          <mesh
            key={i} geometry={tile} material={hasMouth(tile) ? cut : whole} receiveShadow matrixAutoUpdate={false}
            renderOrder={5} dispose={null}
          />
        ))}
      </group>
    </>
  );
}
