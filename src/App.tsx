import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { Suspense, lazy } from 'react';
import { theme } from './theme.ts';
import { LoadingScreen } from './ui/LoadingScreen.tsx';

/**
 * Игра загружается отдельным файлом: сначала быстро появляется экран загрузки,
 * а потом браузер выращивает лес. Шрифт ждём заранее, им подписаны вывески во дворе.
 */
const Game = lazy(async () => {
  await Promise.allSettled([
    document.fonts.load('40px "Russo One"', 'Лес'),
    document.fonts.load('40px "Rubik Variable"', 'Лес'),
  ]);
  return import('./Game.tsx');
});

export function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Suspense fallback={<LoadingScreen />}>
        <Game />
      </Suspense>
    </ThemeProvider>
  );
}
