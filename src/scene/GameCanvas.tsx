import { Canvas } from '@react-three/fiber';
import { NeutralToneMapping, PCFShadowMap } from 'three';
import { AdaptiveQuality, BEST_DPR } from './AdaptiveQuality.tsx';
import { Animals } from './Animals.tsx';
import { Boulders } from './Boulders.tsx';
import { CameraRig } from './CameraRig.tsx';
import { Daylight } from './Daylight.tsx';
import { DogView } from './DogView.tsx';
import { FelledTrees } from './FelledTrees.tsx';
import { Fish } from './Fish.tsx';
import { Fires } from './Fires.tsx';
import { FishingLine } from './FishingLine.tsx';
import { Forest } from './Forest.tsx';
import { GameLoop } from './GameLoop.tsx';
import { Grass } from './Grass.tsx';
import { HandsLayer } from './Hands.tsx';
import { LogItems } from './LogItems.tsx';
import { Particles } from './Particles.tsx';
import { Quad } from './Quad.tsx';
import { Sky } from './Sky.tsx';
import { installShadowPass } from './shadowPass.ts';
import { SunShafts } from './SunShafts.tsx';
import { Terrain } from './Terrain.tsx';
import { Undergrowth } from './Undergrowth.tsx';
import { Warmup } from './Warmup.tsx';
import { Caves } from './Caves.tsx';
import { Water } from './Water.tsx';
import { WaterPlants } from './WaterPlants.tsx';
import { Weather } from './Weather.tsx';
import { Wheelbarrow } from './Wheelbarrow.tsx';
import { Neighbours } from './Neighbours.tsx';
import { Woods } from './Woods.tsx';
import { Yard } from './Yard.tsx';

/**
 * 3D-сцена. Canvas из React Three Fiber создаёт рендерер и камеру,
 * а всё внутри него это обычные компоненты React, только вместо <div> они рисуют <mesh>.
 */
export function GameCanvas() {
  return (
    <Canvas
      shadows={{ type: PCFShadowMap }}
      dpr={BEST_DPR}
      camera={{ fov: 58, near: 0.08, far: 620, position: [0, 8, 25] }}
      // Neutral мягко гасит пересветы и не меняет оттенки, в отличие от «киношных» режимов.
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
      onCreated={({ gl }) => installShadowPass(gl)}
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
    >
      <GameLoop />
      <CameraRig />
      <AdaptiveQuality />

      <Daylight />
      <Sky />
      <Terrain />
      <Water />
      <WaterPlants />
      <Fish />
      <FishingLine />
      <Boulders />
      <Caves />
      <Grass />
      <Undergrowth />
      <Forest />
      <Yard />
      <Neighbours />
      <Weather />
      <SunShafts />

      <FelledTrees />
      <Woods />
      <LogItems />
      <Particles />
      <Quad />
      <Wheelbarrow />
      <Fires />
      <Animals />
      <DogView />

      <HandsLayer />
      <Warmup />
    </Canvas>
  );
}
