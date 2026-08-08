/**
 * P6-20 i18n scaffolding.
 */
import { describe, expect, it, beforeEach } from 'vitest';

import {
  catalogCoverage,
  englishKeys,
  formatNumber,
  formatUnit,
  getLocale,
  setLocale,
  t,
} from '../src/i18n/index.js';

describe('i18n P6-20', () => {
  beforeEach(() => {
    setLocale('en');
  });

  it('falls back to English then key', () => {
    expect(t('menu.file')).toBe('File');
    expect(t('does.not.exist')).toBe('does.not.exist');
  });

  it('switches locale for known keys', () => {
    setLocale('es');
    expect(getLocale()).toBe('es');
    expect(t('menu.file')).toBe('Archivo');
    // Missing key falls back to English
    expect(t('proxy.mode')).toBe('Proxy Mode');
  });

  it('rejects unknown locale → en', () => {
    expect(setLocale('xx')).toBe('en');
  });

  it('interpolates vars', () => {
    // Use a raw key path that exists after we treat unknown as key
    expect(t('hello {n}', { n: 3 })).toBe('hello 3');
  });

  it('formatNumber and formatUnit', () => {
    setLocale('en');
    expect(formatNumber(1234.5, { maximumFractionDigits: 1 })).toMatch(/1/);
    expect(formatUnit(100, 'px')).toBe('100 px');
  });

  it('english catalog non-empty and coverage', () => {
    expect(englishKeys().length).toBeGreaterThan(10);
    expect(catalogCoverage('en')).toBe(1);
    expect(catalogCoverage('es')).toBeGreaterThan(0);
    expect(catalogCoverage('es')).toBeLessThan(1);
  });

  it('localises Actions panel chrome keys', () => {
    expect(t('actions.record')).toBe('Record');
    expect(t('actions.play')).toBe('Play');
    setLocale('es');
    expect(t('actions.record')).toBe('Grabar');
    expect(t('actions.play')).toBe('Reproducir');
    setLocale('ja');
    expect(t('actions.record')).toBe('記録');
  });
});
