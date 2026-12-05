import { motion } from 'motion/react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

interface LaunchSplashScreenProps {
  onComplete: () => void;
  durationMs?: number;
}

/**
 * Écran de démarrage minimaliste plein écran inspiré de WhatsApp :
 * - Fond noir pur (#000000)
 * - Icône SMARTOFFICE détourée (sans fond) centrée à l'écran
 * - Pied de page centré : "from" + logo OCTA détouré sur le même fond noir
 * - Durée par défaut : 15 secondes (15 000 ms)
 */
export function LaunchSplashScreen({
  onComplete,
  durationMs = 15000,
}: LaunchSplashScreenProps) {
  const { t } = useTranslation();

  useEffect(() => {
    const safeDuration = Math.max(durationMs, 1000);
    const timer = globalThis.setTimeout(() => {
      onComplete();
    }, safeDuration);
    return () => globalThis.clearTimeout(timer);
  }, [durationMs, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="SMARTOFFICE"
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-black px-6 pt-6 pb-10 text-white select-none"
    >
      {/* Bouton discret en haut à droite pour passer sans altérer le rendu minimal */}
      <div className="flex w-full max-w-5xl justify-end">
        <button
          type="button"
          onClick={onComplete}
          className="text-[11px] font-normal text-neutral-700 hover:text-neutral-300 transition-colors cursor-pointer"
        >
          {t('common.skip')}
        </button>
      </div>

      {/* Centre exact : icône SMARTOFFICE détourée sans fond ni texte superflu */}
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="flex flex-1 items-center justify-center"
      >
        <img
          src="/brand/smartoffice-icon-cutout.png"
          alt="SMARTOFFICE"
          width={96}
          height={111}
          className="h-24 w-auto object-contain sm:h-28"
        />
      </motion.div>

      {/* Bas centré exact style WhatsApp : "from" puis logo Octa sans encadré */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.45, delay: 0.15 }}
        className="flex flex-col items-center gap-1.5 pb-2 text-center"
      >
        <span className="text-xs font-normal tracking-normal text-neutral-500">
          from
        </span>
        <img
          src="/brand/octa-logo-cutout.png"
          alt="OCTA Technology Group"
          width={140}
          height={39}
          className="h-7 w-auto object-contain"
        />
      </motion.div>
    </div>
  );
}
