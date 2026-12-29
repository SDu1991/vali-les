import { GameCanvas } from './scene/GameCanvas.tsx';
import { useGameStore } from './store/gameStore.ts';
import { BackpackDialog } from './ui/BackpackDialog.tsx';
import { EndingDialog } from './ui/EndingDialog.tsx';
import { Hud } from './ui/Hud.tsx';
import { JournalDialog } from './ui/JournalDialog.tsx';
import { LoadingScreen } from './ui/LoadingScreen.tsx';
import { MainMenu } from './ui/MainMenu.tsx';
import { MapDialog } from './ui/MapDialog.tsx';
import { OrdersDialog } from './ui/OrdersDialog.tsx';
import { ShopDialog } from './ui/ShopDialog.tsx';
import { TalkDialog } from './ui/TalkDialog.tsx';

const DIALOGS = {
  shop: ShopDialog,
  journal: JournalDialog,
  map: MapDialog,
  orders: OrdersDialog,
  ending: EndingDialog,
  backpack: BackpackDialog,
  talk: TalkDialog,
};

/** 3D-сцена на фоне и обычный интерфейс React поверх неё. */
export default function Game() {
  const screen = useGameStore((s) => s.screen);
  const dialog = useGameStore((s) => s.dialog);
  const Dialog = dialog && DIALOGS[dialog];
  return (
    <>
      <GameCanvas />
      {screen === 'loading' && <LoadingScreen />}
      {screen === 'menu' && <MainMenu />}
      {(screen === 'play' || screen === 'dialog') && <Hud />}
      {Dialog && <Dialog />}
    </>
  );
}
