import type { VoiceLine } from '../../data/voices.ts';
import { readFile } from './samples.ts';

/** Записи голосов. Их много, поэтому каждая загружается, только когда понадобилась. */

const files = import.meta.glob<string>('../../assets/voices/*.mp3', { query: '?url', import: 'default', eager: true });
const urls = new Map(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url]));

/** Последние реплики держим готовыми: их часто повторяют. */
const KEEP = 14;
const ready = new Map<string, AudioBuffer>();

export async function loadSpeech(context: AudioContext, { id }: VoiceLine): Promise<AudioBuffer | null> {
  const url = urls.get(id);
  if (!url) return null;
  const known = ready.get(id);
  if (known) return known;
  const buffer = await context.decodeAudioData(await readFile(url));
  ready.set(id, buffer);
  if (ready.size > KEEP) ready.delete(ready.keys().next().value!);
  return buffer;
}

let waiting: string[] | null = null;

/**
 * Понемногу складывает все голоса в память телефона или браузера, чтобы они звучали сразу
 * и без интернета. Зовём раз в пару секунд; при экономии трафика не делаем ничего.
 */
export function warmUpSpeech(): void {
  waiting ??= [...urls.values()].filter((url) => !url.startsWith('data:'));
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  if (!waiting.length || connection?.saveData) return;
  void fetch(waiting.pop()!, { priority: 'low' }).catch(() => {});
}
