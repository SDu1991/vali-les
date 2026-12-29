import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DirectionalLight, Group, HemisphereLight, Mesh, PerspectiveCamera, Scene } from 'three';
import { clock } from '../game/core/clock.ts';
import { approach, randomRange, smoothstep } from '../game/core/math.ts';
import { solidMaterial, glossyMaterial } from '../game/models/materials.ts';
import { makeArm, makeAxe, makeSaw } from '../game/models/toolModels.ts';
import { daylight } from '../game/systems/daylight.ts';
import { player } from '../game/systems/player.ts';
import { quad } from '../game/systems/quad.ts';
import { hands } from '../game/systems/toolUse.ts';
import { useGameStore } from '../store/gameStore.ts';
import { FRAME_ORDER } from './frameOrder.ts';

/**
 * Руки с инструментом живут в отдельной сцене и рисуются поверх мира.
 * Так топор никогда не «проваливается» в дерево, к которому игрок подошёл вплотную.
 */
export function HandsLayer() {
  const scene = useMemo(() => new Scene(), []);
  const camera = useMemo(() => new PerspectiveCamera(56, 1, 0.01, 10), []);
  const { width, height } = useThree((state) => state.size);

  useEffect(() => {
    camera.aspect = width / height;
    camera.fov = width < height ? 66 : 56;
    camera.updateProjectionMatrix();
  }, [camera, width, height]);

  // useFrame с положительным порядком забирает отрисовку кадра у Canvas на себя.
  useFrame(({ gl, scene: world, camera: eyes }) => {
    gl.autoClear = false;
    gl.clear();
    gl.render(world, eyes);
    if (useGameStore.getState().screen === 'menu') return;
    gl.clearDepth();
    gl.render(scene, camera);
  }, FRAME_ORDER.render);

  return createPortal(<Hands portrait={width < height} />, scene);
}

type Triple = [number, number, number];
interface Grip {
  position: Triple;
  rotation: Triple;
}

/** Как руки держат топор и пилу: первая рука правая. */
const AXE_GRIP: [Grip, Grip] = [
  { position: [0, 0.06, 0], rotation: [-1, 0, 0.35] },
  { position: [0, 0.3, 0], rotation: [-0.75, 0, -0.75] },
];
const SAW_GRIP: [Grip, Grip] = [
  { position: [0, 0, 0.33], rotation: [-1.1, 0, 0.35] },
  { position: [-0.02, 0.25, -0.04], rotation: [-0.62, 0, -0.42] },
];

function Hands({ portrait }: { portrait: boolean }) {
  const rig = useRef<Group>(null!);
  const chain = useRef<Mesh>(null);
  const ambient = useRef<HemisphereLight>(null!);
  const sun = useRef<DirectionalLight>(null!);
  /** Насколько пила опущена в рез, 0…1. */
  const pressing = useRef(0);

  const axe = useGameStore((s) => s.save.axe);
  const saw = useGameStore((s) => s.save.saw);
  const isSaw = useGameStore((s) => s.save.tool === 'saw' && s.save.saw > 0);
  const arm = useMemo(makeArm, []);
  const axeModel = useMemo(() => makeAxe(axe), [axe]);
  const sawModel = useMemo(() => (saw ? makeSaw(saw) : null), [saw]);

  useFrame((_, delta) => {
    ambient.current.intensity = 1.5 - daylight.night * 0.7;
    sun.current.intensity = 1.9 - daylight.night * 1.2;
    sun.current.color.copy(daylight.sun);
    rig.current.visible = !quad.riding;
    const narrow = portrait ? 0.72 : 1;
    rig.current.scale.setScalar(portrait ? 0.84 : 1);
    if (isSaw) {
      pressing.current = approach(pressing.current, hands.saw === 'cutting' ? 1 : 0, 9, delta);
      poseSaw(rig.current, pressing.current, narrow);
      if (chain.current && hands.saw !== 'idle') chain.current.position.z = -((clock.time * 2.4) % 0.05);
    } else {
      poseAxe(rig.current, narrow);
    }
  });

  const grips = isSaw ? SAW_GRIP : AXE_GRIP;
  return (
    <>
      <hemisphereLight ref={ambient} args={[0xf4f8ff, 0xe6cfae, 1.5]} />
      <directionalLight ref={sun} position={[-1, 2, 1]} />
      <group ref={rig} dispose={null}>
        <group scale={isSaw ? 0.74 : 1}>
          {isSaw && sawModel ? (
            <>
              <mesh geometry={sawModel.body} material={glossyMaterial} dispose={null} />
              <mesh ref={chain} geometry={sawModel.chain} material={solidMaterial} dispose={null} />
            </>
          ) : (
            <mesh geometry={axeModel} material={glossyMaterial} dispose={null} />
          )}
          {grips.map((grip, i) => (
            <mesh key={i} geometry={arm} material={solidMaterial} {...grip} />
          ))}
        </group>
      </group>
    </>
  );
}

/** Покачивание при ходьбе и опускание рук при смене инструмента. */
function walkSway(): { side: number; down: number } {
  const amount = Math.min(1, player.speed / 4);
  return {
    side: Math.sin(player.walked * 1.5) * 0.012 * amount,
    down: Math.abs(Math.cos(player.walked * 1.5)) * 0.014 * amount + hands.switching ** 2 * 0.7,
  };
}

function poseSaw(rig: Group, pressing: number, narrow: number): void {
  const { side, down } = walkSway();
  const running = useGameStore.getState().screen === 'play';
  const buzz = !running ? 0 : hands.saw === 'idle' ? 0.0018 : 0.006;
  rig.position.set(
    (0.27 - pressing * 0.1) * narrow + side + randomRange(-buzz, buzz),
    -0.34 - down + pressing * 0.06 + randomRange(-buzz, buzz),
    -0.56 - pressing * 0.13,
  );
  rig.rotation.set(0.1 - hands.switching ** 2 * 0.7, 0.16 + pressing * 0.12, -pressing * 0.5);
}

function poseAxe(rig: Group, narrow: number): void {
  const { side, down } = walkSway();
  const t = hands.swing;
  let windUp = 0; // отвели топор назад
  let hit = 0; // топор в дереве
  if (t >= 0) {
    windUp = t < 0.34 ? smoothstep(0, 0.34, t) : 1 - smoothstep(0.34, 0.54, t);
    hit = t < 0.34 ? 0 : t < 0.56 ? smoothstep(0.34, 0.56, t) : 1 - smoothstep(0.6, 1, t);
  }
  rig.position.set(
    (0.36 + windUp * 0.13 - hit * 0.26) * narrow + side,
    -0.56 - down + windUp * 0.13 + hit * 0.13,
    -0.78 + windUp * 0.12 - hit * 0.12,
  );
  rig.rotation.set(
    -0.28 + windUp * 0.35 - hit * 0.62,
    -0.12 - windUp * 0.75 + hit * 0.5,
    -0.05 - windUp * 0.42 + hit * 1.05,
  );
}
