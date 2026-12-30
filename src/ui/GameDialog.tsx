import CloseIcon from '@mui/icons-material/Close';
import ReplayIcon from '@mui/icons-material/Replay';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { closeDialog } from '../game/systems/game.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';
import { sayNow } from './useSpoken.ts';

interface GameDialogProps {
  title: string;
  /** Что показать справа от заголовка, например деньги. */
  aside?: string;
  tabs?: { labels: string[]; value: number; onChange: (value: number) => void };
  children: ReactNode;
}

/** Общая рамка всех окон: заголовок, вкладки и кнопка «закрыть». */
export function GameDialog({ title, aside, tabs, children }: GameDialogProps) {
  return (
    <Dialog
      open onClose={closeDialog} fullWidth maxWidth="md"
      slotProps={{
        paper: {
          sx: {
            m: 1.25, borderRadius: '20px', width: 'calc(100% - 20px)', maxHeight: 'calc(100% - 20px)',
            // На телефоне окно занимает весь экран: так помещается больше, а вырез камеры ничего не закрывает.
            '@media (max-width: 600px), (max-height: 500px)': {
              m: 0, width: '100%', maxWidth: 'none', height: '100%', maxHeight: '100%', borderRadius: 0,
              pt: 'env(safe-area-inset-top, 0px)', pb: 'env(safe-area-inset-bottom, 0px)',
              pl: 'env(safe-area-inset-left, 0px)', pr: 'env(safe-area-inset-right, 0px)',
            },
          },
        },
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', px: 2.25, pt: 2, pb: 1, '@media (max-height: 500px)': { pt: 1, pb: 0.5 } }}>
        <Typography variant="h2" sx={{ flex: 1 }}>{title}</Typography>
        {aside && <Typography variant="h3" sx={{ color: 'secondary.main', whiteSpace: 'nowrap' }}>{aside}</Typography>}
        <IconButton aria-label="Закрыть" onClick={closeDialog} sx={{ bgcolor: colors.firLight, width: 44, height: 44 }}>
          <CloseIcon />
        </IconButton>
      </Stack>
      {tabs && (
        <Tabs
          value={tabs.value} onChange={(_, value: number) => tabs.onChange(value)}
          variant="scrollable" allowScrollButtonsMobile sx={{ px: 1, minHeight: 48 }}
        >
          {tabs.labels.map((label) => <Tab key={label} label={label} />)}
        </Tabs>
      )}
      <DialogContent sx={{ px: 2.25, pt: '16px !important', pb: 2.5 }}>{children}</DialogContent>
    </Dialog>
  );
}

/** Реплика или пояснение на светлой плашке. voice: имя записи, если её можно послушать ещё раз. */
export function Speech({ children, voice }: { children: ReactNode; voice?: string }) {
  const canReplay = useGameStore((s) => s.save.voice && !s.save.muted) && voice;
  return (
    <Paper sx={{ bgcolor: colors.birch, color: '#3b4a42', px: 2, py: 1.4, mb: 1.75, borderRadius: '14px', display: 'flex', alignItems: 'center', gap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
      {canReplay && (
        <IconButton aria-label="Послушать ещё раз" onClick={() => sayNow(voice)} sx={{ color: 'inherit', width: 44, height: 44, m: -1 }}>
          <ReplayIcon />
        </IconButton>
      )}
    </Paper>
  );
}
