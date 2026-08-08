import { describe, expect, it } from 'vitest';

import {
  clearCloneSource,
  getCloneOffset,
  getCloneSamplePoint,
  getCloneShowOverlay,
  getCloneSource,
  setCloneOffset,
  setCloneShowOverlay,
  setCloneSource,
} from '../src/viewport/cloneSource.js';

describe('cloneSource', () => {
  it('sets and clears source', () => {
    clearCloneSource();
    expect(getCloneSource()).toBeNull();
    setCloneSource({ x: 10.4, y: 20.6 });
    expect(getCloneSource()).toEqual({ x: 10.4, y: 20.6 });
    setCloneOffset(5, -3);
    expect(getCloneOffset()).toEqual({ x: 5, y: -3 });
    expect(getCloneSamplePoint()).toEqual({ x: 15.4, y: 17.6 });
    clearCloneSource();
    expect(getCloneSamplePoint()).toBeNull();
  });

  it('overlay toggle', () => {
    setCloneShowOverlay(false);
    expect(getCloneShowOverlay()).toBe(false);
    setCloneShowOverlay(true);
    expect(getCloneShowOverlay()).toBe(true);
  });
});
