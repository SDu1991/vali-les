import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DirectionalLight, Fog, HemisphereLight, Object3D, PointLight, SpotLight, Vector3 } from 'three';
import { clock } from '../game/core/clock.ts';
import { approach } from '../game/core/math.ts';
import { softLook } from '../game/models/materials.ts';
import { cave } from '../game/systems/caves.ts';
import { daylight } from '../game/systems/daylight.ts';
import { fireStrength, nearestFire } from '../game/systems/fires.ts';
import { player } from '../game/systems/player.ts';
import { quad } from '../game/systems/quad.ts';
import { session } from '../game/systems/session.ts';
import { swim } from '../game/systems/swimming.ts';
import { useGameStore } from '../store/gameStore.ts';
import { requestShadows, updateShadowSchedule } from './shadowPass.ts';

/** Тени рисуются только в квадрате 84 × 84 м вокруг игрока. */
const SHADOW_HALF = 42;
const SHADOW_MAP = 2048;
/** Сдвигаем карту теней ровно на её пиксель, иначе края теней дрожат. */
const TEXEL = (SHADOW_HALF * 2) / SHADOW_MAP;

/** Через сколько метров пути карта теней переезжает за игроком. */
const SHADOW_STEP = 4;

/** Цвет воды у поверхности и на глубине. */
const SHALLOW = new Color(0x3f9c9a);
const DEEP = new Color(0x1b6a80);
const underwaterFog = new Color();
const underwater = { value: 0 };

/** Солнце, рассеянный свет, фонарь, свет костра и туман. */
export function Daylight() {
  const quality = useGameStore((s) => s.quality);
  const sun = useRef<DirectionalLight>(null!);
  const ambient = useRef<HemisphereLight>(null!);
  const lamp = useRef<SpotLight>(null!);
  const fire = useRef<PointLight>(null!);
  const fog = useRef<Fog>(null!);
  const sunTarget = useMemo(() => new Object3D(), []);
  const lampTarget = useMemo(() => new Object3D(), []);
  const shadowSun = useMemo(() => new Vector3(), []);
  useEffect(requestShadows, [quality]);

  useFrame(({ camera }, delta) => {
    const { night, sunDirection, viewDistance } = daylight;
    // Карту теней двигаем шагами: пока солнце и игрок почти на месте, старая карта ещё верна.
    const { position } = sunTarget;
    if (
      Math.hypot(player.x - position.x, player.z - position.z) > SHADOW_STEP ||
      Math.abs(player.y - position.y) > 3 || shadowSun.angleTo(sunDirection) > 0.006
    ) {
      position.set(Math.round(player.x / TEXEL) * TEXEL, player.y, Math.round(player.z / TEXEL) * TEXEL);
      shadowSun.copy(sunDirection);
      requestShadows();
    }
    if (!cave.deep) updateShadowSchedule();
    sun.current.position.copy(position).addScaledVector(shadowSun, 120);
    sun.current.color.copy(daylight.sun);
    // Под землёй солнца нет.
    const { dark } = cave;
    sun.current.intensity = daylight.sunPower * (1 - dark);
    ambient.current.intensity = daylight.ambient * (1 - dark * 0.8);
    // Ночью предметы светятся слабее, иначе темнота пропадёт.
    softLook.uGlow.value = (0.28 - night * 0.17) * (1 - dark * 0.75);
    softLook.uRim.value = 0.35 - night * 0.1;
    softLook.uRimColor.value.copy(daylight.sun);
    softLook.uSunDirection.value.copy(sunDirection);
    softLook.uSunColor.value.copy(daylight.sun).multiplyScalar((1 - night * 0.85) * (1 - dark));

    fog.current.color.copy(daylight.horizon).multiplyScalar(1 - dark * 0.9);
    fog.current.far = viewDistance * (1 - night * 0.2);
    fog.current.near = viewDistance * 0.12;
    if (swim.under > 0.01 || underwater.value > 0.01) {
      // Под водой видно недалеко, и чем глубже, тем темнее и синее.
      underwater.value = swim.under;
      const gloom = Math.exp(-swim.depth * 0.075) * (1 - night * 0.72) * (1 - dark * 0.8);
      underwaterFog.copy(SHALLOW).lerp(DEEP, Math.min(1, swim.depth / 9)).multiplyScalar(0.3 + gloom * 0.85);
      fog.current.color.lerp(underwaterFog, swim.under);
      const clear = (session.save.gear.mask ? 34 : 19) * (0.65 + gloom * 0.5);
      fog.current.far += (clear - fog.current.far) * swim.under;
      fog.current.near += (-2 - fog.current.near) * swim.under;
      sun.current.intensity *= 1 - swim.under * (1 - gloom * 0.62);
      ambient.current.intensity *= 1 - swim.under * (1 - 0.42 - gloom * 0.5);
    }

    const lampOn = quad.riding ? night > 0.3 : Boolean(session.save.gear.lamp) && (night > 0.35 || dark > 0.3);
    const playing = useGameStore.getState().screen !== 'menu';
    lamp.current.intensity = approach(lamp.current.intensity, lampOn && playing ? 60 : 0, 4, delta);
    lamp.current.position.copy(camera.position);
    camera.getWorldDirection(lampTarget.position).multiplyScalar(8).add(camera.position);

    const flicker = 0.85 + Math.sin(clock.time * 13) * 0.08 + Math.sin(clock.time * 7.7) * 0.08;
    const { fire: source } = nearestFire(player.x, player.z);
    fire.current.position.set(source.x, source.y + 1.1, source.z);
    fire.current.intensity = (14 + night * 52) * flicker * fireStrength(source) * source.size;
    if (cave.torch > 0 && dark > 0.2) {
      // Факел в руке освещает сундуки и всё, что сделано не из камня.
      fire.current.position.copy(camera.position);
      fire.current.intensity = 40 * flicker * dark;
    }
  });

  return (
    <>
      <fog ref={fog} attach="fog" args={[0xb9d3dc, 20, 200]} />
      <hemisphereLight ref={ambient} args={[0xeaf4ff, 0xe3d6b4, 1.5]} />
      <primitive object={sunTarget} />
      <directionalLight
        ref={sun}
        target={sunTarget}
        castShadow={quality < 3}
        shadow-mapSize={[SHADOW_MAP, SHADOW_MAP]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.06}
        shadow-radius={3.5}
        shadow-intensity={0.72} // мягкая полупрозрачная тень, а не чёрная
      >
        <orthographicCamera
          attach="shadow-camera"
          args={[-SHADOW_HALF, SHADOW_HALF, SHADOW_HALF, -SHADOW_HALF, 10, 260]}
        />
      </directionalLight>
      <primitive object={lampTarget} />
      <spotLight
        ref={lamp} target={lampTarget} color={0xffe7b8}
        intensity={0} distance={46} angle={0.62} penumbra={0.6} decay={1.2}
      />
      <pointLight ref={fire} position={[0, 1.2, 0]} color={0xff9440} distance={26} decay={1.4} />
    </>
  );
}
