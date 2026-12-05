import { useCallback, useEffect, useState } from 'react';
import { API_CONFIG } from '../services/api/config';
import { runBackendDiagnostics } from '../services/api/healthService';
import type { BackendDiagnostics } from '../types/api';

const INITIAL_DIAGNOSTICS: BackendDiagnostics = {
  baseUrl: API_CONFIG.baseUrl,
  isConfigured: API_CONFIG.isConfigured,
  overallStatus: API_CONFIG.isConfigured ? 'idle' : 'unconfigured',
  root: null,
  health: null,
  database: null,
  lastCheckedAt: null,
};

export function useBackendHealth(autoCheck = false) {
  const [diagnostics, setDiagnostics] =
    useState<BackendDiagnostics>(INITIAL_DIAGNOSTICS);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const checkBackend = useCallback(async (customBaseUrl?: string) => {
    setIsLoading(true);
    setDiagnostics((prev) => ({
      ...prev,
      overallStatus: 'loading',
    }));

    const result = await runBackendDiagnostics(customBaseUrl);
    setDiagnostics(result);
    setIsLoading(false);
    return result;
  }, []);

  useEffect(() => {
    if (autoCheck && API_CONFIG.isConfigured) {
      void checkBackend();
    }
  }, [autoCheck, checkBackend]);

  return {
    diagnostics,
    isLoading,
    checkBackend,
  };
}
