import Box from '@mui/material/Box';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type PointerEvent, type WheelEvent } from 'react';
import { Color, Group, NeutralToneMapping, PerspectiveCamera } from 'three';
import { dogModel } from '../game/models/beastModels.ts';
import { heroLook, makeHero } from '../game/models/heroModel.ts';
import { ModelBuilder } from '../game/models/ModelBuilder.ts';
import { solidMaterial } from '../game/models/materials.ts';
import { posedAnimal } from '../game/models/animalModels.ts';
import type { SkinId } from '../data/skins.ts';
import type { SaveData } from '../store/save.ts';

const ringColor = new Color();

/** Поворот и приближение: их меняет палец или мышь, а читает сцена каждый кадр. */
interface Spin {
  angle: number;
  speed: number;
  zoom: number;
  held: boolean;
}

/** Персонаж на подставке: крутится пальцем, приближается колёсиком или двумя пальцами. */
export function HeroViewer({ save, skin }: { save: SaveData; skin: SkinId }) {
  const spin = useRef<Spin>({ angle: -0.55, speed: 0, zoom: 1, held: false });
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const gap = (): number => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };
  const release = (event: PointerEvent): void => {
    fingers.current.delete(event.pointerId);
    spin.current.held = fingers.current.size > 0;
  };
  return (
    <Box
      role="img" aria-label="Твой персонаж в 3D. Поверни его пальцем или мышью"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        spin.current.held = true;
      }}
      onPointerMove={(event) => {
        const last = fingers.current.get(event.pointerId);
        if (!last) return;
        const before = gap();
        const dx = event.clientX - last.x;
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (fingers.current.size > 1) {
          if (before > 0) zoomBy(spin.current, gap() / before);
        } else {
          spin.current.angle += dx * 0.011;
          spin.current.speed = dx * 0.5;
        }
      }}
      onPointerUp={release} onPointerCancel={release}
      onWheel={(event: WheelEvent) => zoomBy(spin.current, event.deltaY < 0 ? 1.08 : 0.93)}
      sx={{
        position: 'relative', height: 'min(58vh, 430px)', minHeight: 230, borderRadius: '18px', overflow: 'hidden', cursor: 'grab', touchAction: 'pan-y',
        background: 'radial-gradient(circle at 50% 38%, #fdf3da 0%, #e9d6ac 55%, #c9b184 100%)', '&:active': { cursor: 'grabbing' },
      }}
    >
      <Canvas dpr={Math.min(window.devicePixelRatio, 2)} camera={{ fov: 30, near: 0.1, far: 30 }} gl={{ antialias: true, alpha: true, toneMapping: NeutralToneMapping }} style={{ touchAction: 'pan-y' }}>
        <hemisphereLight args={[0xffffff, 0xe6c99a, 1.7]} />
        <directionalLight position={[-2, 4, 4]} intensity={2} />
        <directionalLight position={[3, 2, -3]} intensity={0.9} color={0xbfe0ff} />
        <Stage save={save} skin={skin} spin={spin} />
      </Canvas>
    </Box>
  );
}

function zoomBy(spin: Spin, factor: number): void {
  spin.zoom = Math.min(2.1, Math.max(0.85, spin.zoom * factor));
}

function Stage({ save, skin, spin }: { save: SaveData; skin: SkinId; spin: React.RefObject<Spin> }) {
  const table = useRef<Group>(null!);
  const { width, height } = useThree((state) => state.size);
  // Пересобираем модель, только когда поменялось то, что на ней видно.
  const key = JSON.stringify(heroLook({ ...save, skin }));
  const hero = useMemo(() => makeHero(heroLook({ ...save, skin })), [key]);
  useEffect(() => hero.dispose, [hero]);
  const pet = useMemo(() => (save.dog ? posedAnimal(dogModel(save.dog), solidMaterial) : null), [save.dog]);
  const stand = useMemo(
    () => new ModelBuilder().cylinder([0.98, 1.05], 0.16, [0, -0.08, 0], 0x8a6244, undefined, 48).cylinder(0.94, 0.02, [0, 0.005, 0], (x, _y, z) => {
      const ring = Math.sin(Math.hypot(x, z) * 46 + Math.sin(Math.atan2(z, x) * 5) * 0.5) * 0.5 + 0.5;
      return ringColor.setRGB(0.78 + ring * 0.1, 0.56 + ring * 0.1, 0.32 + ring * 0.08).clone();
    }, undefined, 64).build(),
    [],
  );
  useEffect(() => () => stand.dispose(), [stand]);

  useFrame(({ camera, clock }, delta) => {
    const s = spin.current;
    const time = clock.elapsedTime;
    if (!s.held) {
      // Крутится по инерции, а потом медленно сам.
      s.angle += (s.speed + 0.22) * Math.min(delta, 0.05);
      s.speed *= Math.exp(-delta * 3);
    }
    table.current.rotation.y = s.angle;
    // Дышит, поглядывает по сторонам и переминается.
    const breath = Math.sin(time * 1.9);
    hero.body.scale.set(1 + breath * 0.006, 1 + breath * 0.004, 1 + breath * 0.008);
    hero.body.rotation.z = Math.sin(time * 0.7) * 0.012;
    hero.head.rotation.set(Math.sin(time * 0.9) * 0.03, Math.sin(time * 0.55) * 0.22, Math.sin(time * 0.43) * 0.03);
    hero.arms[0].rotation.set(-0.16 + breath * 0.015, 0, -0.17);
    hero.arms[1].rotation.set(0.05 + Math.sin(time * 1.1) * 0.03, 0, 0.2 + breath * 0.01);
    if (!(camera instanceof PerspectiveCamera)) return;
    // Персонаж целиком помещается и в узком, и в низком окне.
    const fit = Math.max(1, (pet ? 1.2 : 0.92) / (width / height));
    const distance = (5.15 * fit) / s.zoom;
    const look = 0.9 + (s.zoom - 1) * 0.5;
    camera.position.set(0, look + 0.35, distance);
    camera.lookAt(0, look, 0);
  });

  return (
    <group ref={table}>
      <mesh geometry={stand} material={solidMaterial} scale={pet ? [1.32, 1, 1.32] : 1} />
      <primitive object={hero.root} dispose={null} />
      {pet && <primitive object={pet} position={[0.82, 0.015, 0.32]} rotation={[0, Math.PI - 0.35, 0]} scale={0.95} dispose={null} />}
    </group>
  );
}
