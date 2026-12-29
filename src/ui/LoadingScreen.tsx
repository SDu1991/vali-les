import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

export function LoadingScreen() {
  return (
    <Stack
      spacing={1}
      sx={{
        position: 'fixed', inset: 0, zIndex: 10, bgcolor: 'background.default',
        alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Typography variant="h1" sx={{ fontSize: 44 }}>Вали лес!</Typography>
      <Typography>Сажаем деревья…</Typography>
    </Stack>
  );
}
