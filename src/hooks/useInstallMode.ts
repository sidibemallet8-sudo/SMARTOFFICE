import { useEffect, useState } from 'react';

export interface InstallModeState {
  isInstalledPwa: boolean;
  displayMode: 'browser' | 'standalone' | 'minimal-ui' | 'window-controls-overlay';
}

function detectInstallMode(): InstallModeState {
  if (typeof window === 'undefined') {
    return { isInstalledPwa: false, displayMode: 'browser' };
  }

  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) {
    return { isInstalledPwa: true, displayMode: 'standalone' };
  }

  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      return { isInstalledPwa: true, displayMode: 'standalone' };
    }
    if (window.matchMedia('(display-mode: window-controls-overlay)').matches) {
      return { isInstalledPwa: true, displayMode: 'window-controls-overlay' };
    }
    if (window.matchMedia('(display-mode: minimal-ui)').matches) {
      return { isInstalledPwa: true, displayMode: 'minimal-ui' };
    }
  }

  return { isInstalledPwa: false, displayMode: 'browser' };
}

/**
 * Détecte de manière fiable si SMARTOFFICE s'exécute comme application PWA installée
 * (display-mode standalone / minimal-ui / iOS navigator.standalone) ou dans un navigateur web.
 */
export function useInstallMode(): InstallModeState {
  const [state, setState] = useState<InstallModeState>(detectInstallMode);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const queries = [
      window.matchMedia('(display-mode: standalone)'),
      window.matchMedia('(display-mode: minimal-ui)'),
      window.matchMedia('(display-mode: window-controls-overlay)'),
    ];

    const update = () => setState(detectInstallMode());
    queries.forEach((mq) => mq.addEventListener('change', update));
    return () => {
      queries.forEach((mq) => mq.removeEventListener('change', update));
    };
  }, []);

  return state;
}
