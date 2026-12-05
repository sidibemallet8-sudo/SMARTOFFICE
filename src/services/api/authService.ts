import { ApiClientError, apiGet, apiPost } from './apiClient';
import { PREPARED_FASTAPI_ENDPOINTS } from './config';
import {
  clearStoredAccessToken,
  getStoredAccessToken,
  setStoredAccessToken,
} from './tokenStorage';

export interface BackendRegisterRequest {
  nom: string;
  prenom: string;
  email: string;
  mot_de_passe: string;
}

export interface BackendLoginRequest {
  email: string;
  mot_de_passe: string;
}

export interface BackendOrganizationSummary {
  id?: string | null;
  name?: string | null;
  nom?: string | null;
  type?: string | null;
  sector?: string | null;
  country?: string | null;
  city?: string | null;
  businessEmail?: string | null;
  email?: string | null;
}

export interface BackendUserResponse {
  id: string;
  nom: string;
  prenom: string;
  email: string;
  statut: string;
  /** Contrat attendu côté FastAPI pour le contrôle d'accès et l'isolation multi-tenant */
  role?: string | null;
  organization_id?: string | null;
  organization?: BackendOrganizationSummary | null;
}

export interface BackendTokenResponse {
  access_token: string;
  token_type: string;
}

export async function registerUserAccount(
  payload: BackendRegisterRequest
): Promise<BackendUserResponse> {
  const res = await apiPost<BackendUserResponse>(
    PREPARED_FASTAPI_ENDPOINTS.authRegister,
    payload
  );
  return res.data;
}

export async function loginUserAccount(
  payload: BackendLoginRequest
): Promise<BackendUserResponse> {
  const tokenRes = await apiPost<BackendTokenResponse>(
    PREPARED_FASTAPI_ENDPOINTS.authLogin,
    payload
  );

  const accessToken = tokenRes.data?.access_token;
  if (!accessToken || typeof accessToken !== 'string') {
    clearStoredAccessToken();
    throw new ApiClientError(
      'Réponse d’authentification invalide reçue du serveur.'
    );
  }

  setStoredAccessToken(accessToken);

  try {
    return await fetchCurrentUser();
  } catch (err) {
    clearStoredAccessToken();
    throw err;
  }
}

export async function fetchCurrentUser(): Promise<BackendUserResponse> {
  const token = getStoredAccessToken();
  if (!token) {
    throw new ApiClientError('Aucun jeton de session actif.', {
      statusCode: 401,
      isUnauthorized: true,
    });
  }

  const res = await apiGet<BackendUserResponse>(
    PREPARED_FASTAPI_ENDPOINTS.authMe,
    { requiresAuth: true }
  );
  return res.data;
}

export function logoutUserAccount(): void {
  clearStoredAccessToken();
}
