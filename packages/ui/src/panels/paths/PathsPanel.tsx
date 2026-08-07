/**
 * Paths panel scaffold — **P3-14** UI half.
 */
export interface PathListItem {
  id: string;
  name: string;
  visible: boolean;
}

export interface PathsPanelProps {
  paths: PathListItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onMakeWorkPath?: () => void;
  onPathToSelection?: () => void;
  onSelectionToPath?: () => void;
}

export function PathsPanel({
  paths,
  activeId,
  onSelect,
  onMakeWorkPath,
  onPathToSelection,
  onSelectionToPath,
}: PathsPanelProps) {
  return (
    <div className="psy-paths-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
        <button type="button" onClick={onMakeWorkPath}>
          Work Path
        </button>
        <button type="button" onClick={onPathToSelection}>
          Path → Sel
        </button>
        <button type="button" onClick={onSelectionToPath}>
          Sel → Path
        </button>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
        {paths.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onSelect(p.id)}
              style={{
                width: "100%",
                textAlign: "left",
                background: p.id === activeId ? "#3a3a3a" : "transparent",
                border: "none",
                color: "inherit",
                opacity: p.visible ? 1 : 0.5,
                padding: "4px 6px",
                cursor: "pointer",
              }}
            >
              {p.name}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}