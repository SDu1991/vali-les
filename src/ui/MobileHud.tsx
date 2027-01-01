import AdjustIcon from '@mui/icons-material/Adjust';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PhishingIcon from '@mui/icons-material/Phishing';
import HandymanIcon from '@mui/icons-material/Handyman';
import InventoryIcon from '@mui/icons-material/Inventory2';
import LocalGasStationIcon from '@mui/icons-material/LocalGasStation';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useEffect, useRef, useState } from 'react';
import { WHEELBARROW_CAPACITY } from '../data/gear.ts';
import { euro } from '../format.ts';
import { runAction } from '../game/systems/game.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';
import { MenuButtons } from './HudButtons.tsx';
import { Minimap } from './Minimap.tsx';
import { Subtitle, ToastList } from './Messages.tsx';
import { ButtonCluster, JoystickPad, TouchSurface } from './TouchControls.tsx';
import { VitalAlerts, Vitals } from './Vitals.tsx';
import { LOW, NARROW, SHORT, WIDE, hudLayout } from './hudLayout.ts';
import { useAnimatedNumber } from './useAnimatedNumber.ts';

/**
 * Интерфейс для телефона и планшета. Верх и низ это две сетки, поэтому панели
 * раздвигают друг друга и не перекрываются, какой бы длины ни был текст.
 *
 *   Стоя:                      На боку:
 *   деньги      меню           деньги      задача      меню
 *   показатели  мини-карта     показатели  сообщения   мини-карта
 *   задача
 *   сообщения
 *   (лес)                      (лес)
 *   субтитры                               субтитры
 *   действие                   джойстик    действие    кнопки
 *   джойстик    кнопки
 */
export function MobileHud() {
  const info = useRef<HTMLDivElement>(null);
  const goal = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);

  // Сообщаем остальным, где заканчиваются панели.
  useEffect(() => {
    const measure = (): void => {
      const bottomOf = (element: HTMLElement | null): number => element?.getBoundingClientRect().bottom ?? 0;
      hudLayout.top = Math.max(bottomOf(info.current), bottomOf(goal.current), bottomOf(map.current));
      const button = action.current?.getBoundingClientRect();
      const right = controls.current?.getBoundingClientRect();
      // На боку кнопка действия стоит между джойстиком и кнопками, а не над ними.
      const sameRow = button && right && button.bottom > right.top + 4;
      hudLayout.bottom = Math.min(button?.top ?? innerHeight, sameRow ? innerHeight : right?.top ?? innerHeight);
    };
    const watcher = new ResizeObserver(measure);
    for (const ref of [info, goal, map, action, controls]) if (ref.current) watcher.observe(ref.current);
    addEventListener('resize', measure);
    measure();
    return () => {
      watcher.disconnect();
      removeEventListener('resize', measure);
    };
  }, []);

  return (
    <>
      <TouchSurface />
      <Box
        sx={{
          position: 'fixed', pointerEvents: 'none', '& button': { pointerEvents: 'auto' },
          top: 'max(10px, env(safe-area-inset-top, 0px))',
          right: 'max(10px, env(safe-area-inset-right, 0px))',
          bottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
          left: 'max(10px, env(safe-area-inset-left, 0px))',
        }}
      >
        <Box
          sx={{
            position: 'absolute', top: 0, left: 0, right: 0, display: 'grid', columnGap: 1, rowGap: 0.75, alignItems: 'start',
            gridTemplateColumns: 'minmax(0, 1fr) auto', gridTemplateAreas: '"money menu" "info map" "goal map" "toasts toasts"',
            [WIDE]: {
              gridTemplateColumns: 'clamp(186px, 30vw, 250px) minmax(0, 1fr) auto', gridTemplateAreas: '"money center menu" "info center map"',
            },
            // На узком экране задача занимает всю ширину: так она ниже.
            [NARROW]: { gridTemplateAreas: '"money menu" "info map" "goal goal" "toasts toasts"' },
          }}
        >
          <Box sx={{ gridArea: 'money', alignSelf: 'center', minWidth: 0 }}><MoneyChip /></Box>
          <Box data-ui="меню" sx={{ gridArea: 'menu', justifySelf: 'end' }}><MenuButtons /></Box>
          <Stack ref={info} spacing={0.75} sx={{ gridArea: 'info', alignItems: 'flex-start', minWidth: 0 }}>
            <Box data-ui="показатели"><Vitals compact /></Box>
            <VitalAlerts />
            <MiniBars />
          </Stack>
          {/* Стоя обёртка не участвует в сетке, а на боку собирает задачу и сообщения в среднюю колонку. */}
          <Box sx={{ display: 'contents', [WIDE]: { gridArea: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75, minWidth: 0 } }}>
            <Box ref={goal} sx={{ gridArea: 'goal', minWidth: 0, [WIDE]: { width: '100%', maxWidth: 380 } }}><GoalChip /></Box>
            <Box sx={{ gridArea: 'toasts', minWidth: 0, justifySelf: 'center' }}><ToastList limit={2} /></Box>
          </Box>
          <Stack ref={map} spacing={0.5} sx={{ gridArea: 'map', alignItems: 'center', justifySelf: 'end' }}>
            <Box data-ui="мини-карта" sx={{ lineHeight: 0 }}><Minimap size={86} lowSize={62} /></Box>
            <ZoneChip />
          </Stack>
        </Box>

        <Box
          sx={{
            position: 'absolute', bottom: 0, left: 0, right: 0, display: 'grid', columnGap: 1, rowGap: 0.75, alignItems: 'end',
            gridTemplateColumns: 'auto minmax(0, 1fr) auto', gridTemplateAreas: '"action action action" "pad . cluster"',
            [WIDE]: { gridTemplateAreas: '"pad action cluster"' },
          }}
        >
          <Stack ref={action} spacing={0.75} sx={{ gridArea: 'action', justifySelf: 'center', alignItems: 'center', minWidth: 0, maxWidth: '100%' }}>
            <Subtitle small />
            <ActionChip />
          </Stack>
          <Box data-ui="джойстик" sx={{ gridArea: 'pad', [WIDE]: { ml: 1 } }}><JoystickPad /></Box>
          <Box ref={controls} sx={{ gridArea: 'cluster' }}><ButtonCluster /></Box>
        </Box>
      </Box>
    </>
  );
}

const chip = { bgcolor: colors.glass, borderRadius: '11px' } as const;

function MoneyChip() {
  const money = useAnimatedNumber(useGameStore((s) => s.hud.money));
  return (
    <Typography
      data-ui="деньги" variant="h2"
      sx={{ ...chip, display: 'inline-block', fontSize: 21, lineHeight: 1, px: 1.25, py: 1, color: 'secondary.main', whiteSpace: 'nowrap', [NARROW]: { fontSize: 18 } }}
    >
      {euro(money)}
    </Typography>
  );
}

const TOOL_ICONS = { axe: HandymanIcon, saw: LocalGasStationIcon, rifle: AdjustIcon, rod: PhishingIcon };

/** Две узкие полоски: инструмент и груз. */
function MiniBars() {
  const hud = useGameStore((s) => s.hud);
  const tool = hud.cartWeight === null
    ? { name: hud.toolName, value: hud.toolLabel, level: hud.toolLevel }
    : { name: 'Тачка', value: `${hud.cartWeight} / ${WHEELBARROW_CAPACITY}`, level: hud.cartWeight / WHEELBARROW_CAPACITY };
  return (
    <Box data-ui="полоски" sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 0.75, width: '100%', maxWidth: 236 }}>
      <MiniBar {...tool} Icon={hud.cartWeight !== null ? InventoryIcon : TOOL_ICONS[hud.tool]} color={colors.saw} alarm={hud.cartWeight === null && tool.level < 0.12} />
      <MiniBar name="Груз" Icon={InventoryIcon} value={`${hud.weight} / ${hud.capacity}`} level={hud.weight / hud.capacity} color={colors.leaf} />
    </Box>
  );
}

interface MiniBarProps {
  name: string;
  value: string;
  level: number;
  color: string;
  /** На низком экране вместо названия показываем значок. */
  Icon: typeof HandymanIcon;
  alarm?: boolean;
}

function MiniBar({ name, value, level, color, Icon, alarm = false }: MiniBarProps) {
  return (
    <Box
      role="meter" aria-label={name} aria-valuenow={Math.round(level * 100)}
      sx={{ ...chip, position: 'relative', overflow: 'hidden', px: 1, pt: 0.45, pb: 0.85, minWidth: 0, [SHORT]: { pt: 0.35, pb: 0.75 }, [LOW]: { pt: 0.35, pb: 0.75 }, ...(alarm && { bgcolor: '#d9776a' }) }}
    >
      <Typography noWrap sx={{ fontSize: 11, lineHeight: 1.2, opacity: 0.85, [SHORT]: { display: 'none' }, [LOW]: { display: 'none' } }}>{name}</Typography>
      <Typography noWrap sx={{ fontSize: 13, lineHeight: 1.2, fontWeight: 700 }}>
        <Icon sx={{ display: 'none', fontSize: 13, mr: 0.4, verticalAlign: '-2px', [SHORT]: { display: 'inline-block' }, [LOW]: { display: 'inline-block' } }} />
        {value}
      </Typography>
      <Box sx={{ position: 'absolute', left: 0, bottom: 0, height: 4, bgcolor: color, transition: 'width 0.15s linear' }} style={{ width: `${Math.min(100, Math.max(0, level * 100))}%` }} />
    </Box>
  );
}

/** Сколько секунд новая задача показана целиком. */
const GOAL_SECONDS = 7;

/** Задача: сначала целиком, потом сворачивается в строку. По нажатию раскрывается снова. */
function GoalChip() {
  const goal = useGameStore((s) => s.goal);
  const quest = useGameStore((s) => s.hud.quest);
  const [wanted, setOpen] = useState(true);
  // На невысоком экране задача уступает место сообщениям и подписи под прицелом.
  const tight = useMediaQuery('(max-height: 900px)');
  const crowded = useGameStore((s) => s.toasts.length > 0 || s.target !== null);
  const open = wanted && !(tight && crowded);
  useEffect(() => {
    setOpen(true);
    const timer = setTimeout(() => setOpen(false), GOAL_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [goal, quest]);
  if (!goal) return null;
  const text = { fontSize: 13, lineHeight: 1.3, textAlign: 'left', overflowWrap: 'anywhere' } as const;
  return (
    <Box
      component="button" type="button" data-ui="задача" tabIndex={-1} aria-expanded={open} aria-label="Задача"
      onClick={() => setOpen(!wanted)}
      sx={{
        ...chip, border: 0, color: 'text.primary', font: 'inherit', display: 'flex', alignItems: 'center', gap: 0.5,
        width: '100%', maxWidth: 236, minHeight: 44, px: 1, py: 0.6, cursor: 'pointer', [WIDE]: { maxWidth: 'none' }, [NARROW]: { maxWidth: 'none' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap={!open} sx={open ? { ...text, ...clampLines(4, 3) } : text}>{goal}</Typography>
        {quest && <Typography noWrap={!open} sx={{ ...text, color: 'success.main', ...(open && clampLines(2, 1)) }}>{quest}</Typography>}
      </Box>
      <ExpandMoreIcon sx={{ fontSize: 18, opacity: 0.8, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
    </Box>
  );
}

/** Не больше стольких строк: обычно и на невысоком экране. */
const clampLines = (lines: number, low: number): object => ({
  display: '-webkit-box', WebkitBoxOrient: 'vertical', overflow: 'hidden', WebkitLineClamp: String(lines),
  [LOW]: { WebkitLineClamp: String(low) }, [SHORT]: { WebkitLineClamp: String(low) },
});

function ZoneChip() {
  const zone = useGameStore((s) => s.hud.zone);
  const season = useGameStore((s) => s.hud.season);
  return (
    <Typography data-ui="местность" sx={{ ...chip, fontSize: 11, lineHeight: 1.25, px: 0.75, py: 0.4, maxWidth: 92, textAlign: 'center', [LOW]: { display: 'none' }, [NARROW]: { display: 'none' } }}>
      {zone}
      <Box component="span" sx={{ display: 'block', color: 'secondary.main' }}>{season}</Box>
    </Typography>
  );
}

function ActionChip() {
  const action = useGameStore((s) => s.action);
  if (!action) return null;
  return (
    <Box
      component="button" type="button" data-ui="действие" tabIndex={-1} onClick={runAction}
      sx={{
        border: 0, borderRadius: '14px', bgcolor: 'primary.main', color: 'primary.contrastText', cursor: 'pointer',
        font: '700 16px/1.2 "Rubik Variable", system-ui, sans-serif', px: 2.25, py: 1, minHeight: 48, maxWidth: '100%',
        touchAction: 'manipulation', '&:active': { bgcolor: 'secondary.main' }, [SHORT]: { minHeight: 44, fontSize: 15 },
      }}
    >
      {action}
    </Box>
  );
}
