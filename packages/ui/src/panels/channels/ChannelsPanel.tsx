/**
 * Channels panel — **P3-24**, `01` section 6.
 *
 * Structure-only selection / visibility for channel rows (no pixels in React).
 * Split/Merge are **not** shown until they mutate core channel data for real.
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
}

export function ChannelsPanel({
  channels,
  activeId,
  onSelect,
  onToggleVisible,
}: ChannelsPanelProps) {
  return (
    <div className="psy-channels-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <p style={{ margin: 0, fontSize: 11, opacity: 0.65 }}>
        Select / eye only — no pixel view yet.
      </p>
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