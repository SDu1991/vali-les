import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { ENDING } from '../data/voices.ts';
import { closeDialog } from '../game/systems/game.ts';
import { useGameStore } from '../store/gameStore.ts';
import { GameDialog, Speech } from './GameDialog.tsx';
import { useSpoken } from './useSpoken.ts';
import { StatGrid } from './StatGrid.tsx';

export function EndingDialog() {
  const save = useGameStore((s) => s.save);
  useSpoken('hero-ending-0');
  return (
    <GameDialog title="Дед-Дуб повержен">
      <Speech voice="hero-ending-0">{ENDING}</Speech>
      <StatGrid save={save} />
      <Box sx={{ textAlign: 'center', mt: 2 }}>
        <Button variant="contained" size="large" onClick={closeDialog}>Рубить дальше</Button>
      </Box>
    </GameDialog>
  );
}
