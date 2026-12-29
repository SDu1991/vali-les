import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Group } from 'three';
import { SP } from '../data/species.ts';
import { clock } from '../game/core/clock.ts';
import { barkMaterial, leafMaterial, swayBarkMaterial } from '../game/models/materials.ts';
import { TREE_MODELS } from '../game/models/treeModels.ts';
import { player } from '../game/systems/player.ts';
import type { Tree } from '../game/world/forest.ts';
import { useWorldStore, type CuttingTree, type FallingTree, type Stump } from '../store/worldStore.ts';
import { GrandpaFace } from './Yard.tsx';

/** Подрубленные деревья, падающие деревья и пни. */
export function FelledTrees() {
  const cutting = useWorldStore((s) => s.cutting);
  const falling = useWorldStore((s) => s.falling);
  const stumps = useWorldStore((s) => s.stumps);
  return (
    <group dispose={null}>
      {cutting.map((item) => <Cutting key={item.tree.id} item={item} />)}
      {falling.map((fall) => <Falling key={fall.id} fall={fall} />)}
      {stumps.map((stump) => <CutStump key={stump.tree.id} stump={stump} />)}
    </group>
  );
}

/** Пней за игру набираются сотни, поэтому дальние не рисуем. */
const STUMP_DISTANCE = 65;

function CutStump({ stump: { tree, geometry, shared } }: { stump: Stump }) {
  const ref = useRef<Group>(null!);
  useFrame(() => {
    ref.current.visible = Math.hypot(tree.x - player.x, tree.z - player.z) < STUMP_DISTANCE;
  });
  return (
    <group ref={ref} position={[tree.x, tree.y, tree.z]} dispose={null}>
      <mesh geometry={geometry} material={barkMaterial} scale={shared ? tree.scale : 1} castShadow receiveShadow />
      <Roots tree={tree} />
    </group>
  );
}

function Crown({ tree, cutHeight = 0 }: { tree: Tree; cutHeight?: number }) {
  const { wood, leaves } = TREE_MODELS[tree.species]!.crown;
  return (
    <group position-y={-cutHeight} rotation-y={tree.rotation} scale={tree.scale}>
      <mesh geometry={wood} material={swayBarkMaterial} castShadow />
      {leaves && <mesh geometry={leaves} material={leafMaterial} castShadow />}
    </group>
  );
}

function Roots({ tree }: { tree: Tree }) {
  return (
    <mesh
      geometry={TREE_MODELS[tree.species]!.roots} material={barkMaterial}
      rotation-y={tree.rotation} scale={tree.scale} castShadow receiveShadow
    />
  );
}

function Cutting({ item }: { item: CuttingTree }) {
  const { tree, cut } = item;
  const group = useRef<Group>(null!);
  useFrame(() => {
    // Дрожит после удара топором, толстые деревья почти не шевелятся.
    group.current.rotation.z =
      Math.sin(clock.time * 60) * 0.006 * Math.min(1, 0.3 / tree.radius) * (item.shake > 0 ? 1 : 0);
  });
  return (
    <group ref={group} position={[tree.x, tree.y, tree.z]} dispose={null}>
      <mesh geometry={cut.geometry} material={barkMaterial} castShadow receiveShadow />
      <Roots tree={tree} />
      <Crown tree={tree} />
    </group>
  );
}

function Falling({ fall }: { fall: FallingTree }) {
  const group = useRef<Group>(null!);
  useFrame(() => {
    group.current.position.copy(fall.position);
    group.current.quaternion.setFromAxisAngle(fall.axis, fall.angle);
  });
  return (
    <group ref={group} position={fall.start} dispose={null}>
      <mesh
        geometry={fall.geometry} material={barkMaterial}
        position-y={-fall.cutHeight} castShadow receiveShadow
      />
      <Crown tree={fall.tree} cutHeight={fall.cutHeight} />
      {fall.tree.species === SP.grandpa && <GrandpaFace cutHeight={fall.cutHeight} />}
    </group>
  );
}
