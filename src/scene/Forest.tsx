import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Group, Mesh, type BufferGeometry, type Material } from 'three';
import { SPECIES } from '../data/species.ts';
import { clock } from '../game/core/clock.ts';
import { makeForestProps } from '../game/models/forestProps.ts';
import { getImpostors, type Impostors } from '../game/models/impostors.ts';
import { barkMaterial, leafMaterial, stoneMaterial, swayBarkMaterial, windUniform } from '../game/models/materials.ts';
import { TREE_MODELS, type TreeShape } from '../game/models/treeModels.ts';
import { daylight } from '../game/systems/daylight.ts';
import { player } from '../game/systems/player.ts';
import { forest, treeMatrices, trees } from '../game/world/forest.ts';
import { useGameStore } from '../store/gameStore.ts';
import { InstanceList } from './instances.ts';
import { addShadowCaster, requestShadows } from './shadowPass.ts';
import { isInView, view } from './view.ts';

/**
 * Больше 4000 деревьев. Рисуем только те, что попали в кадр, и чем дальше дерево, тем оно проще:
 * подробное, среднее, простое, а совсем далеко это картинка. Одинаковые деревья рисуются
 * за один вызов видеокарты.
 */

const isPhone = matchMedia('(pointer: coarse)').matches;
/** До какого расстояния рисовать подробную, среднюю и простую модель, м. */
const DISTANCES = isPhone ? [9, 26, 58] : [20, 48, 85];
/** При низком качестве подробные модели видны ближе. */
const QUALITY_SCALE = [1, 0.8, 0.62, 0.45];
/** Тень бросают только деревья рядом с игроком, м. */
const SHADOW_DISTANCE = isPhone ? 34 : 46;

export function Forest() {
  const gl = useThree((state) => state.gl);
  const props = useMemo(makeForestProps, []);
  const lists = useMemo(() => createLists(getImpostors(gl)), [gl]);
  const shadowRoot = useRef<Group>(null!);
  const seen = useRef({ stamp: -1, version: -1, quality: -1, fog: 0 });

  useEffect(() => addShadowCaster({ root: shadowRoot.current, refresh: () => fillShadows(lists.shadows) }), [lists]);

  useFrame(() => {
    windUniform.value = clock.time;
    const { quality } = useGameStore.getState();
    const last = seen.current;
    if (last.version !== forest.version) requestShadows();
    const same =
      last.stamp === view.stamp && last.version === forest.version && last.quality === quality &&
      Math.abs(last.fog - daylight.viewDistance) < 2;
    if (same) return;
    seen.current = { stamp: view.stamp, version: forest.version, quality, fog: daylight.viewDistance };
    fillVisible(lists.visible, QUALITY_SCALE[quality]!);
  });

  return (
    <>
      {lists.visible.flat().flatMap((list) => list?.meshes ?? []).map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} dispose={null} />
      ))}
      <group ref={shadowRoot}>
        {lists.shadows.flatMap((list) => list.meshes).map((mesh) => (
          <primitive key={mesh.uuid} object={mesh} dispose={null} />
        ))}
      </group>
      {props.stones.map((geometry, i) => <Props key={i} geometry={geometry} material={stoneMaterial} />)}
      {props.wood.map((geometry, i) => <Props key={i} geometry={geometry} material={barkMaterial} />)}
    </>
  );
}

interface Lists {
  /** visible[порода][подробность] */
  visible: (InstanceList | null)[][];
  shadows: InstanceList[];
}

function createLists({ material, geometries }: Impostors): Lists {
  const counts = SPECIES.map(() => 0);
  for (const tree of trees) counts[tree.species]!++;
  const parts = ({ wood, leaves }: TreeShape): [BufferGeometry, Material][] =>
    leaves ? [[wood, swayBarkMaterial], [leaves, leafMaterial]] : [[wood, swayBarkMaterial]];

  const visible = SPECIES.map((_, species) => {
    const model = TREE_MODELS[species]!;
    const count = counts[species]!;
    const flat = geometries[species];
    const lists = [
      new InstanceList(parts(model.near), Math.min(count, 80)),
      new InstanceList(parts(model.middle), Math.min(count, 260)),
      new InstanceList(parts(model.far), Math.min(count, 700)),
      flat ? new InstanceList([[flat, material]], count) : null,
    ];
    lists.forEach((list, detail) => list?.meshes.forEach((mesh) => {
      mesh.receiveShadow = detail < 3;
      // Сначала рисуем близкое: оно закроет дальнее, и видеокарта не будет красить его зря.
      mesh.renderOrder = detail;
    }));
    return lists;
  });

  const shadows = SPECIES.map((_, species) => {
    const list = new InstanceList(parts(TREE_MODELS[species]!.middle), Math.min(counts[species]!, 260));
    list.meshes.forEach((mesh) => (mesh.castShadow = true));
    return list;
  });
  return { visible, shadows };
}

function fillVisible(lists: Lists['visible'], scale: number): void {
  for (const species of lists) for (const list of species) list?.clear();
  const [near, middle, far] = DISTANCES.map((d) => (d * scale) ** 2) as [number, number, number];
  const fog = (daylight.viewDistance + 8) ** 2; // Дальше всё скрыто туманом.
  for (let i = 0; i < trees.length; i++) {
    const tree = trees[i]!;
    if (tree.state !== 'standing') continue;
    const distance = (tree.x - view.x) ** 2 + (tree.z - view.z) ** 2;
    if (distance > fog) continue;
    const half = tree.height * 0.55;
    if (!isInView(tree.x, tree.y + half, tree.z, half + tree.reach)) continue;
    const species = lists[tree.species]!;
    const detail = distance < near ? 0 : distance < middle ? 1 : distance < far ? 2 : 3;
    (species[detail] ?? species[2])!.push(treeMatrices, i);
  }
  for (const species of lists) for (const list of species) list?.flush();
}

function fillShadows(lists: InstanceList[]): void {
  lists.forEach((list) => list.clear());
  for (let i = 0; i < trees.length; i++) {
    const tree = trees[i]!;
    if (tree.state !== 'standing') continue;
    const distance = (tree.x - player.x) ** 2 + (tree.z - player.z) ** 2;
    if (distance < (SHADOW_DISTANCE + tree.reach) ** 2) lists[tree.species]!.push(treeMatrices, i);
  }
  lists.forEach((list) => list.flush());
}

/** Кусок леса с валунами или поваленными стволами. Вдали не рисуется, тень бросает только рядом. */
function Props({ geometry, material }: { geometry: BufferGeometry; material: Material }) {
  const ref = useRef<Mesh>(null!);
  const stamp = useRef(-1);
  useFrame(() => {
    if (stamp.current === view.stamp) return;
    stamp.current = view.stamp;
    const { center, radius } = geometry.boundingSphere!;
    const distance = Math.hypot(view.x - center.x, view.z - center.z) - radius;
    ref.current.visible = distance < PROPS_DISTANCE;
    ref.current.castShadow = distance < 20;
  });
  return (
    <mesh
      ref={ref} geometry={geometry} material={material} receiveShadow
      matrixAutoUpdate={false} dispose={null}
    />
  );
}
const PROPS_DISTANCE = 70;
