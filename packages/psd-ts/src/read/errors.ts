/** Shared PSD reader error. */
export class PsdReadError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'PsdReadError';
    this.code = code;
  }
}
