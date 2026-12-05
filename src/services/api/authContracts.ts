import type {
  EmployeeJoinPayload,
  OrganizationRegistrationPayload,
} from '../../types/organization';
import { recordTechnicalEvent } from '../diagnostics/liaBuffer';

export interface ServiceContractResult {
  executed: boolean;
  /** Message sobre destiné à l'utilisateur final, sans détails techniques internes */
  userMessage: string;
}

/**
 * Contrats complémentaires non encore présents dans les 6 routes actuelles du backend
 * (création d'organisation, invitations, adhésion employé, récupération de mot de passe).
 * Aucune fausse réussite n'est simulée.
 */
export async function submitPasswordRecoveryContract(
  email: string
): Promise<ServiceContractResult> {
  recordTechnicalEvent(
    'info',
    'authContracts',
    `Demande de récupération pour ${email} : nécessite une route serveur dédiée non incluse dans les 6 routes actuelles.`
  );
  return {
    executed: false,
    userMessage:
      'La récupération de mot de passe nécessite une API serveur dédiée qui n’est pas encore disponible. Contactez votre administrateur.',
  };
}

export async function submitOrganizationRegistrationContract(
  payload: OrganizationRegistrationPayload
): Promise<ServiceContractResult> {
  recordTechnicalEvent(
    'info',
    'authContracts',
    `Inscription d'organisation (${payload.organization.name}) : nécessite une API dédiée supplémentaire non incluse dans les 6 routes actuelles.`
  );
  return {
    executed: false,
    userMessage:
      'La création d’organisation complète nécessite une API serveur supplémentaire non encore disponible. Pour créer un compte utilisateur sur le service actuel, utilisez « Créer un compte utilisateur ».',
  };
}

export async function verifyInvitationCodeContract(
  code: string
): Promise<ServiceContractResult> {
  recordTechnicalEvent(
    'info',
    'authContracts',
    `Vérification du code (${code.slice(0, 4)}***) : nécessite une API d'invitations supplémentaire.`
  );
  return {
    executed: false,
    userMessage:
      'La vérification des codes d’invitation nécessite une API serveur supplémentaire qui n’est pas encore disponible.',
  };
}

export async function submitEmployeeJoinContract(
  payload: EmployeeJoinPayload
): Promise<ServiceContractResult> {
  recordTechnicalEvent(
    'info',
    'authContracts',
    `Adhésion employé (${payload.email}) : nécessite une API d'invitations supplémentaire.`
  );
  return {
    executed: false,
    userMessage:
      'Le rattachement par code d’invitation nécessite une API serveur supplémentaire qui n’est pas encore disponible.',
  };
}
