import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { PerspectiveCamera, Vector3 } from 'three';
import { clock } from '../game/core/clock.ts';
import { approach, randomRange } from '../game/core/math.ts';
import { groundHeight } from '../game/world/terrain.ts';
import { eyePosition, player } from '../game/systems/player.ts';
import { rest } from '../game/systems/sleep.ts';
import { rifle } from '../game/systems/rifle.ts';
import { swim } from '../game/systems/swimming.ts';
import { quad } from '../game/systems/quad.ts';
import { guide } from '../game/systems/hud.ts';
import { useFrameStore, useGameStore } from '../store/gameStore.ts';
import { cave } from '../game/systems/caves.ts';
import { hudLayout } from '../ui/hudLayout.ts';
import { setDeep, updateView } from './view.ts';
import { FRAME_ORDER } from './frameOrder.ts';

/** Ставит камеру: в меню она кружит вокруг двора, в игре стоит на месте глаз лесоруба. */
export function CameraRig() {
  const orbit = useRef(0);

  useFrame(({ camera, size }, delta) => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const { screen } = useGameStore.getState();
    const portrait = size.width < size.height;
    let fov = 58;
    if (screen === 'menu' || screen === 'loading') {
      orbit.current += Math.min(delta, 0.05) * 0.045;
      placeMenuCamera(camera, orbit.current, portrait);
    } else {
      placePlayerCamera(camera, screen === 'play');
      const boost = quad.riding ? Math.abs(quad.speed) * 0.5 : player.sprinting && player.speed > 5.5 ? 4 : 0;
      const zoom = 1 - rifle.aim * 0.42;
      fov = approach(camera.fov, ((portrait ? 80 : 70) + boost) * zoom, rifle.aim > 0.02 ? 14 : 7, delta);
    }
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld();
    setDeep(cave.deep && screen !== 'menu');
    updateView(camera);
    if (screen === 'play') placeGoalMarker(camera, size.width, size.height);
  }, FRAME_ORDER.camera);

  return null;
}

function placeMenuCamera(camera: PerspectiveCamera, time: number, portrait: boolean): void {
  const radius = portrait ? 31 : 25;
  const angle = 0.9 + Math.sin(time) * 0.75;
  camera.position.set(
    Math.cos(angle) * radius * 0.8, 7.5 + Math.sin(time * 1.3), Math.sin(angle) * radius,
  );
  camera.lookAt(0, portrait ? 0.5 : 2.2, -7);
}

function placePlayerCamera(camera: PerspectiveCamera, moving: boolean): void {
  const shake = moving ? player.shake * 0.05 : 0;
  const jitter = (): number => randomRange(-shake, shake);
  camera.position.copy(eyePosition());
  if (quad.riding) {
    camera.position.x += Math.sin(quad.yaw) * 0.35;
    camera.position.z += Math.cos(quad.yaw) * 0.35;
    camera.position.y = player.y + 1.32 + (moving ? randomRange(-1, 1) * 0.002 * Math.abs(quad.speed) : 0);
  } else if (swim.active) {
    // Вода покачивает, а при гребке голова уходит вперёд.
    camera.position.y += Math.sin(swim.stroke) * 0.03 * swim.effort;
  } else if (!player.airborne) {
    camera.position.y += Math.sin(player.walked * 3) * 0.032 * Math.min(1, player.speed / 4.5) - player.dip;
  }
  camera.position.x += jitter();
  camera.position.y += jitter();
  camera.position.z += jitter();
  camera.rotation.set(
    player.pitch + jitter() * 0.25 - player.kick * 0.014, player.yaw + player.kick * 0.006,
    player.roll + player.lean + jitter() * 0.2 + (swim.active ? Math.sin(clock.time * 0.9) * 0.012 + Math.sin(swim.stroke * 0.5) * 0.02 * swim.effort : 0), 'YXZ',
  );
  if (rest.lying > 0.001) {
    // Лежим на спине: голова на подушке, взгляд в потолок.
    camera.position.lerp(rest.head, rest.lying);
    camera.rotation.x += (1.05 - player.pitch) * rest.lying;
    camera.rotation.z += 0.12 * rest.lying;
  }
}

const point = new Vector3();

/** Переводит точку цели из мира в пиксели экрана. Подпись рисует ui/GoalMarker.tsx. */
function placeGoalMarker(camera: PerspectiveCamera, width: number, height: number): void {
  const { place } = guide.goal;
  const distance = place ? Math.hypot(place.x - player.x, place.z - player.z) : 0;
  if (!place || distance < 5 || clock.time === 0) {
    if (useFrameStore.getState().marker.visible) {
      useFrameStore.setState((s) => ({ marker: { ...s.marker, visible: false } }));
    }
    return;
  }
  point.set(place.x, groundHeight(place.x, place.z) + 3, place.z).project(camera);
  let x = (point.x * 0.5 + 0.5) * width;
  let y = (-point.y * 0.5 + 0.5) * height;
  if (point.z > 1) {
    // Цель за спиной: прижимаем метку к краю, в сторону которого надо повернуться.
    x = width - x < width / 2 ? width : 0;
    y = height * 0.5;
  }
  useFrameStore.setState({
    marker: {
      visible: true,
      x: Math.min(width - 60, Math.max(60, x)),
      // На телефоне метка держится между верхними панелями и кнопками.
      y: useGameStore.getState().touch
        ? Math.min(hudLayout.bottom - 22, Math.max(hudLayout.top + 22, y)) : Math.min(height * 0.66, Math.max(150, y)),
      text: `${place.name}, ${Math.round(distance)} м`,
    },
  });
}
