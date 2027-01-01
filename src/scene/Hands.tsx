import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  AdditiveBlending, Color, DirectionalLight, Group, HemisphereLight, Matrix4, Mesh, Object3D, PerspectiveCamera, Quaternion, Scene, Vector3,
} from 'three';
import { clock } from '../game/core/clock.ts';
import { approach, clamp, randomRange } from '../game/core/math.ts';
import { glossyMaterial, solidMaterial } from '../game/models/materials.ts';
import { supplyModel } from '../game/models/supplyModels.ts';
import { makeFlash, makeRifle } from '../game/models/rifleModel.ts';
import { cave } from '../game/systems/caves.ts';
import { ARM, SKIN, makeAxe, makeFlame, makeTorch, makeFist, makeForearm, makePalm, makeSaw, makeUpperArm, sleeveLook } from '../game/models/toolModels.ts';
import { CART_HANDLE, HANDLEBAR } from '../game/models/vehicleModels.ts';
import { daylight } from '../game/systems/daylight.ts';
import { gesture, gestureProgress } from '../game/systems/gestures.ts';
import { player } from '../game/systems/player.ts';
import { makeRod, rodBend, rodLength, rodMaterial, setRodLength } from '../game/models/rodModel.ts';
import { fishing, isRodInHands } from '../game/systems/fishing.ts';
import { swim } from '../game/systems/swimming.ts';
import { quad } from '../game/systems/quad.ts';
import { rifle } from '../game/systems/rifle.ts';
import { isRifleInHands, session } from '../game/systems/session.ts';
import { rest } from '../game/systems/sleep.ts';
import { hands } from '../game/systems/toolUse.ts';
import { cart, cartMatrix } from '../game/systems/wheelbarrow.ts';
import { skin as skinOf } from '../data/skins.ts';
import { clothes } from '../data/clothes.ts';
import { useGameStore } from '../store/gameStore.ts';
import type { Tool } from '../store/save.ts';
import { FRAME_ORDER } from './frameOrder.ts';
import {
  AXE_IDLE, AXE_RUN, AXE_SHARPEN, ROD_BACK, ROD_FIGHT, ROD_IDLE, ROD_RUN, ROD_THROW, type Pose, RIFLE_AIM, RIFLE_IDLE, RIFLE_RELOAD, RIFLE_RUN, SAW_CUT, SAW_IDLE, SAW_POUR, SAW_RUN, Spring, bendArm, mix, newPose, swingPose,
} from './handPoses.ts';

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

  return createPortal(<Hands portrait={width < height} lens={camera} />, scene);
}

/** Что сейчас в руках. Отстаёт от сохранения: старый инструмент сначала опускаем. */
interface Held {
  tool: Tool;
  level: number;
}

const readHeld = (): Held => {
  const { tool, saw, axe } = session.save;
  if (tool === 'rifle' && isRifleInHands()) return { tool, level: 0 };
  if (tool === 'rod' && isRodInHands()) return { tool, level: session.save.rod };
  const isSaw = tool === 'saw' && saw > 0;
  return { tool: isSaw ? 'saw' : 'axe', level: isSaw ? saw : axe };
};

/** Плечи: чуть ниже и позади камеры. Индекс 0 правая рука, 1 левая. */
const SHOULDERS = [new Vector3(0.25, -0.46, 0.02), new Vector3(-0.25, -0.46, 0.02)];
const ELBOW_SIDES = [new Vector3(0.75, -1, 0.25), new Vector3(-0.75, -1, 0.25)];
/** Куда смотрит рукоять под каждой рукой у пилы: задняя ручка стоит, верхняя лежит. */
/** Правая ладонь на шейке приклада, левая под цевьём. */
const RIFLE_GRIPS = [new Vector3(0, -0.012, 0.075), new Vector3(0, -0.006, -0.29)];
const ROD_GRIPS = [new Vector3(0, 0.03, 0), new Vector3(0, 0.27, 0)];
const SAW_GRIPS = [new Vector3(0, -0.03, 0.32), new Vector3(0, 0.24, -0.03)];
const UP = new Vector3(0, 1, 0);
const ON_STOCK = new Quaternion().setFromUnitVectors(UP, new Vector3(0, 0.5, -1).normalize());
const LYING = new Quaternion().setFromUnitVectors(UP, new Vector3(0, 0, -1));

interface ArmParts {
  upper: RefObject<Mesh>;
  fore: RefObject<Mesh>;
  fist: RefObject<Mesh>;
}

function Hands({ portrait, lens }: { portrait: boolean; lens: PerspectiveCamera }) {
  const [held, setHeld] = useState(readHeld);
  const rig = useRef<Group>(null!);
  const tool = useRef<Group>(null!);
  const chain = useRef<Mesh>(null);
  const item = useRef<Mesh>(null!);
  const ambient = useRef<HemisphereLight>(null!);
  const sun = useRef<DirectionalLight>(null!);
  const arms = [useArm(), useArm()];

  const sleeves = useGameStore((s) => s.save.worn.body);
  const skinId = useGameStore((s) => s.save.skin);
  const gloves = useGameStore((s) => s.save.worn.hands);
  const shapes = useMemo(() => {
    const look = sleeves ? sleeveLook(sleeves) : { ...skinOf(skinId).shirt, bulk: 1 };
    const skin = gloves ? clothes(gloves).color : SKIN;
    return { upper: makeUpperArm(look), fore: makeForearm(look, skin), fists: [makeFist(1, skin), makeFist(-1, skin)], palm: makePalm(skin), torch: makeTorch(), flame: makeFlame() };
  }, [sleeves, gloves, skinId]);
  useEffect(() => () => [shapes.upper, shapes.fore, shapes.palm, shapes.torch, shapes.flame, ...shapes.fists].forEach((shape) => shape.dispose()), [shapes]);
  const axeModel = useMemo(() => (held.tool === 'axe' ? makeAxe(held.level) : null), [held]);
  const sawModel = useMemo(() => (held.tool === 'saw' ? makeSaw(held.level) : null), [held]);
  const rifleModel = useMemo(() => (held.tool === 'rifle' ? { body: makeRifle(), flash: makeFlash() } : null), [held]);
  const rodModel = useMemo(() => (held.tool === 'rod' ? makeRod(held.level) : null), [held]);
  const flash = useRef<Mesh>(null);
  const torch = useRef<Group>(null!);
  const flame = useRef<Mesh>(null!);
  const motion = useMemo(createMotion, []);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    // В пещере руки освещает факел или фонарь, а без них видны еле-еле.
    const { dark } = cave;
    const own = cave.torch > 0 ? 0.75 : session.save.gear.lamp ? 0.55 : 0.2;
    const shade = 1 - dark * (1 - own);
    ambient.current.intensity = (1.5 - daylight.night * 0.7 * (1 - dark)) * shade;
    sun.current.intensity = (1.9 - daylight.night * 1.2 * (1 - dark)) * shade;
    sun.current.color.copy(daylight.sun).lerp(TORCH_LIGHT, cave.torch > 0 ? dark : 0);

    // Смена инструмента: опускаем старый, под экраном меняем, поднимаем новый.
    const wanted = readHeld();
    const same = wanted.tool === held.tool && wanted.level === held.level;
    motion.lowered = clamp(motion.lowered + (same && !rest.kind && !swim.active ? -dt * 4 : dt * 7), 0, 1);
    if (!same && motion.lowered >= 1) setHeld(wanted);

    motion.update(dt, held.tool);
    const { pose, targets, turns } = motion;
    // На узком экране инструмент ближе к середине. Руль и тачка стоят в мире, их не сдвигаем.
    const squeeze = portrait && !quad.riding && !cart.held;
    // Прицеливаясь, ружьё стоит точно по центру, поэтому сдвиг убираем.
    const shift = squeeze ? 1 - (held.tool === 'rifle' ? rifle.aim : 0) : 0;
    rig.current.scale.setScalar(1 - shift * 0.16);
    rig.current.position.x = shift * -0.13;

    tool.current.visible = !quad.riding && !cart.held && !(swim.active && motion.lowered > 0.95);
    tool.current.position.copy(pose.position);
    tool.current.quaternion.copy(pose.turn);
    const size = held.tool === 'saw' ? 0.74 : 1;

    // Где на инструменте лежат ладони.
    for (let i = 0; i < 2; i++) {
      if (held.tool === 'saw') targets[i]!.copy(SAW_GRIPS[i]!).multiplyScalar(size);
      else if (held.tool === 'rifle') targets[i]!.copy(RIFLE_GRIPS[i]!);
      else if (held.tool === 'rod') targets[i]!.copy(ROD_GRIPS[i]!);
      else targets[i]!.set(0, i === 0 ? pose.slide : 0.05, 0);
      targets[i]!.applyQuaternion(pose.turn).add(pose.position);
      turns[i]!.copy(pose.turn);
    }
    // Верхняя ручка пилы лежит вдоль неё.
    if (held.tool === 'saw' || held.tool === 'rifle') turns[1]!.multiply(LYING);
    if (held.tool === 'rifle') turns[0]!.multiply(ON_STOCK);
    if (held.tool === 'rod') bendRod(camera as PerspectiveCamera, lens, motion, held.level, rig.current);
    if (flash.current) {
      const age = clock.time - rifle.firedAt;
      flash.current.visible = age < 0.055;
      flash.current.rotation.z = rifle.firedAt * 7;
    }
    if (quad.riding) holdHandlebar(camera, lens, motion);
    else if (cart.held) holdCart(camera, lens, motion);
    const paddling = swim.active && motion.lowered > 0.9;
    if (paddling) paddle(motion);
    const holdsTorch = cave.torch > 0 && !quad.riding && !cart.held && !paddling && gestureProgress() < 0;
    torch.current.visible = holdsTorch;
    if (holdsTorch) holdTorch(motion, torch.current, flame.current);
    const free = paddling || holdsTorch || (!quad.riding && moveFreeHand(motion, item.current));
    if (holdsTorch || paddling) item.current.visible = false;

    arms.forEach((arm, i) => placeArm(arm, i, motion, paddling || (i === 1 && free)));
    const left = arms[1]!.fist.current;
    left.geometry = paddling || (free && !holdsTorch && gesture.kind === 'reach') ? shapes.palm : shapes.fists[1]!;
    arms[0]!.fist.current.geometry = paddling ? shapes.palm : shapes.fists[0]!;
    if (chain.current && hands.saw !== 'idle') chain.current.position.z = -((clock.time * 2.4) % 0.05);
  });

  return (
    <>
      <hemisphereLight ref={ambient} args={[0xf4f8ff, 0xe6cfae, 1.5]} />
      <directionalLight ref={sun} position={[-1, 2, 1]} />
      <group ref={rig} dispose={null}>
        <group ref={tool}>
          {sawModel && (
            <group scale={0.74}>
              <mesh geometry={sawModel.body} material={glossyMaterial} dispose={null} />
              <mesh ref={chain} geometry={sawModel.chain} material={solidMaterial} dispose={null} />
            </group>
          )}
          {rifleModel && (
            <>
              <mesh geometry={rifleModel.body} material={glossyMaterial} dispose={null} />
              <mesh ref={flash} geometry={rifleModel.flash} position={[0, 0.034, -0.86]} visible={false}>
                <meshBasicMaterial vertexColors transparent opacity={0.92} blending={AdditiveBlending} depthWrite={false} />
              </mesh>
            </>
          )}
          {rodModel && <mesh geometry={rodModel} material={rodMaterial} dispose={null} />}
          {axeModel && <mesh geometry={axeModel} material={glossyMaterial} dispose={null} />}
        </group>
        <mesh ref={item} material={solidMaterial} visible={false} />
        <group ref={torch} visible={false}>
          <mesh geometry={shapes.torch} material={solidMaterial} />
          <mesh ref={flame} geometry={shapes.flame} position-y={0.33}>
            <meshBasicMaterial vertexColors transparent opacity={0.9} blending={AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
        {arms.map((arm, i) => (
          <group key={i}>
            <mesh ref={arm.upper} geometry={shapes.upper} material={solidMaterial} />
            <mesh ref={arm.fore} geometry={shapes.fore} material={solidMaterial} />
            <mesh ref={arm.fist} geometry={shapes.fists[i]!} material={solidMaterial} />
          </group>
        ))}
      </group>
    </>
  );
}

function useArm(): ArmParts {
  return { upper: useRef<Mesh>(null!), fore: useRef<Mesh>(null!), fist: useRef<Mesh>(null!) };
}

type Motion = ReturnType<typeof createMotion>;

/** Вся механика рук: инерция, шаг, дыхание, удар. Помнит прошлый кадр. */
function createMotion() {
  const pose = newPose();
  const rest = newPose();
  const work = newPose();
  // Инструмент тяжёлый: при повороте головы он отстаёт, а потом догоняет.
  const swayX = new Spring(90, 13);
  const swayY = new Spring(90, 13);
  const roll = new Spring(70, 10);
  const bump = new Spring(160, 13);
  const flinch = new Spring(130, 12);
  const tilt = new Quaternion();
  const last = { yaw: player.yaw, pitch: player.pitch, airborne: false, fall: 0, hurt: 0 };
  let run = 0;
  let walk = 0;
  let cutting = 0;

  const motion = {
    pose, lowered: 1,
    targets: [new Vector3(), new Vector3()],
    turns: [new Quaternion(), new Quaternion()],

    update(dt: number, tool: Tool): void {
      const isSaw = tool === 'saw';
      const playing = useGameStore.getState().screen === 'play';
      const onFoot = !quad.riding;
      const sprint = player.sprinting && player.speed > 6 && hands.swing < 0 && hands.saw === 'idle' && gestureProgress() < 0;
      run = approach(run, sprint && !player.airborne ? 1 : 0, 6, dt);
      walk = approach(walk, onFoot && !player.airborne ? Math.min(1, player.speed / 5) : 0, 8, dt);
      cutting = approach(cutting, hands.saw === 'cutting' ? 1 : 0, 9, dt);

      if (isSaw) {
        mix(rest, SAW_IDLE, SAW_RUN, run);
        mix(pose, rest, SAW_CUT, cutting);
      } else if (tool === 'rifle') {
        mix(rest, RIFLE_IDLE, RIFLE_RUN, run);
        mix(pose, rest, RIFLE_AIM, smooth(rifle.aim));
        // Отдача: ружьё бьёт в плечо и подбрасывает стволы.
        const age = clock.time - rifle.firedAt;
        const recoil = Math.exp(-age * 8) * Math.min(1, age * 60);
        pose.position.z += recoil * 0.1;
        pose.position.y += recoil * 0.018;
        pose.turn.multiply(tilt.setFromAxisAngle(RIGHT, recoil * 0.2));
      } else if (tool === 'rod') {
        rodPose(pose, rest, work, run);
      } else {
        mix(rest, AXE_IDLE, AXE_RUN, run);
        if (hands.swing >= 0) swingPose(pose, rest, hands.variant, hands.swing, hands.landed);
        else mix(pose, rest, rest, 0);
      }
      workOnTool(pose, tool);

      // Поворот взгляда.
      const turnX = wrapAngle(player.yaw - last.yaw) / Math.max(dt, 0.004);
      const turnY = (player.pitch - last.pitch) / Math.max(dt, 0.004);
      last.yaw = player.yaw;
      last.pitch = player.pitch;
      const lagX = swayX.update(clamp(turnX * 0.016, -0.09, 0.09), dt);
      const lagY = swayY.update(clamp(-turnY * 0.014, -0.07, 0.07), dt);

      // Прыжок и приземление: руки подбрасывает, а потом роняет.
      if (player.airborne) last.fall = Math.min(last.fall, player.velocityY);
      if (last.airborne && !player.airborne) {
        bump.speed -= clamp(-last.fall * 0.22, 0.3, 2.2);
        last.fall = 0;
      }
      last.airborne = player.airborne;
      const drop = bump.update(player.airborne ? clamp(-player.velocityY * 0.012, -0.06, 0.07) : 0, dt);

      // Вздрагиваем от боли.
      const { hurtId } = useGameStore.getState();
      if (hurtId !== last.hurt) {
        last.hurt = hurtId;
        flinch.speed += 1.6;
      }
      const pain = flinch.update(0, dt);

      // Шаг: руки описывают восьмёрку, на бегу шире.
      const step = player.walked * (sprint ? 1.12 : 1.42);
      const steady = tool === 'rifle' ? 1 - rifle.aim * 0.86 : 1;
      const stride = steady * walk * (0.6 + run * 1.5) * (hands.swing < 0 ? 1 : 0.35);
      const stepX = Math.sin(step) * 0.016 * stride;
      const stepY = -Math.abs(Math.cos(step)) * 0.019 * stride;

      // Дыхание: чем меньше сил, тем чаще и глубже.
      const { stamina } = session.save.vitals;
      const tired = session.save.survival ? 1 - stamina / 100 : 0;
      const breath = Math.sin(clock.time * (1.5 + tired * 3)) * (0.004 + tired * 0.011);
      const drift = Math.sin(clock.time * 0.7) * 0.003;

      const buzz = !isSaw || !playing || quad.riding ? 0 : hands.saw === 'idle' ? 0.0016 : hands.saw === 'cutting' ? 0.005 : 0.0035;
      const low = motion.lowered ** 2;
      pose.position.x += lagX * steady + stepX + drift * steady + randomRange(-buzz, buzz);
      pose.position.y += lagY * steady + stepY + breath * steady + drop - low * 0.75 - pain * 0.12 + randomRange(-buzz, buzz);
      pose.position.z += pain * 0.1 + (player.speed > 1 ? walk * 0.012 : 0);
      const lean = roll.update(clamp(turnX * 0.035, -0.22, 0.22) + Math.sin(step) * 0.035 * stride, dt);
      pose.turn.premultiply(tilt.setFromAxisAngle(FORWARD, lean * steady + pain * 0.4));
      pose.turn.premultiply(tilt.setFromAxisAngle(RIGHT, lagY * 1.5 * steady + drop * 0.8 - low * 0.8));
    },
  };

  /** Заточка и заправка: инструмент подносим к себе. */
  function workOnTool(target: typeof pose, tool: Tool): void {
    const t = gestureProgress();
    if (t < 0 || (gesture.kind !== 'sharpen' && gesture.kind !== 'pour' && gesture.kind !== 'reload')) return;
    const near = Math.sin(clamp(Math.min(t, 1 - t) * 5, 0, 1) * Math.PI * 0.5);
    mix(work, target, tool === 'rifle' ? RIFLE_RELOAD : tool === 'saw' ? SAW_POUR : AXE_SHARPEN, near);
    mix(target, work, work, 0);
  }
  return motion;
}

/** Удочка: замах назад, резкий заброс, а в бою она подрагивает. */
function rodPose(to: Pose, rest: Pose, work: Pose, run: number): void {
  mix(rest, ROD_IDLE, ROD_RUN, run);
  const since = clock.time - fishing.castAt;
  switch (fishing.stage) {
    case 'charge':
      mix(to, rest, ROD_BACK, smooth(Math.min(1, 0.25 + fishing.power * 0.75)));
      break;
    case 'fight': {
      mix(to, rest, ROD_FIGHT, smooth(Math.min(1, since * 4)));
      const shiver = fishing.tension * 0.02;
      to.turn.multiply(rodShake.setFromAxisAngle(RIGHT, Math.sin(clock.time * 31) * shiver - Math.sin(since * 2.2) * 0.07));
      break;
    }
    default: {
      // Заброс: вперёд до конца, потом спокойно назад.
      const snap = fishing.stage === 'idle' ? 0 : smooth(Math.min(1, since * 7)) * (1 - smooth(Math.min(1, Math.max(0, since - 0.45) * 1.6)));
      mix(work, rest, ROD_THROW, snap);
      mix(to, work, work, 0);
      if (fishing.stage === 'bite') to.turn.multiply(rodShake.setFromAxisAngle(RIGHT, -0.06 + Math.sin(clock.time * 40) * 0.02));
    }
  }
}
const rodShake = new Quaternion();

/** Гнёт удилище к поплавку и находит в мире точку, откуда выходит леска. */
function bendRod(eyes: PerspectiveCamera, lens: PerspectiveCamera, { pose }: Motion, level: number, rig: Group): void {
  const length = rodLength(level);
  setRodLength(length);
  const since = clock.time - fishing.castAt;
  const whip = Math.exp(-since * 5) * Math.sin(since * 21) * 0.3;
  const pull = fishing.stage === 'fight' ? 0.12 + fishing.tension * 0.75 : fishing.stage === 'bite' ? 0.16 : 0.03;
  const aside = fishing.stage === 'fight' ? Math.sin(clock.time * 1.3) * 0.12 : 0;
  rodBend.value.set(aside, -pull - whip);
  const t = (length - 0.25) / length;
  const { x, y } = rodBend.value;
  const tip = fishing.tip.set(x * t * t, length - (x * x + y * y) * 0.3 * t * t, y * t * t);
  tip.applyQuaternion(pose.turn).add(pose.position).multiplyScalar(rig.scale.x).add(rig.position);
  // У камеры рук другой угол обзора, поэтому точку подгоняем под картинку мира.
  const fit = Math.tan((eyes.fov * Math.PI) / 360) / Math.tan((lens.fov * Math.PI) / 360);
  tip.x *= fit;
  tip.y *= fit;
  tip.applyMatrix4(eyes.matrixWorld);
}

/** Брасс: руки вперёд, развели в стороны, подобрали к груди. */
function paddle({ targets, turns }: Motion): void {
  const power = 0.35 + swim.effort * 0.65;
  for (let i = 0; i < 2; i++) {
    const side = i ? -1 : 1;
    const reach = 0.5 + 0.5 * Math.cos(swim.stroke);
    const sweep = Math.max(0, Math.sin(swim.stroke));
    targets[i]!.set(side * (0.1 + 0.36 * sweep * power), -0.27 - 0.1 * sweep - (1 - reach) * 0.08, -0.4 - 0.3 * reach * power + sweep * 0.05);
    turns[i]!.setFromAxisAngle(RIGHT, -1.35).premultiply(paddleTurn.setFromAxisAngle(FORWARD, side * (0.35 + sweep * 0.8)));
  }
}
const paddleTurn = new Quaternion();

const FORWARD = new Vector3(0, 0, 1);
const RIGHT = new Vector3(1, 0, 0);
const smooth = (t: number): number => t * t * (3 - 2 * t);
const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

const goal = new Vector3();
const goalTurn = new Quaternion();

/** Левая рука отпускает инструмент и делает своё дело. Возвращает true, если она занята. */
function moveFreeHand({ targets, turns, pose }: Motion, item: Mesh): boolean {
  const t = gestureProgress();
  item.visible = false;
  if (t < 0) return false;
  const out = Math.sin(clamp(Math.min(t, 1 - t) * 4, 0, 1) * Math.PI * 0.5);
  goalTurn.identity();
  switch (gesture.kind) {
    case 'reach': {
      // Быстро вперёд, на миг сжать и назад.
      const far = Math.sin(t * Math.PI);
      goal.set(-0.13 + far * 0.1, -0.42 + far * 0.2, -0.4 - far * 0.32);
      goalTurn.setFromAxisAngle(RIGHT, -1.15);
      break;
    }
    case 'eat':
    case 'heal':
    case 'drink': {
      // Подносим ко рту и чуть покачиваем: жуём или глотаем.
      const close = clamp(t * 3.2, 0, 1) - clamp(t * 4 - 3, 0, 1);
      const chew = Math.sin(clock.time * 17) * 0.008 * (gesture.kind === 'eat' ? 1 : 0.3);
      goal.set(-0.18 + close * 0.09, -0.52 + close * 0.34 + chew, -0.55 + close * 0.1);
      goalTurn.setFromAxisAngle(RIGHT, gesture.kind === 'drink' ? close * 1.1 : 0.2);
      item.visible = true;
      item.geometry = supplyModel(gesture.item ?? 'flask');
      item.scale.setScalar(gesture.kind === 'drink' ? 0.3 : 0.24);
      item.position.copy(goal).add(hold.set(0.01, 0.06, -0.025));
      item.quaternion.copy(goalTurn);
      break;
    }
    case 'sharpen': {
      // Камень ходит вдоль лезвия.
      const stroke = Math.sin(t * Math.PI * 9) * 0.075;
      goal.set(-0.12, 0.66, 0.03).add(hold.set(0, stroke, 0)).applyQuaternion(pose.turn).add(pose.position);
      goalTurn.copy(pose.turn);
      break;
    }
    case 'reload': {
      // Достаём патроны снизу и вкладываем в колодку, дважды.
      const trip = Math.abs(Math.sin(t * Math.PI * 2));
      goal.set(-0.02, 0.09, -0.06).applyQuaternion(pose.turn).add(pose.position).lerp(hold.set(-0.2, -0.55, -0.35), 1 - trip);
      goalTurn.setFromAxisAngle(RIGHT, -0.9);
      item.visible = t < 0.85;
      item.geometry = supplyModel('cartridges');
      item.scale.setScalar(0.14);
      item.position.copy(goal).add(hold.set(0.01, 0.045, -0.02));
      item.quaternion.copy(goalTurn);
      break;
    }
    case 'pour':
      goal.set(-0.02, -0.12 + Math.sin(t * Math.PI) * 0.03, -0.5);
      goalTurn.setFromAxisAngle(FORWARD, -0.9 * Math.sin(t * Math.PI));
      break;
  }
  targets[1]!.lerp(goal, out);
  turns[1]!.slerp(goalTurn, out);
  return out > 0.25;
}
const hold = new Vector3();
const TORCH_LIGHT = new Color(0xffb066);

/** Факел в левой руке, чуть сбоку от взгляда. Пламя колышется и отстаёт при повороте. */
function holdTorch({ targets, turns, pose, lowered }: Motion, torch: Group, flame: Mesh): void {
  const sway = Math.sin(clock.time * 1.7) * 0.008;
  goal.set(-0.27 + sway + pose.position.x * 0.12, -0.27 - lowered * 0.5 + Math.sin(player.walked * 1.42) * 0.01, -0.55);
  goalTurn.setFromAxisAngle(FORWARD, 0.16 + sway * 3);
  targets[1]!.copy(goal);
  turns[1]!.copy(goalTurn);
  torch.position.copy(goal);
  torch.quaternion.copy(goalTurn);
  const beat = clock.time * 11;
  flame.scale.set(1 + Math.sin(beat) * 0.1, 1 + Math.sin(beat * 1.3) * 0.14 + Math.sin(beat * 2.9) * 0.06, 1 + Math.cos(beat) * 0.1);
  flame.rotation.y = clock.time * 2;
}

const bar = new Object3D();
const toCamera = new Matrix4();

/** На квадроцикле ладони лежат на руле, куда бы ни смотрел игрок. */
function holdHandlebar(eyes: Object3D, lens: PerspectiveCamera, motion: Motion): void {
  const { x, y, z, pitch, yaw, roll } = quad.body;
  bar.position.set(x, y, z);
  bar.rotation.set(pitch, yaw, roll, 'YXZ');
  bar.updateMatrixWorld();
  gripWorld(bar.matrixWorld, HANDLEBAR, ALONG_BAR, eyes as PerspectiveCamera, lens, motion);
}

const cartPlace = new Matrix4();

/** Обе ладони на ручках тачки. */
function holdCart(eyes: Object3D, lens: PerspectiveCamera, motion: Motion): void {
  gripWorld(cartMatrix(cartPlace), CART_HANDLE, ALONG_HANDLE, eyes as PerspectiveCamera, lens, motion);
}

/** Кладёт ладони на две зеркальные ручки предмета, который стоит в мире. */
function gripWorld(
  place: Matrix4, handle: { x: number; y: number; z: number }, along: Quaternion,
  eyes: PerspectiveCamera, lens: PerspectiveCamera, { targets, turns }: Motion,
): void {
  toCamera.copy(eyes.matrixWorld).invert().multiply(place);
  // У камеры рук другой угол обзора: поправляем, чтобы ладони совпали с ручками на экране.
  const fit = Math.tan((lens.fov * Math.PI) / 360) / Math.tan((eyes.fov * Math.PI) / 360);
  for (let i = 0; i < 2; i++) {
    targets[i]!.set(handle.x * (i ? -1 : 1), handle.y, handle.z).applyMatrix4(toCamera);
    targets[i]!.x *= fit;
    targets[i]!.y *= fit;
    turns[i]!.setFromRotationMatrix(toCamera).multiply(along);
  }
}
const ALONG_BAR = new Quaternion().setFromUnitVectors(UP, new Vector3(-1, 0, 0));
/** Ручки тачки идут от лесоруба вперёд и вниз. */
const ALONG_HANDLE = new Quaternion().setFromUnitVectors(UP, new Vector3(0, -0.27, -1).normalize());

const shoulder = new Vector3();
const elbow = new Vector3();
const wrist = new Vector3();
const axis = new Vector3();
const back = new Vector3();
const side = new Vector3();
const basis = new Matrix4();
const direction = new Vector3();

/** Ставит плечо, предплечье и кулак так, чтобы рука держалась за targets[i]. */
function placeArm({ upper, fore, fist }: ArmParts, i: number, { targets, turns }: Motion, free: boolean): void {
  const grip = targets[i]!;
  shoulder.copy(SHOULDERS[i]!);
  // Плечо немного идёт за кистью: так двигается корпус при замахе.
  shoulder.addScaledVector(direction.copy(grip).sub(shoulder), 0.16);

  // Запястье сбоку от рукояти, со стороны локтя.
  axis.copy(UP).applyQuaternion(turns[i]!);
  back.copy(shoulder).addScaledVector(ELBOW_SIDES[i]!, 0.12).sub(grip);
  back.addScaledVector(axis, -back.dot(axis)).normalize();
  wrist.copy(grip).addScaledVector(back, free ? 0.05 : ARM.wrist);
  bendArm(shoulder, wrist, ELBOW_SIDES[i]!, ARM.upper, ARM.fore, elbow);

  fist.current.position.copy(grip);
  side.crossVectors(axis, back);
  fist.current.quaternion.setFromRotationMatrix(basis.makeBasis(side, axis, back));
  stretch(upper.current, shoulder, elbow);
  stretch(fore.current, elbow, wrist);
}

/** Кладёт кость от точки a к точке b. Геометрия кости вытянута вдоль оси y. */
function stretch(bone: Mesh, a: Vector3, b: Vector3): void {
  bone.position.copy(a);
  bone.quaternion.setFromUnitVectors(UP, direction.copy(b).sub(a).normalize());
}
