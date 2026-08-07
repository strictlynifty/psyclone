/**
 * Script sandbox — **P6-06**. No fs/network without explicit capability.
 * App Store 2.5.2: scripts are user content, not a plugin channel.
 */

export type Capability = 'filesystem' | 'network';

export interface SandboxPolicy {
  readonly granted: readonly Capability[];
}

export class ScriptSandbox {
  #policy: SandboxPolicy;

  constructor(policy: SandboxPolicy = { granted: [] }) {
    this.#policy = policy;
  }

  /** Hostile scripts that call fetch/fs without grant are denied. */
  assertCapability(cap: Capability): void {
    if (!this.#policy.granted.includes(cap)) {
      throw new Error(`capability denied: ${cap} (grant required; App Store 2.5.2 posture)`);
    }
  }

  /** Wrap fetch — always denied unless network granted. */
  async fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    this.assertCapability('network');
    return globalThis.fetch(input, init);
  }

  /** Wrap fs read — always denied unless filesystem granted. */
  readFile(_path: string): never {
    this.assertCapability('filesystem');
    throw new Error('unreachable without host bridge');
  }
}

/** Hostile suite expectations. */
export function runHostileScriptChecks(): { fetchDenied: boolean; fsDenied: boolean } {
  const sb = new ScriptSandbox({ granted: [] });
  let fetchDenied = false;
  let fsDenied = false;
  try {
    sb.assertCapability('network');
  } catch {
    fetchDenied = true;
  }
  try {
    sb.readFile('/etc/passwd');
  } catch {
    fsDenied = true;
  }
  return { fetchDenied, fsDenied };
}
