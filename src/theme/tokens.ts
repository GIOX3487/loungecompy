/** Design system LoungeCompy (Fase 2) — unica fonte di colori, spaziature, tipografia. */

export const brand = {
  navy: '#0B2545', // base
  gold: '#A8812E', // accento: highlight, corsivo del marchio, stati attivi
} as const;

export const colors = {
  ...brand,
  goldSoft: '#F6F0E3',
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  border: '#E6E8EC',
  text: '#0B2545',
  textMuted: '#7A8496',
  textFaint: '#A9B0BC',
  textOnNavy: '#FFFFFF',
  scrim: 'rgba(11,37,69,0.25)',
  // Stati di accesso: 🟢 gratis / 🟡 a pagamento / 🔴 non entri / ⚪ da verificare.
  // `fg` colora testo e pallino; non ci sono sfondi pieni (stile editoriale, a linee sottili).
  access: {
    free: { fg: '#2F7A57', dot: '#2F7A57' },
    paid: { fg: '#A8812E', dot: '#A8812E' },
    none: { fg: '#A5433F', dot: '#A5433F' },
    unknown: { fg: '#7A8496', dot: '#C5CBD4' },
  },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 } as const;

export const font = {
  extraLight: 'Jost_200ExtraLight',
  light: 'Jost_300Light',
  lightItalic: 'Jost_300Light_Italic',
  regular: 'Jost_400Regular',
  medium: 'Jost_500Medium',
} as const;

export const type = {
  display: { fontFamily: font.extraLight, fontSize: 38, lineHeight: 41, letterSpacing: -0.4 },
  hero: { fontFamily: font.extraLight, fontSize: 56, lineHeight: 56, letterSpacing: 2 },
  title: { fontFamily: font.extraLight, fontSize: 32, lineHeight: 35 },
  heading: { fontFamily: font.regular, fontSize: 17, lineHeight: 22 },
  body: { fontFamily: font.light, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: font.regular, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: font.light, fontSize: 13, lineHeight: 18 },
  overline: { fontFamily: font.regular, fontSize: 11, lineHeight: 14, letterSpacing: 2.4, textTransform: 'uppercase' },
} as const;

/** Larghezza massima del contenuto su web/tablet: l'app resta "a colonna" anche su desktop. */
export const contentMaxWidth = 720;
