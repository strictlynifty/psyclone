/**
 * CapacitorPlatformServices stub — **P5-13**, ADR-011.
 */

export interface CapacitorPlatformServices {
  readonly platform: 'ipad' | 'ios' | 'web';
  readonly tileBudgetBytes: number;
  readonly budgetUserRaisable: false;
  getDisplayProfile(): Promise<
    { available: false; reason: string } | { available: true; bytes: Uint8Array }
  >;
  requestOpfsScratch(): Promise<boolean>;
}

export function createIpadPlatformServices(): CapacitorPlatformServices {
  return {
    platform: 'ipad',
    tileBudgetBytes: 400 * 1024 * 1024,
    budgetUserRaisable: false,
    async getDisplayProfile() {
      return {
        available: false,
        reason: 'iPad display profile via ColorSync not wired in scaffold',
      };
    },
    async requestOpfsScratch() {
      return typeof navigator !== 'undefined' && !!navigator.storage?.getDirectory;
    },
  };
}
