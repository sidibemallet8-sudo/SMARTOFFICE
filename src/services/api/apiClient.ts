import { validateBackendUrl } from '../../config/backend';
import { recordTechnicalEvent } from '../diagnostics/liaBuffer';
import { PUBLIC_APP_CONFIG } from './config';
import {
  getStoredAccessToken,
  notifyUnauthorizedSession,
} from './tokenStorage';

export class ApiClientError extends Error {
  public readonly statusCode: number | null;
  public readonly isNetworkError: boolean;
  public readonly isTimeout: boolean;
  public readonly isUnauthorized: boolean;
  public readonly isForbidden: boolean;

  constructor(
    message: string,
    options?: {
      statusCode?: number | null;
      isNetworkError?: boolean;
      isTimeout?: boolean;
      isUnauthorized?: boolean;
      isForbidden?: boolean;
    }
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = options?.statusCode ?? null;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.isTimeout = options?.isTimeout ?? false;
    this.isUnauthorized = options?.isUnauthorized ?? false;
    this.isForbidden = options?.isForbidden ?? false;
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  requiresAuth?: boolean;
  customBaseUrl?: string;
}

function extractFastApiErrorMessage(
  parsedBody: unknown,
  statusCode: number
): string {
  if (parsedBody && typeof parsedBody === 'object' && 'detail' in parsedBody) {
    const detail = (parsedBody as { detail: unknown }).detail;
    if (typeof detail === 'string' && detail.trim().length > 0) {
      return detail;
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail
        .map((item) => {
          if (item && typeof item === 'object' && 'msg' in item) {
            return String((item as { msg: unknown }).msg);
          }
          return null;
        })
        .filter((msg): msg is string => Boolean(msg));
      if (messages.length > 0) {
        return messages.join(' · ');
      }
    }
  }
  if (statusCode === 403) {
    return 'Accès refusé pour cette opération (HTTP 403).';
  }
  return `Le serveur a répondu avec le statut HTTP ${statusCode}.`;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<{ data: T; statusCode: number; latencyMs: number }> {
  const {
    method = 'GET',
    body,
    requiresAuth = false,
    customBaseUrl,
  } = options;

  const effectiveValidation = customBaseUrl
    ? validateBackendUrl(customBaseUrl)
    : {
        baseUrl: PUBLIC_APP_CONFIG.apiBaseUrl,
        isValid: PUBLIC_APP_CONFIG.isApiValid,
        validationError: PUBLIC_APP_CONFIG.apiValidationError,
        timeoutMs: PUBLIC_APP_CONFIG.timeoutMs,
      };

  if (!effectiveValidation.isValid || !effectiveValidation.baseUrl) {
    const reason =
      effectiveValidation.validationError ??
      'Adresse du serveur backend non valide.';
    recordTechnicalEvent('warning', 'apiClient', reason);
    throw new ApiClientError(reason, { isNetworkError: false });
  }

  const baseUrl = effectiveValidation.baseUrl;
  const targetUrl = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (requiresAuth) {
    const token = getStoredAccessToken();
    if (!token) {
      recordTechnicalEvent(
        'warning',
        'apiClient',
        `Requête protégée ${method} ${path} annulée : aucun jeton JWT présent.`
      );
      throw new ApiClientError('Session absente ou expirée.', {
        statusCode: 401,
        isUnauthorized: true,
      });
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(
    () => controller.abort(),
    effectiveValidation.timeoutMs
  );
  const startedAt = performance.now();

  try {
    const response = await fetch(targetUrl, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const latencyMs = Math.round(performance.now() - startedAt);
    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    let parsedBody: unknown = null;

    if (response.status !== 204) {
      if (contentType.includes('application/json')) {
        try {
          parsedBody = await response.json();
        } catch {
          parsedBody = null;
          if (response.ok) {
            throw new ApiClientError(
              'Réponse JSON invalide reçue du serveur.',
              { statusCode: response.status }
            );
          }
        }
      } else {
        const text = await response.text();
        if (response.ok && text.trim().length > 0) {
          recordTechnicalEvent(
            'warning',
            'apiClient',
            `Réponse non JSON inattendue (${contentType || 'type inconnu'}) sur ${method} ${path}.`
          );
          throw new ApiClientError(
            'Le serveur a renvoyé un format de réponse inattendu (non JSON).',
            { statusCode: response.status }
          );
        }
        parsedBody = text ? { raw: text } : null;
      }
    }

    if (!response.ok) {
      const errorMsg = extractFastApiErrorMessage(parsedBody, response.status);
      const isUnauthorized = response.status === 401;
      const isForbidden = response.status === 403;

      if (isUnauthorized && requiresAuth) {
        notifyUnauthorizedSession();
      }

      recordTechnicalEvent(
        'error',
        'apiClient',
        `${method} ${path} -> HTTP ${response.status} (${latencyMs} ms) : ${errorMsg}`
      );

      throw new ApiClientError(errorMsg, {
        statusCode: response.status,
        isUnauthorized,
        isForbidden,
      });
    }

    recordTechnicalEvent(
      'info',
      'apiClient',
      `${method} ${path} réussi (HTTP ${response.status}, ${latencyMs} ms).`
    );

    return {
      data: parsedBody as T,
      statusCode: response.status,
      latencyMs,
    };
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err;
    }

    if (err instanceof DOMException && err.name === 'AbortError') {
      recordTechnicalEvent(
        'error',
        'apiClient',
        `Délai d’attente dépassé (${effectiveValidation.timeoutMs} ms) sur ${method} ${path}.`
      );
      throw new ApiClientError(
        `Le serveur n’a pas répondu dans le délai imparti (${effectiveValidation.timeoutMs} ms).`,
        { isTimeout: true }
      );
    }

    recordTechnicalEvent(
      'error',
      'apiClient',
      `Échec réseau ou CORS sur ${method} ${path} (${baseUrl}).`
    );
    throw new ApiClientError(
      `Impossible de joindre le serveur à l’adresse ${baseUrl}. Vérifiez la disponibilité du service et la configuration CORS.`,
      { isNetworkError: true }
    );
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}

export function apiGet<T>(
  path: string,
  options?: { requiresAuth?: boolean; customBaseUrl?: string }
) {
  return apiRequest<T>(path, {
    method: 'GET',
    requiresAuth: options?.requiresAuth,
    customBaseUrl: options?.customBaseUrl,
  });
}

export function apiPost<T>(
  path: string,
  body: unknown,
  options?: { requiresAuth?: boolean; customBaseUrl?: string }
) {
  return apiRequest<T>(path, {
    method: 'POST',
    body,
    requiresAuth: options?.requiresAuth,
    customBaseUrl: options?.customBaseUrl,
  });
}

export function apiPut<T>(
  path: string,
  body: unknown,
  options?: { requiresAuth?: boolean; customBaseUrl?: string }
) {
  return apiRequest<T>(path, {
    method: 'PUT',
    body,
    requiresAuth: options?.requiresAuth,
    customBaseUrl: options?.customBaseUrl,
  });
}

export function apiPatch<T>(
  path: string,
  body: unknown,
  options?: { requiresAuth?: boolean; customBaseUrl?: string }
) {
  return apiRequest<T>(path, {
    method: 'PATCH',
    body,
    requiresAuth: options?.requiresAuth,
    customBaseUrl: options?.customBaseUrl,
  });
}

export function apiDelete<T = null>(
  path: string,
  options?: { requiresAuth?: boolean; customBaseUrl?: string }
) {
  return apiRequest<T>(path, {
    method: 'DELETE',
    requiresAuth: options?.requiresAuth,
    customBaseUrl: options?.customBaseUrl,
  });
}
