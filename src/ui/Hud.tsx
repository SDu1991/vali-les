import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { SxProps, Theme } from '@mui/material/styles';
import { WHEELBARROW_CAPACITY } from '../data/gear.ts';
import { euro } from '../format.ts';
import { runAction } from '../game/systems/game.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';
import { Banner, Hurt, Subtitle, Toasts } from './Messages.tsx';
import { Crosshair } from './Crosshair.tsx';
import { GoalMarker } from './GoalMarker.tsx';
import { Minimap } from './Minimap.tsx';
import { MenuButtons } from './HudButtons.tsx';
import { MobileHud } from './MobileHud.tsx';
import { Blackout, DrowsyVignette, VitalAlerts, Vitals, WeakVignette } from './Vitals.tsx';
import { useAnimatedNumber } from './useAnimatedNumber.ts';

/** Низкое окно: места по высоте мало. */
const LOW_SCREEN = '@media (max-height: 480px)';

const glass: SxProps<Theme> = { bgcolor: colors.glass, borderRadius: 1 };

/** Всё, что видно поверх игры. Клики проходят сквозь HUD, ловят их только кнопки. */
export function Hud() {
  const touch = useGameStore((s) => s.touch);
  return (
    <>
      {touch ? <MobileHud /> : <DesktopHud />}
      <Crosshair />
      <GoalMarker />
      <PointerHint />
      <Banner />
      <Hurt />
      <WeakVignette />
      <DrowsyVignette />
      <Blackout />
    </>
  );
}

/** Компьютер: панели по углам, полоски внизу посередине. */
function DesktopHud() {
  return (
    <>
      <Box
        sx={{
          position: 'fixed', pointerEvents: 'none', '& button': { pointerEvents: 'auto' },
          top: 'calc(12px + env(safe-area-inset-top, 0px))',
          right: 'calc(12px + env(safe-area-inset-right, 0px))',
          bottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
          left: 'calc(12px + env(safe-area-inset-left, 0px))',
        }}
      >
        <Stack spacing={1} sx={{ width: 'min(290px, calc(100vw - 175px))', alignItems: 'flex-start' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Money />
            <VitalAlerts />
          </Stack>
          <Vitals />
          <Goal />
        </Stack>

        <Stack spacing={1} sx={{ position: 'absolute', top: 0, right: 0, alignItems: 'flex-end' }}>
          <Minimap />
          <ZoneName />
          <MenuButtons />
        </Stack>

        <Box sx={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)' }}>
          <Bars />
        </Box>
        <ActionButton />
        <Box sx={{ position: 'absolute', bottom: 142, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}><Subtitle /></Box>
      </Box>
      <Toasts />
    </>
  );
}

function Money() {
  const money = useAnimatedNumber(useGameStore((s) => s.hud.money));
  return (
    <Typography variant="h2" sx={{ ...glass, fontSize: 28, px: 1.75, py: 0.75, color: 'secondary.main' }}>
      {euro(money)}
    </Typography>
  );
}

function Goal() {
  const goal = useGameStore((s) => s.goal);
  const quest = useGameStore((s) => s.hud.quest);
  return (
    <Box sx={{ ...glass, px: 1.5, py: 1 }}>
      <Typography sx={{ fontSize: 13, color: 'secondary.main', [LOW_SCREEN]: { display: 'none' } }}>
        Задача
      </Typography>
      <Typography sx={{ fontSize: 15, lineHeight: 1.3 }}>{goal}</Typography>
      {quest && <Typography sx={{ fontSize: 13.5, lineHeight: 1.3, mt: 0.6, color: 'success.main' }}>{quest}</Typography>}
    </Box>
  );
}

function ZoneName() {
  const zone = useGameStore((s) => s.hud.zone);
  const season = useGameStore((s) => s.hud.season);
  return (
    <Typography sx={{ ...glass, fontSize: 13, px: 1, py: 0.25, maxWidth: 130, textAlign: 'center' }}>
      {zone}
      <Box component="span" sx={{ display: 'block', color: 'secondary.main' }}>{season}</Box>
    </Typography>
  );
}

function Bars() {
  const hud = useGameStore((s) => s.hud);
  return (
    <Box
      sx={{
        display: 'grid', gap: 1, gridTemplateColumns: '1fr 1fr', width: 'min(420px, 50vw)',
      }}
    >
      {hud.cartWeight === null ? (
        <Bar
          name={hud.toolName} value={hud.toolLabel} level={hud.toolLevel}
          color="primary" alarm={hud.toolLevel < 0.12}
        />
      ) : (
        // Руки заняты тачкой, поэтому вместо топора показываем её груз.
        <Bar
          name="Тачка" value={`${hud.cartWeight} / ${WHEELBARROW_CAPACITY} кг`}
          level={hud.cartWeight / WHEELBARROW_CAPACITY} color="primary"
        />
      )}
      <Bar
        name="Груз" value={`${hud.weight} / ${hud.capacity} кг`}
        level={hud.weight / hud.capacity} color="secondary"
      />
    </Box>
  );
}

interface BarProps {
  name: string;
  value: string;
  level: number;
  color: 'primary' | 'secondary';
  alarm?: boolean;
}

function Bar({ name, value, level, color, alarm = false }: BarProps) {
  return (
    <Box sx={{ ...glass, px: 1.4, pt: 0.7, pb: 1, ...(alarm && { bgcolor: '#d9776a' }) }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', whiteSpace: 'nowrap', mb: 0.6 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 700 }}>{name}</Typography>
        <Typography sx={{ fontSize: 14 }}>{value}</Typography>
      </Stack>
      <LinearProgress
        variant="determinate" color={color} value={Math.min(100, level * 100)} aria-label={name}
        sx={{ '& .MuiLinearProgress-bar': { transition: 'transform 0.15s linear' } }}
      />
    </Box>
  );
}

function ActionButton() {
  const action = useGameStore((s) => s.action);
  if (!action) return null;
  return (
    <Button
      variant="contained" onClick={runAction} tabIndex={-1}
      sx={{
        position: 'absolute', left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap',
        bottom: 82, px: 2.5, fontSize: 17,
      }}
    >
      <Box component="kbd" sx={{ font: 'inherit', bgcolor: 'rgba(0,0,0,.2)', borderRadius: '6px', px: 1, mr: 1 }}>E</Box>
      {action}
    </Button>
  );
}

/** Подсказка, если курсор ещё не захвачен игрой. */
function PointerHint() {
  const pointer = useGameStore((s) => s.pointer);
  const touch = useGameStore((s) => s.touch);
  const playing = useGameStore((s) => s.screen === 'play');
  if (touch || !playing || pointer === 'locked') return null;
  return (
    <Typography
      sx={{
        ...glass, position: 'fixed', left: '50%', bottom: '30%', transform: 'translateX(-50%)',
        px: 2, py: 1, pointerEvents: 'none', whiteSpace: 'nowrap',
      }}
    >
      {pointer === 'drag'
        ? 'Веди мышью с зажатой кнопкой, чтобы осмотреться'
        : 'Кликни по лесу, чтобы управлять мышью'}
    </Typography>
  );
}
