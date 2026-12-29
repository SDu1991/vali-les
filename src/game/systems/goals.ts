import { PLACES } from '../../data/places.ts';
import { ZONE } from '../../data/zones.ts';
import { cargoCount } from '../../store/save.ts';
import { GRANDPA_POSITION } from '../world/terrain.ts';
import { daylight } from './daylight.ts';
import { nearestKnownBed } from './sleep.ts';
import { findNeighbour } from './neighbours.ts';
import { session } from './session.ts';

/** Подсказка «что делать дальше». Если задано место, над ним висит метка. */
export interface Goal {
  text: string;
  place?: { name: string; x: number; z: number };
}

const KUZMICH = findNeighbour('kuzmich');
const SAWMILL = { name: 'Приёмка', x: 11, z: -7 };
const SHOP = { name: 'Лавка', x: -11, z: -5.5 };

export function currentGoal(): Goal {
  // Ночью выспаться важнее всего остального.
  if (session.save.survival && daylight.night > 0.4 && session.save.vitals.sleep < 70) {
    const { home } = nearestKnownBed((bed) => !bed.structure.wild || PLACES.some((p, i) => p.name === bed.structure.name && session.save.seenPlaces[i])).part;
    return { text: 'Стемнело. Иди в избу, ложись в кровать и выспись.', place: { name: 'Кровать', x: home.x, z: home.z } };
  }
  const { stats, inventory, axe, saw, gear, money, seenZones, finished, neighbours } = session.save;
  if (!stats.trees) return { text: 'Найди дерево и руби с той стороны, куда оно должно упасть. Потом обойди и дорубай сзади.' };
  if (!stats.cuts) return { text: 'Распили упавший ствол по оранжевым меткам.' };
  if (!stats.sold) {
    return cargoCount(inventory)
      ? { text: 'Отнеси брёвна на приёмку.', place: SAWMILL }
      : { text: 'Подойди к брёвнам, они соберутся сами.' };
  }
  if (!neighbours.kuzmich) {
    return { text: 'Поговори с Кузьмичом у костра. Он знает толк в валке.', place: { name: 'Кузьмич', x: KUZMICH.x, z: KUZMICH.z } };
  }
  if (!axe && !saw && !gear.wheelbarrow) {
    return money >= 25
      ? { text: 'Хватает на ручную тачку! Лавка, вкладка «Техника», 25 €.', place: SHOP }
      : { text: 'Накопи 25 € на ручную тачку: увезёшь втрое больше брёвен.' };
  }
  if (!axe && !saw) {
    return money >= 90
      ? { text: 'Хватает на стальной топор. Загляни в лавку!', place: SHOP }
      : { text: 'Накопи на стальной топор: 90 €.' };
  }
  if (!saw) {
    return money >= 950
      ? { text: 'Пора купить бензопилу!', place: SHOP }
      : { text: 'Накопи на бензопилу «Соседка»: 950 €. Клён и дуб на западе дороже берёзы.' };
  }
  if (!gear.quad) {
    return money >= 2600
      ? { text: 'Купи квадроцикл с прицепом!', place: SHOP }
      : { text: 'Накопи на квадроцикл с прицепом: 2600 €.' };
  }
  if (!seenZones[ZONE.giants]) {
    return {
      text: 'Разведай Долину великанов по северо-восточной дороге.',
      place: { name: 'Великаны', x: 110, z: -110 },
    };
  }
  if (!seenZones[ZONE.grandpa]) {
    return {
      text: 'В роще на северо-западе кто-то кряхтит. Сходи посмотри.',
      place: { name: 'Роща Деда', x: -125, z: -125 },
    };
  }
  if (saw < 3) return { text: 'Накопи на «Зверя-120»: 15 000 €. Без него Деда-Дуба не свалить.' };
  if (!finished) {
    return {
      text: 'Спили Деда-Дуба.',
      place: { name: 'Дед-Дуб', x: GRANDPA_POSITION.x + 3, z: GRANDPA_POSITION.z + 3 },
    };
  }
  return { text: 'Лес твой. Вали в своё удовольствие.' };
}
