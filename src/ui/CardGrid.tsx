import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { cssColor } from '../format.ts';

/** Сетка карточек: сама решает, сколько колонок помещается. */
export function CardGrid({ children }: { children: ReactNode }) {
  return (
    <Box
      sx={{
        display: 'grid', gap: 1.5,
        gridTemplateColumns: 'repeat(auto-fill, minmax(min(250px, 100%), 1fr))',
      }}
    >
      {children}
    </Box>
  );
}

export interface Meter {
  label: string;
  /** 0…1 */
  value: number;
}

/** Характеристики полосками. */
export function Meters({ items }: { items: Meter[] }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: '92px 1fr', gap: 0.6, alignItems: 'center' }}>
      {items.map(({ label, value }) => (
        <Box key={label} sx={{ display: 'contents' }}>
          <Typography variant="body2">{label}</Typography>
          <LinearProgress
            variant="determinate" color="secondary" aria-label={label}
            value={Math.min(100, Math.max(3, value * 100))}
          />
        </Box>
      ))}
    </Box>
  );
}

/** Квадратик цвета древесины. */
export function WoodSwatch({ color }: { color: number }) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block', width: 16, height: 16, borderRadius: '5px', mr: 1,
        verticalAlign: '-2px', bgcolor: cssColor(color),
      }}
    />
  );
}
