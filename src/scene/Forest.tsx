import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { InstancedMesh, Vector3 } from 'three';
import { SPECIES } from '../data/species.ts';
import { clock } from '../game/core/clock.ts';
import { solidMaterial, swayMaterial, windUniform } from '../game/models/materials.ts';
import { TREE_MODELS } from '../game/models/treeModels.ts';
import { makeForestProps } from '../game/models/yardModel.ts';
import { daylight } from '../game/systems/daylight.ts';
import { forestChunks, syncTreeInstance, type ForestChunk } from '../game/world/forest.ts';
import { useGameStore } from '../store/gameStore.ts';

/**
 * Больше 4000 деревьев. Рисовать каждое отдельной моделью слишком дорого,
 * поэтому деревья одной породы на одном участке это один instancedMesh.
 */
export function Forest() {
  const props = useMemo(makeForestProps, []);

  useFrame(() => {
    windUniform.value = clock.time;
  });

  return (
    <>
      {forestChunks.map((chunk) => (
        <Chunk key={chunk.key} chunk={chunk} />
      ))}
      {props.map((geometry, i) => (
        <mesh
          key={i} geometry={geometry} material={solidMaterial} castShadow receiveShadow dispose={null}
        />
      ))}
    </>
  );
}

/** До какого расстояния рисовать подробную и среднюю модель дерева, м. На телефоне ближе. */
const isPhone = matchMedia('(pointer: coarse)').matches;
const NEAR_DISTANCE = isPhone ? 5 : 12;
const MIDDLE_DISTANCE = isPhone ? 24 : 48;
const SHADOW_DISTANCE = 40;
/** При низком качестве подробные модели видны ещё ближе. */
const QUALITY_SCALE = [1, 0.75, 0.5, 0.3];

function Chunk({ chunk }: { chunk: ForestChunk }) {
  const ref = useRef<InstancedMesh>(null!);
  const model = TREE_MODELS[chunk.species]!;

  // До первого кадра расставляем деревья по местам.
  useLayoutEffect(() => {
    const mesh = ref.current;
    chunk.mesh = mesh;
    chunk.trees.forEach(syncTreeInstance);
    mesh.computeBoundingSphere();
    return () => {
      chunk.mesh = null;
    };
  }, [chunk]);

  // Середина участка и расстояние от неё до самого дальнего дерева вместе с кроной.
  const bounds = useMemo(() => {
    const center = new Vector3();
    chunk.trees.forEach((tree) => center.add(new Vector3(tree.x, 0, tree.z)));
    center.divideScalar(chunk.trees.length);
    const reach = Math.max(...chunk.trees.map((t) => Math.hypot(t.x - center.x, t.z - center.z)));
    return { center, radius: reach + SPECIES[chunk.species]!.crownWidth * 1.3 };
  }, [chunk]);

  useFrame(({ camera }) => {
    const { center, radius } = bounds;
    const distance =
      Math.hypot(camera.position.x - center.x, camera.position.z - center.z) - radius;
    const mesh = ref.current;
    mesh.visible = distance < daylight.viewDistance; // Дальше всё скрыто туманом.
    const scale = QUALITY_SCALE[useGameStore.getState().quality]!;
    mesh.geometry =
      distance < NEAR_DISTANCE * scale ? model.near
      : distance < MIDDLE_DISTANCE * scale ? model.middle
      : model.far;
    mesh.castShadow = distance < SHADOW_DISTANCE;
  });

  return (
    <instancedMesh
      ref={ref}
      args={[model.near, swayMaterial, chunk.trees.length]}
      receiveShadow
      dispose={null}
    />
  );
}
