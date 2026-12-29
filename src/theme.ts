import { createTheme } from '@mui/material/styles';

const display = '"Russo One", "Rubik Variable", system-ui, sans-serif';

/** Цвета леса: хвоя, береста, опилки и осенний лист. */
export const colors = {
  fir: '#10231c',
  firLight: '#1b382d',
  birch: '#f6f3ec',
  saw: '#ff6a13',
  leaf: '#ffc22e',
  moss: '#8fd14f',
  /** Полупрозрачная подложка панелей поверх игры. */
  glass: 'rgba(16, 35, 28, 0.8)',
};

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: colors.saw, contrastText: '#1c0c02' },
    secondary: { main: colors.leaf, contrastText: '#231800' },
    success: { main: colors.moss },
    background: { default: colors.fir, paper: colors.fir },
    text: { primary: colors.birch, secondary: '#d5dfd6' },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: '"Rubik Variable", system-ui, sans-serif',
    h1: { fontFamily: display, lineHeight: 1.05 },
    h2: { fontFamily: display, fontSize: '1.6rem' },
    h3: { fontFamily: display, fontSize: '1.2rem' },
    button: { textTransform: 'none', fontWeight: 700, fontSize: '1rem' },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        'html, body, #root': { height: '100%', overflow: 'hidden' },
        body: { userSelect: 'none', overscrollBehavior: 'none', touchAction: 'none' },
      },
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { borderRadius: 14, minHeight: 46 } },
    },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiCard: { styleOverrides: { root: { backgroundColor: colors.firLight, borderRadius: 15 } } },
    MuiLinearProgress: {
      styleOverrides: {
        root: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255, 255, 255, 0.15)' },
        bar: { borderRadius: 4 },
      },
    },
  },
});
