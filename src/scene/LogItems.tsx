import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Mesh, type Quaternion } from 'three';
import { SPECIES } from '../data/species.ts';
import { clock } from '../game/core/clock.ts';
import { barkMaterial, glowMaterial, solidMaterial } from '../game/models/materials.ts';
import { hands } from '../game/systems/toolUse.ts';
import {
  useWorldStore, type CutMark, type FlyingItem, type LooseItem,
} from '../store/worldStore.ts';

/** Лежащие стволы с метками, отдельные брёвна, находки и всё, что летит в рюкзак. */
export function LogItems() {
  const trunks = useWorldStore((s) => s.trunks);
  const loose = useWorldStore((s) => s.loose);
  const flying = useWorldStore((s) => s.flying);
  return (
    <group dispose={null}>
      {trunks.map((trunk) => (
        <group key={trunk.id} dispose={null}>
          {trunk.logs.map((log, i) =>
            log.released ? null : (
              <mesh
                key={i} geometry={log.geometry} material={barkMaterial}
                position={log.position} quaternion={trunk.quaternion} castShadow receiveShadow
                dispose={null}
              />
            ),
          )}
          {trunk.marks.map((mark, i) =>
            mark.done ? null : (
              <Mark
                key={i} mark={mark} quaternion={trunk.quaternion}
                woodColor={SPECIES[trunk.species]!.woodColor}
              />
            ),
          )}
        </group>
      ))}
      {loose.map((item) => <Loose key={item.id} item={item} />)}
      {flying.map((item) => <Flying key={item.id} item={item} />)}
    </group>
  );
}

interface MarkProps {
  mark: CutMark;
  quaternion: Quaternion;
  woodColor: number;
}

/** Оранжевое кольцо. Древесина под ним тает по мере распила. */
function Mark({ mark, quaternion, woodColor }: MarkProps) {
  const core = useRef<Mesh>(null!);
  const ring = useRef<Mesh>(null!);
  useFrame(() => {
    const left = 0.12 + 0.88 * (1 - mark.progress);
    core.current.scale.set(left, 1, left);
    const { target } = hands;
    const aimed = target?.kind === 'mark' && target.mark === mark;
    ring.current.scale.setScalar(aimed ? 1.08 + Math.sin(clock.time * 9) * 0.05 : 1);
  });
  const r = mark.radius;
  return (
    <group position={mark.position} quaternion={quaternion}>
      <mesh ref={core} castShadow>
        <cylinderGeometry args={[r * 0.97, r * 0.97, 0.12, 36]} />
        <meshLambertMaterial color={woodColor} emissive={woodColor} emissiveIntensity={0.25} />
      </mesh>
      <mesh ref={ring}>
        <cylinderGeometry args={[r * 1.05, r * 1.05, 0.045, 36]} />
        <meshLambertMaterial color={0xff9d5c} emissive={0xff9d5c} emissiveIntensity={0.45} />
      </mesh>
    </group>
  );
}

function Loose({ item }: { item: LooseItem }) {
  const ref = useRef<Mesh>(null!);
  const isLog = item.content.kind === 'log';
  useFrame((_, delta) => {
    const mesh = ref.current;
    mesh.position.copy(item.position);
    if (isLog) return;
    // Находки парят и крутятся, чтобы их было легче заметить.
    mesh.position.y += 0.35 + Math.sin(clock.time * 3) * 0.1;
    mesh.rotateY(delta * 2);
  });
  return (
    <mesh
      ref={ref} geometry={item.geometry} material={isLog ? barkMaterial : glowMaterial}
      position={item.position} quaternion={item.quaternion} castShadow receiveShadow dispose={null}
    />
  );
}

function Flying({ item }: { item: FlyingItem }) {
  const ref = useRef<Mesh>(null!);
  useFrame((_, delta) => {
    const mesh = ref.current;
    mesh.visible = item.elapsed >= 0;
    mesh.position.copy(item.position);
    mesh.scale.setScalar(item.scale);
    if (mesh.visible) mesh.rotateX(delta * 4);
  });
  return (
    <mesh
      ref={ref} geometry={item.geometry} material={solidMaterial}
      quaternion={item.quaternion} visible={false} castShadow dispose={null}
    />
  );
}
