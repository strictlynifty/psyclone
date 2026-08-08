/**
 * Marquee tool style — module singleton (Rule 2).
 */

export type MarqueeStyle = 'rect' | 'singleRow' | 'singleColumn';

export const marqueeSettings = {
  style: 'rect' as MarqueeStyle,
};
