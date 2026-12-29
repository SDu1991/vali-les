import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Mesh } from 'three';
import { clock } from '../game/core/clock.ts';
import { outdoorMaterial, solidMaterial } from '../game/models/materials.ts';
import { makeAxe } from '../game/models/toolModels.ts';
import {
  makeGrandpaFace, makeSapling, makeSawDisc, makeShopkeeper, makeYard,
} from '../game/models/yardModel.ts';
import { sawmill } from '../game/systems/economy.ts';
import { player } from '../game/systems/player.ts';
import { grandpaTree } from '../game/world/forest.ts';
import { chopBlock, sawTable } from '../game/world/structures.ts';
import { YARD } from '../game/world/yard.ts';
import { useGameStore } from '../store/gameStore.ts';
import { useWorldStore } from '../store/worldStore.ts';
import { Follow, Structures } from './Structures.tsx';

/** Двор: лавка, приёмка, костёр, вывески и Дед-Дуб вдалеке. */
export function Yard() {
  const yard = useMemo(makeYard, []);
  const oldAxe = useMemo(() => makeAxe(0), []);
  const sapling = useMemo(makeSapling, []);
  const finished = useGameStore((s) => s.save.finished);

  return (
    <group dispose={null}>
      <mesh geometry={yard} material={outdoorMaterial} castShadow receiveShadow matrixAutoUpdate={false} />
      {/* Топор, воткнутый в колоду. */}
      <Follow part={chopBlock}>
        <mesh
          geometry={oldAxe} material={solidMaterial} castShadow
          position={[0.35, 1.08, 0]} rotation={[0, 0, 2.45]} scale={1.15}
        />
      </Follow>
      <Structures />
      <Shopkeeper />
      <Follow part={sawTable}>
        <SawDisc />
      </Follow>
      <StandingGrandpaFace />
      {finished && (
        <mesh
          geometry={sapling} material={solidMaterial} castShadow
          position={[YARD.sapling.x, 0, YARD.sapling.z]}
        />
      )}
    </group>
  );
}

/** Степаныч дышит и поворачивается к игроку. */
function Shopkeeper() {
  const ref = useRef<Mesh>(null!);
  const geometry = useMemo(makeShopkeeper, []);
  const { x, z } = YARD.shop;
  useFrame(() => {
    ref.current.rotation.y = Math.atan2(player.x - x, player.z - z - 1.5) * 0.6;
    ref.current.position.y = Math.sin(clock.time * 1.6) * 0.02;
  });
  return <mesh ref={ref} geometry={geometry} material={solidMaterial} position={[x, 0, z + 1.5]} castShadow />;
}

function SawDisc() {
  const ref = useRef<Mesh>(null!);
  const geometry = useMemo(makeSawDisc, []);
  useFrame((_, delta) => {
    sawmill.spin = Math.max(0, sawmill.spin - delta);
    ref.current.rotation.z -= delta * (sawmill.spin > 0 ? 22 : 1.2);
  });
  return <mesh ref={ref} geometry={geometry} material={solidMaterial} position={[0.6, 0.4, 0]} castShadow />;
}

/** Дед смотрит в сторону двора. */
const GRANDPA_FACING = Math.atan2(-grandpaTree.z, -grandpaTree.x);
const FACE_OFFSET = 1.86;
const FACE_HEIGHT = 6.2;

/** Лицо Деда. cutHeight вычитается, когда верх ствола уже отделился и падает. */
export function GrandpaFace({ cutHeight = 0 }: { cutHeight?: number }) {
  const geometry = useMemo(makeGrandpaFace, []);
  return (
    <mesh
      geometry={geometry} material={solidMaterial} castShadow dispose={null}
      position={[
        Math.cos(GRANDPA_FACING) * FACE_OFFSET, FACE_HEIGHT - cutHeight,
        Math.sin(GRANDPA_FACING) * FACE_OFFSET,
      ]}
      rotation-y={Math.PI / 2 - GRANDPA_FACING}
    />
  );
}

function StandingGrandpaFace() {
  // Список пней меняется, когда Дед падает: тогда лицо отсюда убираем.
  useWorldStore((s) => s.stumps);
  if (grandpaTree.state === 'down') return null;
  return (
    <group position={[grandpaTree.x, grandpaTree.y, grandpaTree.z]}>
      <GrandpaFace />
    </group>
  );
}
