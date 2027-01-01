import { flashHurt, useGameStore, type DialogId } from '../../store/gameStore.ts';
import { createNewSave } from '../../store/save.ts';
import { clearWorld, world } from '../../store/worldStore.ts';
import { setEngine, setMuted, unlockAudio } from '../core/audio.ts';
import { advanceClock, clearPending } from '../core/clock.ts';
import { capturePointer, input, releasePointer, resetInput } from '../core/input.ts';
import { grandpaTree, regrowForest, trees } from '../world/forest.ts';
import { returnAnimalsHome, updateAnimals } from './animals.ts';
import { updateAmbience } from './ambience.ts';
import { resetBuildings, updateBuildings } from './buildings.ts';
import { resetCave, updateCave } from './caves.ts';
import { updateDaylight } from './daylight.ts';
import { rebuildAll, updateDestruction } from './destruction.ts';
import { fillOrders } from './economy.ts';
import { resetCalendar, today, updateCalendar } from './calendar.ts';
import { updateFellPlan } from './fellPlan.ts';
import { clearRocks, startSlide, updateLandslides } from './landslides.ts';
import { restoreWoods, updateWoods } from './woods.ts';
import { resetDog, updateDog } from './dog.ts';
import { resetLegends, updateLegends } from './legends.ts';
import { resetFishing } from './fishing.ts';
import { resetFish, updateFish } from './fish.ts';
import { updateFires } from './fires.ts';
import { updateFalling, updateRegrowth } from './felling.ts';
import { gestureProgress, startGesture } from './gestures.ts';
import { guide, publishHud, updateHud } from './hud.ts';
import { updateFlying, updateLoose } from './logs.ts';
import { updateParticles } from './particles.ts';
import { player, resetPlayer, settleCamera, updateLook, updateWalking } from './player.ts';
import { parkQuad, quad, updateDriving } from './quad.ts';
import { commit, isSawInHands, session } from './session.ts';
import { fixTool, hands, refreshHands, switchTool, updateCuttingTrees, updateTool } from './toolUse.ts';
import { resetSwimming, updateBreath } from './swimming.ts';
import { resetSleep, rest, updateSleep } from './sleep.ts';
import {
  drinkFlask, eatBest, healBest, resetSurvival, updateSurvival,
} from './survival.ts';
import { beginStory, resetHeroTalk, updateHeroTalk } from './heroTalk.ts';
import { hush, hushOthers, resetVoice } from './voice.ts';
import { cart, parkCart, updateCart } from './wheelbarrow.ts';
import { CART_SPOT } from '../world/yard.ts';
import { currentZone, updateZone } from './zones.ts';

/** Главный файл движка: запуск, пауза, окна и порядок обновления систем. */

/** Вызывается один раз, когда сцена готова. */
export function initGame(): void {
  const { save } = session;
  fillOrders(save);
  if (save.player) resetPlayer(save.player.x, save.player.z, save.player.yaw, save.player.y);
  if (save.gear.quad) {
    const { x, z, yaw } = save.quad ?? { x: 13, z: 12, yaw: Math.PI };
    parkQuad(x, z, yaw);
  }
  if (save.gear.wheelbarrow) {
    const { x, z, yaw } = save.cart ?? CART_SPOT;
    parkCart(x, z, yaw);
  }
  if (save.finished) grandpaTree.state = 'down';
  restoreWoods();
  updateDaylight(0, 0);
  commit();
  useGameStore.setState({ screen: 'menu' });
}

let sinceRegrowth = 0;
let sinceSave = 0;

/** Один шаг игры. Вызывает scene/GameLoop.tsx перед отрисовкой каждого кадра. */
export function updateGame(dt: number): void {
  const { screen } = useGameStore.getState();
  if (screen === 'loading' || screen === 'dialog') {
    updateEngineSound(false);
    return;
  }
  const playing = screen === 'play';
  advanceClock(dt);
  updateDaylight(playing ? dt : 0, playing ? currentZone.index : 0);
  updateCalendar(dt, playing);

  if (playing) {
    session.save.stats.seconds += dt;
    updateLook();
    updateSleep(dt);
    if (quad.riding) updateDriving(dt);
    else if (!rest.kind) updateWalking(dt);
    updateCave(dt);
    updateBuildings(dt);
    updateCart(dt);
    updateBreath(dt);
    settleCamera(dt);
    updateSurvival(dt);
    if (!rest.kind) updateTool(dt);
    updateLoose(dt);
    updateFellPlan(dt, hands.target?.kind === 'tree' ? hands.target.tree : null);
    updateWoods(dt);
    updateLandslides(dt);
    updateAnimals(dt);
    updateDog(dt);
    updateLegends(dt);
    updateFish(dt);
    updateZone(dt);
    updateHud(dt);
    updateHeroTalk(dt);
    sinceRegrowth += dt;
    if (sinceRegrowth > 3) {
      sinceRegrowth = 0;
      updateRegrowth();
    }
    sinceSave += dt;
    if (sinceSave > 12) {
      sinceSave = 0;
      commit();
    }
  }
  updateDestruction(dt);
  updateFires(dt);
  updateAmbience(dt, playing);
  updateCuttingTrees(dt);
  updateFalling(dt);
  updateFlying(dt);
  updateParticles(dt);
  updateEngineSound(playing);
}

function updateEngineSound(playing: boolean): void {
  if (!playing) setEngine(50, 400, 0);
  else if (quad.riding) setEngine(48 + Math.abs(quad.speed) * 7, 420, 0.13);
  else if (!isSawInHands() || session.save.fuel <= 0) setEngine(50, 400, 0);
  else if (hands.saw === 'cutting') setEngine(118 + Math.random() * 14, 1500, 0.17);
  else if (hands.saw === 'revving') setEngine(150, 1900, 0.17);
  else setEngine(52, 420, 0.035);
}

/* ---------- Экраны ---------- */

/** Кнопка «Играть» или «Продолжить». */
export function play(): void {
  unlockAudio(session.save.muted);
  beginStory();
  useGameStore.setState({ screen: 'play', dialog: null });
  publishHud();
  capturePointer();
}

export function pause(): void {
  hush();
  resetInput();
  useGameStore.setState({ screen: 'menu', dialog: null });
  releasePointer();
  commit();
}

export function openDialog(dialog: DialogId): void {
  hush();
  resetInput();
  commit();
  useGameStore.setState({ screen: 'dialog', dialog });
  releasePointer();
}

export function closeDialog(): void {
  hushOthers();
  useGameStore.setState({ screen: 'play', dialog: null });
  publishHud();
  commit();
  capturePointer();
}

export function toggleSound(): void {
  session.save.muted = !session.save.muted;
  setMuted(session.save.muted);
  commit();
}

/** Голоса соседей и мысли лесоруба. */
export function toggleVoice(): void {
  session.save.voice = !session.save.voice;
  if (!session.save.voice) hush();
  commit();
}

export function toggleSurvival(): void {
  session.save.survival = !session.save.survival;
  resetSurvival();
  commit();
}

/** Стирает сохранение и заново выращивает лес. */
export function restart(): void {
  const save = { ...createNewSave(), muted: session.save.muted, voice: session.save.voice, survival: session.save.survival };
  session.save = save;
  clearPending();
  clearWorld();
  regrowForest();
  clearRocks();
  resetCalendar();
  restoreWoods();
  resetPlayer();
  returnAnimalsHome();
  resetSurvival();
  rebuildAll();
  resetBuildings();
  resetSleep();
  resetCave();
  resetSwimming();
  resetFishing();
  resetFish();
  resetDog();
  resetLegends();
  resetVoice();
  resetHeroTalk();
  quad.riding = false;
  cart.held = false;
  currentZone.index = 0;
  hands.target = null;
  fillOrders(save);
  refreshHands();
  updateDaylight(0, 0);
  commit();
}

export function runAction(): void {
  if (!guide.action) return;
  guide.action.run();
  // Если действие не показало свой жест, просто протягиваем руку.
  if (gestureProgress() < 0 && !quad.riding) startGesture('reach');
}

const DIALOG_KEYS: Partial<Record<string, DialogId>> = { KeyM: 'map', KeyJ: 'journal', KeyI: 'backpack', Tab: 'backpack' };

export function handleKey(code: string): void {
  const { screen, dialog } = useGameStore.getState();
  const requested = DIALOG_KEYS[code];
  if (screen === 'dialog') {
    // Повторное нажатие той же клавиши закрывает окно. Esc обрабатывает сам Dialog из MUI.
    if (requested && requested === dialog) closeDialog();
    return;
  }
  if (screen !== 'play') return;
  if (requested) openDialog(requested);
  else if (code === 'KeyE' || code === 'KeyF') runAction();
  else if (code === 'KeyQ') switchTool();
  else if (code === 'KeyR') fixTool();
  else if (code === 'Digit1') eatBest();
  else if (code === 'Digit2') drinkFlask();
  else if (code === 'Digit3') healBest();
  else if (code === 'KeyP' || code === 'Escape') pause();
}

// Инструменты для отладки: в консоли браузера можно набрать, например, game.save.money = 5000
if (import.meta.env.DEV) {
  Object.assign(window, { game: { world, trees, today, startSlide, get save() { return session.save; }, player, quad, hands, input, flashHurt } });
}
