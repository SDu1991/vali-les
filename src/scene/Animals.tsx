import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { Group, Mesh } from 'three';
import { clock } from '../game/core/clock.ts';
import { ANIMAL_MODELS, type AnimalModel } from '../game/models/animalModels.ts';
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

function AnimalView({ animal, model }: { animal: Animal; model: AnimalModel }) {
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
    if (shadow.current === animal.near) return;
    shadow.current = animal.near;
    root.current.traverse((part) => (part.castShadow = animal.near));
  });

  return (
    <group ref={root} visible={false} dispose={null}>
      <group ref={frame}>
        <mesh geometry={model.body.geometry} material={solidMaterial} receiveShadow />
        <mesh ref={head} geometry={model.head.geometry} position={model.head.pivot} material={solidMaterial} />
        {model.tail && (
          <mesh ref={tail} geometry={model.tail.geometry} position={model.tail.pivot} material={solidMaterial} />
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
