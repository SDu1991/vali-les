import AdjustIcon from '@mui/icons-material/Adjust';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import BugReportIcon from '@mui/icons-material/BugReport';
import BuildIcon from '@mui/icons-material/Build';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Box from '@mui/material/Box';
import SvgIcon from '@mui/material/SvgIcon';
import type { SxProps, Theme } from '@mui/material/styles';
import { useEffect, useRef, type PointerEvent } from 'react';
import { addLook, input } from '../game/core/input.ts';
import { fixTool, switchTool } from '../game/systems/toolUse.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';
import { LOW, SHORT, TINY } from './hudLayout.ts';

/** Невидимый слой под панелями: левая часть экрана ходит, правая осматривается. */
export function TouchSurface() {
  return (
    <Box sx={{ position: 'fixed', inset: 0, touchAction: 'none' }}>
      <LookArea />
      <WalkArea />
    </Box>
  );
}

/** Сторона кнопки в сетке, px. На маленьком экране чуть меньше, но пальцу хватает. */
const CELL = { xs: 52, small: 46 };

/** Кнопки под правым большим пальцем: удар крупный, остальные вокруг него. */
export function ButtonCluster() {
  const canSwitch = useGameStore((s) => s.hud.canSwitch);
  const isRifle = useGameStore((s) => s.hud.tool === 'rifle');
  const canFix = useGameStore((s) => s.hud.canFix);
  const riding = useGameStore((s) => s.hud.riding);
  const swimming = useGameStore((s) => s.hud.swimming);
  const isRod = useGameStore((s) => s.hud.tool === 'rod');
  return (
    <Box
      sx={{
        display: 'grid', gap: 1, gridTemplateColumns: `repeat(3, ${CELL.xs}px)`, gridTemplateRows: `repeat(3, ${CELL.xs}px)`,
        '& > *': { width: '100%', height: '100%' },
        [SHORT]: { gap: 0.6, gridTemplateColumns: `repeat(3, ${CELL.small}px)`, gridTemplateRows: `repeat(3, ${CELL.small}px)` },
        [LOW]: { gridTemplateColumns: `repeat(3, ${CELL.small}px)`, gridTemplateRows: `repeat(3, ${CELL.small}px)` },
        [TINY]: { gap: 0.5, gridTemplateColumns: 'repeat(3, 44px)', gridTemplateRows: 'repeat(3, 44px)' },
      }}
    >
      <Box sx={{ gridArea: '2 / 2 / 4 / 4' }}>{swimming ? <DiveButton /> : <AttackButton />}</Box>
      {swimming && <HoldButton label="Всплыть" area="3 / 1" code="Space"><ArrowUpwardIcon /></HoldButton>}
      {!riding && !swimming && <RoundButton label="Прыжок" area="3 / 1" onPress={jump}><ArrowUpwardIcon /></RoundButton>}
      {isRifle && !riding && !swimming && <RoundButton label="Прицелиться" area="2 / 1" onPress={toggleAim}><AdjustIcon /></RoundButton>}
      {canSwitch && !riding && !swimming && <RoundButton label="Сменить инструмент" area="1 / 2" onPress={switchTool}><SwapHorizIcon /></RoundButton>}
      {canFix && !riding && !swimming && <RoundButton label={isRod ? 'Сменить наживку' : 'Наточить, заправить или зарядить'} area="1 / 3" onPress={fixTool}>{isRod ? <BugReportIcon /> : <BuildIcon />}</RoundButton>}
    </Box>
  );
}

/** Первое нажатие вскидывает ружьё, второе опускает. */
function toggleAim(): void {
  input.aim = !input.aim;
}

function jump(): void {
  input.keys.add('Space');
  setTimeout(() => input.keys.delete('Space'), 120);
}

/**
 * Отслеживает один палец: запоминает его pointerId и сообщает, на сколько он сдвинулся.
 * Другие пальцы на той же области не мешают.
 */
function useDrag(handlers: {
  start?: (event: PointerEvent) => void;
  move: (dx: number, dy: number, event: PointerEvent) => void;
  end?: () => void;
}) {
  const finger = useRef<{ id: number; x: number; y: number } | null>(null);
  const finish = (event: PointerEvent): void => {
    if (finger.current?.id !== event.pointerId) return;
    finger.current = null;
    handlers.end?.();
  };
  return {
    onPointerDown(event: PointerEvent) {
      if (finger.current) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      finger.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      handlers.start?.(event);
    },
    onPointerMove(event: PointerEvent) {
      const last = finger.current;
      if (last?.id !== event.pointerId) return;
      handlers.move(event.clientX - last.x, event.clientY - last.y, event);
      last.x = event.clientX;
      last.y = event.clientY;
    },
    onPointerUp: finish,
    onPointerCancel: finish,
  };
}

function LookArea() {
  const drag = useDrag({ move: (dx, dy) => addLook(dx, dy, 0.0058) });
  return <Box {...drag} sx={{ position: 'absolute', inset: 0, left: '42%', touchAction: 'none' }} />;
}

const REACH = 46;

/** Круг джойстика и его ручка: рисует их сетка, а палец ловит WalkArea под ней. */
const pad = { base: null as HTMLDivElement | null, knob: null as HTMLDivElement | null };

function WalkArea() {
  const center = useRef({ x: 0, y: 0 });

  const push = (event: PointerEvent): void => {
    let x = (event.clientX - center.current.x) / REACH;
    let y = (event.clientY - center.current.y) / REACH;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    moveKnob(x, y);
  };
  const release = (): void => moveKnob(0, 0);
  useEffect(() => release, []);

  const drag = useDrag({
    start(event) {
      const rect = pad.base?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : event.clientX;
      const y = rect ? rect.top + rect.height / 2 : event.clientY;
      // Можно коснуться где угодно слева: тогда центром станет место касания.
      const onBase = Math.hypot(event.clientX - x, event.clientY - y) < 90;
      center.current = onBase ? { x, y } : { x: event.clientX, y: event.clientY };
      push(event);
    },
    move: (_dx, _dy, event) => push(event),
    end: release,
  });
  return <Box {...drag} sx={{ position: 'absolute', inset: 0, right: '58%', touchAction: 'none' }} />;
}

/** Ручку двигаем напрямую, без перерисовки React: палец шевелится сотню раз в секунду. */
function moveKnob(x: number, y: number): void {
  input.joystick.x = x;
  input.joystick.y = y;
  if (pad.knob) pad.knob.style.transform = `translate(${x * 34}px, ${y * 34}px)`;
}

export function JoystickPad() {
  return (
    <Box
      ref={(element: HTMLDivElement | null) => { pad.base = element; }}
      sx={{
        width: 122, height: 122, borderRadius: '50%', display: 'grid', placeItems: 'center',
        bgcolor: 'rgba(43,70,60,.35)', border: '3px solid rgba(246,243,236,.45)',
        [SHORT]: { width: 108, height: 108 }, [LOW]: { width: 108, height: 108 }, [TINY]: { width: 100, height: 100 },
      }}
    >
      <Box
        ref={(element: HTMLDivElement | null) => { pad.knob = element; }}
        sx={{ width: 52, height: 52, borderRadius: '50%', bgcolor: 'text.primary', opacity: 0.85 }}
      />
    </Box>
  );
}

const roundStyle: SxProps<Theme> = {
  display: 'grid', placeItems: 'center', border: 0, p: 0, borderRadius: '50%', touchAction: 'none', cursor: 'pointer',
};

const AXE_ICON = 'M5 21 15 8M12 5l3-2c3 0 6 3 6 7l-4 1z';
const GUN_ICON = 'M2 9h19M21 9v3h-9l-2 3H7l-2 5H2l2-8';
const ROD_ICON = 'M4 21 19 3v10a3 3 0 1 1-6 0v-1';
const DIVE_ICON = 'M12 4v11M7 11l5 5 5-5M3 20c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0';
const HORN_ICON = 'M4 10v4h4l6 4V6l-6 4zM18 9c1.4 1.6 1.4 4.4 0 6';

/** Кнопку удара можно держать и одновременно водить пальцем, чтобы целиться. */
function AttackButton() {
  const riding = useGameStore((s) => s.hud.riding);
  const tool = useGameStore((s) => s.hud.tool);
  const release = (): void => {
    input.attack = false;
  };
  useEffect(() => release, []);
  const drag = useDrag({
    start: () => {
      input.attack = true;
    },
    move: (dx, dy) => addLook(dx, dy, 0.0052),
    end: release,
  });
  return (
    <Box
      component="button" type="button" aria-label={riding ? 'Сигнал' : 'Удар или выстрел'} data-ui="удар" {...drag}
      sx={{
        ...roundStyle, width: '100%', height: '100%',
        bgcolor: 'primary.main', color: 'primary.contrastText',
        '&:active': { bgcolor: 'secondary.main' },
      }}
    >
      <SvgIcon sx={{ fontSize: 46 }}>
        <path d={riding ? HORN_ICON : tool === 'rifle' ? GUN_ICON : tool === 'rod' ? ROD_ICON : AXE_ICON} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      </SvgIcon>
    </Box>
  );
}

/** Пока палец на кнопке, зажата клавиша. */
const hold = (code: string, on: boolean): void => void (on ? input.keys.add(code) : input.keys.delete(code));

/** Нырнуть: держишь и одновременно водишь пальцем, чтобы смотреть. */
function DiveButton() {
  useEffect(() => () => hold('KeyC', false), []);
  const drag = useDrag({ start: () => hold('KeyC', true), move: (dx, dy) => addLook(dx, dy, 0.0052), end: () => hold('KeyC', false) });
  return (
    <Box
      component="button" type="button" aria-label="Нырнуть" data-ui="нырнуть" {...drag}
      sx={{ ...roundStyle, width: '100%', height: '100%', bgcolor: '#5fb7c4', color: '#0f2b33', '&:active': { bgcolor: '#8fdbe4' } }}
    >
      <SvgIcon sx={{ fontSize: 46 }}><path d={DIVE_ICON} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></SvgIcon>
    </Box>
  );
}

function HoldButton({ label, area, code, children }: { label: string; area: string; code: string; children: React.ReactNode }) {
  useEffect(() => () => hold(code, false), [code]);
  const drag = useDrag({ start: () => hold(code, true), move: () => {}, end: () => hold(code, false) });
  return (
    <Box component="button" type="button" aria-label={label} data-ui={label} {...drag} sx={{ ...roundStyle, gridArea: area, bgcolor: colors.glass, color: 'text.primary', '&:active': { bgcolor: colors.firLight } }}>
      {children}
    </Box>
  );
}

interface RoundButtonProps {
  label: string;
  /** Клетка сетки: ряд / колонка. */
  area: string;
  onPress: () => void;
  children: React.ReactNode;
}

function RoundButton({ label, area, onPress, children }: RoundButtonProps) {
  return (
    <Box
      component="button" type="button" aria-label={label} data-ui={label} onPointerDown={onPress}
      sx={{ ...roundStyle, gridArea: area, bgcolor: colors.glass, color: 'text.primary', '&:active': { bgcolor: colors.firLight } }}
    >
      {children}
    </Box>
  );
}
