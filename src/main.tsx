import '@fontsource/russo-one/400.css';
import '@fontsource-variable/rubik/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { prepareApp } from './ui/installApp.ts';

prepareApp();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
