import { useGameStore } from '../../store/gameStore.ts';

/** Состояние управления. Клавиатура, мышь и сенсорные кнопки пишут сюда, а игрок читает. */
export const input = {
  /** Зажатые клавиши по event.code: он не зависит от раскладки. */
  keys: new Set<string>(),
  joystick: { x: 0, y: 0 },
  attack: false,
  /** Прицеливание из ружья: правая кнопка мыши или кнопка на экране. */
  aim: false,
  /** Накопленный поворот взгляда, его забирает player. */
  lookX: 0,
  lookY: 0,
};

/** Захвачен ли курсор браузером. */
let locked = false;
/** Браузер запретил захват курсора: тогда осматриваемся с зажатой кнопкой мыши. */
let lockUnavailable = false;
let lockedBefore = false;
let canvas: HTMLCanvasElement | null = null;

const isPlaying = (): boolean => useGameStore.getState().screen === 'play';

export function addLook(dx: number, dy: number, sensitivity: number): void {
  input.lookX += dx * sensitivity;
  input.lookY += dy * sensitivity;
}

export function resetInput(): void {
  input.keys.clear();
  input.attack = input.aim = false;
  input.joystick.x = 0;
  input.joystick.y = 0;
}

function onLockFailed(): void {
  // Chrome ненадолго запрещает захват сразу после Esc, это не считается отказом.
  if (lockedBefore) return;
  lockUnavailable = true;
  useGameStore.setState({ pointer: 'drag' });
}

export function capturePointer(): void {
  if (!canvas || lockUnavailable || useGameStore.getState().touch) return;
  try {
    const request = canvas.requestPointerLock() as Promise<void> | undefined;
    request?.catch(onLockFailed);
  } catch {
    onLockFailed();
  }
}

export function releasePointer(): void {
  if (document.pointerLockElement) document.exitPointerLock();
}

/** Подключает мышь и клавиатуру. Возвращает функцию отключения, как принято в useEffect. */
export function bindInput(
  element: HTMLCanvasElement, handlers: { onKey: (code: string) => void; onPause: () => void },
): () => void {
  canvas = element;
  const abort = new AbortController();
  const options = { signal: abort.signal };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    if (isPlaying()) {
      input.keys.add(event.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(event.code)) event.preventDefault();
    }
    handlers.onKey(event.code);
  }, options);
  window.addEventListener('keyup', (event) => input.keys.delete(event.code), options);
  window.addEventListener('blur', resetInput, options);
  // Телефон свернул игру или погас экран: пауза и сохранение.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && isPlaying()) handlers.onPause();
  }, options);

  document.addEventListener('pointerlockchange', () => {
    const nowLocked = document.pointerLockElement === element;
    // Захват разрешили с опозданием, а игрок уже успел открыть меню: сразу отпускаем курсор.
    if (nowLocked && !isPlaying()) {
      document.exitPointerLock();
      return;
    }
    // Браузер сам отпускает курсор по Esc: ставим игру на паузу.
    if (locked && !nowLocked && isPlaying()) handlers.onPause();
    locked = nowLocked;
    if (nowLocked) lockedBefore = true;
    useGameStore.setState({ pointer: nowLocked ? 'locked' : 'free' });
  }, options);
  document.addEventListener('pointerlockerror', onLockFailed, options);

  window.addEventListener('mousemove', (event) => {
    if (!isPlaying() || useGameStore.getState().touch) return;
    if (locked) addLook(event.movementX, event.movementY, 0.0023);
    else if (lockUnavailable && event.buttons) addLook(event.movementX, event.movementY, 0.004);
  }, options);
  window.addEventListener('mouseup', (event) => {
    if (useGameStore.getState().touch) return;
    if (event.button === 0) input.attack = false;
    else if (event.button === 2) input.aim = false;
  }, options);

  element.addEventListener('pointerdown', (event) => {
    if (!isPlaying()) return;
    const isMouse = event.pointerType === 'mouse';
    if (useGameStore.getState().touch === isMouse) useGameStore.setState({ touch: !isMouse });
    if (!isMouse) return;
    if (!locked && !lockUnavailable) capturePointer();
    else if (event.button === 0) input.attack = true;
    else if (event.button === 2) input.aim = true;
  }, options);
  // Пока зажата одна кнопка, pointerdown для второй не приходит, поэтому слушаем и mousedown.
  element.addEventListener('mousedown', (event) => {
    if (!isPlaying() || useGameStore.getState().touch || (!locked && !lockUnavailable)) return;
    if (event.button === 2) input.aim = true;
    else if (event.button === 0) input.attack = true;
  }, options);
  element.addEventListener('contextmenu', (event) => event.preventDefault(), options);

  return () => {
    abort.abort();
    resetInput();
    canvas = null;
  };
}
