import Box from '@mui/material/Box';
import { useEffect, useRef } from 'react';
import { useFrameStore } from '../store/gameStore.ts';

/** Жёлтая метка над местом цели. Её положение каждый кадр считает scene/CameraRig.tsx. */
export function GoalMarker() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(
    () =>
      useFrameStore.subscribe(({ marker }) => {
        const element = ref.current;
        if (!element) return;
        element.style.visibility = marker.visible ? 'visible' : 'hidden';
        element.style.transform = `translate(${marker.x}px, ${marker.y}px) translate(-50%, -50%)`;
        if (element.textContent !== marker.text) element.textContent = marker.text;
      }),
    [],
  );

  return (
    <Box
      ref={ref} data-ui="marker"
      sx={{
        position: 'fixed', left: 0, top: 0, visibility: 'hidden', pointerEvents: 'none',
        bgcolor: 'secondary.main', color: 'secondary.contrastText', borderRadius: '9px',
        px: 1.1, py: 0.35, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
      }}
    />
  );
}
