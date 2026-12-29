import * as THREE from 'three';
import { PLACES } from '../../data/places.ts';
import { TAU, clamp } from '../core/math.ts';
import { ModelBuilder, type Paint } from '../models/ModelBuilder.ts';
import { distanceToPath, groundHeight } from './terrain.ts';
import { YARD, signPosts, SIGNS } from './yard.ts';

/**
 * Постройки и мебель двора. Каждая собрана из отдельных деталей: брёвен, досок, стёкол.
 * Деталь можно сломать, а то, что на ней держалось, упадёт. Физика в systems/destruction.ts.
 */

type Vec = [number, number, number];
export type Matter = 'wood' | 'metal' | 'glass' | 'stone';

export interface Part {
  id: number;
  name: string;
  matter: Matter;
  structure: Structure;
  geometry: THREE.BufferGeometry;
  /** Место в целой постройке. */
  home: THREE.Vector3;
  homeTurn: THREE.Quaternion;
  /** Половины размеров коробки, в которую вписана деталь. */
  half: THREE.Vector3;
  health: number;
  maxHealth: number;
  /** На земле ли стоит. */
  grounded: boolean;
  /** Детали, которые её касаются, и те, на которых она держится. */
  touching: Part[];
  base: Part[];
  /** whole: на месте; loose: летит или лежит; returning: чинится. */
  state: 'whole' | 'loose' | 'returning';
}

export interface Structure {
  name: string;
  x: number;
  z: number;
  /** Радиус круга, в который помещается постройка. */
  radius: number;
  parts: Part[];
  /** Когда её последний раз били. */
  hitAt: number;
}

interface Options {
  name?: string;
  matter?: Matter;
  health?: number;
}

const WOOD = 0xc99a6b;
const WOOD_DARK = 0xa97c57;
const METAL = 0x7f8b94;
const PAPER = 0xf6f3ec;
const HALF_PI = Math.PI / 2;

const HARDNESS: Record<Matter, number> = { wood: 1, metal: 1.7, glass: 0.3, stone: 1.5 };

export const structures: Structure[] = [];
export const parts: Part[] = [];

/** Собирает постройку. Методы похожи на ModelBuilder, но каждый вызов создаёт отдельную деталь. */
class StructureBuilder {
  private readonly structure: Structure;

  /** base ставит постройку в лес: сдвигает и поворачивает все её детали. */
  constructor(name: string, private readonly base: { position: THREE.Vector3; turn: THREE.Quaternion } | null = null) {
    this.structure = { name, x: 0, z: 0, radius: 0, parts: [], hitAt: -999 };
  }

  private push(geometry: THREE.BufferGeometry, home: THREE.Vector3, turn: THREE.Quaternion, half: THREE.Vector3, options: Options): Part {
    const { name = this.structure.name, matter = 'wood' } = options;
    const thickness = [half.x, half.y, half.z].sort((a, b) => a - b)[1]! * 2;
    if (this.base) {
      home.applyQuaternion(this.base.turn).add(this.base.position);
      turn.premultiply(this.base.turn);
    }
    const health = options.health ?? (thickness < 0.14 ? 1 : thickness < 0.34 ? 2 : 3) * HARDNESS[matter];
    const part: Part = {
      id: parts.length, name, matter, structure: this.structure, geometry, home, homeTurn: turn, half,
      health, maxHealth: health, grounded: false, touching: [], base: [], state: 'whole',
    };
    parts.push(part);
    this.structure.parts.push(part);
    return part;
  }

  box(size: Vec, position: Vec, paint: Paint, rotation: Vec = [0, 0, 0], options: Options = {}): Part {
    return this.push(
      new ModelBuilder().box(size, [0, 0, 0], paint).build(), new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
      new THREE.Vector3(size[0] / 2, size[1] / 2, size[2] / 2), options,
    );
  }

  cylinder(radii: number | [number, number], height: number, position: Vec, paint: Paint, rotation: Vec = [0, 0, 0], sides = 20, options: Options = {}): Part {
    const r = typeof radii === 'number' ? radii : Math.max(...radii);
    return this.push(
      new ModelBuilder().cylinder(radii, height, [0, 0, 0], paint, [0, 0, 0], sides).build(), new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(r, height / 2, r), options,
    );
  }

  /** Несколько фигур, которые ломаются как одна вещь: стул целиком, бочка, банка. */
  thing(position: Vec, yaw: number, draw: (b: ModelBuilder) => void, options: Options): Part {
    const builder = new ModelBuilder();
    draw(builder);
    const geometry = builder.build();
    geometry.computeBoundingBox();
    const center = geometry.boundingBox!.getCenter(new THREE.Vector3());
    const half = geometry.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    geometry.translate(-center.x, -center.y, -center.z);
    geometry.computeBoundingSphere();
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    return this.push(geometry, center.applyQuaternion(turn).add(new THREE.Vector3(...position)), turn, half, options);
  }

  /** Бревенчатая стена. */
  wall(x: number, z: number, length: number, fromRow: number, toRow: number, alongZ = false): void {
    for (let row = fromRow; row < toRow; row++) {
      this.cylinder(
        0.22, length, [x, row * 0.42 + 0.2, z], row & 1 ? WOOD : 0xd7aa7b,
        [0, alongZ ? HALF_PI : 0, HALF_PI], 18, { name: 'Бревно стены' },
      );
    }
  }

  /** Скат крыши из отдельных полос. */
  roof(x: number, y: number, z: number, width: number, depth: number, slope: number, color: number, strips: number): void {
    const one = width / strips;
    for (let i = 0; i < strips; i++) {
      this.box([one - 0.02, 0.18, depth], [x - width / 2 + one * (i + 0.5), y, z], color, [slope, 0, 0], { name: 'Крыша', health: 1.5 });
    }
  }

  /** Треугольник под крышей: шесть досок, каждая выше короче предыдущей. */
  gable(x: number, y: number, z: number, board: number, width: number): void {
    for (let i = 0; i < 6; i++) {
      this.box([0.12, board, width * (1 - i * 0.178)], [x, y + i * board, z], i & 1 ? WOOD_DARK : 0xb48660, undefined, { name: 'Фронтон' });
    }
  }

  finish(): void {
    const { structure } = this;
    const bounds = new THREE.Box3();
    const boxes = structure.parts.map((part) => {
      const box = worldBounds(part);
      bounds.union(box);
      return box.expandByScalar(0.07);
    });
    const center = bounds.getCenter(new THREE.Vector3());
    structure.x = center.x;
    structure.z = center.z;
    structure.radius = Math.hypot(bounds.max.x - center.x, bounds.max.z - center.z);
    structure.parts.forEach((part, i) => {
      part.grounded = boxes[i]!.min.y < groundHeight(part.home.x, part.home.z) + 0.1;
      structure.parts.forEach((other, j) => {
        if (i !== j && boxes[i]!.intersectsBox(boxes[j]!)) part.touching.push(other);
      });
      part.base = part.touching.filter((other) => other.home.y < part.home.y - 0.05);
      if (!part.base.length) part.base = part.touching;
    });
    structures.push(structure);
  }
}

/** Коробка вокруг повёрнутой детали. */
function worldBounds({ home, homeTurn, half }: Part): THREE.Box3 {
  const box = new THREE.Box3();
  const corner = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? half.x : -half.x, i & 2 ? half.y : -half.y, i & 4 ? half.z : -half.z);
    box.expandByPoint(corner.applyQuaternion(homeTurn).add(home));
  }
  return box;
}

const build = (name: string, draw: (b: StructureBuilder) => void, place?: { x: number; z: number; yaw: number }): void => {
  const builder = new StructureBuilder(name, place && {
    position: new THREE.Vector3(place.x, groundHeight(place.x, place.z), place.z),
    turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), place.yaw),
  });
  draw(builder);
  builder.finish();
};

/* ---------- Мебель ---------- */

function chair(b: StructureBuilder, x: number, z: number, yaw: number, color = 0xd0a274): void {
  b.thing([x, 0.08, z], yaw, (m) => {
    m.box([0.46, 0.06, 0.44], [0, 0.46, 0], color);
    for (const dx of [-0.18, 0.18]) {
      m.box([0.055, 0.46, 0.055], [dx, 0.23, 0.17], WOOD_DARK);
      m.box([0.055, 1.02, 0.055], [dx, 0.51, -0.19], WOOD_DARK);
    }
    m.box([0.42, 0.1, 0.035], [0, 0.93, -0.19], color).box([0.42, 0.08, 0.035], [0, 0.74, -0.19], color);
  }, { name: 'Стул', health: 1 });
}

function table(b: StructureBuilder, x: number, z: number, width: number, depth: number, color = WOOD, y = 0.08): void {
  for (const dx of [-1, 1]) {
    for (const dz of [-1, 1]) {
      b.box([0.09, 0.72, 0.09], [x + dx * (width / 2 - 0.1), y + 0.36, z + dz * (depth / 2 - 0.1)], WOOD_DARK, undefined, { name: 'Ножка стола' });
    }
  }
  const planks = 3;
  for (let i = 0; i < planks; i++) {
    b.box([width, 0.07, depth / planks - 0.015], [x, y + 0.755, z - depth / 2 + (depth / planks) * (i + 0.5)], color, undefined, { name: 'Стол' });
  }
}

const jar = (b: StructureBuilder, position: Vec, color: number): Part =>
  b.thing(position, 0, (m) => m
    .cylinder(0.07, 0.17, [0, 0.085, 0], color, undefined, 18)
    .cylinder(0.055, 0.04, [0, 0.19, 0], 0xf6e8cc, undefined, 18), { name: 'Банка', matter: 'glass', health: 0.3 });

const barrel = (b: StructureBuilder, x: number, z: number, color: number, matter: Matter = 'wood', y = 0): Part =>
  b.thing([x, y, z], 0, (m) => m
    .cylinder(0.36, 0.95, [0, 0.475, 0], color, undefined, 28)
    .cylinder(0.375, 0.05, [0, 0.22, 0], METAL, undefined, 28)
    .cylinder(0.375, 0.05, [0, 0.73, 0], METAL, undefined, 28), { name: 'Бочка', matter, health: 2 });

const crate = (b: StructureBuilder, position: Vec, size = 0.5, yaw = 0): Part =>
  b.thing(position, yaw, (m) => {
    m.box([size, size, size], [0, size / 2, 0], 0xe2bd85);
    for (const dy of [0.08, 0.92]) m.box([size * 1.04, size * 0.14, size * 1.04], [0, size * dy, 0], 0xc49a68);
  }, { name: 'Ящик', health: 1 });

/* ---------- Постройки ---------- */

build('Лесная лавка', (b) => {
  const { x, z } = YARD.shop;
  b.wall(x, z - 2.6, 8, 0, 8);
  b.wall(x - 3.9, z, 5.2, 0, 8, true);
  b.wall(x + 3.9, z, 5.2, 0, 8, true);
  b.wall(x - 3.1, z + 2.6, 1.9, 0, 8);
  b.wall(x + 3.1, z + 2.6, 1.9, 0, 8);
  b.wall(x, z + 2.6, 4.6, 0, 3);
  b.box([5, 0.16, 1.1], [x, 1.34, z + 2.8], 0xedc48f, undefined, { name: 'Прилавок' });
  b.box([8, 0.1, 5.2], [x, 0.05, z], WOOD_DARK, undefined, { name: 'Пол', health: 6 });
  b.roof(x, 4.05, z + 1.72, 9.4, 4, 0.5, 0xe8897a, 5);
  b.roof(x, 4.05, z - 1.72, 9.4, 4, -0.5, 0xe8897a, 5);
  for (const side of [-1, 1]) b.gable(x + side * 3.95, 3.42, z, 0.24, 4.94);
  b.box([9.4, 0.2, 0.4], [x, 4.98, z], 0xcf7466, undefined, { name: 'Конёк крыши' });
  b.box([0.9, 1.8, 0.9], [x - 2.4, 5, z - 1.2], 0xcc9685, undefined, { name: 'Труба', matter: 'stone' });
  // Полки с товаром.
  for (const [row, y] of [1.05, 1.75, 2.45].entries()) {
    b.box([6, 0.07, 0.42], [x, y, z - 2.15], 0xe0b581, undefined, { name: 'Полка' });
    for (let i = 0; i < 6; i++) {
      jar(b, [x - 2.5 + i, y + 0.035, z - 2.15], [0xe9857a, 0xffcf7d, 0x9ccf9b, 0x92bde0][(i + row) % 4]!);
    }
  }
  for (let i = 0; i < 4; i++) crate(b, [x + 3.2 + (i & 1) * 0.1, i > 1 ? 0.52 : 0, z + 3.75 + (i % 2) * 0.62]);
  barrel(b, x - 4.8, z + 3.4, 0x86b5d2, 'metal');
});

build('Приёмка', (b) => {
  const { x, z } = YARD.sawmill;
  for (const dx of [-4, 4]) {
    for (const dz of [-2.6, 2.6]) b.box([0.3, 3.9, 0.3], [x + dx, 1.95, z + dz], WOOD_DARK, undefined, { name: 'Столб навеса' });
  }
  const strips = 5;
  for (let i = 0; i < strips; i++) {
    b.box([9.4 / strips - 0.02, 0.16, 6.8], [x - 4.7 + (9.4 / strips) * (i + 0.5), 4, z], 0xa5b9c3, [0.09, 0, 0], { name: 'Навес', matter: 'metal', health: 1.5 });
  }
  for (const dz of [-2.55, 2.55]) b.box([8.4, 0.16, 0.16], [x, 3.8 - dz * 0.09, z + dz], WOOD_DARK, undefined, { name: 'Балка' });
  for (let i = 0; i < 6; i++) b.box([8, 0.42, 0.12], [x, 0.22 + i * 0.435, z - 2.6], i & 1 ? WOOD : 0xd3a678, undefined, { name: 'Доска' });
  b.box([5.4, 0.24, 1.5], [x, 0.95, z], 0x9dadb6, undefined, { name: 'Стол пилорамы', matter: 'metal', health: 7 });
  for (const dx of [-2.3, 2.3]) {
    for (const dz of [-0.55, 0.55]) b.box([0.18, 0.95, 0.18], [x + dx, 0.47, z + dz], METAL, undefined, { name: 'Опора', matter: 'metal', health: 3 });
  }
  for (let i = 0; i < 9; i++) {
    b.cylinder(0.07, 1.3, [x - 2.4 + i * 0.6, 1.13, z], 0xd8e2e7, [HALF_PI, 0, 0], 18, { name: 'Ролик', matter: 'metal' });
  }
  // Штабель брёвен.
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 4 - row; i++) {
      const color = [0xf1eee6, 0xdba06f, 0xb0927c][(row + i) % 3]!;
      b.cylinder(0.26, 2.6, [x + 2.6, 0.27 + row * 0.45, z - 1.9 + i * 0.54 + row * 0.27], color, [0, 0, HALF_PI], 20, { name: 'Бревно' });
    }
  }
  b.box([1.7, 1.1, 0.7], [x - 3, 0.55, z + 2.4], WOOD, undefined, { name: 'Стойка' });
  b.box([0.7, 0.4, 0.5], [x - 3.2, 1.3, z + 2.4], 0xb8cad4, undefined, { name: 'Касса', matter: 'metal', health: 2 });
});

build('Точило', (b) => {
  const { x, z } = YARD.grindstone;
  for (const dx of [-0.5, 0.5]) {
    for (const side of [-1, 1]) {
      b.box([0.12, 1.1, 0.12], [x + dx, 0.5, z + side * 0.3], WOOD_DARK, [side * -0.3, 0, 0], { name: 'Нога точила' });
    }
  }
  b.thing([x, 1.02, z], 0, (m) => m
    .cylinder(0.52, 0.24, [0, 0, 0], 0xd2d0c6, [0, 0, HALF_PI], 40)
    .cylinder(0.05, 1.4, [0, 0, 0], 0x8a8d93, [0, 0, HALF_PI], 16)
    .box([0.05, 0.4, 0.05], [0.7, 0.18, 0], 0x8a8d93), { name: 'Точильный круг', matter: 'stone', health: 4 });
  for (const dx of [-0.85, 0.85]) b.box([0.09, 2.1, 0.09], [x + dx, 1.05, z], WOOD_DARK, undefined, { name: 'Столбик' });
});

build('Бензоколонка', (b) => {
  const { x, z } = YARD.fuel;
  b.thing([x, 0, z], 0, (m) => m
    .box([0.9, 1.7, 0.7], [0, 0.85, 0], 0xf08a7a)
    .box([0.7, 0.45, 0.05], [0, 1.35, 0.36], PAPER)
    .cylinder(0.05, 1, [-0.52, 0.8, 0.2], 0x666a72, [0.2, 0, 0]), { name: 'Колонка', matter: 'metal', health: 7 });
  for (const dx of [-0.62, 0.62]) b.box([0.08, 1.8, 0.08], [x + dx, 0.9, z], METAL, undefined, { name: 'Стойка', matter: 'metal' });
  barrel(b, x + 1.4, z - 0.4, 0x86c490, 'metal');
  barrel(b, x + 1.55, z + 0.6, 0x86afdb, 'metal');
});

build('Изба лесоруба', (b) => {
  const { x, z } = YARD.cabin;
  const rows = 7;
  b.box([5.6, 0.1, 4.8], [x, 0.05, z], WOOD_DARK, undefined, { name: 'Пол', health: 6 });
  b.wall(x, z - 2.4, 5.6, 0, rows);
  b.wall(x - 2.7, z, 4.8, 0, rows, true);
  // Южная стена с окном.
  b.wall(x, z + 2.4, 5.6, 0, 2);
  b.wall(x - 1.75, z + 2.4, 2.1, 2, 5);
  b.wall(x + 1.75, z + 2.4, 2.1, 2, 5);
  b.wall(x, z + 2.4, 5.6, 5, rows);
  b.box([1.36, 1.18, 0.04], [x, 1.44, z + 2.4], 0xcdeef5, undefined, { name: 'Стекло', matter: 'glass', health: 0.3 });
  b.box([0.07, 1.22, 0.1], [x, 1.44, z + 2.4], PAPER, undefined, { name: 'Рама' });
  b.box([1.4, 0.07, 0.1], [x, 1.44, z + 2.4], PAPER, undefined, { name: 'Рама' });
  // Восточная стена с дверным проёмом.
  b.wall(x + 2.7, z - 1.5, 1.8, 0, 5, true);
  b.wall(x + 2.7, z + 1.5, 1.8, 0, 5, true);
  b.wall(x + 2.7, z, 4.8, 5, rows, true);
  b.thing([x + 2.86, 0.06, z - 0.62], 0.35, (m) => m
    .box([1.12, 2, 0.08], [0.56, 1, 0], 0x8cc4a7)
    .box([0.9, 0.08, 0.1], [0.56, 0.45, 0], 0x6fa98b).box([0.9, 0.08, 0.1], [0.56, 1.6, 0], 0x6fa98b)
    .ball(0.05, [1, 1, 0.07], 0xffd98a), { name: 'Дверь', health: 2 });
  for (const side of [-1, 1]) b.roof(x, 3.42, z + side * 1.5, 6.6, 3.6, side * 0.55, 0x94c892, 4);
  for (const side of [-1, 1]) b.gable(x + side * 2.7, 3.02, z, 0.2, 3.65);
  b.box([0.7, 1.4, 0.7], [x - 1.4, 4.35, z - 0.7], 0xcc9685, undefined, { name: 'Труба', matter: 'stone' });

  // Кровать, печка, стол и всё, что нужно лесорубу.
  b.thing([x - 1.75, 0.1, z + 1.55], 0, (m) => m
    .box([1.75, 0.3, 1.1], [0, 0.22, 0], WOOD_DARK).box([1.68, 0.18, 1.02], [0, 0.42, 0], 0xfaf3e2)
    .box([1.15, 0.12, 1.06], [0.26, 0.52, 0], 0xe8897a).box([0.4, 0.14, 0.75], [-0.6, 0.55, 0], 0xffffff)
    .box([0.1, 0.85, 1.12], [-0.86, 0.42, 0], WOOD), { name: 'Кровать', health: 3 });
  b.thing([x - 1.95, 0.1, z - 1.6], 0, (m) => m
    .box([1.05, 0.95, 0.9], [0, 0.48, 0], 0xe6ddcf).box([1.15, 0.1, 1], [0, 0.98, 0], 0xb7a797)
    .box([0.42, 0.36, 0.06], [0.1, 0.42, 0.45], 0x50565c).box([0.42, 1.6, 0.42], [-0.2, 1.8, -0.1], 0xe6ddcf),
  { name: 'Печка', matter: 'stone', health: 5 });
  table(b, x + 0.55, z - 1.25, 1.3, 0.85, 0xe0b581);
  chair(b, x + 0.55, z - 0.55, Math.PI);
  chair(b, x + 1.55, z - 1.3, -HALF_PI + 0.2);
  jar(b, [x + 0.3, 0.87, z - 1.25], 0xffcf7d);
  b.thing([x + 0.8, 0.87, z - 1.1], 0, (m) => m.cylinder([0.075, 0.06], 0.13, [0, 0.065, 0], 0x92bde0, undefined, 20), { name: 'Кружка', matter: 'glass', health: 0.3 });
  b.box([1.7, 0.06, 0.28], [x + 0.6, 1.75, z - 2.05], 0xe0b581, undefined, { name: 'Полка' });
  for (let i = 0; i < 4; i++) jar(b, [x + i * 0.4, 1.78, z - 2.05], [0x9ccf9b, 0xe9857a, 0x92bde0, 0xffcf7d][i]!);
  b.thing([x + 1.9, 0.1, z + 1.75], 0, (m) => m
    .box([0.95, 0.45, 0.55], [0, 0.23, 0], 0xb98458).ball(0.29, [0, 0.42, 0], 0xc79264, [1.62, 0.5, 0.95])
    .box([0.12, 0.16, 0.05], [0, 0.4, 0.28], 0xffd98a), { name: 'Сундук', health: 2 });
});

build('Доска заказов', (b) => {
  const { x, z } = YARD.orders;
  for (const dx of [-1.25, 1.25]) b.box([0.14, 2.2, 0.14], [x + dx, 1.1, z], WOOD_DARK, undefined, { name: 'Столб' });
  for (let i = 0; i < 3; i++) b.box([2.7, 0.48, 0.1], [x, 1.05 + i * 0.5, z], i & 1 ? WOOD : 0xd3a678, undefined, { name: 'Доска заказов' });
  for (let i = 0; i < 6; i++) {
    b.box(
      [0.55, 0.45, 0.03], [x - 0.8 + (i % 3) * 0.78, 1.85 - (i > 2 ? 0.62 : 0), z + 0.07],
      i % 2 ? 0xfff8dd : PAPER, [0, 0, ((i % 3) - 1) * 0.08], { name: 'Объявление', health: 0.3 },
    );
  }
});

build('Колодец', (b) => {
  const { x, z } = YARD.well;
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + (row % 2) / 2) / 12) * TAU;
      const stone = [0xb9bdb8, 0xa9afae, 0xc7c8c1][(i * 5 + row) % 3]!;
      b.box(
        [0.38, 0.27, 0.27], [x + Math.cos(a) * 0.72, 0.15 + row * 0.26, z + Math.sin(a) * 0.72], stone,
        [0, -a + HALF_PI, 0], { name: 'Камень колодца', matter: 'stone', health: 3 },
      );
    }
  }
  for (const dx of [-0.98, 0.98]) b.box([0.13, 2.1, 0.13], [x + dx, 1.05, z], WOOD_DARK, undefined, { name: 'Столб колодца' });
  b.thing([x, 1.5, z], 0, (m) => m
    .cylinder(0.09, 2, [0, 0, 0], WOOD, [0, 0, HALF_PI], 20).cylinder(0.12, 0.45, [0, 0, 0], 0xe5d1a6, [0, 0, HALF_PI], 20)
    .box([0.05, 0.3, 0.05], [1.12, 0.12, 0], METAL).box([0.2, 0.05, 0.05], [1.2, 0.28, 0], METAL), { name: 'Ворот' });
  b.thing([x, 0.8, z], 0, (m) => m
    .cylinder(0.012, 0.42, [0, 0.45, 0], 0xe5d1a6, undefined, 8).cylinder([0.17, 0.13], 0.28, [0, 0.13, 0], 0xb98a62, undefined, 28)
    .cylinder(0.175, 0.03, [0, 0.19, 0], METAL, undefined, 28), { name: 'Ведро', health: 1 });
  for (const side of [-1, 1]) b.box([2.5, 0.08, 1], [x, 2.28, z + side * 0.4], 0xe8897a, [side * 0.6, 0, 0], { name: 'Крыша колодца' });
});

build('Обеденный стол', (b) => {
  const x = 8.4;
  const z = 0.6;
  table(b, x, z, 2.2, 1, 0xd9ab78, 0);
  for (const side of [-1, 1]) {
    b.thing([x, 0, z + side * 0.95], 0, (m) => {
      m.box([2, 0.07, 0.32], [0, 0.45, 0], 0xd9ab78);
      for (const dx of [-0.8, 0.8]) m.box([0.09, 0.45, 0.28], [dx, 0.22, 0], WOOD_DARK);
    }, { name: 'Лавка', health: 1.5 });
  }
  b.thing([x - 0.5, 0.79, z], 0.4, (m) => m
    .cylinder([0.17, 0.12], 0.1, [0, 0.05, 0], 0xf6e8cc, undefined, 28)
    .ball(0.07, [0.03, 0.13, 0.03], 0xe04b52).ball(0.07, [-0.06, 0.13, 0], 0xf0b24b).ball(0.065, [0.01, 0.13, -0.07], 0x9ccf6b), { name: 'Миска', matter: 'glass', health: 0.3 });
  jar(b, [x + 0.35, 0.79, z + 0.1], 0xffcf7d);
});

/** Брёвна вокруг костра и колода. */
for (const a of [2.2, 3.9]) {
  build('Бревно у костра', (b) => {
    b.cylinder(0.27, 2.2, [Math.cos(a) * 2.9, 0.27, Math.sin(a) * 2.9], WOOD, [0, -a + HALF_PI, HALF_PI]);
  });
}
build('Колода', (b) => {
  b.cylinder([0.45, 0.5], 0.6, [-5, 0.3, -3.2], WOOD_DARK, undefined, 28, { health: 4 });
});

/** Лесные избы: вход смотрит туда, куда указывает yaw из data/places.ts. */
const ROOFS = [0x94c892, 0xe8897a, 0x86afdb, 0xe2bd85];
PLACES.filter((place) => place.kind === 'cabin').forEach((place, i) => {
  build(place.name, (b) => {
    const rows = 6;
    b.box([4.6, 0.1, 4], [0, 0.05, 0], WOOD_DARK, undefined, { name: 'Пол', health: 6 });
    b.wall(0, -2, 4.6, 0, rows);
    for (const side of [-1, 1]) {
      b.wall(side * 2.2, 0, 4, 0, rows, true);
      b.wall(side * 1.42, 2, 1.7, 0, rows - 1);
    }
    b.wall(0, 2, 4.6, rows - 1, rows);
    b.thing([-0.54, 0.06, 2.12], 0.5, (m) => m
      .box([1.04, 1.95, 0.08], [0.52, 0.98, 0], 0x8cc4a7).box([0.84, 0.08, 0.1], [0.52, 0.45, 0], 0x6fa98b)
      .ball(0.05, [0.94, 0.95, 0.07], 0xffd98a), { name: 'Дверь', health: 2 });
    for (const side of [-1, 1]) {
      b.roof(0, 2.98, side * 1.26, 5.5, 3.1, side * 0.55, ROOFS[i % ROOFS.length]!, 4);
      b.gable(side * 2.2, 2.6, 0, 0.18, 3.1);
    }
    b.box([0.6, 1.2, 0.6], [-1.1, 3.8, -0.6], 0xcc9685, undefined, { name: 'Труба', matter: 'stone' });
    table(b, 1.1, -1.1, 1.1, 0.7, 0xe0b581);
    chair(b, 1.1, -0.45, Math.PI);
    barrel(b, 2.9, 2.2, 0xb98458);
    crate(b, [-2.8, 0, 1.6], 0.55, 0.3);
  }, place);
});

/** Забор: каждый пролёт сам по себе. */
const FENCE_RADIUS = 24.5;
for (let i = 0; i < 26; i++) {
  const a = (i / 26) * TAU;
  const x = Math.cos(a) * FENCE_RADIUS;
  const z = Math.sin(a) * FENCE_RADIUS;
  const southGate = a > 0.95 && a < 2.1;
  if (southGate || distanceToPath(x, z) < 4) continue;
  build('Забор', (b) => {
    const y = groundHeight(x, z);
    b.box([0.17, 1.2, 0.17], [x, y + 0.5, z], WOOD_DARK, undefined, { name: 'Столб забора' });
    for (const dy of [0.42, 0.82]) {
      b.box([4.6, 0.12, 0.08], [x, y + dy, z], WOOD, [0, -a + HALF_PI, 0], { name: 'Жердь забора' });
    }
  });
}

/** Вывески: деталь-доска, а картинку с надписью на неё наклеивает scene/Structures.tsx. */
export const signParts: Part[] = [];
SIGNS.forEach((sign, i) => {
  const [x, y, z] = sign.position;
  const yaw = sign.rotationY ?? 0;
  // Доска чуть позади надписи.
  const back: Vec = [x - Math.sin(yaw) * 0.045, y, z - Math.cos(yaw) * 0.045];
  const attach = (b: StructureBuilder): void => {
    const paint = new THREE.Color(sign.background ?? '#fffaf0').multiplyScalar(0.82);
    signParts.push(b.box([sign.width * 0.985, sign.height * 0.94, 0.06], back, paint, [0, yaw, 0], { name: 'Вывеска', health: 1 }));
  };
  const road = i - (SIGNS.length - signPosts.length);
  if (road >= 0) {
    const post = signPosts[road]!;
    build('Указатель', (b) => {
      b.box([0.16, 2.7, 0.16], [post.x, post.y + 1.25, post.z], WOOD_DARK, undefined, { name: 'Столб указателя' });
      attach(b);
    });
  } else {
    build('Вывеска', (b) => {
      attach(b);
      // Вывеска висит на своей постройке: считаем её стоящей, пока цела опора за ней.
      const sign = signParts.at(-1)!;
      sign.grounded = true;
    });
  }
});
// У вывесок двора опора в другой постройке: связываем их после того, как всё собрано.
for (const sign of signParts.slice(0, SIGNS.length - signPosts.length)) {
  const around = worldBounds(sign).expandByScalar(0.3);
  const support = parts.filter((p) => p !== sign && p.matter !== 'glass' && around.intersectsBox(worldBounds(p)));
  sign.grounded = support.length === 0;
  sign.base = support;
  sign.touching = support;
  for (const part of support) part.touching.push(sign);
}

/** Детали, за которыми следуют топор в колоде и диск пилорамы. */
export const chopBlock = parts.find((p) => p.name === 'Колода')!;
export const sawTable = parts.find((p) => p.name === 'Стол пилорамы')!;

/** Сила удара нужна не больше, чем есть здоровья: из неё считается прогресс на прицеле. */
export const damageShare = (part: Part): number => clamp(1 - part.health / part.maxHealth, 0, 1);
