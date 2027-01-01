import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CheckIcon from '@mui/icons-material/Check';
import LockIcon from '@mui/icons-material/Lock';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Suspense, lazy, useState, type ReactNode } from 'react';
import { CLOTHES, SLOT_NAMES, type Slot } from '../data/clothes.ts';
import { DOGS, dogKind } from '../data/dogs.ts';
import { SKINS, isSkinOpen, skin as skinOf, type SkinId } from '../data/skins.ts';
import { leaveDog, takeDog } from '../game/systems/dog.ts';
import { chooseSkin } from '../game/systems/session.ts';
import { changeClothes } from '../game/systems/survival.ts';
import { heroSays } from '../game/systems/voice.ts';
import type { SaveData } from '../store/save.ts';
import { colors } from '../theme.ts';

const HeroViewer = lazy(() => import('./HeroViewer.tsx').then(({ HeroViewer: view }) => ({ default: view })));

const SLOTS = Object.keys(SLOT_NAMES) as Slot[];

/** Вкладка «Герой»: персонаж в 3D, облики, одежда и собака. Закрытый облик можно примерить, но не надеть. */
export function HeroPanel({ save }: { save: SaveData }) {
  const [tried, setTried] = useState<SkinId>(save.skin);
  const shown = skinOf(tried);
  const open = isSkinOpen(tried, save);
  const mine = tried === save.skin;
  const dogs = DOGS.filter(({ id }) => save.dogs[id]);
  const owned = (slot: Slot) => CLOTHES.filter((item) => item.slot === slot && save.clothes[item.id]);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1.05fr) minmax(0, 1fr)' } }}>
      <Box sx={{ minWidth: 0 }}>
        <Suspense fallback={<Box sx={{ height: 'min(58vh, 430px)', minHeight: 230, borderRadius: '18px', bgcolor: '#e9d6ac' }} />}>
          <HeroViewer save={save} skin={tried} />
        </Suspense>
        <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary', mt: 0.75 }}>Поверни пальцем или мышью</Typography>
      </Box>
      <Stack spacing={2} sx={{ minWidth: 0 }}>
        <Box>
          <Typography variant="h3" gutterBottom>{shown.name}</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.25 }}>{shown.description}</Typography>
          <Box role="group" aria-label="Облики" sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(146px, 1fr))' }}>
            {SKINS.map(({ id, name, shirt, pants }) => {
              const locked = !isSkinOpen(id, save);
              return (
                <Button
                  key={id} variant={tried === id ? 'contained' : 'outlined'} color="secondary" aria-pressed={tried === id} onClick={() => setTried(id)}
                  sx={{ justifyContent: 'flex-start', gap: 0.75, px: 1, minHeight: 44, minWidth: 0, textAlign: 'left', lineHeight: 1.15 }}
                >
                  <Box sx={{ width: 20, height: 26, borderRadius: '6px', flexShrink: 0, background: `linear-gradient(${css(shirt.base)} 58%, ${css(pants)} 58%)`, border: '1px solid rgba(0,0,0,.25)' }} />
                  <Box component="span" sx={{ flex: 1, minWidth: 0 }}>{name}</Box>
                  {locked ? <LockIcon sx={{ fontSize: 16 }} /> : id === save.skin ? <CheckIcon sx={{ fontSize: 18 }} /> : null}
                </Button>
              );
            })}
          </Box>
          <Button variant="contained" fullWidth disabled={!open || mine} onClick={() => { chooseSkin(tried); heroSays('newSkin'); }} sx={{ mt: 1.25 }}>
            {mine ? 'Этот облик на тебе' : open ? 'Надеть облик' : shown.unlock!.hint}
          </Button>
        </Box>

        {SLOTS.map((slot) => (
          <Row key={slot} title={SLOT_NAMES[slot]} empty="Пока ничего. Одежда есть в лавке и в лесных избах">
            {owned(slot).map(({ id, name }) => (
              <Chip key={id} on={save.worn[slot] === id} onClick={() => changeClothes(id)}>{name}</Chip>
            ))}
          </Row>
        ))}
        <Row title="Собака" empty="Щенков продаёт Степаныч">
          {dogs.map(({ id, name }) => <Chip key={id} on={save.dog === id} onClick={() => (save.dog === id ? leaveDog() : takeDog(id))}>{name}</Chip>)}
        </Row>
        {save.dog && <Typography variant="body2" sx={{ color: 'text.secondary' }}>{dogKind(save.dog).talent}.</Typography>}
      </Stack>
    </Box>
  );
}

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

function Row({ title, empty, children }: { title: string; empty: string; children: ReactNode[] }) {
  return (
    <Box>
      <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>{title}</Typography>
      {children.length
        ? <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>{children}</Stack>
        : <Typography variant="body2" sx={{ color: 'text.secondary' }}>{empty}</Typography>}
    </Box>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      variant="outlined" aria-pressed={on} onClick={onClick} startIcon={on ? <CheckIcon /> : undefined}
      sx={{ minHeight: 44, borderColor: on ? 'secondary.main' : 'rgba(255,255,255,.25)', bgcolor: on ? colors.firLight : 'transparent', color: 'text.primary' }}
    >
      {children}
    </Button>
  );
}
