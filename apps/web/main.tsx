/**
 * Web shell entry — same UI mount as Electron renderer, no preload bridge.
 * Spec: 03 §2.1 UI cannot know it is in Electron; browser is a supported host.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { AppShell, coreGeneration, reloadCore } from '@psyclone/ui';

import '@psyclone/tokens/tokens.css';
import '@psyclone/ui/app.css';

console.info(
  '[psyclone-web] browser shell — no Electron preload. ' +
    'VPS has no GPU; expect WebGL2 software or CPU compositor.',
);

(globalThis as unknown as { psycloneDev?: unknown }).psycloneDev = {
  reloadCore,
  coreGeneration,
};

// Align with mockup skin attributes (dark / dark rung).
document.documentElement.dataset.theme = 'dark';
document.documentElement.dataset.brightness = 'dark';

const container = document.getElementById('psyclone-root');
if (container === null) {
  throw new Error('web: #psyclone-root missing');
}

createRoot(container).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
