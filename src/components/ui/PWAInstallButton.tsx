import { Download, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { Button } from './Button';
import { Modal } from './Modal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => void install()}
        leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
        title="Installer SMARTOFFICE sur cet appareil"
      >
        {compact ? 'Installer' : 'Installer l’application'}
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setShowIOSGuide(true)}
          leftIcon={<Smartphone className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          {compact ? 'Installer' : 'Installer sur iOS'}
        </Button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title="Installer SMARTOFFICE sur iPhone / iPad"
          subtitle="Accès plein écran depuis votre écran d’accueil"
          maxWidthClass="max-w-sm"
        >
          <ol className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
            <li>
              1. Touchez le bouton <strong>Partager</strong> dans la barre de
              Safari.
            </li>
            <li>
              2. Faites défiler et sélectionnez{' '}
              <strong>Sur l’écran d’accueil</strong>.
            </li>
            <li>
              3. Confirmez en touchant <strong>Ajouter</strong>.
            </li>
          </ol>
          <div className="mt-5 flex justify-end">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowIOSGuide(false)}
            >
              Fermer
            </Button>
          </div>
        </Modal>
      </>
    );
  }

  return null;
}
