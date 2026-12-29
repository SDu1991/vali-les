import BedtimeIcon from '@mui/icons-material/Bedtime';
import BoltIcon from '@mui/icons-material/Bolt';
import FavoriteIcon from '@mui/icons-material/Favorite';
import RestaurantIcon from '@mui/icons-material/Restaurant';
import ThermostatIcon from '@mui/icons-material/Thermostat';
import WaterDropIcon from '@mui/icons-material/WaterDrop';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { keyframes } from '@mui/material/styles';
import type { VitalId } from '../data/survival.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';

const GAUGES: { id: VitalId; name: string; color: string; Icon: typeof BoltIcon }[] = [
  { id: 'health', name: 'Здоровье', color: '#ff8f86', Icon: FavoriteIcon },
  { id: 'food', name: 'Еда', color: '#ffc27a', Icon: RestaurantIcon },
  { id: 'water', name: 'Вода', color: '#8fd0f5', Icon: WaterDropIcon },
  { id: 'stamina', name: 'Силы', color: '#b9e58f', Icon: BoltIcon },
  { id: 'warmth', name: 'Тепло', color: '#ffd98a', Icon: ThermostatIcon },
  { id: 'sleep', name: 'Бодрость', color: '#c3b4f3', Icon: BedtimeIcon },
];
const LOW = 25;

const pulse = keyframes`
  50% { transform: scale(1.14); }
`;

/** Колечки: здоровье, еда, вода, силы, тепло и бодрость. */
export function Vitals({ compact = false }: { compact?: boolean }) {
  const vitals = useGameStore((s) => s.vitals);
  if (!vitals) return null;
  return (
    <Stack direction="row" spacing={compact ? 0.45 : 0.6}>
      {GAUGES.map(({ id, name, color, Icon }) => {
        const value = vitals[id];
        const low = value < LOW;
        return (
          <Box
            key={id} role="meter" aria-label={name} aria-valuenow={value} title={`${name}: ${value}`}
            sx={{
              width: compact ? 32 : 38, height: compact ? 32 : 38, ...(compact && { '@media (max-width: 340px), (max-height: 340px)': { width: 28, height: 28 } }), borderRadius: '50%', display: 'grid', placeItems: 'center',
              animation: low ? `${pulse} 0.9s ease-in-out infinite` : 'none',
            }}
            style={{ background: `conic-gradient(${low ? '#ff6f61' : color} ${value * 3.6}deg, rgba(43, 70, 60, 0.7) 0)` }}
          >
            <Box sx={{ width: '79%', height: '79%', borderRadius: '50%', bgcolor: colors.fir, display: 'grid', placeItems: 'center' }}>
              <Icon sx={{ fontSize: 18, color: low ? '#ff9d92' : color }} />
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}

/** «Кровь», «Яд», «Холодно»: что срочно требует внимания. */
export function VitalAlerts() {
  const bleeding = useGameStore((s) => s.vitals?.bleeding);
  const poisoned = useGameStore((s) => s.vitals?.poisoned);
  const cold = useGameStore((s) => (s.vitals?.warmth ?? 100) < LOW);
  const alerts = [bleeding && 'Рана', poisoned && 'Отравлен', cold && 'Холодно'].filter(Boolean);
  if (!alerts.length) return null;
  return (
    <Stack data-ui="тревоги" direction="row" sx={{ flexWrap: 'wrap', gap: 0.5 }}>
      {alerts.map((text) => (
        <Typography key={String(text)} sx={{ bgcolor: '#d9574a', borderRadius: 1, px: 1, py: 0.4, fontSize: 13, fontWeight: 700 }}>
          {text}
        </Typography>
      ))}
    </Stack>
  );
}

/** Чем меньше здоровья, тем гуще красная дымка по краям экрана. */
export function WeakVignette() {
  const health = useGameStore((s) => s.vitals?.health ?? 100);
  if (health >= 35) return null;
  return (
    <Box
      sx={{
        position: 'fixed', inset: 0, pointerEvents: 'none', transition: 'opacity 0.5s',
        background: 'radial-gradient(transparent 45%, #c4483c)',
      }}
      style={{ opacity: (1 - health / 35) * 0.6 }}
    />
  );
}

const wake = keyframes`
  0%, 45% { opacity: 1; }
  100% { opacity: 0; }
`;

const doze = keyframes`
  0% { opacity: 0; }
  30%, 66% { opacity: 1; }
  100% { opacity: 0; }
`;

const blink = keyframes`
  0%, 70%, 100% { opacity: 0.35; }
  82%, 88% { opacity: 0.92; }
`;

/** Сонному лесорубу веки кажутся тяжёлыми. */
export function DrowsyVignette() {
  const sleepy = useGameStore((s) => (s.vitals?.sleep ?? 100) < 20);
  if (!sleepy) return null;
  return (
    <Box
      sx={{
        position: 'fixed', inset: 0, pointerEvents: 'none', animation: `${blink} 6s ease-in-out infinite`,
        background: 'radial-gradient(ellipse 75% 60%, transparent 35%, #0f1713 100%)',
      }}
    />
  );
}

/** Экран гаснет на пару секунд, когда лесоруб спит или теряет сознание. */
export function Blackout() {
  const blackout = useGameStore((s) => s.blackout);
  if (!blackout) return null;
  return (
    <Box
      key={blackout.id}
      sx={{
        position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none',
        bgcolor: '#121c18', opacity: 0,
        animation: blackout.slow ? `${doze} 3.4s ease-in-out` : `${wake} 2.6s ease-in`,
      }}
    >
      <Typography variant="h2" sx={{ fontSize: 34, color: 'secondary.main' }}>{blackout.text}</Typography>
    </Box>
  );
}
