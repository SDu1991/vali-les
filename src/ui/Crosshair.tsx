import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useEffect, useRef } from 'react';
import { decimal, euro } from '../format.ts';
import { useFrameStore, useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';

const RADIUS = 22;
const LENGTH = 2 * Math.PI * RADIUS;

/** Прицел с кольцом: оно заполняется, пока рубишь. Под ним название породы. */
export function Crosshair() {
  const riding = useGameStore((s) => s.hud.riding);
  const target = useGameStore((s) => s.target);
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
        {target && <circle cx={27} cy={27} r={RADIUS} stroke="rgba(16,35,28,.55)" />}
        <circle
          ref={ring} cx={27} cy={27} r={RADIUS} stroke={colors.saw} strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH} transform="rotate(-90 27 27)"
        />
      </svg>
      {target && (
        <Box
          sx={{
            position: 'absolute', top: 38, left: 0, transform: 'translateX(-50%)',
            bgcolor: colors.glass, borderRadius: 1, px: 1.6, py: 0.8,
            textAlign: 'center', whiteSpace: 'nowrap',
          }}
        >
          <Typography variant="h3" sx={{ fontSize: 17 }}>{target.title}</Typography>
          <Typography sx={{ fontSize: 14, '& b': { color: 'secondary.main', fontWeight: 500 } }}>
            {target.hardness !== null && target.price !== null ? (
              <>твёрдость <b>{decimal(target.hardness)}</b>, бревно <b>{euro(target.price)}</b></>
            ) : (
              'режь по оранжевой метке'
            )}
          </Typography>
        </Box>
      )}
    </Box>
  );
}
