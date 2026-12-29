import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, Group, Matrix4, Quaternion, Vector3 } from 'three';
import { ZONE } from '../data/zones.ts';
import { UP } from '../game/models/ModelBuilder.ts';
import { makeBoulders } from '../game/models/forestProps.ts';
import { stoneMaterial } from '../game/models/materials.ts';
import { daylight } from '../game/systems/daylight.ts';
import { player } from '../game/systems/player.ts';
import { boulders } from '../game/world/obstacles.ts';
import { zoneAt } from '../game/world/terrain.ts';
import { InstanceList } from './instances.ts';
import { addShadowCaster } from './shadowPass.ts';
import { isInView, view } from './view.ts';

const isPhone = matchMedia('(pointer: coarse)').matches;
/** До какого расстояния валун рисуется подробно, м. */
const DETAILED = isPhone ? 12 : 26;

const STONE_COLORS: Record<number, number> = {
  [ZONE.north]: 0xd3dce2, [ZONE.giants]: 0xb3a18f, [ZONE.rocks]: 0xc9ab86, [ZONE.mountains]: 0xaaa9a6,
};

/** Больше тысячи валунов. Форм всего несколько, а поворот, размер и цвет у каждого свои. */
export function Boulders() {
  const shapes = useMemo(makeBoulders, []);
  const variantOf = (seed: number): number => Math.floor(seed * shapes.length) % shapes.length;
  const { matrices, colors } = useMemo(() => {
    const placed = { matrices: new Float32Array(boulders.length * 16), colors: new Float32Array(boulders.length * 3) };
    const matrix = new Matrix4();
    const turn = new Quaternion();
    boulders.forEach(({ x, y, z, size, flat, yaw, seed }, i) => {
      turn.setFromAxisAngle(UP, yaw);
      matrix.compose(new Vector3(x, y + size * flat * 0.18, z), turn, new Vector3(size, size * flat, size)).toArray(placed.matrices, i * 16);
      new Color(STONE_COLORS[zoneAt(x, z)] ?? 0xaeb2ab).multiplyScalar(0.88 + ((seed * 97) % 1) * 0.2).toArray(placed.colors, i * 3);
    });
    return placed;
  }, []);
  const lists = useMemo(() => {
    const counts = shapes.map((_, i) => boulders.filter((b) => variantOf(b.seed) === i).length);
    return shapes.map(({ near, far }, i) => {
      const [close, distant, shadow] = [
        new InstanceList([[near, stoneMaterial]], counts[i]!, true), new InstanceList([[far, stoneMaterial]], counts[i]!, true),
        new InstanceList([[far, stoneMaterial]], counts[i]!),
      ];
      close.meshes[0]!.receiveShadow = distant.meshes[0]!.receiveShadow = true;
      close.meshes[0]!.renderOrder = distant.meshes[0]!.renderOrder = 1;
      shadow.meshes[0]!.castShadow = true;
      return { close, distant, shadow };
    });
  }, [shapes]);
  const shadowRoot = useRef<Group>(null!);
  const stamp = useRef(-1);

  useEffect(
    () =>
      addShadowCaster({
        root: shadowRoot.current,
        refresh() {
          lists.forEach(({ shadow }) => shadow.clear());
          boulders.forEach(({ x, z, size, seed }, i) => {
            if (size > 0.4 && Math.hypot(x - player.x, z - player.z) < 34 + size) lists[variantOf(seed)]!.shadow.push(matrices, i);
          });
          lists.forEach(({ shadow }) => shadow.flush());
        },
      }),
    [lists, matrices],
  );

  useFrame(() => {
    if (stamp.current === view.stamp) return;
    stamp.current = view.stamp;
    for (const { close, distant } of lists) {
      close.clear();
      distant.clear();
    }
    boulders.forEach(({ x, y, z, size, seed }, i) => {
      const distance = Math.hypot(x - view.x, z - view.z);
      // Мелкий камень вдали не виден, а скалу видно через весь лес.
      if (distance > Math.min(daylight.viewDistance, 30 + size * 75) || !isInView(x, y, z, size * 1.3)) return;
      const { close, distant } = lists[variantOf(seed)]!;
      (distance < DETAILED + size * 4 ? close : distant).push(matrices, i, colors);
    });
    for (const { close, distant } of lists) {
      close.flush();
      distant.flush();
    }
  });

  return (
    <>
      {lists.flatMap(({ close, distant }) => [close, distant]).map(({ meshes }) => (
        <primitive key={meshes[0]!.uuid} object={meshes[0]!} dispose={null} />
      ))}
      <group ref={shadowRoot}>
        {lists.map(({ shadow }) => <primitive key={shadow.meshes[0]!.uuid} object={shadow.meshes[0]!} dispose={null} />)}
      </group>
    </>
  );
}
