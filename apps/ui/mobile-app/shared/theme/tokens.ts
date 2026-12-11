// The values of apps/ui/shared/ui/tokens.css (designs/design.md §5–§7), as React Native has no CSS
// variables (ARCHITECTURE.md §2). Light is the default; dark is the same names with the dark values.
export type Palette = {
  brand: string
  brandHover: string
  brandContrast: string
  ink: string
  /** Text on an `ink` surface (a toast, the scenario button). */
  onInk: string
  page: string
  surface: string
  heading: string
  text: string
  muted: string
  textStrong: string
  link: string
  border: string
  fieldBorder: string
  focus: string
  skeleton: string
  backdrop: string
  danger: string
  dangerSurface: string
  dangerBorder: string
  /** A destructive action's button, which carries white text. */
  dangerButton: string
  /** The label on `dangerButton`. */
  onDanger: string
  /** A floating control's shadow. */
  shadow: string
  warning: string
  warningSurface: string
  warningBorder: string
  info: string
  infoSurface: string
  infoBorder: string
  success: string
  successSurface: string
  successBorder: string
  neutral: string
  neutralSurface: string
  neutralBorder: string
  hover: string
  /** The active tab's pill (DESIGN.md §2). */
  selected: string
  /** The header and the active tab: the partner's primary colour, which carries white text. */
  side: string
  sideText: string
}

export const lightPalette: Palette = {
  brand: '#5b3df5',
  brandHover: '#4a2ee0',
  brandContrast: '#ffffff',
  ink: '#121226',
  onInk: '#ffffff',
  page: '#fbfaff',
  surface: '#ffffff',
  heading: '#121226',
  text: '#121226',
  muted: '#5b5d74',
  textStrong: '#42445c',
  link: '#5b3df5',
  border: '#e5e3f0',
  fieldBorder: '#d2cfe2',
  focus: '#4a2ee0',
  skeleton: '#f1f0f9',
  backdrop: 'rgba(11, 11, 26, 0.55)',
  danger: '#a1261b',
  dangerSurface: '#fdecec',
  dangerBorder: '#f3c7c2',
  dangerButton: '#a1261b',
  onDanger: '#ffffff',
  shadow: '#000000',
  warning: '#7a4b00',
  warningSurface: '#fff6e5',
  warningBorder: '#f2d9a6',
  info: '#00325f',
  infoSurface: '#eaf1f8',
  infoBorder: '#c6d9ec',
  success: '#1d6b47',
  successSurface: '#eef7f2',
  successBorder: '#cbe6d6',
  neutral: '#4f5168',
  neutralSurface: '#f1f0f9',
  neutralBorder: '#e5e3f0',
  hover: '#f4f3fb',
  selected: '#efecfe',
  side: '#121226',
  sideText: '#ffffff',
}

export const darkPalette: Palette = {
  ...lightPalette,
  brandHover: '#6e52ff',
  page: '#0b0b1a',
  surface: '#121226',
  heading: '#ffffff',
  text: '#e8e7f4',
  muted: '#b8b6d4',
  textStrong: '#e8e7f4',
  link: '#a796ff',
  border: '#2b2a4a',
  fieldBorder: '#3b3a5e',
  focus: '#8b75ff',
  skeleton: '#1c1c3a',
  backdrop: 'rgba(0, 0, 0, 0.6)',
  danger: '#f29a90',
  dangerSurface: '#34110f',
  dangerBorder: '#5e231e',
  dangerButton: '#b83227',
  warning: '#f2c36b',
  warningSurface: '#2e2208',
  warningBorder: '#5a4212',
  info: '#9cc3ec',
  infoSurface: '#132b3f',
  infoBorder: '#23496b',
  success: '#7fd1a5',
  successSurface: '#0f2a1e',
  successBorder: '#1f4a35',
  neutral: '#b8b6d4',
  neutralSurface: '#1c1c3a',
  neutralBorder: '#3b3a5e',
  hover: '#1c1c3a',
  selected: '#221c4a',
  side: '#0f0f22',
}

// Mobile sizes (DESIGN.md §4): buttons 12, quick tiles 14, list cards 16, sheets 24; hit targets 44.
export const radii = { small: 6, button: 12, tile: 14, card: 16, sheet: 24 } as const
export type Radii = { [K in keyof typeof radii]: number }

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 28, 10: 40, 12: 48, 16: 64 } as const
export const controlHeight = 44
