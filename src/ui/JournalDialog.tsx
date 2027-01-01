import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardMedia from '@mui/material/CardMedia';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { ARTIFACTS } from '../data/artifacts.ts';
import { ANIMALS, LEGENDS } from '../data/animals.ts';
import { FISH, waterName } from '../data/fish.ts';
import { FINDS } from '../data/finds.ts';
import { SP, SPECIES } from '../data/species.ts';
import { ZONE, ZONES } from '../data/zones.ts';
import { WORMS } from '../data/worms.ts';
import { decimal, euro } from '../format.ts';
import { currentLegend, legendZone } from '../game/systems/legends.ts';
import { HeroPanel } from './HeroPanel.tsx';
import type { SaveData } from '../store/save.ts';
import { useGameStore } from '../store/gameStore.ts';
import { CardGrid, Meters, WoodSwatch, compactCard } from './CardGrid.tsx';
import { ForestReport } from './ForestReport.tsx';
import { GameDialog, Speech } from './GameDialog.tsx';
import { StatGrid } from './StatGrid.tsx';

const TABS = ['Лес', 'Герой', 'Породы', 'Звери', 'Легенды', 'Рыбы', 'Червяки', 'Артефакты', 'Находки', 'Успехи'];

export function JournalDialog() {
  const save = useGameStore((s) => s.save);
  const [tab, setTab] = useState(0);
  return (
    <GameDialog title="Журнал лесоруба" tabs={{ labels: TABS, value: tab, onChange: setTab }}>
      {tab === 0 && <ForestReport save={save} />}
      {tab === 1 && <HeroPanel save={save} />}
      {tab === 2 && <SpeciesList save={save} />}
      {tab === 3 && <AnimalsList save={save} />}
      {tab === 4 && <LegendsList save={save} />}
      {tab === 5 && <FishList save={save} />}
      {tab === 6 && <WormsList save={save} />}
      {tab === 7 && <ArtifactsList save={save} />}
      {tab === 8 && <FindsList save={save} />}
      {tab === 9 && <StatGrid save={save} />}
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
        if (animal.legend) return null;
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

/** Легендарные звери: слухи, где искать, и побеждённые. */
function LegendsList({ save }: { save: SaveData }) {
  const images = useGameStore((s) => s.thumbnails);
  const now = currentLegend(save);
  return (
    <>
      <Speech>
        {now
          ? `${now.legend.rumour}. Ищи здесь: ${legendZone(now.species)}. Возьми ружьё, бинты и собаку.`
          : 'Сейчас в лесу тихо. Легенды выходят не каждый день и не больше одной сразу. Слух о новой появится здесь.'}
      </Speech>
      <CardGrid>
        {LEGENDS.map(({ kind, legend, species }) => {
          const killed = save.hunted[species] ?? 0;
          return save.seenAnimals[species] || killed ? (
            <Card key={kind.id} sx={{ ...compactCard, ...(now?.kind === kind && { outline: '2px solid', outlineColor: 'secondary.main' }) }}>
              <CardMedia component="img" image={images[`animal${species}`]} alt="" sx={{ height: 130, objectFit: 'contain', bgcolor: '#f6e8cc' }} />
              <CardContent>
                <Typography variant="h3" gutterBottom>{kind.name}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{kind.description}</Typography>
                <Typography variant="body2" sx={{ color: 'secondary.main', mt: 0.5 }}>{legend.power}.</Typography>
                <Typography variant="body2">
                  {legendZone(species)}. Здоровье: {kind.health}. {killed ? `Побед: ${killed}. ` : ''}Трофей «{legend.trophy}»: {euro(legend.price)}, только на продажу
                </Typography>
              </CardContent>
            </Card>
          ) : (
            <Unknown key={kind.id} title="Легенда, которой не верят" hint={`${legend.rumour}.`} />
          );
        })}
      </CardGrid>
    </>
  );
}

function FishList({ save }: { save: SaveData }) {
  const images = useGameStore((s) => s.thumbnails);
  return (
    <>
      <Speech>У каждого водоёма свои жители. Мелочь держится у берега, крупная рыба в омутах и на глубине.</Speech>
      <CardGrid>
        {FISH.map((fish) => {
          const caught = save.fishCaught[fish.id];
          const homes = fish.waters.map(waterName).join(', ');
          return caught ? (
            <Card key={fish.id} sx={compactCard}>
              <CardMedia component="img" image={images[`fish-${fish.id}`]} alt="" sx={{ height: 110, objectFit: 'contain', bgcolor: '#f6e8cc' }} />
              <CardContent>
                <Typography variant="h3" gutterBottom>{fish.name}</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>{fish.description}</Typography>
                <Typography variant="body2" sx={{ color: 'secondary.main', mt: 0.5 }}>Рекорд: {decimal(save.fishBest[fish.id] ?? 0)} кг. Поймано: {caught}</Typography>
                <Typography variant="body2">
                  Где: {homes}. Берёт на {fish.diet === 'hunter' ? 'блесну' : 'червя и хлеб'}, лучше {{ day: 'днём', night: 'ночью', dawn: 'на рассвете и закате' }[fish.active]}
                </Typography>
              </CardContent>
            </Card>
          ) : (
            <Unknown key={fish.id} title="Ещё не поймана" hint={`Водится тут: ${homes}`} />
          );
        })}
      </CardGrid>
    </>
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
              hint={find.place === 'cave' ? 'Водится в пещерах' : find.place === 'water' ? 'Лежит в ракушках на дне' : find.species === undefined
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
