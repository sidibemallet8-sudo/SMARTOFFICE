/**
 * ============================================================================
 * CONFIGURATION EXCLUSIVE DU BACKEND SMARTOFFICE VIA VITE_API_BASE_URL
 * ============================================================================
 * Aucune URL de backend n'est codée en dur dans le bundle frontend.
 * Le frontend utilise exclusivement la variable publique `VITE_API_BASE_URL`.
 */
function readEnvApiBaseUrl(): string {
  const env = import.meta.env as Record<string, string | undefined> | undefined;
  return (env?.VITE_API_BASE_URL ?? '').trim().replace(/\/+$/, '');
}

export const BACKEND_URL = readEnvApiBaseUrl();

export interface BackendConfigValidation {
  rawUrl: string;
  baseUrl: string;
  isValid: boolean;
  isHttps: boolean;
  isLocalTemporary: boolean;
  validationError: string | null;
  timeoutMs: number;
}

export function validateBackendUrl(rawUrl: string): BackendConfigValidation {
  const trimmed = rawUrl.trim();
  const normalized = trimmed.replace(/\/+$/, '');

  if (!normalized) {
    return {
      rawUrl,
      baseUrl: '',
      isValid: false,
      isHttps: false,
      isLocalTemporary: false,
      validationError:
        'Aucune adresse backend configurée dans VITE_API_BASE_URL.',
      timeoutMs: 8000,
    };
  }

  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        rawUrl,
        baseUrl: '',
        isValid: false,
        isHttps: false,
        isLocalTemporary: false,
        validationError:
          'Le protocole de VITE_API_BASE_URL doit être http:// ou https://.',
        timeoutMs: 8000,
      };
    }

    const isLocalTemporary =
      parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';

    return {
      rawUrl,
      baseUrl: normalized,
      isValid: true,
      isHttps: parsed.protocol === 'https:',
      isLocalTemporary,
      validationError: null,
      timeoutMs: 8000,
    };
  } catch {
    return {
      rawUrl,
      baseUrl: '',
      isValid: false,
      isHttps: false,
      isLocalTemporary: false,
      validationError:
        "L'adresse configurée dans VITE_API_BASE_URL n'est pas une URL valide.",
      timeoutMs: 8000,
    };
  }
}

export const BACKEND_CONFIG = validateBackendUrl(BACKEND_URL);
