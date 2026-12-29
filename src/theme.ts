import { createTheme } from '@mui/material/styles';

const display = '"Russo One", "Rubik Variable", system-ui, sans-serif';

/** Цвета леса: хвоя, береста, опилки и осенний лист. */
export const colors = {
  fir: '#2b463c',
  firLight: '#3a5a4d',
  birch: '#fffaf0',
  saw: '#ff9d6b',
  leaf: '#ffd98a',
  moss: '#a9dc8a',
  /** Полупрозрачная подложка панелей поверх игры. */
  glass: 'rgba(43, 70, 60, 0.82)',
};

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: colors.saw, contrastText: '#4a2a18' },
    secondary: { main: colors.leaf, contrastText: '#4a3a14' },
    success: { main: colors.moss },
    background: { default: colors.fir, paper: colors.fir },
    text: { primary: colors.birch, secondary: '#dfe9e1' },
  },
  shape: { borderRadius: 14 },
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
        body: {
          userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none', WebkitTapHighlightColor: 'transparent',
          overscrollBehavior: 'none', touchAction: 'none',
        },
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
