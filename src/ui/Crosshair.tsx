import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useEffect, useRef } from 'react';
import { decimal, euro } from '../format.ts';
import { useFrameStore, useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';

/** Цвет прогноза падения такой же, как у дорожки на земле. */
const MOODS = { good: colors.moss, bad: '#ff9c8f', plain: colors.leaf };

const RADIUS = 22;
const LENGTH = 2 * Math.PI * RADIUS;

/** Прицел с кольцом: оно заполняется, пока рубишь. Под ним название породы. */
export function Crosshair() {
  const riding = useGameStore((s) => s.hud.riding);
  const target = useGameStore((s) => s.target);
  const touch = useGameStore((s) => s.touch);
  const ring = useRef<SVGCircleElement>(null);

  // Кольцо меняется каждый кадр, поэтому правим SVG напрямую, без перерисовки React.
  useEffect(() => {
    const draw = (progress: number): void => {
      if (ring.current) ring.current.style.strokeDashoffset = String(LENGTH * (1 - progress));
    };
    draw(useFrameStore.getState().cutProgress);
    return useFrameStore.subscribe((state) => draw(state.cutProgress));
  }, [riding]);

  if (riding) return null;
  return (
    <Box sx={{ position: 'fixed', left: '50%', top: '50%', pointerEvents: 'none' }}>
      <svg
        width={54} height={54} viewBox="0 0 54 54" fill="none" strokeWidth={4} aria-hidden
        style={{ position: 'absolute', left: -27, top: -27 }}
      >
        <circle cx={27} cy={27} r={2.5} fill="#fff" stroke={colors.fir} strokeWidth={1.5} />
        {target && <circle cx={27} cy={27} r={RADIUS} stroke="rgba(43,70,60,.55)" />}
        <circle
          ref={ring} cx={27} cy={27} r={RADIUS} stroke={target?.mood === 'bad' ? '#ff7d6e' : target?.mood === 'good' ? colors.moss : colors.saw} strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH} transform="rotate(-90 27 27)"
        />
      </svg>
      {target && (
        <Box
          data-ui="target"
          sx={{
            position: 'absolute', top: touch ? 30 : 38, left: 0, transform: 'translateX(-50%)',
            bgcolor: colors.glass, borderRadius: 1, px: touch ? 1.1 : 1.6, py: touch ? 0.35 : 0.8,
            textAlign: 'center', whiteSpace: 'nowrap',
            // На телефоне подпись мельче: под ней кнопка действия.
            ...(touch && { '& h3': { fontSize: 14, lineHeight: 1.2 }, '& p': { fontSize: 12, lineHeight: 1.2 } }),
          }}
        >
          <Typography variant="h3" sx={{ fontSize: 17 }}>{target.title}</Typography>
          <Typography sx={{ fontSize: 14, '& b': { color: 'secondary.main', fontWeight: 500 } }}>
            {target.hardness !== null && target.price !== null ? (
              <>твёрдость <b>{decimal(target.hardness)}</b>, бревно <b>{euro(target.price)}</b></>
            ) : (
              target.hint
            )}
          </Typography>
          {target.fall && (
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: MOODS[target.mood] }}>{target.fall}</Typography>
          )}
        </Box>
      )}
    </Box>
  );
}
