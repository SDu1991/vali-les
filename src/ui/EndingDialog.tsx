import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import { closeDialog } from '../game/systems/game.ts';
import { useGameStore } from '../store/gameStore.ts';
import { GameDialog, Speech } from './GameDialog.tsx';
import { StatGrid } from './StatGrid.tsx';

export function EndingDialog() {
  const save = useGameStore((s) => s.save);
  return (
    <GameDialog title="Дед-Дуб повержен">
      <Speech>
        Дед-Дуб прожил тысячу лет и свалился с достоинством. Его золотой жёлудь ты посадил
        во дворе у костра: росток уже видно. Лет через тысячу кто-нибудь придёт к нему с пилой.
      </Speech>
      <StatGrid save={save} />
      <Box sx={{ textAlign: 'center', mt: 2 }}>
        <Button variant="contained" size="large" onClick={closeDialog}>Рубить дальше</Button>
      </Box>
    </GameDialog>
  );
}
