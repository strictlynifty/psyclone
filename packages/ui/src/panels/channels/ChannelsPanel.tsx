/**
 * Channels panel — **P3-24**, `01` section 6.
 * Composite / per-component / alpha / spot; split/merge commands only (no pixels in React).
 */

export type ChannelKind = "composite" | "red" | "green" | "blue" | "alpha" | "spot";

export interface ChannelRow {
  id: string;
  name: string;
  kind: ChannelKind;
  visible: boolean;
}

export interface ChannelsPanelProps {
  channels: ChannelRow[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onSplit?: () => void;
  onMerge?: () => void;
}

export function ChannelsPanel({
  channels,
  activeId,
  onSelect,
  onToggleVisible,
  onSplit,
  onMerge,
}: ChannelsPanelProps) {
  return (
    <div className="psy-channels-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", gap: 4 }}>
        <button type="button" onClick={onSplit}>
          Split
        </button>
        <button type="button" onClick={onMerge}>
          Merge
        </button>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {channels.map((ch) => (
          <li key={ch.id} style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input
              type="checkbox"
              checked={ch.visible}
              onChange={() => onToggleVisible(ch.id)}
              aria-label={`Toggle ${ch.name}`}
            />
            <button
              type="button"
              onClick={() => onSelect(ch.id)}
              style={{
                flex: 1,
                textAlign: "left",
                background: ch.id === activeId ? "#3a3a3a" : "transparent",
                border: "none",
                color: "inherit",
                padding: "4px 6px",
                cursor: "pointer",
              }}
            >
              {ch.name}
              <span style={{ opacity: 0.5, marginLeft: 6, fontSize: 11 }}>{ch.kind}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}