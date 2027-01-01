import * as THREE from 'three';
import { clothes, type ClothesId } from '../../data/clothes.ts';
import { skin, type SkinId } from '../../data/skins.ts';
import type { SaveData } from '../../store/save.ts';
import { TAU, hash2, smoothstep } from '../core/math.ts';
import { glossyMaterial, solidMaterial } from './materials.ts';
import { ModelBuilder, transform, type Paint } from './ModelBuilder.ts';
import { makeRifle } from './rifleModel.ts';
import { makeRod } from './rodModel.ts';
import { SKIN, makeAxe, makeSaw, sleeveLook } from './toolModels.ts';

/** Лесоруб в полный рост: облик, одежда, рюкзак и всё, что он носит с собой. Смотрит в сторону +z. */

export interface HeroLook {
  skin: SkinId;
  worn: SaveData['worn'];
  gear: SaveData['gear'];
  bag: number;
  tool: SaveData['tool'];
  axe: number;
  saw: number;
  rod: number;
}

export interface Hero {
  root: THREE.Group;
  head: THREE.Group;
  arms: [right: THREE.Group, left: THREE.Group];
  body: THREE.Group;
  dispose: () => void;
}

const HALF_PI = Math.PI / 2;
const FUR = 0xfaf1df;
const color = (hex: number): THREE.Color => new THREE.Color(hex);

/** Ткань рубашки или куртки: та же расцветка, что на рукавах от первого лица. */
function cloth(look: ReturnType<typeof sleeveLook>): Paint {
  const base = color(look.base);
  const second = color(look.second);
  const thread = color(look.thread);
  const band = (v: number, sharp = 0.18): number => smoothstep(0.5 - sharp, 0.5 + sharp, 0.5 + 0.5 * Math.sin(v));
  return (x, y, z) => {
    const angle = Math.atan2(x, z);
    if (look.pattern === 'plain') return base.clone().lerp(second, 0.18 + 0.18 * Math.sin(y * 26 + Math.sin(angle * 3)));
    if (look.pattern === 'spots') {
      const n = Math.sin(angle * 4 + y * 9) + Math.sin(y * 15 - angle * 5);
      return base.clone().lerp(n > 0 ? second : thread, smoothstep(0.35, 0.7, Math.abs(n)));
    }
    return base.clone().lerp(second, (band(angle * 9) + band(y * 34)) * 0.45).lerp(thread, band(y * 34 + Math.PI, 0.05) * 0.2);
  };
}

const HATS: Partial<Record<ClothesId, (b: ModelBuilder) => void>> = {
  ushanka(b) {
    b.ball(0.33, [0, 0.13, -0.01], 0x8f7a68, [1, 0.72, 1]).box([0.46, 0.15, 0.1], [0, 0.17, 0.25], 0xb9a593, [-0.16, 0, 0]);
    for (const x of [-1, 1]) b.box([0.09, 0.34, 0.22], [x * 0.3, -0.05, -0.01], 0xb9a593, [0, 0, x * 0.12]);
    b.ball(0.035, [0, 0.19, 0.31], 0xe2554c);
  },
  helmet(b) {
    b.ball(0.32, [0, 0.17, 0], 0xffb04a, [1, 0.78, 1.06]).cylinder(0.35, 0.035, [0, 0.15, 0.02], 0xf09a35, undefined, 36);
    for (const x of [-0.1, 0, 0.1]) b.add(new THREE.TorusGeometry(0.325, 0.016, 8, 24, 2.3), transform(x, 0.17 + (x ? -0.012 : 0), 0, 0, HALF_PI, 0).multiply(transform(0, 0, 0, 0, 0, 0.42)).scale(new THREE.Vector3(1, 0.8, 1)), 0xf09a35, 0);
    b.box([0.34, 0.03, 0.16], [0, 0.15, 0.35], 0xf09a35, [0.16, 0, 0]);
  },
  furHat(b) {
    b.cylinder([0.28, 0.31], 0.25, [0, 0.27, -0.01], 0x9a6f4d, undefined, 32).cylinder(0.325, 0.12, [0, 0.19, -0.01], 0xc09a72, undefined, 32);
    for (let i = 0; i < 7; i++) b.ball(0.07, [0.27 + i * 0.008, 0.08 - i * 0.075, -0.2], i % 2 ? 0x5a4438 : 0xc09a72, [0.8, 1, 0.8]);
  },
};

const OWN_HATS: Record<string, (b: ModelBuilder) => void> = {
  cap(b) {
    b.ball(0.3, [0, 0.12, -0.02], 0x3f5f4c, [1.02, 0.7, 1.04]).box([0.36, 0.035, 0.22], [0, 0.1, 0.32], 0x35503f, [0.16, 0, 0]).ball(0.025, [0, 0.33, -0.02], 0x35503f);
  },
  souwester(b) {
    b.ball(0.3, [0, 0.13, -0.02], 0xf0c04a, [1.03, 0.75, 1.05]).cylinder([0.34, 0.45], 0.05, [0, 0.11, -0.06], 0xe3ad36, [-0.2, 0, 0], 36);
  },
  hood(b) {
    b.ball(0.34, [0, 0.03, -0.09], 0x4f8fc4, [1.06, 1.08, 0.95]);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU;
      b.ball(0.06, [Math.cos(a) * 0.3, 0.02 + Math.sin(a) * 0.33, 0.12 - Math.abs(Math.cos(a)) * 0.03], i % 2 ? FUR : 0xe9dcc2);
    }
  },
  ranger(b) {
    b.cylinder(0.45, 0.035, [0, 0.13, 0], 0x5d6b42, undefined, 36).cylinder([0.2, 0.27], 0.23, [0, 0.25, 0], 0x6b7a4c, undefined, 32);
    b.cylinder(0.274, 0.045, [0, 0.165, 0], 0x3c2f26, undefined, 32).ball(0.03, [0, 0.17, 0.275], 0xffd24a, [1, 1, 0.4]);
  },
  crown(b) {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      b.ball(0.07, [Math.cos(a) * 0.285, 0.14 + Math.sin(i * 2.1) * 0.02, Math.sin(a) * 0.285], [0x7fa05a, 0xd8b04a, 0x5f8a3c][i % 3]!, [0.5, 1.1, 1], [0, -a, 0.5]);
    }
    for (const a of [0.9, 1.57, 2.2]) b.ball(0.035, [Math.cos(a) * 0.31, 0.16, Math.sin(a) * 0.31], 0xb9783c, [0.8, 1.2, 0.8]);
  },
};

function makeHead(look: HeroLook): THREE.BufferGeometry {
  const { hair, beard, hat } = skin(look.skin);
  const b = new ModelBuilder();
  b.ball(0.28, [0, 0, 0], SKIN).ball(0.052, [0, -0.01, 0.29], 0xf7b596, [1, 0.9, 1]);
  b.ball(0.25, [0, 0.03, -0.09], hair, [1.08, 1, 0.92]);
  for (const side of [-1, 1]) {
    b.ball(0.055, [side * 0.28, -0.01, -0.01], SKIN, [0.6, 1, 0.8]);
    b.ball(0.036, [side * 0.1, 0.06, 0.25], 0x4a3f44, [1, 1.25, 0.7]).ball(0.012, [side * 0.1 + 0.012, 0.077, 0.277], 0xffffff);
    b.box([0.1, 0.024, 0.03], [side * 0.1, 0.135, 0.25], hair, [0, side * 0.25, side * -0.12]);
    b.ball(0.05, [side * 0.17, -0.03, 0.21], 0xffb8a0, [1, 0.75, 0.5]);
  }
  if (beard !== 'none') for (const side of [-1, 1]) b.ball(0.075, [side * 0.07, -0.065, 0.265], hair, [1.35, 0.55, 0.65], [0, 0, side * -0.28]);
  if (beard === 'short' || beard === 'long') {
    b.ball(0.215, [0, -0.155, 0.11], hair, [1.12, 0.85, 0.85]);
    if (beard === 'long') for (let i = 0; i < 4; i++) b.ball(0.19 - i * 0.032, [Math.sin(i * 2) * 0.02, -0.3 - i * 0.12, 0.2 + i * 0.03], hair, [1, 1, 0.62]);
    b.ball(0.05, [0, -0.115, 0.27], 0xd9776a, [1.2, 0.45, 0.5]);
  }
  const worn = look.worn.head && HATS[look.worn.head];
  if (worn) worn(b);
  else if (hat) OWN_HATS[hat]!(b);
  if (look.gear.lamp) {
    b.add(new THREE.TorusGeometry(0.315, 0.02, 10, 40), transform(0, 0.17, 0, HALF_PI), 0x3c4148, 0);
    b.cylinder([0.05, 0.058], 0.07, [0, 0.18, 0.35], 0x59626a, [HALF_PI, 0, 0], 20).cylinder(0.043, 0.02, [0, 0.18, 0.39], 0xfff2b0, [HALF_PI, 0, 0], 20);
  }
  if (look.gear.mask) {
    // Маска поднята на лоб, если нет шапки, иначе висит на шее.
    const y = worn || hat ? -0.34 : 0.2;
    b.box([0.3, 0.13, 0.08], [0, y, 0.3], 0x2f3c46).box([0.25, 0.085, 0.03], [0, y, 0.335], 0x9fe3ee);
  }
  return b.build();
}

function makeBody(look: HeroLook): THREE.BufferGeometry {
  const { shirt, pants, straps } = skin(look.skin);
  const { body } = look.worn;
  const fabric = cloth(body ? sleeveLook(body) : { ...shirt, bulk: 1 });
  const b = new ModelBuilder();
  const { boots1, boots2 } = look.gear;
  for (const side of [-1, 1]) {
    const x = side * 0.17;
    const boot = boots2 ? 0x5f8f6c : boots1 ? 0x7a4f33 : 0x5a463a;
    b.ball(0.15, [x, 0.095, 0.06], boot, [0.95, 0.68, 1.5]).ball(0.155, [x, 0.03, 0.065], boots2 ? 0xffd98a : 0x2f2926, [0.98, 0.2, 1.5]);
    b.cylinder([0.17, 0.145], 0.55, [x, 0.42, 0], pants);
    if (boots1 || boots2) b.cylinder([0.18, 0.155], boots2 ? 0.44 : 0.26, [x, boots2 ? 0.34 : 0.24, 0.005], boot).cylinder(0.186, 0.04, [x, boots2 ? 0.55 : 0.36, 0.005], boots2 ? 0x4c7558 : 0xe6c893);
    else b.cylinder([0.16, 0.15], 0.12, [x, 0.2, 0.005], boot);
  }
  b.ball(0.36, [0, 0.72, 0], pants, [1, 0.62, 0.9]);
  b.ball(0.4, [0, 1, 0], fabric, [1, 1.06, 0.86]).ball(0.22, [0, 1.32, 0], fabric, [1.25, 0.6, 0.95]);
  if (!body) {
    for (const side of [-1, 1]) {
      const strap = new THREE.CatmullRomCurve3([[0.2, 0.74, 0.3], [0.21, 1, 0.34], [0.19, 1.28, 0.21], [0.17, 1.37, 0], [0.12, 1.2, -0.3], [0.1, 0.8, -0.34]].map(([x, y, z]) => new THREE.Vector3(side * x!, y!, z!)));
      b.add(new THREE.TubeGeometry(strap, 30, 0.024, 6), null, straps, 0);
      b.ball(0.026, [side * 0.2, 0.8, 0.335], 0xffd98a, [1, 1, 0.5]);
    }
    b.cylinder([0.375, 0.365], 0.075, [0, 0.72, 0], straps, undefined, 30).box([0.11, 0.08, 0.03], [0, 0.72, 0.36], 0xffd24a);
  } else {
    // Верхняя одежда: полы, застёжка и воротник.
    const trim = body === 'coat' ? FUR : body === 'leather' ? 0x4c3529 : body === 'leshy' ? 0x4a5a3a : 0x5f7a4a;
    b.cylinder([0.39, 0.43], 0.36, [0, 0.68, 0], fabric, undefined, 30).cylinder([0.435, 0.44], 0.075, [0, 0.51, 0], trim, undefined, 30);
    b.box([0.07, 0.72, 0.05], [0, 0.88, 0.37], trim, [-0.05, 0, 0]).add(new THREE.TorusGeometry(0.2, body === 'coat' ? 0.085 : 0.055, 12, 30), transform(0, 1.36, 0.02, HALF_PI - 0.12), trim, 0.05);
    for (let i = 0; i < 4; i++) b.ball(0.022, [0.055, 1.18 - i * 0.16, 0.4 - Math.abs(i - 1) * 0.012], 0xffd98a);
    b.cylinder([0.405, 0.405], 0.06, [0, 0.8, 0], 0x4a382c, undefined, 30).box([0.1, 0.075, 0.03], [0, 0.8, 0.405], 0xd8b06a);
    if (body === 'leshy') {
      for (let i = 0; i < 90; i++) {
        const a = i * 2.4;
        const y = 1.32 - (i / 90) * 0.85;
        const r = 0.36 + (1.32 - y) * 0.08;
        b.ball(0.07, [Math.cos(a) * r, y, Math.sin(a) * r * 0.9], i % 3 ? 0x7fa05a : i % 2 ? 0xa3b56a : 0x5c7a44, [0.6, 1.4, 0.35], [0.3, -a + HALF_PI, hash2(i, 4) - 0.5]);
      }
    }
  }
  addLuggage(b, look);
  return b.build();
}

/** Рюкзак растёт вместе с покупками. */
function addLuggage(b: ModelBuilder, { bag, gear }: HeroLook): void {
  const top = 1.0;
  if (bag === 0) {
    // Моток верёвки через плечо.
    for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.43 + i * 0.012, 0.022, 8, 40), transform(0, 1.03, 0, 0.15, HALF_PI + i * 0.06, 0.6), 0xe0c48f, 0.06);
  } else {
    for (const side of [-1, 1]) {
      const strap = new THREE.CatmullRomCurve3([[0.22, 0.82, 0.28], [0.26, 1.1, 0.32], [0.22, 1.36, 0.1], [0.2, 1.3, -0.28]].map(([x, y, z]) => new THREE.Vector3(side * x!, y!, z!)));
      b.add(new THREE.TubeGeometry(strap, 22, 0.032, 6), null, bag === 4 ? 0xffab74 : 0x94705c, 0);
    }
    const size = bag === 1 ? [0.34, 0.14, 0.12] : bag === 2 ? [0.56, 0.62, 0.32] : bag === 3 ? [0.6, 0.72, 0.34] : [0.62, 0.78, 0.34];
    const paint = [0, 0xb98a68, 0xe2bd85, 0xa3b679, 0x727d8a][bag]!;
    b.box(size as [number, number, number], [0, top + 0.02, -0.36 - size[2]! / 2], paint, undefined, 0.05);
    if (bag > 1) {
      b.box([size[0]! + 0.03, 0.18, size[2]! + 0.03], [0, top + 0.02 + size[1]! / 2 - 0.05, -0.36 - size[2]! / 2], paint, [0.05, 0, 0], 0.1);
      for (const x of [-0.14, 0.14]) b.box([0.05, 0.3, 0.03], [x, top + 0.18, -0.38 - size[2]!], 0x6b4a35).box([0.07, 0.05, 0.02], [x, top + 0.06, -0.4 - size[2]!], 0xffd98a);
    }
    if (bag > 2) for (const x of [-0.31, 0.31]) b.cylinder(0.025, 1.12, [x, top + 0.04, -0.4], bag === 4 ? 0xffab74 : 0x8a8d93);
    if (bag === 4) for (const side of [-1, 1]) b.ball(0.07, [side * 0.42, 1.28, -0.16], 0xffab74).cylinder(0.03, 0.5, [side * 0.42, 1.02, -0.26], 0x9aa7b0, [0.3, 0, 0]);
  }
  const depth = bag > 1 ? 0.56 : 0.48;
  if (gear.sleepingBag) b.cylinder(0.11, 0.66, [0, bag > 1 ? top + 0.52 : top + 0.3, -depth + 0.02], 0x6f93b5, [0, 0, HALF_PI], 24).cylinder(0.06, 0.68, [0, bag > 1 ? top + 0.52 : top + 0.3, -depth + 0.02], 0xf0c98a, [0, 0, HALF_PI], 24);
  b.ball(0.1, [-0.4, 0.76, 0.1], gear.flask ? 0x8aa98a : 0xa9b2b6, [0.55, gear.flask ? 1.35 : 1, 0.9]).cylinder(0.026, 0.06, [-0.4, gear.flask ? 0.92 : 0.88, 0.1], 0x5f6a72, undefined, 14);
  if (gear.canister) b.box([0.1, 0.28, 0.2], [0.44, 0.72, -0.12], 0xe2675c, undefined, 0.04).cylinder(0.025, 0.07, [0.44, 0.9, -0.06], 0x59626a, undefined, 12);
  if (gear.stone) b.box([0.05, 0.16, 0.06], [0.38, 0.74, 0.16], 0xc0c6c8, [0, 0, 0.1]);
}

function makeArm(look: HeroLook, side: number): THREE.BufferGeometry {
  const { shirt } = skin(look.skin);
  const { body, hands } = look.worn;
  const sleeve = body ? sleeveLook(body) : { ...shirt, bulk: 1 };
  const b = new ModelBuilder();
  const thick = 0.1 * (body === 'coat' ? 1.2 : 1);
  b.add(new THREE.CapsuleGeometry(thick, 0.4, 10, 20), transform(0, -0.24, 0), cloth(sleeve), 0);
  b.cylinder([thick * 1.02, thick * 1.05], 0.06, [0, -0.46, 0], sleeve.cuff, undefined, 20);
  const palm = hands ? clothes(hands).color : SKIN;
  if (hands) b.cylinder([thick * 1.12, thick * 1.02], 0.09, [0, -0.5, 0], hands === 'mittens' ? 0xf6ead8 : hands === 'bracers' ? 0x7a8790 : 0x8a6a45, undefined, 20);
  b.ball(0.092, [0, -0.59, 0.01], palm, [0.95, 1.05, 1.05]).ball(0.038, [-side * 0.075, -0.57, 0.05], palm, [0.8, 1.2, 0.8]);
  return b.build();
}

/** То, что в руках, и то, что висит за спиной. */
function addTools(hand: THREE.Group, body: THREE.Group, look: HeroLook, made: THREE.BufferGeometry[]): void {
  const put = (parent: THREE.Group, geometry: THREE.BufferGeometry, position: [number, number, number], rotation: [number, number, number], scale = 1): void => {
    const mesh = new THREE.Mesh(geometry, glossyMaterial);
    mesh.position.set(...position);
    mesh.rotation.set(...rotation);
    mesh.scale.setScalar(scale);
    parent.add(mesh);
    made.push(geometry);
  };
  const { tool } = look;
  if (tool === 'saw' && look.saw) {
    const { body: engine, chain } = makeSaw(look.saw);
    put(hand, engine, [0.02, -0.74, 0.1], [0, Math.PI, 0], 0.72);
    put(hand, chain, [0.02, -0.74, 0.1], [0, Math.PI, 0], 0.72);
  } else if (tool === 'rifle' && look.gear.rifle) put(hand, makeRifle(), [0, -0.58, 0.02], [0.5, Math.PI, 0]);
  else if (tool === 'rod' && look.rod) put(hand, makeRod(look.rod), [0, -0.66, 0.02], [0.32, 0, 0], 0.86);
  else put(hand, makeAxe(look.axe), [0, -0.98, 0.04], [0.12, HALF_PI, 0]);
  const back = look.bag > 1 ? -0.78 : look.bag ? -0.58 : -0.46;
  if (look.gear.rifle && tool !== 'rifle') put(body, makeRifle(), [0.12, 0.86, back], [HALF_PI - 0.25, 0, 0.45], 1.05);
  if (look.rod && tool !== 'rod') put(body, makeRod(look.rod), [-0.18, 0.5, back + 0.02], [0, 0, 0.04], 0.72);
  if (tool !== 'axe') put(body, makeAxe(look.axe), [-0.14, 0.66, back - 0.02], [0, 0, -0.32], 0.8);
}

export function makeHero(look: HeroLook): Hero {
  const made: THREE.BufferGeometry[] = [];
  const part = (geometry: THREE.BufferGeometry, position: [number, number, number]): THREE.Group => {
    made.push(geometry);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geometry, solidMaterial));
    group.position.set(...position);
    return group;
  };
  const root = new THREE.Group();
  const body = part(makeBody(look), [0, 0, 0]);
  const head = part(makeHead(look), [0, 1.66, 0.02]);
  // Правая рука с инструментом: у персонажа, который смотрит на нас, она слева.
  const right = part(makeArm(look, -1), [-0.43, 1.27, 0.02]);
  const left = part(makeArm(look, 1), [0.43, 1.27, 0.02]);
  addTools(right, body, look, made);
  body.add(head, right, left);
  root.add(body);
  root.traverse((object) => {
    object.castShadow = true;
  });
  return { root, head, arms: [right, left], body, dispose: () => made.forEach((geometry) => geometry.dispose()) };
}

/** Берёт из сохранения всё, что видно на персонаже. */
export const heroLook = ({ skin: id, worn, gear, bag, tool, axe, saw, rod }: SaveData): HeroLook => ({ skin: id, worn, gear, bag, tool, axe, saw, rod });
