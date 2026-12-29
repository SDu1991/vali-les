/* Игра открывается и без интернета: всё загруженное один раз хранится в телефоне. */
const CACHE = 'vali-les';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(request.mode === 'navigate' ? openPage(request) : openFile(request));
});

/** Страницу всегда пробуем взять свежую. Вышла новая версия: старые файлы больше не нужны. */
async function openPage(request) {
  const cache = await caches.open(CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh.ok) {
      const old = await cache.match('page');
      if (old && (await old.text()) !== (await fresh.clone().text())) {
        for (const key of await cache.keys()) await cache.delete(key);
      }
      await cache.put('page', fresh.clone());
    }
    return fresh;
  } catch {
    return (await cache.match('page')) ?? Response.error();
  }
}

/** В именах файлов сборки есть отпечаток содержимого, поэтому они не устаревают. */
async function openFile(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const fresh = await fetch(request);
  if (fresh.ok) await cache.put(request, fresh.clone());
  return fresh;
}
