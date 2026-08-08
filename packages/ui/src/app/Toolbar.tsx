/**
 * Left toolbar — **P2-01**, `02` §5.1.
 *
 * Related tools share one slot with a flyout (pen, heal, eraser, …).
 * Only live tools appear. Icons from mockup monochrome set.
 *
 * Flyout open: long-press ≥ 400 ms, right-click, or pointer drag ≥ 4 px.
 * Alt/⌥-click cycles the next member without opening the flyout.
 * Plain click selects the displayed (last-used) member.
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

import { selectActiveToolId, useSessionStore } from '@psyclone/ui-state';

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

const LONG_PRESS_MS = 400;
const DRAG_OPEN_PX = 4;

function toolLabel(labelKey: `tool.${string}`): string {
  return i18n(labelKey);
}

function memberLabel(slot: ToolbarSlot, toolId: string): string {
  const m = slot.members.find((x) => x.id === toolId) ?? primaryMember(slot);
  return toolLabel(m.labelKey);
}

export function Toolbar(): ReactNode {
  const active = useSessionStore(selectActiveToolId);
  const setActiveTool = useSessionStore((s) => s.setActiveTool);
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

  // Outside click / Esc
  useEffect(() => {
    if (!flyoutSlotId) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') closeFlyout();
    };
    const onDown = (e: MouseEvent): void => {
      const t = e.target;
      if (!(t instanceof Node)) return;
      if (flyoutRef.current?.contains(t)) return;
      if (t instanceof Element && t.closest(`[data-toolbar-slot="${flyoutSlotId}"]`)) {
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
    // Alt/⌥-click: cycle without flyout (`02` §5.1).
    if (e.altKey && slot.members.length > 1) {
      e.preventDefault();
      const cur =
        slot.members.some((m) => m.id === active) ? active : shownId;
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
    slot: ToolbarSlot,
    shownId: string,
  ): void => {
    const p = pressRef.current;
    clearPress();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* optional */
    }
    // If flyout opened via long-press/drag, don't also select on release.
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

  const flyoutSlot = flyoutSlotId
    ? TOOLBAR_SLOTS.find((s) => s.id === flyoutSlotId)
    : undefined;

  // memEpoch: re-read last-used when user picks from flyout
  void memEpoch;

  return (
    <nav className="psy-toolbar" data-testid="toolbar" aria-label={i18n('a11y.tools')}>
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
              aria-expanded={hasFlyout ? flyoutSlotId === slot.id : undefined}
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
