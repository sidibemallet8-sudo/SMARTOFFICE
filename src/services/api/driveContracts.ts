import { SERVICES_CONFIG } from '../../config/services';
import type { OfficeEditorCapabilities, OfficeEditorProvider } from '../../types/drive';
import { PUBLIC_APP_CONFIG } from './config';

export function getOfficeEditorCapabilities(): OfficeEditorCapabilities[] {
  const activeProvider = (PUBLIC_APP_CONFIG.officeEditorProvider ||
    'onlyoffice') as OfficeEditorProvider;
  const onlyOfficeUrlConfigured = SERVICES_CONFIG.onlyoffice.configured;
  const apiConfigured = SERVICES_CONFIG.api.configured;

  const onlyOfficeReady =
    activeProvider === 'onlyoffice' &&
    onlyOfficeUrlConfigured &&
    apiConfigured;

  const onlyOfficePendingReasons: string[] = [];
  if (!onlyOfficeUrlConfigured) {
    onlyOfficePendingReasons.push(
      'Serveur ONLYOFFICE DocumentServer non déployé (VITE_ONLYOFFICE_DOCUMENT_SERVER_URL vide).'
    );
  }
  if (!apiConfigured) {
    onlyOfficePendingReasons.push(
      'Backend FastAPI (VITE_API_BASE_URL) requis pour la signature JWT et le callback de sauvegarde.'
    );
  }

  return [
    {
      provider: 'onlyoffice',
      label: 'ONLYOFFICE Docs (Choix principal retenu)',
      protocol: 'DocumentServer API',
      supportedKinds: ['document', 'spreadsheet', 'presentation'],
      configured: onlyOfficeReady,
      choiceRetained: activeProvider === 'onlyoffice',
      documentServerUrlConfigured: onlyOfficeUrlConfigured,
      pendingReason:
        onlyOfficePendingReasons.length > 0
          ? onlyOfficePendingReasons.join(' ')
          : undefined,
    },
    {
      provider: 'collabora',
      label: 'Collabora Online (LibreOffice)',
      protocol: 'WOPI',
      supportedKinds: ['document', 'spreadsheet', 'presentation'],
      configured: activeProvider === 'collabora' && apiConfigured,
      choiceRetained: activeProvider === 'collabora',
      documentServerUrlConfigured: false,
      pendingReason:
        'Compatibilité secondaire uniquement ; ONLYOFFICE est le choix retenu.',
    },
  ];
}
