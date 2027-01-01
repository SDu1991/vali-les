import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useEffect, useState } from 'react';
import type { NeighbourId, Task } from '../data/neighbours.ts';
import { euro } from '../format.ts';
import { ZOYA_RATE, catchValue, sellFishToZoya } from '../game/systems/fishing.ts';
import { closeDialog } from '../game/systems/game.ts';
import {
  currentQuest, describeTask, findNeighbour, finishQuest, friendship, giveLogs, isQuestDone, logsNearby, takeQuest,
} from '../game/systems/neighbours.ts';
import { currentSeason } from '../game/systems/calendar.ts';
import { useGameStore } from '../store/gameStore.ts';
import { GameDialog, Speech } from './GameDialog.tsx';
import { useSpoken } from './useSpoken.ts';

/** Разговор с соседом: просьба, ход дела и награда. */
export function TalkDialog() {
  const id = useGameStore((s) => s.talk);
  return id && <Talk id={id} />;
}

/** Подсказка, если задание непонятно или сейчас не время. */
function hintFor(task: Task): string {
  switch (task.kind) {
    case 'logs': return 'Подойдут брёвна из рук, а также из тачки или прицепа, если они стоят рядом.';
    case 'raft': return currentSeason().rafting
      ? 'Сейчас половодье: пили стволы прямо над рекой.' : 'Реки сплавляют лес только весной.';
    case 'domino': return 'Подпил готов, когда на прицеле появится дорожка поярче.';
    case 'plant': return 'Подойди к пню и нажми «Посадить саженец».';
    default: return '';
  }
}

/** Просьбы, которые уже звучали: вслух повторяем их только по кнопке. */
const heard = new Set<string>();

function Talk({ id }: { id: NeighbourId }) {
  const save = useGameStore((s) => s.save);
  const thumbnail = useGameStore((s) => s.thumbnails[`neighbour-${id}`]);
  const [thanks, setThanks] = useState<string | null>(null);
  const neighbour = findNeighbour(id);
  const [goodbye] = useState(() => Math.floor(Math.random() * neighbour.after.length));
  const quest = currentQuest(save, neighbour);
  const { quest: number, taken, progress } = friendship(save, id);
  const done = isQuestDone(save, neighbour);
  const words = thanks ?? (quest ? quest.ask : neighbour.after[goodbye]!);
  const voice = thanks ? `${id}-thanks-${number - 1}` : quest ? `${id}-ask-${number}` : `${id}-after-${goodbye}`;
  const [silent] = useState(() => (taken && heard.has(voice) ? voice : null));
  useSpoken(voice === silent ? null : voice);
  useEffect(() => void heard.add(voice), [voice]);
  const { task } = quest ?? {};
  const ready = task?.kind === 'logs' ? Math.min(logsNearby(task.species), task.count - progress) : 0;

  return (
    <GameDialog title={neighbour.name}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
        {thumbnail && (
          <Box
            component="img" src={thumbnail} alt=""
            sx={{ width: { xs: 96, sm: 150 }, height: { xs: 120, sm: 188 }, objectFit: 'cover', borderRadius: 2, bgcolor: '#f6e8cc', flexShrink: 0 }}
          />
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>{neighbour.about}</Typography>
          <Speech voice={voice}>«{words}»</Speech>
          {!thanks && quest && task && (
            <Stack spacing={1}>
              <Typography variant="h3">{quest.title}</Typography>
              <Typography variant="body2" sx={{ '& b': { color: 'secondary.main' } }}>
                Нужно: {describeTask(task)}, <b>{taken ? `${progress} из ${task.count}` : task.count}</b>. Награда <b>{euro(quest.money)}</b>
                {quest.saplings ? <> и саженцы, <b>{quest.saplings} шт.</b></> : null}
              </Typography>
              {taken && (
                <LinearProgress variant="determinate" color="secondary" aria-label="Ход дела" value={(progress / task.count) * 100} />
              )}
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>{hintFor(task)}</Typography>
            </Stack>
          )}
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, mt: 2 }}>
            {!thanks && quest && !taken && <Button variant="contained" onClick={() => takeQuest(id)}>Берусь</Button>}
            {!thanks && done && <Button variant="contained" onClick={() => setThanks(finishQuest(id))}>Забрать награду</Button>}
            {!thanks && taken && !done && ready > 0 && (
              <Button variant="contained" onClick={() => giveLogs(id)}>Отдать брёвна: {ready}</Button>
            )}
            {thanks && quest && <Button variant="contained" onClick={() => setThanks(null)}>Что ещё нужно?</Button>}
            {id === 'zoya' && catchValue(save) > 0 && (
              <Button variant="contained" onClick={sellFishToZoya}>Продать улов: {euro(Math.round(catchValue(save) * ZOYA_RATE))}</Button>
            )}
            <Button variant="outlined" color="secondary" onClick={closeDialog}>Пока</Button>
          </Stack>
        </Box>
      </Stack>
    </GameDialog>
  );
}
