import * as THREE from 'three';
import type { NeighbourId } from '../../data/neighbours.ts';

import { ModelBuilder, transform } from './ModelBuilder.ts';

/** Соседи в том же пухлом стиле, что и Степаныч, но в полный рост. */

const HALF_PI = Math.PI / 2;
const SKIN = 0xfcd3b4;

interface Look {
  coat: number;
  belly: number;
  pants: number;
  hair: number;
  beard: 'long' | 'short' | 'none';
  /** Что в руке или на голове: рисуется поверх общей фигуры. */
  extras: (b: ModelBuilder) => void;
}

const LOOKS: Record<NeighbourId, Look> = {
  // Чемпион: кепка, медаль и старый топор вместо трости.
  kuzmich: {
    coat: 0x5f7fa8, belly: 0xf4e9d2, pants: 0x55606b, hair: 0xe6e2da, beard: 'none',
    extras(b) {
      b.ball(0.29, [0, 1.8, -0.02], 0x7c6a58, [1.02, 0.55, 1.05]).box([0.42, 0.05, 0.26], [0, 1.76, 0.27], 0x6b5a4a, [0.15, 0, 0]);
      for (const side of [-1, 1]) b.ball(0.09, [side * 0.1, 1.5, 0.27], 0xe6e2da, [1.5, 0.6, 0.7], [0, 0, side * -0.3]);
      b.cylinder(0.075, 0.03, [-0.14, 1.06, 0.4], 0xffcf5a, [HALF_PI, 0, 0], 24).box([0.07, 0.14, 0.02], [-0.14, 1.17, 0.385], 0xe2675c);
      b.cylinder(0.026, 1.02, [0.52, 0.52, 0.32], 0xb98a62).box([0.26, 0.15, 0.05], [0.56, 1.04, 0.32], 0xaab6bd);
    },
  },
  // Лесник: зелёная форма, шляпа с пером и бинокль.
  arkhip: {
    coat: 0x5e8a5a, belly: 0x6f9c69, pants: 0x4d5a44, hair: 0x9a6a45, beard: 'short',
    extras(b) {
      b.cylinder(0.43, 0.04, [0, 1.79, 0], 0x4d6b46, undefined, 36).cylinder([0.2, 0.26], 0.24, [0, 1.91, 0], 0x567a4e, undefined, 32);
      b.cylinder(0.265, 0.05, [0, 1.83, 0], 0x8a5a3a, undefined, 32).ball(0.13, [0.25, 2, -0.04], 0xf08a5a, [0.22, 1.2, 0.5], [0, 0, -0.35]);
      for (const side of [-1, 1]) b.cylinder([0.05, 0.065], 0.15, [side * 0.07, 1.05, 0.42], 0x3f4650, [HALF_PI, 0, 0], 18);
    },
  },
  // Дед Савелий: борода до пояса, плащ от дождя и молоток.
  savely: {
    coat: 0xe3b54e, belly: 0xe3b54e, pants: 0x6b7f95, hair: 0xffffff, beard: 'long',
    extras(b) {
      b.ball(0.31, [0, 1.78, -0.03], 0xe3b54e, [1.05, 0.72, 1.05]).cylinder(0.41, 0.04, [0, 1.74, -0.04], 0xd2a23e, [-0.12, 0, 0], 36);
      b.cylinder(0.024, 0.5, [0.46, 0.95, 0.42], 0xb98a62, [0.6, 0, 0]).box([0.11, 0.12, 0.26], [0.46, 1.18, 0.57], 0x7f8b94, [0.6, 0, 0]);
    },
  },
  // Рыбачка: красный платок, синий свитер и удочка.
  zoya: {
    coat: 0x4f7ea3, belly: 0xf3efe6, pants: 0x7a5a78, hair: 0xb5653a, beard: 'none',
    extras(b) {
      b.ball(0.3, [0, 1.72, -0.05], 0xe2675c, [1.04, 0.86, 1.02]).ball(0.1, [0, 1.38, -0.28], 0xe2675c, [0.8, 1.3, 0.6]);
      b.ball(0.13, [-0.17, 1.72, 0.17], 0xb5653a, [1, 0.6, 0.6]).ball(0.13, [0.17, 1.72, 0.17], 0xb5653a, [1, 0.6, 0.6]);
      b.cylinder([0.008, 0.024], 2.6, [0.5, 1.6, 0.62], 0xc9a26a, [0.32, 0, -0.08], 10);
    },
  },
};

export function makeNeighbour(id: NeighbourId): THREE.BufferGeometry {
  const { coat, belly, pants, hair, beard, extras } = LOOKS[id];
  const b = new ModelBuilder();
  for (const side of [-1, 1]) {
    b.ball(0.15, [side * 0.17, 0.09, 0.06], 0x5a463a, [0.95, 0.65, 1.45]);
    b.cylinder([0.17, 0.14], 0.5, [side * 0.17, 0.36, 0], pants);
    b.add(new THREE.CapsuleGeometry(0.095, 0.36, 10, 20), transform(side * 0.43, 0.98, 0.14, -0.75, 0, side * 0.24), coat);
    b.ball(0.085, [side * 0.44, 0.86, 0.36], SKIN);
  }
  b.ball(0.4, [0, 0.9, 0], coat, [1, 1.15, 0.88]).ball(0.33, [0, 0.86, 0.12], belly, [0.86, 1.05, 0.88]);
  b.ball(0.28, [0, 1.58, 0], SKIN).ball(0.05, [0, 1.57, 0.29], 0xf7b596);
  b.ball(0.24, [0, 1.6, -0.1], hair, [1.08, 1, 0.9]);
  for (const side of [-1, 1]) {
    b.ball(0.034, [side * 0.1, 1.64, 0.25], 0x554c52, [1, 1.25, 0.7]).ball(0.011, [side * 0.1 + 0.01, 1.655, 0.276], 0xffffff);
    b.ball(0.05, [side * 0.17, 1.55, 0.21], 0xffb8a0, [1, 0.8, 0.5]);
  }
  if (beard !== 'none') {
    b.ball(0.21, [0, 1.43, 0.13], hair, [1.1, 0.95, 0.8]);
    for (const side of [-1, 1]) b.ball(0.08, [side * 0.075, 1.52, 0.26], hair, [1.3, 0.6, 0.7], [0, 0, side * -0.25]);
    if (beard === 'long') for (let i = 0; i < 4; i++) b.ball(0.2 - i * 0.032, [Math.sin(i * 2) * 0.03, 1.28 - i * 0.14, 0.24 + i * 0.035], hair, [1, 1, 0.65]);
  }
  extras(b);
  return b.build();
}

/* ---------- Ковчег ---------- */

/** Половина длины корпуса и его высота, м. Нос смотрит вдоль оси z. */
const HALF_LENGTH = 7.2;
const HULL_HEIGHT = 2.9;
const BASE = 0.75;

/** Половина ширины корпуса: t от −1 на корме до 1 на носу, h от 0 у киля до 1 у борта. */
const hullWidth = (t: number, h: number): number => 2.7 * (1 - Math.abs(t) ** 2.8) * (0.32 + 0.68 * h ** 0.6);
/** Борта поднимаются к носу и корме. */
const sheer = (t: number): number => t * t * 0.95;

const FRESH = 0xe0b27a;
const OLD = 0xb98458;

/** Доска между двумя точками. */
function plank(b: ModelBuilder, from: THREE.Vector3, to: THREE.Vector3, width: number, thickness: number, paint: number): void {
  const direction = to.clone().sub(from);
  const length = direction.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), direction.normalize());
  const matrix = new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), turn, new THREE.Vector3(1, 1, 1));
  b.add(new THREE.BoxGeometry(thickness, width, length + 0.04), matrix, paint, 0.09);
}

const hullPoint = (t: number, h: number, side: number): THREE.Vector3 =>
  new THREE.Vector3(side * hullWidth(t, h), BASE + h * (HULL_HEIGHT + sheer(t)), t * HALF_LENGTH);

/** Что добавляет каждая выполненная просьба. */
const STAGES: ((b: ModelBuilder) => void)[] = [
  // Ничего не построено: козлы, верстак и подозрительно длинная разметка.
  (b) => {
    for (const z of [-5, -1.7, 1.7, 5]) {
      b.box([2.4, 0.22, 0.24], [0, 0.6, z], OLD);
      for (const x of [-0.95, 0.95]) b.box([0.16, 0.62, 0.2], [x, 0.3, z], OLD);
    }
    b.box([1.7, 0.09, 0.7], [-4.6, 0.86, 3], FRESH);
    for (const x of [-5.3, -3.9]) for (const z of [2.75, 3.25]) b.box([0.09, 0.84, 0.09], [x, 0.42, z], OLD);
    b.box([0.5, 0.2, 0.26], [-4.9, 1, 3], 0xd9776a);
  },
  // Жерди: леса вокруг будущего сарая.
  (b) => {
    for (const side of [-1, 1]) {
      for (const z of [-5.4, -1.8, 1.8, 5.4]) b.cylinder([0.055, 0.075], 4.3, [side * 3.7, 2.1, z], 0xf0eadc, [0, 0, side * 0.04]);
      for (const y of [1.6, 3.1]) b.cylinder(0.055, 11.6, [side * 3.68, y, 0], 0xf0eadc, [HALF_PI, 0, 0]);
      b.box([0.75, 0.07, 11.4], [side * 3.35, 1.68, 0], FRESH);
    }
  },
  // Киль, форштевень и корма.
  (b) => {
    b.box([0.34, 0.36, HALF_LENGTH * 1.86], [0, BASE, 0], 0xc98f55);
    for (const end of [-1, 1]) {
      let last = new THREE.Vector3(0, BASE, end * HALF_LENGTH * 0.9);
      for (let i = 1; i <= 6; i++) {
        const a = i / 6;
        const next = new THREE.Vector3(0, BASE + a * (HULL_HEIGHT + (end > 0 ? 2.1 : 1.4)), end * HALF_LENGTH * (0.9 + 0.16 * a ** 1.6));
        plank(b, last, next, 0.32, 0.3, 0xc98f55);
        last = next;
      }
    }
  },
  // Рёбра.
  (b) => {
    for (let i = -6; i <= 6; i++) {
      const t = i / 7;
      for (const side of [-1, 1]) {
        let last = new THREE.Vector3(0, BASE, t * HALF_LENGTH);
        for (const h of [0.06, 0.2, 0.4, 0.65, 0.88, 1]) {
          const next = hullPoint(t, h, side).multiply(new THREE.Vector3(0.95, 1, 1));
          plank(b, last, next, 0.15, 0.17, FRESH);
          last = next;
        }
      }
    }
  },
  // Обшивка.
  (b) => {
    const rows = 9;
    const steps = 14;
    for (let row = 0; row < rows; row++) {
      const h = (row + 0.5) / rows;
      const paint = [0xcf9a63, 0xc18a55, 0xd8a56d][row % 3]!;
      for (const side of [-1, 1]) {
        for (let i = 0; i < steps; i++) {
          const point = (k: number): THREE.Vector3 => hullPoint(-0.985 + (1.97 * k) / steps, h, side);
          plank(b, point(i), point(i + 1), (HULL_HEIGHT / rows) * 1.32, 0.09, paint);
        }
      }
    }
  },
  // Палуба и домик с множеством маленьких окон.
  (b) => {
    const deck = BASE + HULL_HEIGHT * 0.9;
    for (let i = 0; i < 26; i++) {
      const t = -0.9 + (1.8 * (i + 0.5)) / 26;
      b.box([hullWidth(t, 0.9) * 1.94, 0.09, 0.47], [0, deck, t * HALF_LENGTH], i % 2 ? FRESH : 0xd3a56e);
    }
    b.box([3, 1.75, 6.6], [0, deck + 0.9, -0.5], 0xd9a066).box([1.9, 1.2, 3.2], [0, deck + 2.3, -0.9], 0xe2b07a);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const at: [number, number, number] = [side * 1.51, deck + 1.05, -3.2 + i * 1.08];
        b.cylinder(0.25, 0.06, at, 0xfff3d8, [0, 0, HALF_PI], 24).cylinder(0.18, 0.08, at, 0x8fc4d6, [0, 0, HALF_PI], 24);
      }
      for (let i = 0; i < 9; i++) {
        const t = -0.8 + i * 0.2;
        b.cylinder(0.04, 0.6, [side * hullWidth(t, 1) * 0.95, BASE + HULL_HEIGHT + sheer(t) + 0.25, t * HALF_LENGTH], 0xc98f55);
      }
    }
    // Та самая комната под «шкаф»: высокая, с окошком на макушке.
    b.box([1, 3.4, 1], [0, deck + 1.7, 3.35], 0xe2b07a).cylinder(0.2, 0.06, [0, deck + 3, 3.86], 0x8fc4d6, [HALF_PI, 0, 0], 24);
  },
  // Крыша, трап, флаг и первые пассажиры.
  (b) => {
    const deck = BASE + HULL_HEIGHT * 0.9;
    for (const side of [-1, 1]) {
      b.box([1.95, 0.13, 7.1], [side * 0.83, deck + 2.05, -0.5], 0xcf6f5e, [0, 0, side * -0.38]);
      b.box([1.3, 0.12, 3.6], [side * 0.53, deck + 3.15, -0.9], 0xcf6f5e, [0, 0, side * -0.42]);
      b.box([0.75, 0.1, 1.25], [side * 0.3, deck + 3.55, 3.35], 0xcf6f5e, [0, 0, side * -0.5]);
    }
    plank(b, new THREE.Vector3(2.5, deck + 0.1, 0.4), new THREE.Vector3(6.6, 0.05, 0.4), 0.1, 1.3, FRESH);
    b.cylinder(0.05, 3, [0, deck + 4.5, -2.2], 0xe9d3a5).box([0.04, 0.6, 1.1], [0, deck + 5.7, -2.8], 0x86c5e0);
    b.ball(0.13, [0, deck + 6.05, -2.2], 0xffffff, [0.8, 0.8, 1.4]).ball(0.08, [0, deck + 6.16, -2.03], 0xffffff);
    // Зайцы, ежи и голова жирафа из высокой комнаты. Все по двое.
    for (const [i, x] of [-0.3, 0.35].entries()) {
      const z = 5 + i * 0.35;
      b.ball(0.2, [x, deck + 0.75, z], 0xd8cbbb, [0.9, 1.1, 1]).ball(0.14, [x, deck + 1.02, z + 0.08], 0xe5dacb);
      for (const ear of [-1, 1]) b.ball(0.05, [x + ear * 0.06, deck + 1.25, z + 0.04], 0xe5dacb, [0.7, 2.6, 0.6]);
      const neck = -0.22 + i * 0.44;
      b.cylinder([0.08, 0.1], 1.3, [neck, deck + 4.3, 3.35], 0xf2c063, [0.12, 0, neck * -0.3]);
      b.ball(0.15, [neck * 1.1, deck + 5, 3.5], 0xf2c063, [0.8, 0.8, 1.35]);
      for (const ear of [-1, 1]) b.cylinder(0.02, 0.18, [neck * 1.1 + ear * 0.06, deck + 5.17, 3.42], 0x8a5a3a);
      for (let k = 0; k < 4; k++) b.ball(0.055, [neck + Math.cos(k * 2) * 0.07, deck + 3.95 + k * 0.24, 3.4 + Math.sin(k * 2) * 0.07], 0xb9783c);
    }
  },
];

/** Стройка на своём этапе: каждый этап добавляется к предыдущим. */
export function makeArk(stage: number): THREE.BufferGeometry {
  const builder = new ModelBuilder();
  STAGES.slice(0, stage + 1).forEach((draw) => draw(builder));
  return builder.build();
}

/** Колышек с ленточкой: чтобы крошечный саженец было видно в траве. */
export function makeStake(): THREE.BufferGeometry {
  const b = new ModelBuilder().cylinder([0.018, 0.024], 0.95, [0.22, 0.45, 0], 0xd9b184, [0, 0, 0.05], 10);
  for (let i = 0; i < 2; i++) b.box([0.02, 0.05, 0.2], [0.2, 0.84 - i * 0.02, 0.1 + i * 0.03], 0xff9d6b, [i * 0.5, 0, 0]);
  return b.add(new THREE.TorusGeometry(0.33, 0.07, 8, 26), transform(0, 0.03, 0, HALF_PI), 0x7a5a42).build();
}

export const ARK_STAGES = STAGES.length - 1;
