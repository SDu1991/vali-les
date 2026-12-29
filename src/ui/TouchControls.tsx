import AdjustIcon from '@mui/icons-material/Adjust';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import BuildIcon from '@mui/icons-material/Build';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Box from '@mui/material/Box';
import SvgIcon from '@mui/material/SvgIcon';
import type { SxProps, Theme } from '@mui/material/styles';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { addLook, input } from '../game/core/input.ts';
import { fixTool, switchTool } from '../game/systems/toolUse.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';

/** Управление пальцами: слева джойстик, справа взгляд и кнопки. */
export function TouchControls() {
  const canSwitch = useGameStore((s) => s.hud.canSwitch);
  const isRifle = useGameStore((s) => s.hud.tool === 'rifle');
  const canFix = useGameStore((s) => s.hud.canFix);
  return (
    <Box sx={{ position: 'fixed', inset: 0, touchAction: 'none' }}>
      <LookArea />
      <Joystick />
      <AttackButton />
      <RoundButton label="Прыжок" right={126} bottom={34} onPress={jump}><ArrowUpwardIcon /></RoundButton>
      {isRifle && (
        <RoundButton label="Прицелиться" right={184} bottom={74} onPress={toggleAim}>
          <AdjustIcon />
        </RoundButton>
      )}
      {canSwitch && (
        <RoundButton label="Сменить инструмент" right={112} bottom={102} onPress={switchTool}>
          <SwapHorizIcon />
        </RoundButton>
      )}
      {canFix && (
        <RoundButton label="Наточить или заправить" right={38} bottom={146} onPress={fixTool}>
          <BuildIcon />
        </RoundButton>
      )}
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

function Joystick() {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const base = useRef<HTMLDivElement>(null);
  const center = useRef({ x: 0, y: 0 });

  const push = (event: PointerEvent): void => {
    let x = (event.clientX - center.current.x) / REACH;
    let y = (event.clientY - center.current.y) / REACH;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    input.joystick.x = x;
    input.joystick.y = y;
    setKnob({ x, y });
  };
  const release = (): void => {
    input.joystick.x = input.joystick.y = 0;
    setKnob({ x: 0, y: 0 });
  };
  useEffect(() => release, []);

  const drag = useDrag({
    start(event) {
      const rect = base.current!.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      // Можно коснуться где угодно слева: тогда центром станет место касания.
      const onBase = Math.hypot(event.clientX - x, event.clientY - y) < 90;
      center.current = onBase ? { x, y } : { x: event.clientX, y: event.clientY };
      push(event);
    },
    move: (_dx, _dy, event) => push(event),
    end: release,
  });

  return (
    <Box {...drag} sx={{ position: 'absolute', inset: 0, right: '58%', touchAction: 'none' }}>
      <Box
        ref={base}
        sx={{
          position: 'absolute', width: 124, height: 124, borderRadius: '50%',
          left: 'calc(22px + env(safe-area-inset-left, 0px))',
          bottom: 'calc(34px + env(safe-area-inset-bottom, 0px))',
          '@media (max-height: 480px)': { bottom: 16 },
          bgcolor: 'rgba(43,70,60,.35)', border: '3px solid rgba(246,243,236,.45)',
        }}
      >
        <Box
          style={{ transform: `translate(${knob.x * 36}px, ${knob.y * 36}px)` }}
          sx={{
            position: 'absolute', left: 32, top: 32, width: 54, height: 54,
            borderRadius: '50%', bgcolor: 'text.primary', opacity: 0.85,
          }}
        />
      </Box>
    </Box>
  );
}

const roundStyle: SxProps<Theme> = {
  position: 'absolute', display: 'grid', placeItems: 'center', border: 0, p: 0,
  borderRadius: '50%', touchAction: 'none', cursor: 'pointer',
};

const place = (right: number, bottom: number): object => ({
  right: `calc(${right}px + env(safe-area-inset-right, 0px))`,
  bottom: `calc(${bottom}px + env(safe-area-inset-bottom, 0px))`,
});

/** Кнопку удара можно держать и одновременно водить пальцем, чтобы целиться. */
function AttackButton() {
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
      component="button" type="button" aria-label="Рубить" {...drag}
      sx={{
        ...roundStyle, ...place(20, 38), width: 98, height: 98,
        bgcolor: 'primary.main', color: 'primary.contrastText',
        '&:active': { bgcolor: 'secondary.main' },
      }}
    >
      <SvgIcon sx={{ fontSize: 46 }}>
        <path
          d="M5 21 15 8M12 5l3-2c3 0 6 3 6 7l-4 1z" fill="none" stroke="currentColor"
          strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
        />
      </SvgIcon>
    </Box>
  );
}

interface RoundButtonProps {
  label: string;
  right: number;
  bottom: number;
  onPress: () => void;
  children: React.ReactNode;
}

function RoundButton({ label, right, bottom, onPress, children }: RoundButtonProps) {
  return (
    <Box
      component="button" type="button" aria-label={label} onPointerDown={onPress}
      sx={{
        ...roundStyle, ...place(right, bottom), width: 56, height: 56,
        bgcolor: colors.glass, color: 'text.primary',
      }}
    >
      {children}
    </Box>
  );
}
