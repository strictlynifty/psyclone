/**
 * Minimal i18n — **P6-20**.
 */
const en = {
  'menu.file': 'File',
  'menu.edit': 'Edit',
  'prefs.memory': 'Memory / cache',
  'proxy.badge': 'Proxy View — viewport at reduced fidelity',
  'proxy.fullRes': 'Render this viewport at full resolution',
  'proxy.mode': 'Proxy Mode',
};

const catalogs = { en };

let locale = 'en';

export function setLocale(l) {
  locale = catalogs[l] ? l : 'en';
}

export function t(key) {
  return catalogs[locale]?.[key] ?? catalogs.en[key] ?? key;
}

export function formatNumber(n, opts) {
  return new Intl.NumberFormat(locale, opts).format(n);
}
