import FavoriteIcon from '@mui/icons-material/Favorite';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import InstallMobileIcon from '@mui/icons-material/InstallMobile';
import RecordVoiceOverIcon from '@mui/icons-material/RecordVoiceOver';
import VoiceOverOffIcon from '@mui/icons-material/VoiceOverOff';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import { play, restart, toggleSound, toggleSurvival, toggleVoice } from '../game/systems/game.ts';
import { useGameStore } from '../store/gameStore.ts';
import { colors } from '../theme.ts';
import { install, toggleFullscreen, useApp } from './installApp.ts';

const CONTROLS = [
  ['WASD', 'ходить'], ['Мышь', 'смотреть'], ['ЛКМ', 'рубить, можно держать'], ['E', 'действие'],
  ['ПКМ', 'прицел ружья'],
  ['Q', 'сменить инструмент'], ['R', 'наточить / заправить / зарядить'], ['Shift', 'бег'], ['Пробел', 'прыжок'],
  ['M', 'карта'], ['J', 'журнал'], ['I', 'рюкзак'],
  ['1', 'поесть'], ['2', 'попить'], ['3', 'лечиться'], ['Esc', 'пауза'],
] as const;

export function MainMenu() {
  const touch = useGameStore((s) => s.touch);
  const app = useApp();
  const survival = useGameStore((s) => s.save.survival);
  const muted = useGameStore((s) => s.save.muted);
  const voice = useGameStore((s) => s.save.voice);
  const started = useGameStore((s) => s.save.stats.seconds > 5);

  return (
    <Stack
      spacing={2}
      sx={{
        position: 'fixed', inset: 0, justifyContent: 'flex-end', alignItems: 'flex-start',
        px: 'max(20px, 5vw)', pt: 3, overflowY: 'auto', touchAction: 'pan-y',
        '& > :first-of-type': { mt: 'auto' }, pb: 'calc(30px + env(safe-area-inset-bottom, 0px))',
        background:
          'linear-gradient(0deg, rgba(43,70,60,.92), rgba(43,70,60,.45) 42%, transparent 75%)',
      }}
    >
      <Typography
        variant="h1"
        sx={{ fontSize: 'clamp(44px, min(13vw, 21vh), 128px)', textShadow: `0 5px 0 ${colors.saw}` }}
      >
        Вали лес!
      </Typography>
      <Typography sx={{ maxWidth: '34em', fontSize: 17 }}>
        Старый топор, пустой карман и живой лес до горизонта. Решай, куда упадёт дерево, запускай домино,
        сажай новое и узнай, что же строит дед Савелий.
      </Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button variant="contained" size="large" onClick={play}>
          {started ? 'Продолжить' : 'Играть'}
        </Button>
        <Button
          variant="contained" size="large" onClick={toggleSound}
          startIcon={muted ? <VolumeOffIcon /> : <VolumeUpIcon />}
          sx={secondaryButton}
        >
          {muted ? 'Звук выключен' : 'Звук включён'}
        </Button>
        <Button
          variant="contained" size="large" onClick={toggleVoice} aria-pressed={voice}
          startIcon={voice ? <RecordVoiceOverIcon /> : <VoiceOverOffIcon />}
          sx={secondaryButton}
        >
          {voice ? 'Озвучка включена' : 'Озвучка выключена'}
        </Button>
        <Button variant="contained" size="large" onClick={toggleSurvival} startIcon={<FavoriteIcon />} sx={secondaryButton}>
          {survival ? 'Выживание включено' : 'Спокойный режим'}
        </Button>
        {touch && app.canFullscreen && (
          <Button
            variant="contained" size="large" onClick={toggleFullscreen} sx={secondaryButton}
            startIcon={app.isFullscreen ? <FullscreenExitIcon /> : <FullscreenIcon />}
          >
            {app.isFullscreen ? 'Обычный экран' : 'Во весь экран'}
          </Button>
        )}
        {app.canInstall && (
          <Button variant="contained" size="large" onClick={() => void install()} startIcon={<InstallMobileIcon />} sx={secondaryButton}>
            Установить игру
          </Button>
        )}
        {started && <RestartButton />}
      </Stack>
      {touch && app.appleHint && (
        <Typography variant="body2">
          Чтобы играть как в приложении: «Поделиться», потом «На экран Домой».
        </Typography>
      )}
      {!touch && (
        <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.5 }}>
          {CONTROLS.map(([key, meaning]) => (
            <Typography key={key} variant="body2">
              <Box component="b" sx={{ color: 'secondary.main' }}>{key}</Box> {meaning}
            </Typography>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

const secondaryButton = {
  bgcolor: colors.firLight, color: 'text.primary', '&:hover': { bgcolor: '#48705f' },
};

/** Стирает игру только со второго нажатия, чтобы не потерять прогресс случайно. */
function RestartButton() {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 3000);
    return () => clearTimeout(timer);
  }, [asking]);

  return (
    <Button
      variant="contained" size="large" sx={secondaryButton}
      onClick={() => (asking ? restart() : setAsking(true))}
    >
      {asking ? 'Точно стереть всё?' : 'Начать заново'}
    </Button>
  );
}
