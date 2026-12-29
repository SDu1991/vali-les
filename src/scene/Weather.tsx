import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferAttribute, CanvasTexture, PointsMaterial } from 'three';
import { ZONE } from '../data/zones.ts';
import { clock } from '../game/core/clock.ts';
import { cave } from '../game/systems/caves.ts';
import { shelter } from '../game/systems/buildings.ts';
import { daylight } from '../game/systems/daylight.ts';
import { currentSeason } from '../game/systems/calendar.ts';
import { currentZone } from '../game/systems/zones.ts';
import { useGameStore } from '../store/gameStore.ts';

/** Что летает в воздухе каждого леса: пыльца, светлячки, листья, снег. */
const AIR = [
  { color: 0xfff6c8, size: 0.05, opacity: 0.55, fall: -0.05, drift: 0.3 },
  { color: 0xfff3b0, size: 0.05, opacity: 0.5, fall: -0.05, drift: 0.2 },
  { color: 0xd8ff70, size: 0.11, opacity: 0.8, fall: 0.05, drift: 0.25 },
  { color: 0xf0a02a, size: 0.17, opacity: 0.95, fall: -0.9, drift: 0.9 },
  { color: 0xffffff, size: 0.13, opacity: 1, fall: -1.7, drift: 0.7 },
  { color: 0xffe9a8, size: 0.07, opacity: 0.8, fall: -0.1, drift: 0.2 },
  { color: 0xffb52e, size: 0.15, opacity: 0.95, fall: -0.6, drift: 0.6 },
  { color: 0xffffff, size: 0.09, opacity: 0.7, fall: -0.7, drift: 1.2 },
  { color: 0xf5e3bd, size: 0.05, opacity: 0.6, fall: -0.08, drift: 0.9 },
  { color: 0xffffff, size: 0.06, opacity: 0.6, fall: 0.04, drift: 0.35 },
  { color: 0xc9f08a, size: 0.07, opacity: 0.6, fall: -0.04, drift: 0.2 },
];

/** Зимой снег идёт везде, осенью с деревьев летят листья. Там, где и так снежно или болото, всё по-старому. */
function airOf(zone: number): number {
  const { id } = currentSeason();
  if (id === 'winter') return ZONE.north;
  const bare = zone === ZONE.north || zone === ZONE.mountains || zone === ZONE.swamp;
  return id === 'autumn' && !bare ? ZONE.oaks : zone;
}

const COUNT = 420;
const WIDTH = 40;
const HEIGHT = 18;

function makeDot(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(16, 16, 2, 16, 16, 15);
  gradient.addColorStop(0, '#fff');
  gradient.addColorStop(0.6, 'rgba(255, 255, 255, 0.8)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return new CanvasTexture(canvas);
}

/** Держит число внутри коробки размера size вокруг center: вылетело с одной стороны, влетело с другой. */
const wrap = (value: number, center: number, size: number): number =>
  value - size * Math.round((value - center) / size);

export function Weather() {
  const attribute = useRef<BufferAttribute>(null!);
  const material = useRef<PointsMaterial>(null!);
  const shown = useRef(0);
  const dot = useMemo(makeDot, []);
  const positions = useMemo(
    () => Float32Array.from({ length: COUNT * 3 }, () => Math.random() * WIDTH), [],
  );

  useFrame(({ camera }, delta) => {
    const { screen } = useGameStore.getState();
    if (screen === 'dialog') return;
    const dt = Math.min(delta, 0.05);
    const zone = airOf(screen === 'menu' ? 0 : currentZone.index);
    const air = AIR[shown.current]!;

    // При смене леса старая погода гаснет, и только потом появляется новая.
    const fireflies = shown.current === ZONE.swamp ? 0.35 + daylight.night * 0.65 : 1;
    const goal = shown.current === zone && !shelter.roofed && cave.dark < 0.3 ? air.opacity * fireflies : 0;
    material.current.opacity += (goal - material.current.opacity) * Math.min(1, dt * 2.5);
    if (shown.current !== zone && material.current.opacity < 0.04) {
      shown.current = zone;
      material.current.color.set(AIR[zone]!.color);
      material.current.size = AIR[zone]!.size;
    }

    const { x: cx, y: cy, z: cz } = camera.position;
    for (let i = 0; i < COUNT; i++) {
      const k = i * 3;
      const x = positions[k]! + Math.sin(clock.time + i) * air.drift * dt;
      const y = positions[k + 1]! + air.fall * dt * (1 + (i % 5) * 0.12);
      const z = positions[k + 2]! + Math.cos(clock.time * 0.8 + i * 2) * air.drift * dt;
      positions[k] = wrap(x, cx, WIDTH);
      positions[k + 1] = wrap(y, cy + 3, HEIGHT);
      positions[k + 2] = wrap(z, cz, WIDTH);
    }
    attribute.current.needsUpdate = true;
  });

  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute ref={attribute} attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        ref={material} map={dot} size={0.05} color={AIR[0]!.color}
        transparent opacity={0} depthWrite={false}
      />
    </points>
  );
}
