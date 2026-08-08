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

  it('localises shell chrome: tabs, dock, status, quick actions', () => {
    expect(t('tabs.new')).toBe('New document');
    expect(t('tabs.close')).toBe('Close document');
    expect(t('dock.toRight')).toBe('Dock to right');
    expect(t('dock.expand')).toBe('Expand dock');
    expect(t('dock.collapse')).toBe('Collapse to icon rail');
    expect(t('status.proofOff')).toBe('proof off');
    expect(t('quick.blur')).toBe('Blur');
    expect(t('quick.crop')).toBe('Crop');
    expect(t('color.recentFg')).toBe('Recent foreground colours');
    setLocale('es');
    // High-traffic keys present in es stub
    expect(t('tabs.new')).toBe('Nuevo documento');
    expect(t('tabs.close')).toBe('Cerrar documento');
    // Residual keys still fall back to English
    expect(t('dock.toLeft')).toBe('Dock to left');
  });

  it('localises layers footer, shape stroke, SF, channels titles', () => {
    expect(t('layers.bringForward')).toMatch(/forward/i);
    expect(t('layers.fillOpacity')).toMatch(/fill/i);
    expect(t('shape.strokeCap')).toBe('Stroke cap');
    expect(t('shape.capButt')).toBe('Butt');
    expect(t('sf.editParam')).toBe('Edit parameter');
    expect(t('channels.loadSel')).toMatch(/selection/i);
    expect(t('info.removeSampler')).toBe('Remove sampler');
  });

  it('localises full live toolbar tool set', () => {
    expect(t('tool.crop')).toBe('Crop');
    expect(t('tool.magneticLasso')).toBe('Magnetic Lasso');
    expect(t('tool.pathSelect')).toBe('Direct Select');
    expect(t('tool.colorSampler')).toBe('Colour Sampler');
    expect(t('tool.backgroundEraser')).toBe('Background Eraser');
    setLocale('es');
    expect(t('tool.move')).toBe('Mover');
    expect(t('tool.eraser')).toBe('Borrador');
    expect(t('tool.marquee')).toBe('Marco');
    // Residual tools still fall back to English
    expect(t('tool.crop')).toBe('Crop');
  });
});
