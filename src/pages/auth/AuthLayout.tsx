import { Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '../../components/ui/Logo';
import { PWAInstallButton } from '../../components/ui/PWAInstallButton';
import { useTheme } from '../../contexts/ThemeContext';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  maxWidthClass?: string;
}

export function AuthLayout({
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-md',
}: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:grid lg:grid-cols-12">
      {/* Panneau éditorial gauche (desktop) */}
      <div className="hidden lg:col-span-5 lg:flex lg:flex-col lg:justify-between border-r border-slate-200 bg-white p-10 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <Logo />
          <div className="mt-16 max-w-md">
            <p className="text-xs font-semibold tracking-wide text-blue-700 dark:text-blue-400">
              Environnement numérique de travail
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-900 text-balance dark:text-white">
              Unifiez vos équipes, projets, documents et procédures.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              SMARTOFFICE offre à chaque organisation un espace de travail
              cloisonné, adapté aux responsabilités de chacun : direction,
              encadrement et collaborateurs.
            </p>
          </div>

          <dl className="mt-12 grid grid-cols-1 gap-5 border-t border-slate-200 pt-8 dark:border-slate-800">
            <div>
              <dt className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Espaces isolés par organisation
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Chaque entreprise dispose de ses propres collaborateurs,
                projets, documents et règles d’accès.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Tableaux de bord adaptés aux rôles
              </dt>
              <dd className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Chaque utilisateur retrouve uniquement les informations et
                actions correspondant à sa fonction.
              </dd>
            </div>
          </dl>
        </div>

        <p className="text-xs text-slate-400 dark:text-slate-500">
          SMARTOFFICE · Espace de travail professionnel
        </p>
      </div>

      {/* Panneau formulaire droit */}
      <div className="flex min-h-screen flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7 lg:px-12">
        <div className="flex items-center justify-between gap-3">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark'
                  ? 'Passer en mode clair'
                  : 'Passer en mode sombre'
              }
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Clair</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sombre</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className={`mx-auto my-8 w-full ${maxWidthClass}`}>
          <div className="rounded-lg border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                {title}
              </h2>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            </div>

            {children}
          </div>
        </div>

        <div className="text-center text-xs text-slate-400 dark:text-slate-500">
          SMARTOFFICE · Environnement multi-organisations
        </div>
      </div>
    </div>
  );
}
