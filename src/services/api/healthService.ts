import type {
  ApiProbeResult,
  ApiRootPayload,
  BackendConnectionStatus,
  BackendDiagnostics,
  DatabaseHealthPayload,
  HealthPayload,
} from '../../types/api';
import { ApiClientError, apiGet } from './apiClient';
import { API_CONFIG, PREPARED_FASTAPI_ENDPOINTS } from './config';

async function runProbe<T>(
  endpoint: '/' | '/health' | '/health/database',
  customBaseUrl?: string
): Promise<ApiProbeResult<T>> {
  const checkedAt = new Date().toISOString();

  try {
    const result = await apiGet<T>(endpoint, { customBaseUrl });
    return {
      endpoint,
      ok: true,
      statusCode: result.statusCode,
      latencyMs: result.latencyMs,
      data: result.data,
      errorMessage: null,
      checkedAt,
    };
  } catch (err) {
    const apiErr = err instanceof ApiClientError ? err : null;
    return {
      endpoint,
      ok: false,
      statusCode: apiErr?.statusCode ?? null,
      latencyMs: null,
      data: null,
      errorMessage:
        apiErr?.message ?? 'Erreur lors de la vérification du service.',
      checkedAt,
    };
  }
}

export function fetchApiRoot(customBaseUrl?: string) {
  return runProbe<ApiRootPayload>(
    PREPARED_FASTAPI_ENDPOINTS.root,
    customBaseUrl
  );
}

export function fetchHealthStatus(customBaseUrl?: string) {
  return runProbe<HealthPayload>(
    PREPARED_FASTAPI_ENDPOINTS.health,
    customBaseUrl
  );
}

export function fetchDatabaseHealth(customBaseUrl?: string) {
  return runProbe<DatabaseHealthPayload>(
    PREPARED_FASTAPI_ENDPOINTS.databaseHealth,
    customBaseUrl
  );
}

export async function runBackendDiagnostics(
  overrideBaseUrl?: string
): Promise<BackendDiagnostics> {
  const effectiveBaseUrl = (overrideBaseUrl ?? API_CONFIG.baseUrl)
    .trim()
    .replace(/\/+$/, '');
  const isConfigured = effectiveBaseUrl.length > 0;
  const checkedAt = new Date().toISOString();

  if (!isConfigured) {
    return {
      baseUrl: '',
      isConfigured: false,
      overallStatus: 'unconfigured',
      root: null,
      health: null,
      database: null,
      lastCheckedAt: checkedAt,
    };
  }

  const [root, health, database] = await Promise.all([
    fetchApiRoot(effectiveBaseUrl),
    fetchHealthStatus(effectiveBaseUrl),
    fetchDatabaseHealth(effectiveBaseUrl),
  ]);

  const dbHealthy =
    database.ok &&
    (database.data?.status === undefined || database.data.status === 'ok');

  let overallStatus: BackendConnectionStatus = 'unreachable';
  if (root.ok && health.ok && dbHealthy) {
    overallStatus = 'connected';
  } else if (root.ok || health.ok || database.ok) {
    overallStatus = 'degraded';
  }

  return {
    baseUrl: effectiveBaseUrl,
    isConfigured: true,
    overallStatus,
    root,
    health,
    database,
    lastCheckedAt: checkedAt,
  };
}
