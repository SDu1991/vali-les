import { useSyncExternalStore } from 'react';

/** Игра как приложение: установка на домашний экран, работа без интернета и полный экран. */

interface InstallEvent extends Event {
  prompt(): Promise<void>;
}

let offer: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = (): void => listeners.forEach((listener) => listener());

const isEmbedded = window.self !== window.top;
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1);
const isInstalled = (): boolean =>
  matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Вызывается один раз при запуске. */
export function prepareApp(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    offer = null;
    notify();
  });
  document.addEventListener('fullscreenchange', notify);
  if (import.meta.env.PROD && !isEmbedded && 'serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  }
}

export async function install(): Promise<void> {
  await offer?.prompt();
  offer = null;
  notify();
}

export function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => undefined);
}

export interface AppState {
  canInstall: boolean;
  /** На iPhone кнопки установки нет: только подсказка. */
  appleHint: boolean;
  canFullscreen: boolean;
  isFullscreen: boolean;
}

let state: AppState | null = null;
function read(): AppState {
  const next: AppState = {
    canInstall: offer !== null,
    appleHint: isApple && !isInstalled() && !isEmbedded,
    canFullscreen: document.fullscreenEnabled === true && !(isInstalled() && !document.fullscreenElement),
    isFullscreen: document.fullscreenElement !== null,
  };
  if (!state || (Object.keys(next) as (keyof AppState)[]).some((key) => next[key] !== state![key])) state = next;
  return state;
}

export const useApp = (): AppState =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, read);
