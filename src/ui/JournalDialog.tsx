import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardMedia from '@mui/material/CardMedia';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { ARTIFACTS } from '../data/artifacts.ts';
import { ANIMALS } from '../data/animals.ts';
import { FINDS } from '../data/finds.ts';
import { SP, SPECIES } from '../data/species.ts';
import { ZONE, ZONES } from '../data/zones.ts';
import { WORMS } from '../data/worms.ts';
import { euro } from '../format.ts';
import type { SaveData } from '../store/save.ts';
import { useGameStore } from '../store/gameStore.ts';
import { CardGrid, Meters, WoodSwatch, compactCard } from './CardGrid.tsx';
import { ForestReport } from './ForestReport.tsx';
import { GameDialog, Speech } from './GameDialog.tsx';
import { StatGrid } from './StatGrid.tsx';

const TABS = ['Лес', 'Породы', 'Звери', 'Червяки', 'Артефакты', 'Находки', 'Успехи'];

export function JournalDialog() {
  const save = useGameStore((s) => s.save);
  const [tab, setTab] = useState(0);
  return (
    <GameDialog title="Журнал лесоруба" tabs={{ labels: TABS, value: tab, onChange: setTab }}>
      {tab === 0 && <ForestReport save={save} />}
      {tab === 1 && <SpeciesList save={save} />}
      {tab === 2 && <AnimalsList save={save} />}
      {tab === 3 && <WormsList save={save} />}
      {tab === 4 && <ArtifactsList save={save} />}
      {tab === 5 && <FindsList save={save} />}
      {tab === 6 && <StatGrid save={save} />}
    </GameDialog>
  );
}

/** Порода известна, если её рубили или побывали в лесу, где она растёт. */
function isKnown(species: number, save: SaveData): boolean {
  if (save.felled[species]) return true;
  if (species === SP.grandpa) return Boolean(save.seenZones[ZONE.grandpa]);
  return ZONES.some((zone, i) => save.seenZones[i] && zone.mix.some(([s]) => s === species));
}

function SpeciesList({ save }: { save: SaveData }) {
  return (
    <CardGrid>
      {SPECIES.map((sp, i) =>
        isKnown(i, save) ? (
          <Card key={sp.id}>
            <CardContent>
              <Stack spacing={1}>
                <Typography variant="h3"><WoodSwatch color={sp.woodColor} />{sp.name}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{sp.description}</Typography>
                <Meters
                  items={[
                    { label: 'Твёрдость', value: Math.sqrt(sp.hardness / 10) },
                    { label: 'Цена', value: Math.sqrt(sp.logPrice / 230) },
                  ]}
                />
                <Typography variant="body2">
                  Бревно: {euro(sp.logPrice)}, {sp.logWeight} кг. Свалено: {save.felled[i] ?? 0}
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        ) : (
          <Unknown key={sp.id} title="Неизвестная порода"
            hint={i === SP.moonBirch ? 'В диком лесу её нет. Говорят, вырастает из саженца.' : 'Растёт где-то в неразведанном лесу.'} />
        ),
      )}
    </CardGrid>
  );
}

function AnimalsList({ save }: { save: SaveData }) {
  const images = useGameStore((s) => s.thumbnails);
  return (
    <CardGrid>
      {ANIMALS.map((animal, i) => {
        const homes = animal.homes.map(([zone]) => ZONES[zone]!.name).join(', ');
        return save.seenAnimals[i] ? (
          <Card key={animal.id} sx={compactCard}>
            <CardMedia
              component="img" image={images[`animal${i}`]} alt=""
              sx={{ height: 120, objectFit: 'contain', bgcolor: '#f6e8cc' }}
            />
            <CardContent>
              <Typography variant="h3" gutterBottom>{animal.name}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>{animal.description}</Typography>
              <Typography variant="body2">
                Живёт: {homes}{save.hunted[i] ? `. Добыто: ${save.hunted[i]}` : ''}
              </Typography>
            </CardContent>
          </Card>
        ) : (
          <Unknown key={animal.id} title="Незнакомый зверь" hint={`Следы ведут сюда: ${homes}`} />
        );
      })}
    </CardGrid>
  );
}

function WormsList({ save }: { save: SaveData }) {
  const images = useGameStore((s) => s.thumbnails);
  return (
    <>
      <Speech>Червяки живут в пещерах под Каменным поясом. Съедобен ли каждый, узнаешь, только когда попробуешь.</Speech>
      <CardGrid>
        {WORMS.map(({ id, name, description, verdict, edible, treasure }) =>
          save.worms[id] ? (
            <Card key={id} sx={compactCard}>
              <CardMedia component="img" image={images[id]} alt="" sx={{ height: 110, objectFit: 'contain', bgcolor: '#f6e8cc' }} />
              <CardContent>
                <Typography variant="h3" gutterBottom>{name}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{description}</Typography>
                <Typography variant="body2" sx={{ mt: 0.5, color: save.tasted[id] && edible ? 'success.main' : 'secondary.main' }}>
                  {save.tasted[id] || treasure ? verdict : 'Съедобный ли? Пока не пробовал'}
                </Typography>
                <Typography variant="body2">Поймано: {save.worms[id]}</Typography>
              </CardContent>
            </Card>
          ) : (
            <Unknown key={id} title="Неизвестный червяк" hint="Ползает где-то в пещерах." />
          ),
        )}
      </CardGrid>
    </>
  );
}

function ArtifactsList({ save }: { save: SaveData }) {
  const images = useGameStore((s) => s.thumbnails);
  return (
    <>
      <Speech>Артефакты лежат в сундуках изб, вышек и пещер. Они действуют всегда, надевать их не нужно.</Speech>
      <CardGrid>
        {ARTIFACTS.map(({ id, name, effect, description, hint }) =>
          save.artifacts[id] ? (
            <Card key={id} sx={compactCard}>
              <CardMedia component="img" image={images[id]} alt="" sx={{ height: 110, objectFit: 'contain', bgcolor: '#f6e8cc' }} />
              <CardContent>
                <Typography variant="h3" gutterBottom>{name}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{description}</Typography>
                <Typography variant="body2" sx={{ color: 'secondary.main', mt: 0.5 }}>{effect}</Typography>
              </CardContent>
            </Card>
          ) : (
            <Unknown key={id} title="Неизвестный артефакт" hint={`Где искать: ${hint.toLowerCase()}`} />
          ),
        )}
      </CardGrid>
    </>
  );
}

function FindsList({ save }: { save: SaveData }) {
  return (
    <>
      <Speech>Находки прячутся в стволах. Некоторые попадаются только в своей породе.</Speech>
      <CardGrid>
        {FINDS.map((find, i) =>
          save.finds[i] ? (
            <Card key={find.name}>
              <CardContent>
                <Typography variant="h3" gutterBottom>{find.name}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{find.description}</Typography>
                <Typography variant="body2">Нашёл: {save.finds[i]}. Цена {euro(find.price)}</Typography>
              </CardContent>
            </Card>
          ) : (
            <Unknown
              key={find.name} title="Не найдено"
              hint={find.place === 'cave' ? 'Водится в пещерах' : find.species === undefined
                ? 'Может быть в любом дереве'
                : `Подсказка: ${SPECIES[find.species]!.name.toLowerCase()}`}
            />
          ),
        )}
      </CardGrid>
    </>
  );
}

function Unknown({ title, hint }: { title: string; hint: string }) {
  return (
    <Card sx={{ opacity: 0.55 }}>
      <CardContent>
        <Typography variant="h3" gutterBottom>{title}</Typography>
        <Typography variant="body2">{hint}</Typography>
      </CardContent>
    </Card>
  );
}
