import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { keyframes } from '@mui/material/styles';
import { useGameStore, type ToastKind } from '../store/gameStore.ts';
import { colors } from '../theme.ts';

const appear = keyframes`
  from { transform: translateY(14px); opacity: 0; }
`;

const toastStyle: Record<ToastKind, object> = {
  info: {},
  good: { color: 'secondary.main', fontWeight: 700 },
  warn: { bgcolor: 'primary.main', color: 'primary.contrastText', fontWeight: 700 },
};

/** Короткие сообщения вверху экрана: на компьютере висят посередине. */
export function Toasts() {
  return (
    <Box sx={{ position: 'fixed', left: '50%', top: '13%', transform: 'translateX(-50%)', width: 'min(88vw, 460px)', pointerEvents: 'none' }}>
      <ToastList />
    </Box>
  );
}

/** Сам список. limit: сколько последних сообщений помещается. */
export function ToastList({ limit = 4 }: { limit?: number }) {
  const toasts = useGameStore((s) => s.toasts);
  return (
    <Stack spacing={0.75} aria-live="polite" sx={{ alignItems: 'center', '@media (max-height: 780px)': { '& > *:not(:last-child)': { display: limit < 4 ? 'none' : 'block' } } }}>
      {toasts.slice(-limit).map((toast) => (
        <Typography
          key={toast.id} data-ui="сообщение"
          sx={{
            ...(limit < 4 && { fontSize: 14, lineHeight: 1.3 }),
            bgcolor: colors.glass, borderRadius: 1, px: 1.75, py: 0.9, textAlign: 'center',
            animation: `${appear} 0.25s ease-out`, ...toastStyle[toast.kind],
          }}
        >
          {toast.text}
        </Typography>
      ))}
    </Stack>
  );
}

const pop = keyframes`
  0% { transform: translateX(-50%) rotate(-6deg) scale(0.4); opacity: 0; }
  15% { transform: translateX(-50%) rotate(-4deg) scale(1.1); opacity: 1; }
  70% { transform: translateX(-50%) rotate(-4deg); opacity: 1; }
  100% { transform: translateX(-50%) rotate(-4deg); opacity: 0; }
`;

/** Крупная надпись: «Берегись!», «Бабах!», название нового леса. */
export function Banner() {
  const banner = useGameStore((s) => s.banner);
  if (!banner) return null;
  return (
    <Typography
      key={banner.id} variant="h1"
      sx={{
        position: 'fixed', left: '50%', top: '32%', fontSize: 'clamp(34px, 9vw, 76px)',
        color: 'secondary.main', width: 'max-content', maxWidth: '94vw', textAlign: 'center', textWrap: 'balance', opacity: 0, pointerEvents: 'none',
        WebkitTextStroke: `6px ${colors.fir}`, paintOrder: 'stroke fill',
        animation: `${pop} 1.1s ease-out`,
      }}
    >
      {banner.text}
    </Typography>
  );
}

const fade = keyframes`
  from { opacity: 0.85; }
  to { opacity: 0; }
`;

/** Красная вспышка по краям, когда прилетело бревном. */
export function Hurt() {
  const hurtId = useGameStore((s) => s.hurtId);
  if (!hurtId) return null;
  return (
    <Box
      key={hurtId}
      sx={{
        position: 'fixed', inset: 0, opacity: 0, pointerEvents: 'none',
        background: 'radial-gradient(transparent 30%, #f0806e)',
        animation: `${fade} 0.6s ease-out`,
      }}
    />
  );
}
