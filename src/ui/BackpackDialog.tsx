import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CardMedia from '@mui/material/CardMedia';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useState, type ReactNode } from 'react';
import { CLOTHES, clothesEffect } from '../data/clothes.ts';
import { BAGS } from '../data/gear.ts';
import { SPECIES } from '../data/species.ts';
import { CAMPFIRE, FLASK_SIPS, SUPPLIES } from '../data/survival.ts';
import { euro } from '../format.ts';
import { closeDialog } from '../game/systems/game.ts';
import { campfireProblem, changeClothes, drinkFlask, effectText, makeCampfireHere, useSupply as consume } from '../game/systems/survival.ts';
import { cargoWeight, type SaveData } from '../store/save.ts';
import { useGameStore } from '../store/gameStore.ts';
import { CardGrid, WoodSwatch } from './CardGrid.tsx';
import { GameDialog, Speech } from './GameDialog.tsx';

/** Рюкзак: припасы, фляга, костёр и брёвна. */
export function BackpackDialog() {
  const save = useGameStore((s) => s.save);
  const [tab, setTab] = useState(0);
  return (
    <GameDialog title="Рюкзак" tabs={{ labels: ['Припасы', 'Одежда', 'Брёвна'], value: tab, onChange: setTab }}>
      {tab === 0 ? <Supplies save={save} /> : tab === 1 ? <Wardrobe save={save} /> : <Logs save={save} />}
    </GameDialog>
  );
}

function Supplies({ save }: { save: SaveData }) {
  const mine = SUPPLIES.filter(({ id }) => save.supplies[id]);
  const { sips, dirty } = save.flask;
  const size = save.gear.flask ? FLASK_SIPS.big : FLASK_SIPS.small;
  const problem = campfireProblem();
  return (
    <CardGrid>
      <Item
        image="flask" title={`Фляга: ${sips} из ${size}`}
        text={
          !sips ? 'Пусто. Набери воды в колодце или в болоте.'
          : dirty ? 'Болотная вода. Вскипяти её на костре, иначе можно отравиться.'
          : 'Чистая вода.'
        }
        button={{ label: 'Сделать глоток', disabled: !sips, onClick: drinkFlask }}
      />
      <Item
        image="matches" title="Костёр"
        text={`Согреет, отпугнёт волков и пожарит мясо. Нужны спичка и ${CAMPFIRE.sticks} ветки.`}
        button={{
          label: problem ?? 'Развести здесь', disabled: problem !== null,
          onClick() {
            closeDialog();
            makeCampfireHere();
          },
        }}
      />
      {mine.map((item) => (
        <Item
          key={item.id} image={item.id} title={`${item.name}: ${save.supplies[item.id]}`}
          text={item.description} effect={effectText(item.id)}
          button={item.verb ? { label: item.verb, onClick: () => consume(item.id) } : undefined}
        />
      ))}
    </CardGrid>
  );
}

/** Гардероб: по одной вещи на тело, голову и руки. */
function Wardrobe({ save }: { save: SaveData }) {
  const mine = CLOTHES.filter(({ id }) => save.clothes[id]);
  return (
    <>
      <Speech>
        {mine.length
          ? 'Надеть можно по одной вещи на тело, голову и руки.'
          : 'Пока только рубашка. Одежда продаётся в лавке, а кое-что лежит в лесных избах.'}
      </Speech>
      <CardGrid>
        {mine.map((item) => {
          const isOn = save.worn[item.slot] === item.id;
          return (
            <Item
              key={item.id} image={item.id} title={isOn ? `${item.name} (надето)` : item.name}
              text={item.description} effect={clothesEffect(item)}
              button={{ label: isOn ? 'Снять' : 'Надеть', onClick: () => changeClothes(item.id) }}
            />
          );
        })}
      </CardGrid>
    </>
  );
}

interface ItemProps {
  image: string;
  title: string;
  text: string;
  effect?: string;
  button?: { label: string; disabled?: boolean; onClick: () => void };
}

function Item({ image, title, text, effect, button }: ItemProps): ReactNode {
  const picture = useGameStore((s) => s.thumbnails[image]);
  return (
    <Card sx={{ display: 'flex', flexDirection: 'column' }}>
      {picture && <CardMedia component="img" image={picture} alt="" sx={{ height: 84, objectFit: 'contain', bgcolor: '#f6e8cc' }} />}
      <CardContent sx={{ flex: 1, pb: 0.5 }}>
        <Typography variant="h3" gutterBottom>{title}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{text}</Typography>
        {effect && <Typography variant="body2" sx={{ color: 'secondary.main', mt: 0.5 }}>{effect}</Typography>}
      </CardContent>
      {button && (
        <CardActions sx={{ p: 1.5 }}>
          <Button variant="contained" fullWidth disabled={button.disabled} onClick={button.onClick}>{button.label}</Button>
        </CardActions>
      )}
    </Card>
  );
}

function Logs({ save }: { save: SaveData }) {
  const stacks = Object.entries(save.inventory);
  return (
    <>
      <Speech>
        {stacks.length
          ? `Несёшь ${cargoWeight(save.inventory)} из ${BAGS[save.bag]!.capacity} кг. Продать можно на приёмке.`
          : 'Брёвен пока нет. Свали дерево и распили его по оранжевым меткам.'}
      </Speech>
      <Stack spacing={1}>
        {stacks.map(([species, { count, weight, price }]) => (
          <Card key={species}>
            <CardContent sx={{ display: 'flex', justifyContent: 'space-between', py: '12px !important' }}>
              <Typography>
                <WoodSwatch color={SPECIES[Number(species)]!.woodColor} />{SPECIES[Number(species)]!.name}: {count}
              </Typography>
              <Typography sx={{ color: 'secondary.main' }}>{Math.round(weight)} кг, {euro(price)}</Typography>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </>
  );
}
