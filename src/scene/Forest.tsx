import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { InstancedMesh, Mesh, Vector3, type BufferGeometry, type Material } from 'three';
import { SPECIES } from '../data/species.ts';
import { clock } from '../game/core/clock.ts';
import { barkMaterial, leafMaterial, stoneMaterial, swayBarkMaterial, windUniform } from '../game/models/materials.ts';
import { TREE_MODELS } from '../game/models/treeModels.ts';
import { makeForestProps } from '../game/models/forestProps.ts';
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
      {props.stones.map((geometry, i) => <Props key={i} geometry={geometry} material={stoneMaterial} />)}
      {props.wood.map((geometry, i) => <Props key={i} geometry={geometry} material={barkMaterial} />)}
    </>
  );
}

/** Кусок леса с валунами или поваленными стволами. Вдали не рисуется, тень бросает только рядом. */
function Props({ geometry, material }: { geometry: BufferGeometry; material: Material }) {
  const ref = useRef<Mesh>(null!);
  useFrame(({ camera }) => {
    const { center, radius } = geometry.boundingSphere!;
    const distance = Math.hypot(camera.position.x - center.x, camera.position.z - center.z) - radius;
    ref.current.visible = distance < PROPS_DISTANCE;
    ref.current.castShadow = distance < 20;
  });
  return <mesh ref={ref} geometry={geometry} material={material} receiveShadow dispose={null} />;
}
const PROPS_DISTANCE = 70;

/** До какого расстояния рисовать подробную и среднюю модель дерева, м. На телефоне ближе. */
const isPhone = matchMedia('(pointer: coarse)').matches;
const NEAR_DISTANCE = isPhone ? 5 : 12;
const MIDDLE_DISTANCE = isPhone ? 24 : 48;
const SHADOW_DISTANCE = 30;
/** При низком качестве подробные модели видны ещё ближе. */
const QUALITY_SCALE = [1, 0.75, 0.5, 0.3];

function Chunk({ chunk }: { chunk: ForestChunk }) {
  const wood = useRef<InstancedMesh>(null!);
  const leaves = useRef<InstancedMesh>(null);
  const model = TREE_MODELS[chunk.species]!;

  // До первого кадра расставляем деревья по местам.
  useLayoutEffect(() => {
    chunk.meshes = [wood.current, leaves.current].filter((mesh) => mesh !== null);
    chunk.trees.forEach(syncTreeInstance);
    chunk.meshes.forEach((mesh) => mesh.computeBoundingSphere());
    return () => {
      chunk.meshes = [];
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
    const scale = QUALITY_SCALE[useGameStore.getState().quality]!;
    const shape =
      distance < NEAR_DISTANCE * scale ? model.near
      : distance < MIDDLE_DISTANCE * scale ? model.middle
      : model.far;
    wood.current.geometry = shape.wood;
    if (leaves.current && shape.leaves) leaves.current.geometry = shape.leaves;
    for (const mesh of chunk.meshes) {
      mesh.visible = distance < daylight.viewDistance; // Дальше всё скрыто туманом.
      mesh.castShadow = distance < SHADOW_DISTANCE;
    }
  });

  const count = chunk.trees.length;
  return (
    <>
      <instancedMesh ref={wood} args={[model.near.wood, swayBarkMaterial, count]} receiveShadow dispose={null} />
      {model.near.leaves && (
        <instancedMesh ref={leaves} args={[model.near.leaves, leafMaterial, count]} receiveShadow dispose={null} />
      )}
    </>
  );
}
