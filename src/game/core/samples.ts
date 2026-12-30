/** Загрузка записанных звуков. Vite сам находит все mp3 в папке assets/sounds. */

const files = import.meta.glob<string>('../../assets/sounds/*.mp3', {
  query: '?url', import: 'default', eager: true,
});

const buffers = new Map<string, AudioBuffer>();

export async function readFile(url: string): Promise<ArrayBuffer> {
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  // В сборке «одним файлом» звук лежит прямо в коде, закодированный в base64.
  const binary = atob(url.slice(url.indexOf(',') + 1));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0)).buffer;
}

/** Загружает все записи. Пока запись не готова, вместо неё тишина: игру это не задерживает. */
export function loadSamples(context: AudioContext): void {
  for (const [path, url] of Object.entries(files)) {
    const name = path.slice(path.lastIndexOf('/') + 1, -4);
    readFile(url)
      .then((data) => context.decodeAudioData(data))
      .then((buffer) => buffers.set(name, buffer))
      .catch(() => console.warn(`Не удалось загрузить звук ${name}`));
  }
}

export const getSample = (name: string): AudioBuffer | undefined => buffers.get(name);
export const sampleCount = (): number => buffers.size;
