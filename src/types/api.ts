export type BackendConnectionStatus =
  | 'idle'
  | 'loading'
  | 'connected'
  | 'degraded'
  | 'unreachable'
  | 'unconfigured';

export interface ApiProbeResult<T = unknown> {
  endpoint: '/' | '/health' | '/health/database';
  ok: boolean;
  statusCode: number | null;
  latencyMs: number | null;
  data: T | null;
  errorMessage: string | null;
  checkedAt: string;
}

export interface ApiRootPayload {
  message?: string;
  service?: string;
  version?: string;
  [key: string]: unknown;
}

export interface HealthPayload {
  status?: string;
  [key: string]: unknown;
}

export interface DatabaseHealthPayload {
  status?: string;
  database?: string;
  [key: string]: unknown;
}

export interface BackendDiagnostics {
  baseUrl: string;
  isConfigured: boolean;
  overallStatus: BackendConnectionStatus;
  root: ApiProbeResult<ApiRootPayload> | null;
  health: ApiProbeResult<HealthPayload> | null;
  database: ApiProbeResult<DatabaseHealthPayload> | null;
  lastCheckedAt: string | null;
}
