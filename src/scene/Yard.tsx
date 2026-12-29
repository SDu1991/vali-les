import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { CanvasTexture, DoubleSide, Mesh, SRGBColorSpace } from 'three';
import { clock } from '../game/core/clock.ts';
import { solidMaterial } from '../game/models/materials.ts';
import { makeAxe } from '../game/models/toolModels.ts';
import {
  makeGrandpaFace, makeSapling, makeSawDisc, makeShopkeeper, makeYard,
} from '../game/models/yardModel.ts';
import { sawmill } from '../game/systems/economy.ts';
import { burst } from '../game/systems/particles.ts';
import { player } from '../game/systems/player.ts';
import { grandpaTree } from '../game/world/forest.ts';
import { SIGNS, YARD, type SignInfo } from '../game/world/yard.ts';
import { useGameStore } from '../store/gameStore.ts';
import { useWorldStore } from '../store/worldStore.ts';

/** Двор: лавка, приёмка, костёр, вывески и Дед-Дуб вдалеке. */
export function Yard() {
  const yard = useMemo(makeYard, []);
  const oldAxe = useMemo(() => makeAxe(0), []);
  const sapling = useMemo(makeSapling, []);
  const finished = useGameStore((s) => s.save.finished);

  return (
    <group dispose={null}>
      <mesh geometry={yard} material={solidMaterial} castShadow receiveShadow />
      {/* Топор, воткнутый в колоду. */}
      <mesh
        geometry={oldAxe} material={solidMaterial} castShadow
        position={[-4.65, 1.38, -3.2]} rotation={[0, 0, 2.45]} scale={1.15}
      />
      {SIGNS.map((sign) => (
        <Sign key={sign.text} {...sign} />
      ))}
      <Shopkeeper />
      <SawDisc />
      <Campfire />
      <StandingGrandpaFace />
      {finished && (
        <mesh
          geometry={sapling} material={solidMaterial} castShadow
          position={[YARD.sapling.x, 0, YARD.sapling.z]}
        />
      )}
    </group>
  );
}

function drawSign({ text, subtitle, width, height, background, color }: SignInfo): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round((512 * height) / width);
  const context = canvas.getContext('2d')!;
  const ink = color ?? '#4a5f55';
  // Табличка со скруглёнными углами.
  const corner = Math.min(44, canvas.height * 0.24);
  context.beginPath();
  context.roundRect(2, 2, canvas.width - 4, canvas.height - 4, corner);
  context.fillStyle = background ?? '#fffaf0';
  context.fill();
  context.beginPath();
  context.roundRect(14, 14, canvas.width - 28, canvas.height - 28, corner * 0.72);
  context.strokeStyle = ink;
  context.lineWidth = 7;
  context.stroke();
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  /** Уменьшает шрифт, пока строка не влезет в табличку. */
  const write = (line: string, y: number, maxSize: number, font: string): void => {
    let size = maxSize;
    do {
      size -= 3;
      context.font = `${size}px ${font}`;
    } while (context.measureText(line).width > 440);
    context.fillText(line, canvas.width / 2, y);
  };
  const titleY = canvas.height * (subtitle ? 0.4 : 0.53);
  write(text, titleY, Math.min(110, canvas.height * 0.55), '"Russo One", sans-serif');
  if (subtitle) write(subtitle, canvas.height * 0.74, 54, '"Rubik Variable", sans-serif');

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function Sign(props: SignInfo) {
  const texture = useMemo(() => drawSign(props), [props.text]);
  return (
    <mesh position={props.position} rotation-y={props.rotationY ?? 0}>
      <planeGeometry args={[props.width, props.height]} />
      <meshLambertMaterial
        map={texture} side={DoubleSide} alphaTest={0.5}
        emissive={0xffffff} emissiveMap={texture} emissiveIntensity={0.25}
      />
    </mesh>
  );
}

/** Степаныч дышит и поворачивается к игроку. */
function Shopkeeper() {
  const ref = useRef<Mesh>(null!);
  const geometry = useMemo(makeShopkeeper, []);
  const { x, z } = YARD.shop;
  useFrame(() => {
    ref.current.rotation.y = Math.atan2(player.x - x, player.z - z - 1.5) * 0.6;
    ref.current.position.y = Math.sin(clock.time * 1.6) * 0.02;
  });
  return <mesh ref={ref} geometry={geometry} material={solidMaterial} position={[x, 0, z + 1.5]} castShadow />;
}

function SawDisc() {
  const ref = useRef<Mesh>(null!);
  const geometry = useMemo(makeSawDisc, []);
  useFrame((_, delta) => {
    sawmill.spin = Math.max(0, sawmill.spin - delta);
    ref.current.rotation.z -= delta * (sawmill.spin > 0 ? 22 : 1.2);
  });
  const { x, z } = YARD.sawmill;
  return <mesh ref={ref} geometry={geometry} material={solidMaterial} position={[x + 0.6, 1.35, z]} castShadow />;
}

/** Огонь сделан из частиц. */
function Campfire() {
  useFrame(({ camera }, delta) => {
    const { screen } = useGameStore.getState();
    const near = Math.hypot(camera.position.x, camera.position.z) < 60;
    if (!near || screen === 'dialog' || Math.random() > delta * 22) return;
    burst(0, 0.35, 0, {
      count: 1, color: Math.random() < 0.5 ? 0xffab5e : 0xffd98a, size: 0.13, speed: 1.5,
      direction: [0, 1, 0], gravity: -1, life: 0.55, spread: 0.2,
    });
    if (Math.random() < 0.25) {
      burst(0, 1.2, 0, {
        count: 1, color: 0xa9a9a4, size: 0.24, speed: 1.1, direction: [0, 1, 0],
        gravity: -0.4, life: 2, spread: 0.1, drag: 0.3,
      });
    }
  });
  return null;
}

/** Дед смотрит в сторону двора. */
const GRANDPA_FACING = Math.atan2(-grandpaTree.z, -grandpaTree.x);
const FACE_OFFSET = 1.86;
const FACE_HEIGHT = 6.2;

/** Лицо Деда. cutHeight вычитается, когда верх ствола уже отделился и падает. */
export function GrandpaFace({ cutHeight = 0 }: { cutHeight?: number }) {
  const geometry = useMemo(makeGrandpaFace, []);
  return (
    <mesh
      geometry={geometry} material={solidMaterial} castShadow dispose={null}
      position={[
        Math.cos(GRANDPA_FACING) * FACE_OFFSET, FACE_HEIGHT - cutHeight,
        Math.sin(GRANDPA_FACING) * FACE_OFFSET,
      ]}
      rotation-y={Math.PI / 2 - GRANDPA_FACING}
    />
  );
}

function StandingGrandpaFace() {
  // Список пней меняется, когда Дед падает: тогда лицо отсюда убираем.
  useWorldStore((s) => s.stumps);
  if (grandpaTree.state === 'down') return null;
  return (
    <group position={[grandpaTree.x, grandpaTree.y, grandpaTree.z]}>
      <GrandpaFace />
    </group>
  );
}
