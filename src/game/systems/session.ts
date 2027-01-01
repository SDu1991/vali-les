import { SAWS, AXES, type Axe, type Saw } from '../../data/tools.ts';
import type { SkinId } from '../../data/skins.ts';
import type { ArtifactId } from '../../data/artifacts.ts';
import { clothes, type Clothes } from '../../data/clothes.ts';
import { useGameStore } from '../../store/gameStore.ts';
import { loadSave, writeSave, type SaveData } from '../../store/save.ts';
import { player } from './player.ts';

/** Текущая игра. Движок меняет session.save напрямую. */
export const session: { save: SaveData } = { save: loadSave() };

/** Что сделать перед записью: например, переписать в сохранение пни и саженцы. */
export const beforeCommit: (() => void)[] = [];

/** Записывает игру в браузер и отдаёт свежий снимок окнам React. */
export function commit(): void {
  const { save } = session;
  save.player = { x: player.x, z: player.z, yaw: player.yaw, y: player.y };
  beforeCommit.forEach((prepare) => prepare());
  writeSave(save);
  useGameStore.setState({ save: structuredClone(save) });
}

/** Меняет облик: его видно в журнале и на рукавах. */
export function chooseSkin(id: SkinId): void {
  session.save.skin = id;
  commit();
}

export const hasArtifact = (id: ArtifactId): boolean => Boolean(session.save.artifacts[id]);
export const isSawInHands = (): boolean => session.save.tool === 'saw' && session.save.saw > 0;
export const isRifleInHands = (): boolean => session.save.tool === 'rifle' && Boolean(session.save.gear.rifle);
export const currentSaw = (): Saw | null => SAWS[session.save.saw - 1] ?? null;
export const currentAxe = (): Axe => AXES[session.save.axe]!;
export const currentTool = (): Axe | Saw =>
  (isSawInHands() ? currentSaw() : null) ?? currentAxe();

/** Складывает свойства всего, что надето. */
export function worn(property: 'warmth' | 'armor' | 'grip'): number {
  return Object.values(session.save.worn).reduce((sum, id) => sum + (clothes(id)[property] ?? 0), 0);
}
/** Во сколько раз ближе подпускают звери. */
export const stealth = (): number =>
  Object.values(session.save.worn).map((id): Clothes => clothes(id)).reduce((all, item) => all * (item.stealth ?? 1), 1);
