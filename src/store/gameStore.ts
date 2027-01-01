import { create } from 'zustand';
import type { Speaker } from '../data/voices.ts';
import type { NeighbourId } from '../data/neighbours.ts';
import type { VitalId } from '../data/survival.ts';
import { createNewSave, type SaveData, type Tool } from './save.ts';

/**
 * Мост между движком и React.
 *
 * Движок (папка game) живёт сам по себе и рисует 60 кадров в секунду.
 * React не должен перерисовываться так часто, поэтому движок кладёт сюда
 * только готовые значения для экрана, а компоненты подписываются на нужные поля.
 */

export type Screen = 'loading' | 'menu' | 'play' | 'dialog';
export type DialogId = 'shop' | 'journal' | 'map' | 'orders' | 'ending' | 'backpack' | 'talk';
export type ToastKind = 'info' | 'good' | 'warn';

export interface Toast {
  id: number;
  text: string;
  kind: ToastKind;
}

/** Дерево, зверь или место распила под прицелом. */
export interface TargetInfo {
  title: string;
  /** Подсказка вместо твёрдости и цены. */
  hint: string | null;
  /** Куда упадёт дерево и хорошо ли это. */
  fall: string | null;
  mood: 'good' | 'bad' | 'plain';
  hardness: number | null;
  price: number | null;
}

export interface HudState {
  money: number;
  tool: Tool;
  toolName: string;
  /** Острота топора или бензин, 0…1. */
  toolLevel: number;
  toolLabel: string;
  weight: number;
  capacity: number;
  zone: string;
  riding: boolean;
  /** Груз тачки, кг. null, если игрок её не держит. */
  cartWeight: number | null;
  swimming: boolean;
  canSwitch: boolean;
  season: string;
  /** Взятая просьба соседа или пустая строка. */
  quest: string;
  canFix: boolean;
}

/** Самочувствие лесоруба, целые числа 0…100. */
export interface Vitals extends Record<VitalId, number> {
  bleeding: boolean;
  poisoned: boolean;
}

interface GameStore {
  /** null, если выживание выключено. */
  vitals: Vitals | null;
  /** Экран на секунду гаснет: сон или обморок. */
  blackout: { id: number; text: string; slow: boolean } | null;
  screen: Screen;
  dialog: DialogId | null;
  touch: boolean;
  /** free: курсор свободен, locked: захвачен игрой, drag: захват запрещён, смотрим с зажатой кнопкой. */
  pointer: 'free' | 'locked' | 'drag';
  /** Качество картинки: 0 лучшее, 3 самое быстрое. Снижается само при низкой частоте кадров. */
  quality: number;
  hud: HudState;
  goal: string;
  /** С кем из соседей идёт разговор. */
  talk: NeighbourId | null;
  target: TargetInfo | null;
  /** Подпись кнопки действия или null, если рядом ничего нет. */
  action: string | null;
  toasts: Toast[];
  /** Крупная надпись посреди экрана. id меняется, чтобы анимация запускалась заново. */
  banner: { id: number; text: string } | null;
  hurtId: number;
  /** Реплика, которая звучит сейчас: показывается как субтитры в кино. */
  subtitle: { who: Speaker; text: string } | null;
  /** Снимок сохранения для магазина, журнала и заказов. */
  save: SaveData;
  /** Картинки товаров, которые движок отрисовал при загрузке. */
  thumbnails: Record<string, string>;
}

export const useGameStore = create<GameStore>()(() => ({
  screen: 'loading',
  vitals: null,
  blackout: null,
  dialog: null,
  touch: matchMedia('(pointer: coarse)').matches,
  pointer: 'free',
  quality: 0,
  hud: {
    money: 0, tool: 'axe', toolName: 'Острота', toolLevel: 1, toolLabel: '100%', weight: 0, capacity: 42,
    zone: '', riding: false, cartWeight: null, swimming: false, canSwitch: false, season: '', quest: '', canFix: false,
  },
  goal: '',
  talk: null,
  target: null,
  action: null,
  toasts: [],
  banner: null,
  hurtId: 0,
  subtitle: null,
  save: createNewSave(),
  thumbnails: {},
}));

/** Значения, которые меняются каждый кадр. Компоненты читают их напрямую, без перерисовки React. */
interface FrameStore {
  /** Насколько подрублен ствол под прицелом, 0…1. */
  cutProgress: number;
  marker: { visible: boolean; x: number; y: number; text: string };
}

export const useFrameStore = create<FrameStore>()(() => ({
  cutProgress: 0,
  marker: { visible: false, x: 0, y: 0, text: '' },
}));

let nextId = 1;

export function showToast(text: string, kind: ToastKind = 'info'): void {
  const id = nextId++;
  useGameStore.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
  setTimeout(() => {
    useGameStore.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  }, 2200 + text.length * 35); // Длинное читать дольше.
}

export function showBanner(text: string): void {
  useGameStore.setState({ banner: { id: nextId++, text } });
}

/** slow: глаза закрываются постепенно, как перед сном. */
export function showBlackout(text: string, slow = false): void {
  useGameStore.setState({ blackout: { id: nextId++, text, slow } });
}

export function flashHurt(): void {
  useGameStore.setState((s) => ({ hurtId: s.hurtId + 1 }));
}
