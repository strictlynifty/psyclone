import { beforeEach, describe, expect, it } from 'vitest';

import {
  clearRecentColors,
  listRecentColors,
  pushRecentColor,
} from '../src/color/recentColors.js';

beforeEach(() => {
  clearRecentColors();
});

describe('recentColors', () => {
  it('dedupes and moves to front', () => {
    pushRecentColor('#ff0000');
    pushRecentColor('#00ff00');
    pushRecentColor('#ff0000');
    expect(listRecentColors()).toEqual(['#ff0000', '#00ff00']);
  });

  it('caps length', () => {
    for (let i = 0; i < 20; i++) {
      pushRecentColor(`#${i.toString(16).padStart(6, '0')}`);
    }
    expect(listRecentColors().length).toBe(12);
  });

  it('rejects bad hex', () => {
    pushRecentColor('nope');
    expect(listRecentColors()).toEqual([]);
  });
});
