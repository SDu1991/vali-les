import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActions from '@mui/material/CardActions';
import CardContent from '@mui/material/CardContent';
import CardMedia from '@mui/material/CardMedia';
import Typography from '@mui/material/Typography';
import { useState } from 'react';
import { CLOTHES, SLOT_NAMES, clothesEffect } from '../data/clothes.ts';
import { BAGS, GEAR, VEHICLES, type Gear } from '../data/gear.ts';
import { SPEAKER_NAMES, VOICE_LINES, voiceLine } from '../data/voices.ts';
import { DOGS } from '../data/dogs.ts';
import { takeDog } from '../game/systems/dog.ts';
import { RODS } from '../data/fishing.ts';
import { SUPPLIES } from '../data/survival.ts';
import { AXES, SAWS } from '../data/tools.ts';
import { euro } from '../format.ts';
import { pick } from '../game/core/math.ts';
import { buy, itemPrice, type ShopItem } from '../game/systems/economy.ts';
import type { SaveData } from '../store/save.ts';
import { useGameStore } from '../store/gameStore.ts';
import { CardGrid, Meters, compactCard, type Meter } from './CardGrid.tsx';
import { useSpoken } from './useSpoken.ts';
import { purchaseLine } from '../game/systems/heroTalk.ts';
import { GameDialog, Speech } from './GameDialog.tsx';

const TABS = ['Топоры', 'Бензопилы', 'Снаряжение', 'Одежда', 'Припасы', 'Рыбалка', 'Собаки', 'Техника'];

interface Product {
  item: ShopItem;
  /** Имя картинки из game/models/thumbnails.ts. */
  image: string;
  name: string;
  description: string;
  meters?: Meter[];
  /** Почему купить нельзя: уже есть или сначала нужно что-то другое. */
  owned?: string;
  /** Уже куплено, но можно выбрать. */
  use?: { label: string; run: () => void };
  blocked?: string;
}

const lastAxe = AXES.at(-1)!;
const lastSaw = SAWS.at(-1)!;

function axeProducts(save: SaveData): Product[] {
  return AXES.map((axe, level) => ({
    item: { kind: 'axe', level }, image: `axe${level}`, name: axe.name, description: axe.description,
    meters: [
      { label: 'Сила', value: axe.power / lastAxe.power },
      { label: 'Скорость', value: (0.75 - axe.swingTime) / 0.28 },
      { label: 'Стойкость', value: 0.45 / axe.wear },
    ],
    owned: level === save.axe ? 'Твой топор' : level < save.axe ? 'Уже есть лучше' : undefined,
  }));
}

function sawProducts(save: SaveData): Product[] {
  return SAWS.map((saw, i) => {
    const level = i + 1;
    return {
      item: { kind: 'saw', level }, image: `saw${level}`, name: saw.name, description: saw.description,
      meters: [
        { label: 'Мощность', value: Math.sqrt(saw.power / lastSaw.power) },
        { label: `Бак, ${saw.tank} с`, value: saw.tank / lastSaw.tank },
      ],
      owned: level === save.saw ? 'Твоя пила' : level < save.saw ? 'Уже есть лучше' : undefined,
    };
  });
}

function rodProducts(save: SaveData): Product[] {
  const last = RODS.at(-1)!;
  return RODS.map((rod, i) => ({
    item: { kind: 'rod', level: i + 1 }, image: `rod${i + 1}`, name: rod.name, description: rod.description,
    meters: [
      { label: 'Леска', value: Math.sqrt(rod.strength / last.strength) },
      { label: 'Заброс', value: rod.reach / last.reach },
      { label: 'Подмотка', value: rod.reel / last.reel },
    ],
    owned: i + 1 === save.rod ? 'Твоя удочка' : i + 1 < save.rod ? 'Уже есть лучше' : undefined,
  }));
}

function dogProducts(save: SaveData): Product[] {
  const strongest = DOGS.at(-1)!;
  return DOGS.map((dog) => ({
    item: { kind: 'dog', id: dog.id }, image: `dog-${dog.id}`, name: dog.name, description: `${dog.description} ${dog.talent}.`,
    meters: [
      { label: 'Сила', value: dog.damage / strongest.damage },
      { label: 'Здоровье', value: dog.health / strongest.health },
      { label: 'Скорость', value: (dog.speed - 6) / 4.5 },
      { label: 'Чутьё', value: dog.sense / 46 },
    ],
    ...(save.dogs[dog.id] && (save.dog === dog.id ? { owned: 'Идёт с тобой' } : { use: { label: 'Взять с собой', run: () => takeDog(dog.id) } })),
  }));
}

function gearProduct(gear: Gear, save: SaveData): Product {
  const { requires } = gear;
  const ready = !requires || (requires.item === 'saw' ? save.saw > 0 : save.gear[requires.item]);
  return {
    item: { kind: 'gear', id: gear.id }, image: gear.id, name: gear.name,
    description: gear.description,
    owned: save.gear[gear.id] ? 'Куплено' : undefined,
    blocked: ready ? undefined : requires!.hint,
  };
}

function bagProducts(save: SaveData): Product[] {
  const level = save.bag + 1;
  const bag = BAGS[level];
  if (!bag) return [];
  return [{
    item: { kind: 'bag', level }, image: `bag${level}`, name: bag.name,
    description: `Унесёшь ${bag.capacity} кг вместо ${BAGS[save.bag]!.capacity}.`,
  }];
}

function clothesProducts(save: SaveData): Product[] {
  return CLOTHES.filter((item) => item.price).map((item) => ({
    item: { kind: 'clothes', id: item.id }, image: item.id, name: item.name,
    description: `${item.description} ${SLOT_NAMES[item.slot]}: ${clothesEffect(item)}.`,
    owned: save.clothes[item.id] ? 'Куплено' : undefined,
  }));
}

function supplyProducts(save: SaveData): Product[] {
  return SUPPLIES.filter((item) => item.price).map((item) => ({
    item: { kind: 'supply', id: item.id }, image: item.id,
    name: item.pack ? `${item.name}, ${item.pack} шт.` : item.name,
    description: `${item.description} В рюкзаке: ${save.supplies[item.id] ?? 0}.`,
  }));
}

function productsFor(tab: number, save: SaveData): Product[] {
  if (tab === 0) return axeProducts(save);
  if (tab === 1) return sawProducts(save);
  if (tab === 2) return [...bagProducts(save), ...GEAR.filter(({ id }) => id !== 'mask').map((g) => gearProduct(g, save))];
  if (tab === 3) return clothesProducts(save);
  if (tab === 4) return supplyProducts(save).filter(({ image }) => image !== 'earthworm');
  if (tab === 5) return [...rodProducts(save), ...supplyProducts(save).filter(({ image }) => image === 'earthworm' || image === 'bread'), gearProduct(GEAR.find(({ id }) => id === 'mask')!, save)];
  if (tab === 6) return dogProducts(save);
  return VEHICLES.map((v) => gearProduct(v, save));
}

/** Случайная реплика из набора, например «stepanych-line». */
const oneOf = (set: string): string => pick(VOICE_LINES.filter(({ id }) => id.replace(/-\d+$/, '') === set)).id;

export function ShopDialog() {
  const save = useGameStore((s) => s.save);
  const [tab, setTab] = useState(0);
  const [voice, setVoice] = useState(() =>
    !save.saw && save.money >= SAWS[0]!.price ? 'stepanych-rich-0' : oneOf('stepanych-line'),
  );
  const [turn, setTurn] = useState(0);
  useSpoken(voice, turn);
  const { who, text } = voiceLine(voice)!;
  // О большой покупке говорит сам герой, о мелочи Степаныч.
  const handleBuy = (item: ShopItem): void => {
    if (!buy(item)) return;
    const event = purchaseLine(item);
    setVoice(oneOf(event ? `hero-${event}` : 'stepanych-sold'));
    setTurn(turn + 1);
  };

  return (
    <GameDialog
      title="Лесная лавка" aside={euro(save.money)}
      tabs={{ labels: TABS, value: tab, onChange: setTab }}
    >
      <Speech voice={voice}>{who === 'hero' ? 'Ты' : SPEAKER_NAMES[who]}: «{text}»</Speech>
      <CardGrid>
        {productsFor(tab, save).map((product) => (
          <ProductCard key={product.image} product={product} money={save.money} onBuy={handleBuy} />
        ))}
      </CardGrid>
    </GameDialog>
  );
}

interface ProductCardProps {
  product: Product;
  money: number;
  onBuy: (item: ShopItem) => void;
}

function ProductCard({ product, money, onBuy }: ProductCardProps) {
  const image = useGameStore((s) => s.thumbnails[product.image]);
  const missing = itemPrice(product.item) - money;
  return (
    <Card sx={compactCard}>
      {image && <CardMedia component="img" image={image} alt="" sx={{ height: 112, objectFit: 'contain', bgcolor: '#f6e8cc' }} />}
      <CardContent sx={{ flex: 1, pb: 0.5 }}>
        <Typography variant="h3" gutterBottom>{product.name}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>{product.description}</Typography>
        {product.meters && <Meters items={product.meters} />}
      </CardContent>
      <CardActions sx={{ p: 1.5 }}>
        {product.owned ? (
          <Typography sx={{ color: 'success.main', fontWeight: 700, width: '100%', textAlign: 'center', py: 1.2 }}>
            {product.owned}
          </Typography>
        ) : product.use ? (
          <Button variant="outlined" color="secondary" fullWidth onClick={product.use.run}>{product.use.label}</Button>
        ) : (
          <Button
            variant="contained" fullWidth disabled={Boolean(product.blocked) || missing > 0}
            onClick={() => onBuy(product.item)}
          >
            {product.blocked ??
              (missing > 0 ? `Не хватает ${euro(missing)}` : `Купить за ${euro(itemPrice(product.item))}`)}
          </Button>
        )}
      </CardActions>
    </Card>
  );
}
