import { ApiClientError } from './apiClient';

/**
 * Vérifie qu'un identifiant d'organisation issu du serveur est présent
 * avant d'émettre un appel vers une route métier multi-tenant.
 */
export function assertOrganizationId(
  organizationId: string | null | undefined
): string {
  const clean = typeof organizationId === 'string' ? organizationId.trim() : '';
  if (!clean) {
    throw new ApiClientError(
      'Aucune organisation active n’est configurée sur votre compte.',
      { statusCode: 400 }
    );
  }
  return clean;
}
