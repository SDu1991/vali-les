import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import { FISH } from '../data/fish.ts';
import { ANIMALS, LEGENDS } from '../data/animals.ts';
import { FINDS } from '../data/finds.ts';
import { SPECIES } from '../data/species.ts';
import { euro, playTime } from '../format.ts';
import type { SaveData } from '../store/save.ts';
import { CardGrid } from './CardGrid.tsx';

export function StatGrid({ save }: { save: SaveData }) {
  const { stats, felled, finds, seenAnimals } = save;
  const rows: [label: string, value: string | number][] = [
    ['Свалено деревьев', stats.trees],
    ['Продано брёвен', stats.sold],
    ['Заработано', euro(stats.earned)],
    ['Время в лесу', playTime(stats.seconds)],
    ['Пород в журнале', `${Object.keys(felled).length} из ${SPECIES.length}`],
    ['Встречено зверей', `${Object.keys(seenAnimals).filter((i) => !ANIMALS[Number(i)]?.legend).length} из ${ANIMALS.length - LEGENDS.length}`],
    ['Добыто зверей', Object.values(save.hunted).reduce((sum, n) => sum + n, 0)],
    ['Поймано рыбы', stats.fish],
    ['Видов рыбы', `${Object.keys(save.fishCaught).length} из ${FISH.length}`],
    ['Легенд повержено', `${Object.keys(save.legendsDown).length} из ${LEGENDS.length}`],
    ['Сломано вещей', save.broken],
    ['Находок', `${Object.keys(finds).length} из ${FINDS.length}`],
  ];
  return (
    <CardGrid>
      {rows.map(([label, value]) => (
        <Card key={label}>
          <CardContent>
            <Typography variant="body2">{label}</Typography>
            <Typography variant="h2" sx={{ color: 'secondary.main', fontSize: 28 }}>{value}</Typography>
          </CardContent>
        </Card>
      ))}
    </CardGrid>
  );
}
