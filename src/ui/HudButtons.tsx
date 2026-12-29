import BackpackIcon from '@mui/icons-material/Backpack';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import PauseIcon from '@mui/icons-material/Pause';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import type { ReactNode } from 'react';
import { openDialog, pause } from '../game/systems/game.ts';
import { colors } from '../theme.ts';

/** Рюкзак, журнал и пауза. */
export function MenuButtons() {
  return (
    <Stack direction="row" spacing={0.75}>
      <HudButton label="Рюкзак" onClick={() => openDialog('backpack')}><BackpackIcon /></HudButton>
      <HudButton label="Журнал" onClick={() => openDialog('journal')}><MenuBookIcon /></HudButton>
      <HudButton label="Пауза" onClick={pause}><PauseIcon /></HudButton>
    </Stack>
  );
}

function HudButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <IconButton
      aria-label={label} onClick={onClick} tabIndex={-1}
      sx={{ bgcolor: colors.glass, borderRadius: 1, width: 44, height: 44, '&:hover': { bgcolor: colors.firLight } }}
    >
      {children}
    </IconButton>
  );
}
