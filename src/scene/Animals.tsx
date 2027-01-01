import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Group, Mesh } from 'three';
import { clock } from '../game/core/clock.ts';
import { ANIMAL_MODELS, type AnimalModel } from '../game/models/animalModels.ts';
import { beastGlow } from '../game/models/beastModels.ts';
import { solidMaterial } from '../game/models/materials.ts';
import { animals, type Animal } from '../game/systems/animals.ts';
import { groundHeight } from '../game/world/terrain.ts';
import { isInView } from './view.ts';

/** Все звери леса. Думает за них game/systems/animals.ts, а здесь только движение частей тела. */
export function Animals() {
  return (
    <group dispose={null}>
      {animals.map((animal) => (
        <AnimalView key={animal.id} animal={animal} model={ANIMAL_MODELS[animal.species]!} />
      ))}
    </group>
  );
}

/** Зверь или собака: после общей анимации pose может поправить позу. */
export function AnimalView({ animal, model, pose }: { animal: Animal; model: AnimalModel; pose?: (root: Group, frame: Group, head: Mesh, legs: Group) => void }) {
  const root = useRef<Group>(null!);
  const frame = useRef<Group>(null!);
  const head = useRef<Mesh>(null!);
  const tail = useRef<Mesh>(null);
  const legs = useRef<Group>(null!);
  const shadow = useRef(false);

  useFrame(() => {
    const visible = animal.active && isInView(animal.x, animal.y + 1, animal.z, 3);
    root.current.visible = visible || animal.near;
    // Матрицы спрятанных зверей Three.js не пересчитывает.
    root.current.matrixAutoUpdate = frame.current.matrixAutoUpdate = root.current.visible;
    if (!root.current.visible) return;
    root.current.position.set(animal.x, animal.y, animal.z);
    root.current.rotation.set(slope(animal), animal.yaw, 0, 'YXZ');
    animate(animal, model, frame.current, head.current, tail.current, legs.current);
    actionPose(animal, frame.current, head.current, legs.current);
    pose?.(root.current, frame.current, head.current, legs.current);
    if (shadow.current === animal.near) return;
    shadow.current = animal.near;
    root.current.traverse((part) => (part.castShadow = animal.near));
  });

  const glow = (on: string) => model.glow?.filter((part) => part.on === on).map((part, i) => <mesh key={i} geometry={part.geometry} material={beastGlow} dispose={null} />);

  return (
    <group ref={root} visible={false} dispose={null}>
      <group ref={frame}>
        <mesh geometry={model.body.geometry} material={solidMaterial} receiveShadow>{glow('body')}</mesh>
        <mesh ref={head} geometry={model.head.geometry} position={model.head.pivot} material={solidMaterial}>{glow('head')}</mesh>
        {model.tail && (
          <mesh ref={tail} geometry={model.tail.geometry} position={model.tail.pivot} material={solidMaterial}>{glow('tail')}</mesh>
        )}
        <group ref={legs}>
          {model.legs.map((leg, i) => (
            <mesh key={i} geometry={leg.geometry} position={leg.pivot} material={solidMaterial} />
          ))}
        </group>
      </group>
    </group>
  );
}

/** Крупные звери наклоняются вместе со склоном. */
function slope(animal: Animal): number {
  if (animal.kind.ground === 'water') return 0;
  const step = Math.max(0.3, animal.kind.radius);
  const dx = -Math.sin(animal.yaw) * step;
  const dz = -Math.cos(animal.yaw) * step;
  const rise = groundHeight(animal.x + dx, animal.z + dz) - groundHeight(animal.x - dx, animal.z - dz);
  return Math.atan2(rise, step * 2) * 0.8;
}

/** Удар, прыжок и смерть меняют позу всего тела. */
function actionPose(animal: Animal, frame: Group, head: Mesh, legs: Group): void {
  const { mood, timer, kind } = animal;
  const size = 0.4 + kind.radius;
  if (mood === 'dead') {
    // Валится на бок и чуть подпрыгивает от земли.
    const t = Math.min(1, timer / 0.45);
    const fall = 1 - Math.cos(t * Math.PI * 0.5) + Math.sin(Math.min(1, timer / 0.7) * Math.PI) * 0.06;
    frame.rotation.set(0, 0, fall * 1.5);
    frame.position.y = kind.radius * 0.45 * t;
    head.rotation.x = -0.35 * t;
    legs.children.forEach((leg, i) => (leg.rotation.x = (i % 2 ? 0.3 : -0.2) * t));
    return;
  }
  if (mood === 'windup') {
    // Припадает к земле и дрожит от напряжения.
    const ready = 1 - Math.max(0, timer) / 0.6;
    frame.position.y -= 0.12 * size * ready;
    frame.rotation.x = -0.14 * ready + Math.sin(clock.time * 42) * 0.008;
    head.rotation.x = 0.28 * ready;
  } else if (mood === 'lunge') {
    const t = 1 - Math.max(0, timer) / 0.42;
    frame.position.y += Math.sin(t * Math.PI) * 0.45 * size;
    frame.rotation.x = 0.35 - t * 0.6;
    head.rotation.x = 0.35 - t * 0.7;
    legs.children.forEach((leg, i) => (leg.rotation.x = i < 2 ? 0.9 - t : -0.9 + t));
  } else if (mood === 'hunt') head.rotation.x = -0.12;
  // Вздрагивает от удара.
  const pain = 1 - Math.min(1, (clock.time - animal.hitAt) / 0.28);
  if (pain > 0) {
    frame.rotation.z += Math.sin(pain * 9) * 0.16 * pain;
    frame.scale.set(1 + pain * 0.08, 1 - pain * 0.12, 1 + pain * 0.06);
  } else frame.scale.setScalar(1);
}

function animate(
  animal: Animal, model: AnimalModel, frame: Group, head: Mesh, tail: Mesh | null, legs: Group,
): void {
  const { kind, step, speed } = animal;
  const time = clock.time + animal.id * 1.7;
  const effort = Math.min(1, speed / kind.runSpeed);
  const moving = Math.min(1, speed / (kind.walkSpeed * 0.6));
  const breath = Math.sin(time * 1.8) * 0.006;

  if (kind.gait === 'hop') {
    // Прыжок: толчок, полёт с вытянутым телом, приземление.
    const jump = Math.max(0, Math.sin(step));
    const size = model.body.pivot[1] + kind.radius;
    frame.position.y = jump * moving * (0.1 + effort * 0.35) * (0.6 + size);
    frame.rotation.x = Math.cos(step) * moving * (0.12 + effort * 0.22);
    legs.children.forEach((leg, i) => {
      const front = model.legs[i]!.front;
      leg.rotation.x = moving * (front ? -1 : 1) * (Math.sin(step) * 0.75 + 0.1);
    });
  } else if (kind.gait === 'swim') {
    frame.position.y = Math.sin(time * 1.4) * 0.018;
    frame.rotation.z = Math.sin(time * 1.1) * 0.05;
    frame.rotation.x = Math.sin(time * 0.9) * 0.025 - effort * 0.12;
  } else {
    const swing = moving * (0.38 + effort * 0.45);
    legs.children.forEach((leg, i) => {
      const { phase, front } = model.legs[i]!;
      // На бегу передние и задние лапы работают парами, шагом по диагонали.
      const gallop = front ? 0 : Math.PI;
      const offset = phase * (1 - effort) + gallop * effort;
      leg.rotation.x = Math.sin(step + offset) * swing;
    });
    frame.position.y = Math.abs(Math.sin(step)) * moving * (0.02 + effort * 0.09) * (0.4 + kind.radius) + breath;
    frame.rotation.x = Math.sin(step) * effort * 0.1;
    frame.rotation.z = Math.sin(step) * moving * 0.025;
  }

  const grazing = animal.mood === 'graze' && kind.gait !== 'swim';
  const nibble = grazing ? Math.max(0, Math.sin(time * 0.55)) : 0;
  head.rotation.set(
    -nibble * 0.75 + (nibble > 0.6 ? Math.sin(time * 9) * 0.05 : 0) + Math.sin(step * 2) * moving * 0.05,
    animal.gaze * 0.85 + (animal.gaze ? 0 : Math.sin(time * 0.7) * 0.22),
    Math.sin(time * 0.43) * 0.06, 'YXZ',
  );
  // Утка иногда ныряет головой за кормом.
  if (kind.gait === 'swim' && effort < 0.4) head.rotation.x = -Math.max(0, Math.sin(time * 0.5) - 0.8) * 5;
  if (tail) {
    const excited = kind.gait === 'swim' ? 9 : 3 + effort * 6;
    tail.rotation.set(Math.sin(time * 2.1) * 0.08 + effort * 0.25, Math.sin(time * excited) * 0.28, 0);
  }
}
