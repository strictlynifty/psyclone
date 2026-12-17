/**
 * Left toolbar — **P2-01**, `02` §5.1 + mockup.
 *
 * Related tools share one slot with a flyout (pen, heal, eraser, …).
 * Footer: FG/BG swatches (X/D), Quick Mask (Q), screen mode (F).
 * Column toggle: single 44px ↔ double 84px.
 *
 * Flyout open: long-press ≥ 400 ms, right-click, or pointer drag ≥ 4 px.
 * Alt/⌥-click cycles the next member without opening the flyout.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';

import {
  selectActiveToolId,
  selectBackgroundHex,
  selectForegroundHex,
  useSessionStore,
} from '@psyclone/ui-state';

import { t as i18n } from '../i18n/index.js';
import { ToolIcon } from '../icons/toolIcons.js';
import {
  lastUsedForGroupKey,
  rememberToolSelection,
} from '../tools/toolKeyboard.js';
import {
  cycleNextMember,
  displayMemberId,
  primaryMember,
  TOOLBAR_SLOTS,
  type ToolbarSlot,
} from '../tools/toolbarSlots.js';
import {
  isQuickMaskOn,
  quickMaskStatus,
  toggleQuickMask,
} from '../viewport/quickMask.js';

const LONG_PRESS_MS = 400;
const DRAG_OPEN_PX = 4;

const TOOLBAR_COLS_KEY = 'psy.toolbar.columns';

function toolLabel(labelKey: `tool.${string}`): string {
  return i18n(labelKey);
}

function memberLabel(slot: ToolbarSlot, toolId: string): string {
  const m = slot.members.find((x) => x.id === toolId) ?? primaryMember(slot);
  return toolLabel(m.labelKey);
}

function readStoredColumns(): 1 | 2 {
  try {
    const v = globalThis.localStorage?.getItem(TOOLBAR_COLS_KEY);
    return v === '2' ? 2 : 1;
  } catch {
    return 1;
  }
}

export function Toolbar(): ReactNode {
  const active = useSessionStore(selectActiveToolId);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);
  const fg = useSessionStore(selectForegroundHex);
  const bg = useSessionStore(selectBackgroundHex);
  const setForegroundHex = useSessionStore((s) => s.setForegroundHex);
  const setBackgroundHex = useSessionStore((s) => s.setBackgroundHex);
  const swapFgBg = useSessionStore((s) => s.swapForegroundBackground);
  const resetColors = useSessionStore((s) => s.resetDefaultColors);
  const setStatusMessage = useSessionStore((s) => s.setStatusMessage);

  const [columns, setColumns] = useState<1 | 2>(readStoredColumns);
  const [qmOn, setQmOn] = useState(() => isQuickMaskOn());
  const [screenMode, setScreenMode] = useState<0 | 1 | 2>(0);
  // Bump when last-used memory changes so slot icons refresh after flyout pick.
  const [memEpoch, setMemEpoch] = useState(0);

  const [flyoutSlotId, setFlyoutSlotId] = useState<string | null>(null);
  const [flyoutPos, setFlyoutPos] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });
  const flyoutRef = useRef<HTMLDivElement | null>(null);
  const pressRef = useRef<{
    slotId: string;
    toolId: string;
    x: number;
    y: number;
    timer: number;
    opened: boolean;
  } | null>(null);

  // Drive body grid column width (`02` §2.3).
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty(
      '--psy-dim-toolbar',
      columns === 2 ? '84px' : '44px',
    );
    try {
      globalThis.localStorage?.setItem(TOOLBAR_COLS_KEY, String(columns));
    } catch {
      /* optional */
    }
  }, [columns]);

  // Menu / accelerator Q toggles QM outside this component.
  useEffect(() => {
    const onQm = (ev: Event): void => {
      const d = (ev as CustomEvent<{ on?: boolean }>).detail;
      if (typeof d?.on === 'boolean') setQmOn(d.on);
      else setQmOn(isQuickMaskOn());
    };
    globalThis.addEventListener('psy:quick-mask', onQm);
    return () => globalThis.removeEventListener('psy:quick-mask', onQm);
  }, []);

  const selectTool = useCallback(
    (toolId: string) => {
      rememberToolSelection(toolId);
      setMemEpoch((n) => n + 1);
      setActiveTool(toolId);
      setFlyoutSlotId(null);
    },
    [setActiveTool],
  );

  const openFlyout = useCallback((slot: ToolbarSlot, el: HTMLElement) => {
    if (slot.members.length < 2) return;
    const rect = el.getBoundingClientRect();
    setFlyoutPos({ top: rect.top, left: rect.right + 4 });
    setFlyoutSlotId(slot.id);
  }, []);

  const closeFlyout = useCallback(() => {
    setFlyoutSlotId(null);
  }, []);

  useEffect(() => {
    if (!flyoutSlotId) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') closeFlyout();
    };
    const onDown = (e: MouseEvent): void => {
      const t = e.target;
      if (!(t instanceof Node)) return;
      if (flyoutRef.current?.contains(t)) return;
      if (
        t instanceof Element &&
        t.closest(`[data-toolbar-slot="${flyoutSlotId}"]`)
      ) {
        return;
      }
      closeFlyout();
    };
    globalThis.addEventListener('keydown', onKey);
    globalThis.addEventListener('mousedown', onDown);
    return () => {
      globalThis.removeEventListener('keydown', onKey);
      globalThis.removeEventListener('mousedown', onDown);
    };
  }, [flyoutSlotId, closeFlyout]);

  const clearPress = (): void => {
    const p = pressRef.current;
    if (p?.timer) globalThis.clearTimeout(p.timer);
    pressRef.current = null;
  };

  const onSlotPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    slot: ToolbarSlot,
    shownId: string,
  ): void => {
    if (e.button !== 0) return;
    if (e.altKey && slot.members.length > 1) {
      e.preventDefault();
      const cur = slot.members.some((m) => m.id === active) ? active : shownId;
      selectTool(cycleNextMember(slot, cur));
      return;
    }
    const el = e.currentTarget;
    const timer = globalThis.setTimeout(() => {
      const p = pressRef.current;
      if (!p || p.slotId !== slot.id) return;
      p.opened = true;
      openFlyout(slot, el);
    }, LONG_PRESS_MS) as unknown as number;
    pressRef.current = {
      slotId: slot.id,
      toolId: shownId,
      x: e.clientX,
      y: e.clientY,
      timer,
      opened: false,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* optional */
    }
  };

  const onSlotPointerMove = (
    e: ReactPointerEvent<HTMLButtonElement>,
    slot: ToolbarSlot,
  ): void => {
    const p = pressRef.current;
    if (!p || p.slotId !== slot.id || p.opened) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (Math.hypot(dx, dy) >= DRAG_OPEN_PX) {
      p.opened = true;
      if (p.timer) globalThis.clearTimeout(p.timer);
      openFlyout(slot, e.currentTarget);
    }
  };

  const onSlotPointerUp = (
    e: ReactPointerEvent<HTMLButtonElement>,
    _slot: ToolbarSlot,
    shownId: string,
  ): void => {
    const p = pressRef.current;
    clearPress();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* optional */
    }
    if (p?.opened) return;
    if (e.button !== 0) return;
    selectTool(shownId);
  };

  const onSlotContextMenu = (
    e: ReactMouseEvent<HTMLButtonElement>,
    slot: ToolbarSlot,
  ): void => {
    if (slot.members.length < 2) return;
    e.preventDefault();
    openFlyout(slot, e.currentTarget);
  };

  const onQuickMask = (): void => {
    const on = toggleQuickMask();
    setQmOn(on);
    setStatusMessage(quickMaskStatus(on));
    globalThis.dispatchEvent(
      new CustomEvent('psy:quick-mask', { detail: { on } }),
    );
  };

  const onScreenMode = (): void => {
    const next = ((screenMode + 1) % 3) as 0 | 1 | 2;
    setScreenMode(next);
    const root = document.documentElement;
    root.dataset.psyScreenMode = String(next);
    if (next === 2) {
      void root.requestFullscreen?.().catch(() => {
        /* not allowed */
      });
      setStatusMessage('Screen mode: Full Screen (browser)');
    } else {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {
          /* */
        });
      }
      setStatusMessage(
        next === 0
          ? 'Screen mode: Standard'
          : 'Screen mode: Full Screen with Menu Bar (chrome compact)',
      );
    }
  };

  const flyoutSlot = flyoutSlotId
    ? TOOLBAR_SLOTS.find((s) => s.id === flyoutSlotId)
    : undefined;

  void memEpoch;

  return (
    <nav
      className={
        columns === 2 ? 'psy-toolbar psy-toolbar-double' : 'psy-toolbar'
      }
      data-testid="toolbar"
      data-columns={columns}
      aria-label={i18n('a11y.tools')}
    >
      <button
        type="button"
        className="psy-toolbar-col-toggle"
        data-testid="toolbar-column-toggle"
        title={
          columns === 1
            ? i18n('toolbar.columnsDouble')
            : i18n('toolbar.columnsSingle')
        }
        aria-label={
          columns === 1
            ? i18n('toolbar.columnsDouble')
            : i18n('toolbar.columnsSingle')
        }
        onClick={() => {
          setColumns((c) => (c === 1 ? 2 : 1));
        }}
      >
        {columns === 1 ? '»' : '«'}
      </button>

      <div className="psy-tool-grid" data-testid="toolbar-tool-grid">
        {TOOLBAR_SLOTS.map((slot) => {
          const last = lastUsedForGroupKey(slot.groupKey);
          const shownId = displayMemberId(slot, active, last);
          const label = memberLabel(slot, shownId);
          const isActive = slot.members.some((m) => m.id === active);
          const hasFlyout = slot.members.length > 1;
          const title = hasFlyout
            ? `${label} · hold / right-click for variants`
            : label;
          return (
            <div key={slot.id} className="psy-tool-slot-wrap">
              {slot.sepBefore ? (
                <div className="psy-tool-sep" role="separator" />
              ) : null}
              <button
                type="button"
                title={title}
                aria-label={label}
                aria-pressed={isActive}
                aria-haspopup={hasFlyout ? 'menu' : undefined}
                aria-expanded={
                  hasFlyout ? flyoutSlotId === slot.id : undefined
                }
                className={
                  isActive
                    ? 'psy-tool-btn psy-tool-btn-active'
                    : 'psy-tool-btn'
                }
                data-testid={`tool-${shownId}`}
                data-toolbar-slot={slot.id}
                data-flyout={hasFlyout ? 'true' : undefined}
                onPointerDown={(e) => onSlotPointerDown(e, slot, shownId)}
                onPointerMove={(e) => onSlotPointerMove(e, slot)}
                onPointerUp={(e) => onSlotPointerUp(e, slot, shownId)}
                onPointerCancel={clearPress}
                onContextMenu={(e) => onSlotContextMenu(e, slot)}
              >
                <ToolIcon id={shownId} label={label} />
                {hasFlyout ? (
                  <span className="psy-tool-flyout-tri" aria-hidden />
                ) : null}
              </button>
            </div>
          );
        })}
      </div>

      <div
        className="psy-toolbar-footer"
        data-testid="toolbar-footer"
        aria-label={i18n('toolbar.footerAria')}
      >
        <div className="psy-fgbg" data-testid="toolbar-fgbg">
          <button
            type="button"
            className="psy-fgbg-mini psy-fgbg-reset"
            title={i18n('color.defaultBw')}
            aria-label={i18n('color.defaultBw')}
            data-testid="toolbar-default-colors"
            onClick={() => {
              resetColors();
            }}
          >
            D
          </button>
          <button
            type="button"
            className="psy-fgbg-mini psy-fgbg-swap"
            title={i18n('color.swapFgBg')}
            aria-label={i18n('color.swapFgBg')}
            data-testid="toolbar-swap-colors"
            onClick={() => {
              swapFgBg();
            }}
          >
            X
          </button>
          <label
            className="psy-fgbg-sw psy-fgbg-sw-bg"
            title={i18n('a11y.bgColor')}
            style={{ background: bg }}
          >
            <input
              type="color"
              value={bg.length === 7 ? bg : '#ffffff'}
              aria-label={i18n('a11y.bgColor')}
              data-testid="toolbar-bg-color"
              onChange={(e) => {
                setBackgroundHex(e.target.value);
              }}
            />
          </label>
          <label
            className="psy-fgbg-sw psy-fgbg-sw-fg"
            title={i18n('a11y.fgColor')}
            style={{ background: fg }}
          >
            <input
              type="color"
              value={fg.length === 7 ? fg : '#000000'}
              aria-label={i18n('a11y.fgColor')}
              data-testid="toolbar-fg-color"
              onChange={(e) => {
                setForegroundHex(e.target.value);
              }}
            />
          </label>
        </div>

        <button
          type="button"
          className={
            qmOn
              ? 'psy-toolbar-footer-btn psy-toolbar-footer-btn-active'
              : 'psy-toolbar-footer-btn'
          }
          title={i18n('toolbar.quickMask')}
          aria-label={i18n('toolbar.quickMask')}
          aria-pressed={qmOn}
          data-testid="toolbar-quick-mask"
          onClick={onQuickMask}
        >
          QM
        </button>

        <button
          type="button"
          className="psy-toolbar-footer-btn"
          title={i18n('toolbar.screenMode')}
          aria-label={i18n('toolbar.screenMode')}
          data-testid="toolbar-screen-mode"
          data-mode={screenMode}
          onClick={onScreenMode}
        >
          F
        </button>
      </div>

      {flyoutSlot ? (
        <div
          ref={flyoutRef}
          className="psy-tool-flyout"
          role="menu"
          data-testid="tool-flyout"
          style={{ top: flyoutPos.top, left: flyoutPos.left }}
        >
          {flyoutSlot.members.map((m) => {
            const label = toolLabel(m.labelKey);
            const selected = active === m.id;
            return (
              <button
                key={m.id}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                className={
                  selected
                    ? 'psy-tool-flyout-item psy-tool-flyout-item-active'
                    : 'psy-tool-flyout-item'
                }
                data-testid={`tool-flyout-${m.id}`}
                onClick={() => {
                  selectTool(m.id);
                }}
              >
                <ToolIcon id={m.id} label={label} />
                <span className="psy-tool-flyout-label">{label}</span>
                {flyoutSlot.groupKey ? (
                  <span className="psy-tool-flyout-kb">
                    {flyoutSlot.groupKey.toUpperCase()}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </nav>
  );
}
