import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { currentSeason, daysLeft, nextSeason } from '../game/systems/calendar.ts';
import { priceFactor } from '../game/systems/woods.ts';
import { wasteland } from '../game/world/plots.ts';
import type { SaveData } from '../store/save.ts';
import { CardGrid } from './CardGrid.tsx';
import { Speech } from './GameDialog.tsx';

const percent = (value: number): string => `${Math.round(value * 100)}%`;

/** Состояние леса: время года, пустоши, саженцы и цена древесины. */
export function ForestReport({ save }: { save: SaveData }) {
  const season = currentSeason();
  const growing = Object.values(save.woods.saplings);
  const closest = growing.reduce((best, { growth }) => Math.max(best, growth), 0);
  const { skill, supplies } = save;
  const cards: [title: string, value: string, note: string][] = [
    ['Время года', season.name, `${season.news}. До сезона «${nextSeason().name}» суток: ${daysLeft()}`],
    ['Цена древесины', percent(priceFactor()), 'Падает из-за пустошей, растёт от выращенных деревьев и зависит от сезона'],
    ['Пустоши', String(wasteland.count), wasteland.count ? 'На карте они рыжие. Посади там саженцы' : 'Лес цел. Так держать'],
    ['Саженцы растут', String(growing.length), growing.length ? `Самый большой вырос на ${percent(closest)}` : `В рюкзаке: ${supplies.sapling ?? 0}. Сажай их на пнях`],
    ['Выращено деревьев', String(skill.grown), `Всего посажено: ${skill.planted}`],
    ['Самое длинное домино', String(skill.domino), 'Подпили соседей заранее, и они упадут по цепочке'],
    ['Точно в тачку', String(skill.bullseye), 'Такие брёвна дороже в полтора раза'],
    ['Сплавлено брёвен', String(skill.rafted), 'Весной река сама везёт лес на приёмку'],
  ];
  return (
    <>
      <Speech>Лес всё помнит: и вырубку, и каждое посаженное дерево.</Speech>
      <CardGrid>
        {cards.map(([title, value, note]) => (
          <Card key={title}>
            <CardContent>
              <Typography variant="body2">{title}</Typography>
              <Typography variant="h2" sx={{ color: 'secondary.main', fontSize: 28 }}>{value}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>{note}</Typography>
            </CardContent>
          </Card>
        ))}
      </CardGrid>
    </>
  );
}
