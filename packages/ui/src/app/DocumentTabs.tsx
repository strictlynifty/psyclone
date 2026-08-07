/**
 * Multi-document tabs — **P2-36** depth.
 */

import type { ReactNode } from 'react';

import {
  selectActiveTabId,
  selectTabs,
  useSessionStore,
} from '@psyclone/ui-state';

export function DocumentTabs(): ReactNode {
  const tabs = useSessionStore(selectTabs);
  const active = useSessionStore(selectActiveTabId);
  const setActiveTab = useSessionStore((s) => s.setActiveTab);
  const closeActiveDocument = useSessionStore((s) => s.closeActiveDocument);
  const newDocument = useSessionStore((s) => s.newDocument);

  return (
    <div className="psy-doc-tabs" data-testid="document-tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={t.id === active}
          className={t.id === active ? 'psy-doc-tab psy-doc-tab-active' : 'psy-doc-tab'}
          data-testid={`doc-tab-${t.id}`}
          onClick={() => {
            setActiveTab(t.id);
          }}
        >
          {t.document.title}
          {t.document.dirty ? ' •' : ''}
        </button>
      ))}
      <button
        type="button"
        className="psy-doc-tab psy-doc-tab-action"
        title="New document"
        data-testid="doc-tab-new"
        onClick={() => {
          newDocument();
        }}
      >
        +
      </button>
      <button
        type="button"
        className="psy-doc-tab psy-doc-tab-action"
        title="Close document"
        data-testid="doc-tab-close"
        onClick={() => {
          closeActiveDocument();
        }}
      >
        ×
      </button>
    </div>
  );
}