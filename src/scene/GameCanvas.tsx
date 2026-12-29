import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping, PCFShadowMap } from 'three';
import { useGameStore } from '../store/gameStore.ts';
import { AdaptiveQuality } from './AdaptiveQuality.tsx';
import { Animals } from './Animals.tsx';
import { CameraRig } from './CameraRig.tsx';
import { Daylight } from './Daylight.tsx';
import { FelledTrees } from './FelledTrees.tsx';
import { Fires } from './Fires.tsx';
import { Forest } from './Forest.tsx';
import { GameLoop } from './GameLoop.tsx';
import { Grass } from './Grass.tsx';
import { HandsLayer } from './Hands.tsx';
import { LogItems } from './LogItems.tsx';
import { Particles } from './Particles.tsx';
import { Quad } from './Quad.tsx';
import { Sky } from './Sky.tsx';
import { SunShafts } from './SunShafts.tsx';
import { Terrain } from './Terrain.tsx';
import { Undergrowth } from './Undergrowth.tsx';
import { Weather } from './Weather.tsx';
import { Yard } from './Yard.tsx';

/** Плотность пикселей для каждого уровня качества. */
const PIXEL_RATIO = [1.6, 1.15, 1, 0.8];

/**
 * 3D-сцена. Canvas из React Three Fiber создаёт рендерер и камеру,
 * а всё внутри него это обычные компоненты React, только вместо <div> они рисуют <mesh>.
 */
export function GameCanvas() {
  const quality = useGameStore((s) => s.quality);
  return (
    <Canvas
      shadows={{ type: PCFShadowMap }}
      dpr={Math.min(window.devicePixelRatio, PIXEL_RATIO[quality]!)}
      camera={{ fov: 58, near: 0.08, far: 620, position: [0, 8, 25] }}
      // Neutral мягко гасит пересветы и не меняет оттенки, в отличие от «киношных» режимов.
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
    >
      <GameLoop />
      <CameraRig />
      <AdaptiveQuality />

      <Daylight />
      <Sky />
      <Terrain />
      <Grass />
      <Undergrowth />
      <Forest />
      <Yard />
      <Weather />
      <SunShafts />

      <FelledTrees />
      <LogItems />
      <Particles />
      <Quad />
      <Fires />
      <Animals />

      <HandsLayer />
    </Canvas>
  );
}
