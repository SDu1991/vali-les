import * as THREE from 'three';
import { NEIGHBOURS } from '../../data/neighbours.ts';
import { ARTIFACTS } from '../../data/artifacts.ts';
import { BAGS } from '../../data/gear.ts';
import { SUPPLIES } from '../../data/survival.ts';
import { AXES, SAWS } from '../../data/tools.ts';
import { LEGENDS, type LegendId } from '../../data/animals.ts';
import { makeTrophy } from './trophyModels.ts';
import { artifactModel } from './artifactModels.ts';
import { ANIMAL_MODELS, posedAnimal } from './animalModels.ts';
import { ModelBuilder, transform } from './ModelBuilder.ts';
import { glossyMaterial, softLook, solidMaterial } from './materials.ts';
import { clothesModels } from './clothesModels.ts';
import { makeRifle } from './rifleModel.ts';
import { DOGS } from '../../data/dogs.ts';
import { dogModel } from './beastModels.ts';
import { FISH } from '../../data/fish.ts';
import { fishModel } from './fishModels.ts';
import { makeRod } from './rodModel.ts';
import { makeNeighbour } from './neighbourModels.ts';
import { makeWorm } from './wormModels.ts';
import { supplyModel } from './supplyModels.ts';
import { makeAxe, makeSaw } from './toolModels.ts';
import { CART_WHEEL, WHEEL_POSITIONS, makeCartBody, makeCartWheel, makeQuadBody, makeTrailer, makeWheel } from './vehicleModels.ts';

/** Рисует картинки товаров для лавки из тех же 3D-моделей, что и в игре. */

const WIDTH = 440;
const HEIGHT = 220;

const mesh = (geometry: THREE.BufferGeometry): THREE.Mesh => new THREE.Mesh(geometry, solidMaterial);

function bootsModel(tall: boolean): THREE.Object3D {
  const b = new ModelBuilder();
  const color = tall ? 0x82b892 : 0xb0866a;
  for (const x of [-0.5, 0.5]) {
    b.box([0.42, tall ? 1.5 : 1, 0.45], [x, tall ? 0.7 : 0.5, 0], color);
    b.box([0.44, 0.35, 0.95], [x, 0.1, 0.25], color);
    b.box([0.49, 0.11, 1.01], [x, -0.1, 0.25], tall ? 0xffd98a : 0x666a72);
  }
  return mesh(b.build());
}

function bagModel(level: number): THREE.Object3D {
  const b = new ModelBuilder();
  if (level === 1) {
    for (const x of [-0.35, 0.35]) {
      const strap = new THREE.TorusGeometry(0.6, 0.08, 16, 40, Math.PI * 1.4);
      b.add(strap, transform(x, 0, 0, 0, Math.PI / 2), 0xb98a68);
    }
    b.box([0.8, 0.12, 0.1], [0, 0.1, -0.5], 0x94705c);
    return mesh(b.build());
  }
  const colors = [0, 0, 0xe2bd85, 0xa3b679, 0x727d8a];
  b.box([0.9 + level * 0.12, 1.2 + level * 0.15, 0.5], [0, 0, 0], colors[level]!);
  for (let k = 0; k <= level; k++) {
    const position: [number, number, number] = [0, 0.85 + level * 0.08, -0.3 + k * 0.2];
    b.cylinder(0.13, 1.7, position, 0xdba06f, [0, 0, Math.PI / 2]);
  }
  if (level > 2) {
    for (const x of [-0.6, 0.6]) {
      b.box([0.08, 2.2, 0.08], [x, 0.1, -0.3], level === 4 ? 0xffab74 : 0x8a8d93);
    }
  }
  return mesh(b.build());
}

function quadModel(): THREE.Object3D {
  const group = new THREE.Group();
  group.add(mesh(makeQuadBody()));
  const wheel = makeWheel();
  for (const position of WHEEL_POSITIONS) {
    const part = mesh(wheel);
    part.position.set(...position);
    group.add(part);
  }
  return group;
}

export function renderThumbnails(): Record<string, string> {
  softLook.uGlow.value = 0.28;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setClearColor(0xf6e8cc);

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe6d3b0, 1.5));
  const light = new THREE.DirectionalLight(0xffffff, 1.9);
  light.position.set(-1, 2, 2);
  scene.add(light);
  const camera = new THREE.PerspectiveCamera(24, WIDTH / HEIGHT, 0.1, 60);

  const result: Record<string, string> = {};
  const shoot = (name: string, model: THREE.Object3D, rotation: [number, number, number]): void => {
    model.rotation.set(...rotation);
    const holder = new THREE.Group();
    holder.add(model);
    // Ставим модель в центр кадра и отодвигаем камеру по её размеру.
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    holder.position.copy(bounds.getCenter(new THREE.Vector3())).negate();
    camera.position.z = Math.max(size.y, size.x / 2) * 2.75 + size.z / 2;
    scene.add(holder);
    renderer.render(scene, camera);
    result[name] = renderer.domElement.toDataURL('image/jpeg', 0.85);
    scene.remove(holder);
  };

  AXES.forEach((_, i) => shoot(`axe${i}`, new THREE.Mesh(makeAxe(i), glossyMaterial), [0, 0.25, 1.25]));
  SAWS.forEach((_, i) => {
    const { body, chain } = makeSaw(i + 1);
    const group = new THREE.Group();
    group.add(mesh(body), mesh(chain));
    shoot(`saw${i + 1}`, group, [0.12, 1.2, 0]);
  });
  BAGS.forEach((_, i) => {
    if (i > 0) shoot(`bag${i}`, bagModel(i), [0.2, 0.6, 0]);
  });
  shoot('boots1', bootsModel(false), [0.2, 0.7, 0]);
  shoot('boots2', bootsModel(true), [0.2, 0.7, 0]);

  const stone = new ModelBuilder()
    .box([1.6, 0.35, 0.5], [0, 0, 0], 0xc0c6c8)
    .box([1.6, 0.12, 0.5], [0, 0.22, 0], 0xe6b98c);
  shoot('stone', mesh(stone.build()), [0.5, 0.5, 0]);

  const lamp = new ModelBuilder()
    .add(new THREE.TorusGeometry(0.6, 0.09, 18, 48), transform(0, 0, -0.4, Math.PI / 2), 0x86afdb)
    .cylinder([0.24, 0.2], 0.3, [0, 0, 0.3], 0x6b737c, [Math.PI / 2, 0, 0])
    .cylinder(0.2, 0.05, [0, 0, 0.46], 0xfff2b0, [Math.PI / 2, 0, 0]);
  shoot('lamp', mesh(lamp.build()), [0.35, 0.5, 0]);

  const canister = new ModelBuilder()
    .box([0.95, 1.2, 0.45], [0, 0, 0], 0xf08a7a)
    .box([0.5, 0.1, 0.12], [0, 0.78, 0], 0xf08a7a)
    .cylinder([0.09, 0.12], 0.3, [0.36, 0.7, 0], 0x666a72, [0, 0, -0.5]);
  shoot('canister', mesh(canister.build()), [0.15, 0.6, 0]);

  for (const { id } of SUPPLIES) shoot(id, mesh(supplyModel(id)), [0.45, 0.5, 0]);

  shoot('crystalWorm', mesh(makeWorm('crystalWorm', 0.85)), [0.45, 0.5, 0]);
  for (const { id } of ARTIFACTS) shoot(id, mesh(artifactModel(id)), [0.75, 0.45, 0]);

  for (const { id, geometry } of clothesModels()) shoot(id, mesh(geometry), [0.12, 0.45, 0]);
  shoot('rifle', new THREE.Mesh(makeRifle(), glossyMaterial), [0.15, 1.25, 0]);
  for (let i = 1; i <= 3; i++) shoot(`rod${i}`, new THREE.Mesh(makeRod(i), glossyMaterial), [0.2, 0.5, -1.1]);
  const mask = new ModelBuilder()
    .box([1.25, 0.66, 0.3], [0, 0, 0], 0x2f3c46, undefined, 0.1).box([0.5, 0.44, 0.1], [-0.3, 0.02, 0.14], 0x9fe3ee).box([0.5, 0.44, 0.1], [0.3, 0.02, 0.14], 0x9fe3ee)
    .box([0.26, 0.26, 0.24], [0, -0.26, 0.12], 0x2f3c46).cylinder(0.07, 1.15, [0.78, 0.35, 0], 0xffb04a, undefined, 20).cylinder(0.075, 0.2, [0.78, 0.95, 0], 0xe2554c, undefined, 20);
  shoot('mask', mesh(mask.build()), [0.1, 0.4, 0]);
  for (const { kind } of LEGENDS) shoot(`trophy-${kind.id}`, mesh(makeTrophy(kind.id as LegendId)), [0.2, -0.5, 0]);
  for (const { id } of FISH) shoot(`fish-${id}`, new THREE.Mesh(fishModel(id), solidMaterial), [0.1, 1.35, 0.06]);
  const bag = new ModelBuilder()
    .cylinder(0.3, 1.1, [0, 0, 0], 0x6f93b5, [0, 0, Math.PI / 2], 40)
    .cylinder(0.2, 1.12, [0, 0, 0], 0xf0c98a, [0, 0, Math.PI / 2], 40);
  for (const x of [-0.3, 0.3]) bag.cylinder(0.32, 0.08, [x, 0, 0], 0x7a5a44, [0, 0, Math.PI / 2], 40);
  shoot('sleepingBag', mesh(bag.build()), [0.3, 0.6, 0]);

  const flask = new ModelBuilder()
    .ball(0.6, [0, 0, 0], 0x8aa98a, [1, 1.1, 0.42])
    .cylinder(0.14, 0.3, [0, 0.72, 0], 0xc3ccd0)
    .cylinder(0.17, 0.14, [0, 0.9, 0], 0x5f6a72)
    .add(new THREE.TorusGeometry(0.63, 0.045, 12, 48), transform(0, 0, 0, 0, 0, 0, new THREE.Vector3(1, 1.1, 1)), 0x8c6a4f);
  shoot('flask', mesh(flask.build()), [0.1, 0.5, 0]);

  ANIMAL_MODELS.forEach((model, i) => {
    shoot(`animal${i}`, posedAnimal(model, solidMaterial), [0.12, -0.75 + Math.PI, 0]);
  });

  for (const { id } of DOGS) shoot(`dog-${id}`, posedAnimal(dogModel(id), solidMaterial), [0.1, -0.75 + Math.PI, 0]);

  for (const { id } of NEIGHBOURS) shoot(`neighbour-${id}`, mesh(makeNeighbour(id)), [0.04, 0.25, 0]);

  const barrow = new THREE.Group();
  const barrowWheel = mesh(makeCartWheel());
  barrowWheel.position.set(0, CART_WHEEL.y, CART_WHEEL.z);
  barrow.add(mesh(makeCartBody()), barrowWheel);
  shoot('wheelbarrow', barrow, [0.3, -1.15, 0]);

  shoot('quad', quadModel(), [0.25, -0.9, 0]);
  shoot('bigTrailer', mesh(makeTrailer(true)), [0.3, -0.9, 0]);

  renderer.dispose();
  renderer.forceContextLoss();
  return result;
}
