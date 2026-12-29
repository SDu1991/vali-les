import type { Object3D, WebGLRenderer } from 'three';
import { animals } from '../game/systems/animals.ts';
import { rubble } from '../game/systems/destruction.ts';
import { quad } from '../game/systems/quad.ts';
import { cart } from '../game/systems/wheelbarrow.ts';
import { useWorldStore } from '../store/worldStore.ts';

/**
 * Карта теней перерисовывается, только когда в ней что-то изменилось:
 * сдвинулось солнце или игрок, падает дерево, рядом бежит зверь.
 * Лес бросает тень упрощёнными моделями, которых в обычном кадре нет.
 */

interface Caster {
  root: Object3D;
  /** Обновляет список перед отрисовкой теней. */
  refresh: () => void;
}

const casters = new Set<Caster>();
let pending = true;
/** Сколько ещё кадров перерисовывать после изменений: React добавляет модели не сразу. */
let settling = 0;
let frame = 0;

export function addShadowCaster(caster: Caster): () => void {
  caster.root.visible = false;
  casters.add(caster);
  requestShadows();
  return () => void casters.delete(caster);
}

export function requestShadows(): void {
  pending = true;
}

useWorldStore.subscribe(() => {
  settling = 20;
});

const isMoving = (): boolean => {
  const { falling, flying, cutting, loose } = useWorldStore.getState();
  return (
    rubble.moving || falling.length > 0 || flying.length > 0 || quad.riding || cart.held || cutting.some((c) => c.shake > 0) ||
    loose.some((item) => item.age < 3 || item.content.kind !== 'log') ||
    animals.some((a) => a.near && (a.speed > 0.05 || a.mood === 'dead'))
  );
};

/** Раз в кадр решает, пора ли обновить тени. Движущимся предметам хватает каждого второго кадра. */
export function updateShadowSchedule(): void {
  frame++;
  if (settling > 0) settling--;
  if (frame % 2 === 0 && (settling > 0 || isMoving())) pending = true;
}

/** Встраивается в рендерер: пропускает лишние перерисовки и подставляет модели для теней. */
export function installShadowPass(gl: WebGLRenderer): void {
  const { shadowMap } = gl;
  const render = shadowMap.render.bind(shadowMap);
  shadowMap.render = (lights, scene, camera) => {
    if (!pending || !lights.length) return;
    pending = false;
    for (const caster of casters) {
      caster.refresh();
      caster.root.visible = true;
    }
    render(lights, scene, camera);
    for (const caster of casters) caster.root.visible = false;
  };
}
