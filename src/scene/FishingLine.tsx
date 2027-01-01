import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Line, LineBasicMaterial, Mesh, Vector3 } from 'three';
import { clock } from '../game/core/clock.ts';
import { makeFloat } from '../game/models/fishModels.ts';
import { solidMaterial } from '../game/models/materials.ts';
import { fishing, isRodInHands } from '../game/systems/fishing.ts';
import { swim } from '../game/systems/swimming.ts';
import { useGameStore } from '../store/gameStore.ts';

const POINTS = 18;
const end = new Vector3();

/** Леска от кончика удочки до поплавка и сам поплавок. */
export function FishingLine() {
  const float = useRef<Mesh>(null!);
  const shape = useMemo(makeFloat, []);
  const line = useMemo(() => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(POINTS * 3), 3).setUsage(DynamicDrawUsage));
    const object = new Line(geometry, new LineBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.75 }));
    object.frustumCulled = false;
    object.renderOrder = 6;
    return object;
  }, []);

  useFrame(() => {
    const shown = isRodInHands() && !swim.active && useGameStore.getState().screen !== 'menu';
    line.visible = float.current.visible = shown;
    if (!shown) return;
    const { stage, tip } = fishing;
    const resting = stage === 'idle' || stage === 'charge';
    if (resting) {
      // Поплавок висит на короткой леске и раскачивается.
      end.set(tip.x + Math.sin(clock.time * 1.6) * 0.03, tip.y - 0.5, tip.z + Math.cos(clock.time * 1.3) * 0.03);
    } else end.copy(fishing.float);
    float.current.position.copy(end);
    // Вдали поплавок рисуем крупнее, иначе его не разглядеть.
    float.current.scale.setScalar(resting ? 1 : Math.min(3.2, Math.max(1, tip.distanceTo(end) / 5)));
    float.current.rotation.set(Math.sin(clock.time * 1.7) * 0.12 + (stage === 'fight' ? 0.7 : 0), 0, Math.cos(clock.time * 1.4) * 0.12);
    const positions = line.geometry.getAttribute('position');
    const length = tip.distanceTo(end);
    const sag = resting ? 0 : stage === 'fight' ? (1 - Math.min(1, fishing.tension * 1.6)) * 0.5 : Math.min(1.1, length * 0.07);
    for (let i = 0; i < POINTS; i++) {
      const t = i / (POINTS - 1);
      positions.setXYZ(i, tip.x + (end.x - tip.x) * t, tip.y + (end.y - tip.y) * t - Math.sin(t * Math.PI) * sag, tip.z + (end.z - tip.z) * t);
    }
    positions.needsUpdate = true;
  });

  return (
    <>
      <primitive object={line} dispose={null} />
      <mesh ref={float} geometry={shape} material={solidMaterial} visible={false} />
    </>
  );
}
