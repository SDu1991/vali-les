import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import { SPECIES } from '../data/species.ts';
import { euro } from '../format.ts';
import { priceFactor } from '../game/systems/woods.ts';
import { wasteland } from '../game/world/plots.ts';
import { useGameStore } from '../store/gameStore.ts';
import { CardGrid, WoodSwatch } from './CardGrid.tsx';
import { GameDialog, Speech } from './GameDialog.tsx';

export function OrdersDialog() {
  const orders = useGameStore((s) => s.save.orders);
  return (
    <GameDialog title="Доска заказов">
      <Speech>Привези нужную породу на приёмку. Премия придёт сверх обычной цены. Сейчас за древесину дают {Math.round(priceFactor() * 100)}% от обычного{wasteland.count > 0 && ': цену сбивают пустоши'}.</Speech>
      <CardGrid>
        {orders.map((order, i) => {
          const { name, woodColor } = SPECIES[order.species]!;
          return (
            <Card key={i}>
              <CardContent>
                <Typography variant="h3" gutterBottom><WoodSwatch color={woodColor} />{name}</Typography>
                <Typography variant="body2" sx={{ mb: 1, '& b': { color: 'secondary.main' } }}>
                  Сдано {order.delivered} из {order.need}. Премия <b>{euro(order.bonus)}</b>
                </Typography>
                <LinearProgress
                  variant="determinate" color="secondary" aria-label="Выполнение заказа"
                  value={(order.delivered / order.need) * 100}
                />
              </CardContent>
            </Card>
          );
        })}
      </CardGrid>
    </GameDialog>
  );
}
