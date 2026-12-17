/**
 * Record bridge for Actions.
 *
 * `corePaint` has to append steps while recording, and action playback has to
 * call back into `corePaint`. Putting the record functions here keeps that pair
 * from importing each other.
 */

export type ActionStepRecorder = (
  commandId: string,
  label: string,
  params: Record<string, unknown>,
  modal?: boolean,
) => void;

type ActionRecordBridge = {
  isRecording(): boolean;
  record: ActionStepRecorder;
};

let bridge: ActionRecordBridge | null = null;

/** Installed by `actionsSession` when that module loads. */
export function bindActionRecordBridge(next: ActionRecordBridge): void {
  bridge = next;
}

export function isActionsRecording(): boolean {
  return bridge?.isRecording() ?? false;
}

export function recordActionStep(
  commandId: string,
  label: string,
  params: Record<string, unknown> = {},
  modal = false,
): void {
  bridge?.record(commandId, label, params, modal);
}
