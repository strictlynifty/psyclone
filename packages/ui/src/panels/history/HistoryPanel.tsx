/**
 * History panel — paint undo stack + **P3-26** named snapshots.
 * Labels / chrome only in React; snapshot bytes live in paintSnapshots module.
 * Undo still never rewrites document structure (AGENT-MEMORY undo rules).
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { asCommandId, runCommand, useSessionStore } from '@psyclone/ui-state';

import { t } from '../../i18n/index.js';
import {
  formatSnapshotSize,
  listPaintSnapshots,
  pinPaintSnapshot,
  type PaintSnapshotMeta,
  unpinPaintSnapshot,
  getPaintSnapshotBytes,
} from '../../history/paintSnapshots.js';
import {
  journalSummary,
  loadJournal,
} from '../../history/crashJournal.js';
import {
  listPaintRedoLabels,
  listPaintUndoLabels,
  PAINT_UNDO_LABELS_CHANGED,
  syncPaintUndoDepths,
} from '../../history/paintUndoLabels.js';
import {
  coreExportPsy,
  coreFlattenToCanvas,
  coreImportPsy,
  corePaintUndoInfo,
  isCorePaintAvailable,
  type PaintUndoInfo,
} from '../../viewport/corePaint.js';

export function HistoryPanel(): ReactNode {
  const msg = useSessionStore((s) => s.statusMessage);
  const revision = useSessionStore((s) => s.document.revision);
  const [pins, setPins] = useState<readonly PaintSnapshotMeta[]>(() =>
    listPaintSnapshots(),
  );
  const [undoInfo, setUndoInfo] = useState<PaintUndoInfo | null>(null);
  const [labels, setLabels] = useState<readonly string[]>(() =>
    listPaintUndoLabels(),
  );
  const [redoLabels, setRedoLabels] = useState<readonly string[]>(() =>
    listPaintRedoLabels(),
  );
  const journalInfo = journalSummary(loadJournal());
  const refresh = useCallback(() => {
    setPins(listPaintSnapshots());
  }, []);

  useEffect(() => {
    const sync = (): void => {
      setLabels(listPaintUndoLabels());
      setRedoLabels(listPaintRedoLabels());
    };
    window.addEventListener(PAINT_UNDO_LABELS_CHANGED, sync);
    return () => window.removeEventListener(PAINT_UNDO_LABELS_CHANGED, sync);
  }, []);

  useEffect(() => {
    if (!isCorePaintAvailable()) {
      setUndoInfo(null);
      return;
    }
    let cancelled = false;
    void corePaintUndoInfo().then((info) => {
      if (cancelled || !info) return;
      setUndoInfo(info);
      syncPaintUndoDepths(info.undoDepth, info.redoDepth);
      setLabels(listPaintUndoLabels());
      setRedoLabels(listPaintRedoLabels());
    });
    return () => {
      cancelled = true;
    };
  }, [revision, msg]);

  const makeSnapshot = useCallback(async () => {
    if (!isCorePaintAvailable()) {
      useSessionStore.getState().setStatusMessage('Snapshot needs core ready');
      return;
    }
    const bytes = await coreExportPsy();
    if (!bytes || bytes.length < 8) {
      useSessionStore.getState().setStatusMessage('Snapshot export failed');
      return;
    }
    const label = `Snapshot ${new Date().toLocaleTimeString()}`;
    const meta = pinPaintSnapshot(label, bytes);
    refresh();
    useSessionStore
      .getState()
      .setStatusMessage(
        `Pinned “${meta.label}” · ${formatSnapshotSize(meta.byteLength)}`,
      );
  }, [refresh]);

  const restore = useCallback(
    async (id: string) => {
      const bytes = getPaintSnapshotBytes(id);
      if (!bytes || !isCorePaintAvailable()) {
        useSessionStore.getState().setStatusMessage('Snapshot missing / core down');
        return;
      }
      const info = await coreImportPsy(bytes);
      const d = useSessionStore.getState().document;
      // Size patch only when workspace dimensions actually changed (undo policy).
      if (info && (info.width !== d.width || info.height !== d.height)) {
        useSessionStore.getState().openDocument({
          ...d,
          width: info.width,
          height: info.height,
          revision: d.revision + 1,
          dirty: true,
        });
      } else {
        useSessionStore.getState().markDirty();
      }
      const canvas = document.querySelector<HTMLCanvasElement>(
        '[data-testid="document-canvas"]',
      );
      const doc = useSessionStore.getState().document;
      const v = useSessionStore.getState().view;
      if (canvas) {
        await coreFlattenToCanvas(
          canvas,
          doc.width,
          doc.height,
          v.zoom,
          v.panX,
          v.panY,
          { preferDirty: false },
        );
      }
      const pin = pins.find((p) => p.id === id);
      useSessionStore
        .getState()
        .setStatusMessage(
          `Restored snapshot “${pin?.label ?? id}” (paint host · structure kept)`,
        );
    },
    [pins],
  );

  return (
    <div className="psy-history-panel" data-testid="history-panel">
      <div className="psy-layers-header">
        <span>{t('panel.history')}</span>
      </div>
      <p className="psy-panel-hint">{t('history.hint')}</p>
      <div data-testid="history-status" className="psy-history-status">
        {msg || '—'}
      </div>
      <p className="psy-panel-hint" data-testid="history-undo-depth">
        {t('history.paintUndo')}: {undoInfo ? undoInfo.undoDepth : '—'} / max{' '}
        {undoInfo ? undoInfo.maxDepth : '—'}
        {undoInfo
          ? ` · redo ${undoInfo.redoDepth} · ~${formatSnapshotSize(undoInfo.undoBytes)}`
          : ''}
      </p>
      <ul
        className="psy-history-states"
        data-testid="history-states"
        aria-label={t('history.statesAria')}
        style={{
          listStyle: 'none',
          margin: '0 0 8px',
          padding: 0,
          maxHeight: 140,
          overflow: 'auto',
          fontSize: 11,
        }}
      >
        {labels.length === 0 ? (
          <li className="psy-panel-hint">{t('history.noUndo')}</li>
        ) : (
          labels.map((L, i) => (
            <li
              key={`${i}-${L}`}
              data-testid={`history-state-${i}`}
              style={{
                padding: '2px 6px',
                opacity: i === labels.length - 1 ? 1 : 0.75,
                fontWeight: i === labels.length - 1 ? 600 : 400,
              }}
            >
              {i + 1}. {L}
              {i === labels.length - 1 ? ' ←' : ''}
            </li>
          ))
        )}
        {redoLabels.length > 0 ? (
          <li className="psy-panel-hint" data-testid="history-redo-hint">
            Redo: {redoLabels.slice().reverse().join(' · ')}
          </li>
        ) : null}
      </ul>
      <div className="psy-history-actions">
        <button
          type="button"
          data-testid="history-undo"
          disabled={undoInfo != null && undoInfo.undoDepth < 1}
          onClick={() => {
            void runCommand(asCommandId('edit.undo'));
          }}
        >
          {t('cmd.edit.undo')}
        </button>
        <button
          type="button"
          data-testid="history-redo"
          disabled={undoInfo != null && undoInfo.redoDepth < 1}
          onClick={() => {
            void runCommand(asCommandId('edit.redo'));
          }}
        >
          {t('cmd.edit.redo')}
        </button>
        <button
          type="button"
          data-testid="history-make-snapshot"
          onClick={() => {
            void makeSnapshot();
          }}
        >
          {t('history.makeSnapshot')}
        </button>
        <button
          type="button"
          data-testid="history-journal-checkpoint"
          onClick={() => {
            void runCommand(asCommandId('file.journalCheckpoint'));
          }}
        >
          {t('history.journalCp')}
        </button>
        <button
          type="button"
          data-testid="history-journal-recover"
          onClick={() => {
            void runCommand(asCommandId('file.journalRecover'));
          }}
        >
          {t('history.recover')}
        </button>
      </div>
      <p className="psy-panel-hint" data-testid="history-journal-status">
        {t('history.journal')}: {journalInfo.commits} {t('history.commits')}
        {journalInfo.needsRecovery
          ? ` · ${t('history.needsRecovery')}`
          : ` · ${t('history.clean')}`}
        {journalInfo.lastLabel ? ` · last “${journalInfo.lastLabel}”` : ''}
      </p>
      <ul
        className="psy-history-pins"
        data-testid="history-pins"
        aria-label={t('history.pinsAria')}
      >
        {pins.length === 0 ? (
          <li className="psy-panel-hint">{t('history.noPins')}</li>
        ) : (
          pins.map((p) => (
            <li key={p.id} className="psy-history-pin-row">
              <button
                type="button"
                className="psy-channel-select"
                data-testid={`history-restore-${p.createdAtMs}`}
                onClick={() => {
                  void restore(p.id);
                }}
                title={t('history.restoreTitle')}
              >
                <span className="psy-channel-name">{p.label}</span>
                <span className="psy-layer-meta">{formatSnapshotSize(p.byteLength)}</span>
              </button>
              <button
                type="button"
                className="psy-channel-action"
                aria-label={`${t('common.delete')} ${p.label}`}
                onClick={() => {
                  unpinPaintSnapshot(p.id);
                  refresh();
                }}
              >
                ×
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
