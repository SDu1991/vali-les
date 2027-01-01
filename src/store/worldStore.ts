import type { AnimalId } from '../data/animals.ts';
import type { BufferGeometry, Quaternion, Vector3 } from 'three';
import { create } from 'zustand';
import type { TrunkCut } from '../game/models/trunkCut.ts';
import type { Tree } from '../game/world/forest.ts';

/**
 * Предметы, которые появляются и исчезают в лесу.
 *
 * React следит за списками: добавили элемент, значит появился новый компонент на сцене.
 * А координаты внутри элемента движок меняет напрямую каждый кадр,
 * и компонент читает их в useFrame, без перерисовки React.
 */

/** Дерево, которое уже начали рубить. */
export interface CuttingTree {
  tree: Tree;
  cut: TrunkCut;
  /** Сколько ещё секунд дрожать после удара. */
  shake: number;
  /** Подпил: сумма ударов, пока он не готов. Дерево падает в эту сторону. */
  notchX: number;
  notchZ: number;
  /** Подпил готов, направление больше не меняется. */
  notched: boolean;
  /** Какая часть ствола подрублена с обратной стороны. */
  back: number;
}

/** Цепочка домино: одно дерево валит следующее. */
export interface Chain {
  count: number;
  /** Сколько деревьев ещё падает. */
  pending: number;
  /** Цена всех брёвен в цепочке. */
  value: number;
}

export interface FallingTree {
  id: number;
  chain: Chain;
  tree: Tree;
  geometry: BufferGeometry;
  /** На какой высоте ствол отрезан от пня. */
  cutHeight: number;
  position: Vector3;
  start: Vector3;
  landing: Vector3;
  /** Вокруг какой оси падает. */
  axis: Vector3;
  /** Куда ляжет ствол. */
  direction: Vector3;
  directionX: number;
  directionZ: number;
  angle: number;
  speed: number;
  endAngle: number;
  /** Длина и радиус ствола, который останется лежать. */
  length: number;
  radius: number;
}

export interface TrunkLog {
  geometry: BufferGeometry;
  position: Vector3;
  radius: number;
  weight: number;
  price: number;
  released: boolean;
}

/** Место распила на лежащем стволе. */
export interface CutMark {
  /** Расстояние от комля, м. */
  at: number;
  position: Vector3;
  radius: number;
  progress: number;
  done: boolean;
}

export interface LyingTrunk {
  id: number;
  tree: Tree;
  species: number;
  origin: Vector3;
  direction: Vector3;
  quaternion: Quaternion;
  length: number;
  radius: number;
  logs: TrunkLog[];
  marks: CutMark[];
  landedAt: number;
}

export type LooseContent =
  | { kind: 'log'; species: number; weight: number; price: number }
  | { kind: 'find'; find: number }
  | { kind: 'meat'; count: number }
  | { kind: 'trophy'; legend: AnimalId }
  | { kind: 'acorn' };

/** Бревно или находка, которые лежат на земле и ждут, пока их подберут. */
export interface LooseItem {
  id: number;
  content: LooseContent;
  geometry: BufferGeometry;
  quaternion: Quaternion;
  position: Vector3;
  velocity: Vector3;
  radius: number;
  age: number;
  /** Сколько секунд плывёт по реке. */
  afloat?: number;
}

/** Предмет, который летит в рюкзак, прицеп или на приёмку. */
export interface FlyingItem {
  id: number;
  geometry: BufferGeometry;
  /** Общую геометрию нельзя уничтожать после полёта. */
  sharedGeometry: boolean;
  quaternion: Quaternion;
  from: Vector3;
  position: Vector3;
  target: () => Vector3;
  elapsed: number;
  duration: number;
  scale: number;
  onArrive: () => void;
}

export interface Stump {
  tree: Tree;
  geometry: BufferGeometry;
  /** Одна модель на всю породу: её растягивает размер дерева, и уничтожать её нельзя. */
  shared: boolean;
  /** Когда срублено, в сутках от начала игры. */
  cutAt: number;
}

/** Посаженное дерево, которое ещё растёт. */
export interface Sapling {
  tree: Tree;
  /** Что из него вырастет. */
  species: number;
  /** 0 только посажен, 1 взрослое дерево. */
  growth: number;
}

/** Костёр, который игрок развёл в лесу. */
export interface Campfire {
  id: number;
  x: number;
  y: number;
  z: number;
  size: number;
  /** Сколько ещё секунд будет гореть. */
  fuel: number;
}

/** Кусок мяса на вертеле у костра. */
export interface Roast {
  id: number;
  fire: Campfire;
  what: 'rawMeat' | 'rawFish';
  /** Место вокруг костра, 0…3. */
  slot: number;
  /** Сколько секунд жарится. */
  time: number;
}

interface WorldStore {
  roasts: Roast[];
  campfires: Campfire[];
  cutting: CuttingTree[];
  falling: FallingTree[];
  trunks: LyingTrunk[];
  loose: LooseItem[];
  flying: FlyingItem[];
  stumps: Stump[];
  saplings: Sapling[];
}

const emptyWorld = (): WorldStore => ({
  cutting: [], falling: [], trunks: [], loose: [], flying: [], stumps: [], saplings: [], campfires: [], roasts: [],
});

export const useWorldStore = create<WorldStore>()(emptyWorld);

export const world = (): WorldStore => useWorldStore.getState();

type ListName = keyof WorldStore;
type Item<K extends ListName> = WorldStore[K][number];

export function addItem<K extends ListName>(list: K, item: Item<K>): void {
  useWorldStore.setState((s) => ({ [list]: [...s[list], item] }) as Partial<WorldStore>);
}

export function removeItem<K extends ListName>(list: K, item: Item<K>): void {
  useWorldStore.setState(
    (s) => ({ [list]: (s[list] as unknown[]).filter((x) => x !== item) }) as Partial<WorldStore>,
  );
}

/** Сообщает React, что внутри списка что-то изменилось и его надо перерисовать. */
export function touchList(list: ListName): void {
  useWorldStore.setState((s) => ({ [list]: [...s[list]] }) as Partial<WorldStore>);
}

/** Убирает из леса все стволы, брёвна и пни. */
export function clearWorld(): void {
  useWorldStore.setState(emptyWorld());
}

let nextId = 1;
export const newId = (): number => nextId++;
