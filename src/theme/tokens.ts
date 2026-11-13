/** Design system LoungeCompy — unica fonte di colori, spaziature, tipografia. */

export const brand = {
  navy: '#0B2545', // base
  amber: '#F0A202', // accento: solo timone dell'aereo e highlight
} as const;

export const colors = {
  ...brand,
  navyDeep: '#071a33',
  navySoft: '#1B3A63',
  bg: '#F4F6F9',
  surface: '#FFFFFF',
  border: '#DFE5EE',
  text: '#0B2545',
  textMuted: '#5A6B84',
  textOnNavy: '#FFFFFF',
  textOnNavyMuted: '#A9B8CE',
  focus: '#F0A202',
  // Stati di accesso 🟢🟡🔴 + dato mancante
  access: {
    free: { fg: '#0F6B43', bg: '#E2F4EA', dot: '#1E9E62' },
    paid: { fg: '#7A5200', bg: '#FFF2D1', dot: '#E0A100' },
    none: { fg: '#9B2C24', bg: '#FBE5E3', dot: '#D2463C' },
    unknown: { fg: '#4D5D74', bg: '#EBEFF4', dot: '#8A99AE' },
  },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

export const font = {
  regular: 'Montserrat_400Regular',
  medium: 'Montserrat_500Medium',
  semibold: 'Montserrat_600SemiBold',
  bold: 'Montserrat_700Bold',
} as const;

export const type = {
  display: { fontFamily: font.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  title: { fontFamily: font.bold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  heading: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: font.medium, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: font.regular, fontSize: 12, lineHeight: 16 },
} as const;

/** Larghezza massima del contenuto su web/tablet: l'app resta "a colonna" anche su desktop. */
export const contentMaxWidth = 640;
