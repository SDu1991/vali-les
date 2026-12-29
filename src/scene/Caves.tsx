import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CircleGeometry, Color, Group, Matrix4, Mesh, Quaternion, Vector3, type BufferGeometry } from 'three';
import { CAVE_LAKE, CAVE_NODES } from '../data/caves.ts';
import { WORMS, type WormId } from '../data/worms.ts';
import { clock } from '../game/core/clock.ts';
import { approach } from '../game/core/math.ts';
import { UP } from '../game/models/ModelBuilder.ts';
import {
  GLOW_LIMIT, caveGlowMaterial, cavePropMaterial, caveRockMaterial, caveUniforms, caveWaterMaterial, wormGlowMaterial, wormMaterial,
} from '../game/models/caveMaterials.ts';
import { caveModel } from '../game/models/caveModels.ts';
import { makeWorm } from '../game/models/wormModels.ts';
import { cave, isCaught, wormChanges } from '../game/systems/caves.ts';
import { daylight } from '../game/systems/daylight.ts';
import { hasArtifact, session } from '../game/systems/session.ts';
import { caveWorms, decor, glows, type CaveSpot, type DecorKind } from '../game/world/caveDecor.ts';
import { dayAt } from '../game/world/caves.ts';
import { CAVE_CHUNK, buildCaveChunk, caveChunks, type CaveChunk } from './caveMesh.ts';
import { InstanceList } from './instances.ts';
import { isInFrustum, view } from './view.ts';

/** С какого расстояния строим и показываем куски стен, м. */
const BUILD_DISTANCE = 78;
const SHOW_DISTANCE = 66;
const PROP_DISTANCE = 44;
/** Сколько миллисекунд кадра можно тратить на новые стены. */
const BUILD_BUDGET = 3.5;
const lake = CAVE_NODES[CAVE_LAKE.node]!;

const KINDS: DecorKind[] = ['stalactite', 'stalagmite', 'shroom', 'crystal', 'bones', 'rubble'];
const GLOWING: DecorKind[] = ['shroom', 'crystal'];

/** Матрицы и сведения о каждой копии: дневной свет и случайное число. */
function layOut(spots: readonly CaveSpot[], flat: boolean): { matrices: Float32Array; info: Float32Array } {
  const matrices = new Float32Array(spots.length * 16);
  const info = new Float32Array(spots.length * 3);
  const matrix = new Matrix4();
  const position = new Vector3();
  const normal = new Vector3();
  const scale = new Vector3();
  const turn = new Quaternion();
  const spin = new Quaternion();
  spots.forEach((spot, i) => {
    // Сосульки висят отвесно, остальное растёт от поверхности.
    normal.set(spot.nx, spot.ny, spot.nz);
    if (flat) normal.lerp(UP, 0.35).normalize();
    else if (spot.ny < -0.45) normal.set(0, -1, 0);
    else if (spot.ny > 0.55) normal.lerp(UP, 0.7).normalize();
    turn.setFromUnitVectors(UP, normal).multiply(spin.setFromAxisAngle(UP, spot.turn));
    matrix.compose(position.set(spot.x, spot.y, spot.z), turn, scale.setScalar(spot.size)).toArray(matrices, i * 16);
    info.set([dayAt(spot.x, spot.y, spot.z), (spot.turn * 7.3) % 1, 0], i * 3);
  });
  return { matrices, info };
}

interface WallChunk extends CaveChunk {
  mesh: Mesh;
  state: 'waiting' | 'ready' | 'empty';
}

function nearestWaiting(chunks: readonly WallChunk[]): WallChunk | null {
  let best: WallChunk | null = null;
  let bestDistance = BUILD_DISTANCE;
  for (const chunk of chunks) {
    if (chunk.state !== 'waiting') continue;
    const distance = Math.hypot(chunk.x - view.x, chunk.y - view.y, chunk.z - view.z);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = chunk;
    }
  }
  return best;
}

/** Пещеры: стены строятся кусками вокруг игрока, вдали от гор не рисуется ничего. */
export function Caves() {
  const root = useRef<Group>(null!);
  const chunks = useMemo(() => caveChunks().map((chunk): WallChunk => {
    const mesh = new Mesh(undefined, caveRockMaterial);
    mesh.visible = mesh.matrixAutoUpdate = false;
    // Невидимое отсеиваем сами по кадру.
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    return { ...chunk, mesh, state: 'waiting' };
  }), []);
  const props = useMemo(() => {
    const things = KINDS.map((kind) => {
      const spots = decor.filter((d) => d.kind === kind);
      return { spots, caught: false, ...layOut(spots, false), list: listFor(caveModel(kind), GLOWING.includes(kind), false, spots.length) };
    });
    const worms = WORMS.map(({ id, glows: lit }) => {
      const spots = caveWorms.filter((w) => w.worm === id);
      return { spots, caught: true, ...layOut(spots, true), list: listFor(makeWorm(id as WormId), Boolean(lit), true, spots.length) };
    });
    return [...things, ...worms].filter(({ spots }) => spots.length);
  }, []);
  const water = useMemo(() => new CircleGeometry(lake.r + 2, 40).rotateX(-Math.PI / 2), []);
  const seen = useRef({ stamp: -1, worms: -1, near: true, glowAt: -1 });

  useFrame(({ camera }, delta) => {
    const state = seen.current;
    const near = view.x > -230 && view.x < 210 && view.z < -250 && view.z > -500;
    root.current.visible = near;
    if (!near) return;

    updateLight(camera.position, delta);
    camera.getWorldDirection(caveUniforms.uLook.value);
    if (clock.time - state.glowAt > 0.25 || clock.time < state.glowAt) {
      state.glowAt = clock.time;
      pickGlows();
    }

    // Строим стены, пока не потратим на это несколько миллисекунд кадра: игра не дёргается.
    const start = performance.now();
    while (performance.now() - start < BUILD_BUDGET) {
      const chunk = nearestWaiting(chunks);
      if (!chunk) break;
      const geometry = buildCaveChunk(chunk);
      chunk.state = geometry ? 'ready' : 'empty';
      if (geometry) chunk.mesh.geometry = geometry;
      state.stamp = -1;
    }
    if (state.stamp === view.stamp && state.worms === wormChanges.version) return;
    state.stamp = view.stamp;
    state.worms = wormChanges.version;
    for (const { mesh, x, y, z, state: ready } of chunks) {
      mesh.visible = ready === 'ready' && Math.hypot(x - view.x, y - view.y, z - view.z) < SHOW_DISTANCE && isInFrustum(x, y, z, CAVE_CHUNK * 0.87);
    }
    for (const { spots, caught, matrices, info, list } of props) {
      list.clear();
      spots.forEach((spot, i) => {
        if (Math.hypot(spot.x - view.x, spot.y - view.y, spot.z - view.z) > PROP_DISTANCE || !isInFrustum(spot.x, spot.y, spot.z, 1.6)) return;
        if (caught && isCaught((spot as (typeof caveWorms)[number]).key)) return;
        list.push(matrices, i, info);
      });
      list.flush();
    }
  });

  return (
    <group ref={root} dispose={null}>
      {chunks.map(({ mesh }, i) => <primitive key={i} object={mesh} />)}
      {props.map(({ list }, i) => <primitive key={i} object={list.meshes[0]!} />)}
      <mesh geometry={water} material={caveWaterMaterial} position={[lake.x, CAVE_LAKE.level, lake.z]} renderOrder={6} />
    </group>
  );
}

function listFor(geometry: BufferGeometry, glowing: boolean, worm: boolean, count: number): InstanceList {
  const material = worm ? (glowing ? wormGlowMaterial : wormMaterial) : glowing ? caveGlowMaterial : cavePropMaterial;
  return new InstanceList([[geometry, material]], Math.max(1, count), true);
}

function updateLight(eye: Vector3, delta: number): void {
  const { uTime, uEye, uLamp, uTorch, uSight, uDay } = caveUniforms;
  const dt = Math.min(delta, 0.05);
  uTime.value = clock.time;
  uEye.value.copy(eye);
  const lampOn = Boolean(session.save.gear.lamp) && (cave.dark > 0.3 || daylight.night > 0.35);
  uLamp.value = approach(uLamp.value, lampOn ? 1.5 : 0, 4, dt);
  const flicker = 0.9 + Math.sin(clock.time * 11) * 0.06 + Math.sin(clock.time * 23) * 0.04;
  uTorch.value = approach(uTorch.value, cave.torch > 0 ? 1.75 * flicker * Math.min(1, cave.torch / 12) : 0, 9, dt);
  // Глаза привыкают к темноте не сразу.
  uSight.value = approach(uSight.value, (0.16 + cave.dark * 0.2) * (hasArtifact('catEye') ? 2.4 : 1), 0.8, dt);
  uDay.value.copy(daylight.sun).lerp(white, 0.5).multiplyScalar(daylight.ambient * 0.62);
}
const white = new Color(1, 1, 1);

/** Ближайшие к глазам грибы и кристаллы освещают стены вокруг себя. */
function pickGlows(): void {
  const near = glows
    .map((glow) => ({ glow, distance: Math.hypot(glow.x - view.x, glow.y - view.y, glow.z - view.z) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, GLOW_LIMIT);
  const last = near.at(-1)?.distance ?? 30;
  caveUniforms.uGlows.value.forEach((target, i) => {
    const item = near[i];
    if (!item) return void target.set(0, -999, 0, 0);
    const { x, y, z, color } = item.glow;
    // Самый дальний из выбранных почти погашен, поэтому при смене не мигает.
    target.set(x, y, z, 1.25 * Math.min(1, Math.max(0, (last - item.distance) / 5) + (i < 2 ? 0.35 : 0)));
    caveUniforms.uGlowColors.value[i]!.setRGB(...color);
  });
}
