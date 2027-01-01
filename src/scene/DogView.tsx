import type { Group, Mesh } from 'three';
import { clock } from '../game/core/clock.ts';
import { dogModel } from '../game/models/beastModels.ts';
import { dog, type Dog } from '../game/systems/dog.ts';
import { useGameStore } from '../store/gameStore.ts';
import { AnimalView } from './Animals.tsx';

/** Собака, которая идёт с игроком. Двигается как звери, но умеет сидеть, плыть и лежать раненой. */
export function DogView() {
  const id = useGameStore((s) => s.save.dog);
  const mine = id && dog();
  if (!mine) return null;
  const model = dogModel(mine.breed.id);
  return <AnimalView key={mine.breed.id} animal={mine} model={model} pose={(root, frame, head, legs) => pose(mine, root, frame, head, legs)} />;
}

function pose(mine: Dog, root: Group, frame: Group, head: Mesh, legs: Group): void {
  const time = clock.time;
  const { sit, down, breed } = mine;
  const height = 0.3 + breed.radius * 0.45;
  if (down) {
    // Лежит на боку и тяжело дышит.
    frame.rotation.set(0, 0, 1.32);
    frame.position.y = breed.radius * 0.5 + Math.sin(time * 3.2) * 0.012;
    head.rotation.set(0.15 + Math.sin(time * 1.1) * 0.06, 0.2, 0);
    return;
  }
  if (mine.swims) {
    // Видны голова и спина, лапы гребут.
    root.rotation.x = 0;
    frame.rotation.x = 0.2 + Math.sin(time * 2.4) * 0.03;
    frame.position.y -= 0.06;
    head.rotation.x = 0.25;
    return;
  }
  if (sit < 0.01) return;
  // Сел: зад на земле, грудь поднята, хвост метёт.
  root.rotation.x *= 1 - sit;
  frame.rotation.x = 0.52 * sit;
  frame.position.y = (-height * 0.3 + Math.sin(time * 2.2) * 0.005) * sit;
  head.rotation.x = -0.42 * sit + Math.sin(time * 0.8) * 0.04;
  legs.children.forEach((leg, i) => (leg.rotation.x = (i < 2 ? -0.42 : 1.15) * sit));
  const tail = frame.children[2] as Mesh | undefined;
  if (tail && mine.gaze !== 0) tail.rotation.y = Math.sin(time * 11) * 0.5;
}
