import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import type { WpPluginConfig } from './types/anime';
import './styles/app.css';

declare global {
  interface Window {
    animeGuesserConfig?: Partial<WpPluginConfig>;
  }
}

function resolveRuntimeConfig(rootEl: HTMLElement): WpPluginConfig {
  let attrConfig: Partial<WpPluginConfig> = {};
  const rawAttr = rootEl.getAttribute('data-agwp-config');
  if (rawAttr) {
    try {
      attrConfig = JSON.parse(rawAttr) as Partial<WpPluginConfig>;
    } catch {
      attrConfig = {};
    }
  }

  const globalConfig = window.animeGuesserConfig ?? {};
  const merged = { ...attrConfig, ...globalConfig };

  return {
    version: merged.version ?? '0.1.0',
    defaultMode: merged.defaultMode ?? 'hub',
    socketServerUrl:
      merged.socketServerUrl ??
      import.meta.env.VITE_SOCKET_SERVER_URL ??
      'http://localhost:4000',
    dataSourceMode: merged.dataSourceMode ?? 'hybrid',
    restBaseUrl: merged.restBaseUrl,
    restNonce: merged.restNonce,
    fallbackDataUrl: merged.fallbackDataUrl,
    pluginUrl: merged.pluginUrl,
    wpUser: merged.wpUser ?? null,
  };
}

function mountApp(): void {
  const rootEl = document.getElementById('anime-guesser-root');
  if (!rootEl) {
    return;
  }

  const config = resolveRuntimeConfig(rootEl);
  createRoot(rootEl).render(
    <React.StrictMode>
      <App config={config} />
    </React.StrictMode>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountApp);
} else {
  mountApp();
}
