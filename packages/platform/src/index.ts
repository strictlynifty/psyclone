export {
  DEFAULT_PREFS,
  PrefsStore,
  migratePrefs,
  validatePrefs,
} from './prefs/schema.js';
export type {
  PrefScope,
  PrefsV1,
  InterfaceBrightness,
  UiDensity,
} from './prefs/schema.js';

export {
  STANDARD_FONT_FAMILIES,
  canLoadHostFontData,
  ensureHostFontRegistered,
  listHostFontFamilies,
  loadHostFontData,
  measureHostAdvances,
} from './fonts/enumerate.js';
export type { HostFontFamily } from './fonts/enumerate.js';