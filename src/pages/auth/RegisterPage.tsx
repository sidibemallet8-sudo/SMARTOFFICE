import { ArrowLeft, Building2, UserCheck, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AuthLayout } from './AuthLayout';

export function RegisterPage() {
  return (
    <AuthLayout
      title="Créer un accès SMARTOFFICE"
      subtitle="Choisissez le parcours adapté à votre situation."
    >
      <div className="space-y-3">
        <Link
          to="/register/account"
          className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4 hover:border-blue-600 transition-colors dark:border-blue-900/60 dark:bg-blue-950/20 dark:hover:border-blue-500"
        >
          <UserCheck
            className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Créer un compte utilisateur (Mode Solo immédiat)
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Inscrivez votre compte personnel (nom, prénom, e-mail et mot de
              passe) pour accéder tout de suite au Mode Solo, sans organisation requise.
            </p>
          </div>
        </Link>

        <Link
          to="/register/organization"
          className="flex items-start gap-3 rounded-lg border border-slate-200 p-4 hover:border-blue-600 hover:bg-blue-50/40 transition-colors dark:border-slate-800 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
        >
          <Building2
            className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Créer une nouvelle organisation
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Parcours multi-étapes (nécessite une API serveur supplémentaire).
            </p>
          </div>
        </Link>

        <Link
          to="/register/join"
          className="flex items-start gap-3 rounded-lg border border-slate-200 p-4 hover:border-blue-600 hover:bg-blue-50/40 transition-colors dark:border-slate-800 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
        >
          <UserPlus
            className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Rejoindre une organisation existante
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Adhésion par code d’invitation (nécessite une API serveur
              supplémentaire).
            </p>
          </div>
        </Link>
      </div>

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retour à l’accueil d’accès</span>
        </Link>
      </div>
    </AuthLayout>
  );
}
