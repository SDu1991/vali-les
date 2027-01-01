import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { FISH, type FishId } from '../data/fish.ts';
import { fishModel, fishSkin } from '../game/models/fishModels.ts';
import { loner, schools, type Fish as FishState } from '../game/systems/fish.ts';
import { InstanceList } from './instances.ts';
import { isInView } from './view.ts';

const CAPACITY = 30;
const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const euler = new Euler();
const scale = new Vector3();
const one = new Float32Array(16);

/** Все рыбы вокруг игрока: по одной сетке на вид. */
export function Fish() {
  const lists = useMemo(
    () => new Map<FishId, InstanceList>(FISH.map(({ id }) => [id, new InstanceList([[fishModel(id), fishSkin(id)]], CAPACITY)])),
    [],
  );
  useFrame(() => {
    for (const list of lists.values()) list.clear();
    const draw = (fish: FishState): void => {
      if (!isInView(fish.x, fish.y, fish.z, fish.length)) return;
      position.set(fish.x, fish.y, fish.z);
      rotation.setFromEuler(euler.set(fish.pitch, fish.yaw, 0, 'YXZ'));
      matrix.compose(position, rotation, scale.setScalar(fish.length)).toArray(one);
      lists.get(fish.kind.id)!.push(one, 0);
    };
    for (const school of schools) for (const fish of school.fish) draw(fish);
    if (loner.fish) draw(loner.fish);
    for (const list of lists.values()) list.flush();
  });
  return <>{FISH.map(({ id }) => <primitive key={id} object={lists.get(id)!.meshes[0]!} dispose={null} />)}</>;
}
