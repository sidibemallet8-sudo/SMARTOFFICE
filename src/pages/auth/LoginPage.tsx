import {
  Building2,
  Compass,
  Eye,
  EyeOff,
  Lock,
  Mail,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAuth } from '../../contexts/AuthContext';
import { ApiClientError } from '../../services/api/apiClient';
import { cn } from '../../utils/cn';
import { validateEmail } from '../../utils/formatters';
import { AuthLayout } from './AuthLayout';

interface FormErrors {
  email?: string;
  password?: string;
}

type AccessTab = 'signin' | 'signup';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    loginWithCredentials,
    enterPreviewMode,
    sessionExpiredNotice,
    clearSessionExpiredNotice,
  } = useAuth();

  const [accessPanelOpen, setAccessPanelOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<AccessTab>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (nextEmail: string, nextPassword: string): FormErrors => {
    const nextErrors: FormErrors = {};
    if (!nextEmail.trim()) {
      nextErrors.email = 'Veuillez saisir votre adresse e-mail.';
    } else if (!validateEmail(nextEmail)) {
      nextErrors.email = 'Le format de l’adresse e-mail est invalide.';
    }
    if (!nextPassword) {
      nextErrors.password = 'Veuillez saisir votre mot de passe.';
    }
    return nextErrors;
  };

  const handleLoginSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    clearSessionExpiredNotice();
    const validationErrors = validate(email, password);
    setErrors(validationErrors);
    setFeedbackError(null);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithCredentials(email, password);
      setPassword('');
      navigate('/');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setFeedbackError(err.message);
      } else {
        setFeedbackError(
          'Une erreur est survenue lors de la tentative de connexion.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExplorePreview = () => {
    clearSessionExpiredNotice();
    enterPreviewMode('director');
    navigate('/');
  };

  const displayedError = feedbackError ?? sessionExpiredNotice;

  return (
    <AuthLayout
      title={t('auth.accessTitle')}
      subtitle={t('auth.accessSubtitle')}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Button
            type="button"
            variant={accessPanelOpen ? 'primary' : 'secondary'}
            className="w-full"
            onClick={() => setAccessPanelOpen(true)}
          >
            {t('auth.signInOrSignUp')}
          </Button>
        </div>

        {accessPanelOpen && (
          <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
            <div
              role="tablist"
              aria-label="Mode d’accès au compte"
              className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'signin'}
                onClick={() => {
                  setActiveTab('signin');
                  setFeedbackError(null);
                }}
                className={cn(
                  'rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'signin'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {t('auth.existingUserTab')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'signup'}
                onClick={() => {
                  setActiveTab('signup');
                  setFeedbackError(null);
                }}
                className={cn(
                  'rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  activeTab === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {t('auth.newUserTab')}
              </button>
            </div>

            {activeTab === 'signin' ? (
              <form
                onSubmit={(e) => void handleLoginSubmit(e)}
                noValidate
                className="mt-4 space-y-4"
              >
                {displayedError && (
                  <div
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                  >
                    {displayedError}
                  </div>
                )}

                <Input
                  label={t('auth.emailLabel')}
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="nom.prenom@organisation.fr"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email)
                      setErrors((prev) => ({ ...prev, email: undefined }));
                  }}
                  error={errors.email}
                  leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
                />

                <div>
                  <Input
                    label={t('auth.passwordLabel')}
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Saisissez votre mot de passe"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password)
                        setErrors((prev) => ({ ...prev, password: undefined }));
                    }}
                    error={errors.password}
                    leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
                    rightElement={
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword
                            ? 'Masquer le mot de passe'
                            : 'Afficher le mot de passe'
                        }
                        className="flex h-7 w-7 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    }
                  />
                  <div className="mt-2 flex justify-end">
                    <Link
                      to="/forgot-password"
                      className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {t('auth.forgotPassword')}
                    </Link>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full"
                  size="md"
                  isLoading={isSubmitting}
                >
                  {t('auth.loginButton')}
                </Button>
              </form>
            ) : (
              <div className="mt-4 space-y-3">
                <Link
                  to="/register/account"
                  className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3.5 hover:border-blue-600 transition-colors dark:border-blue-900/60 dark:bg-blue-950/20 dark:hover:border-blue-500"
                >
                  <UserCheck
                    className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t('auth.createSoloTitle')}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {t('auth.createSoloDesc')}
                    </p>
                  </div>
                </Link>

                <Link
                  to="/register/organization"
                  className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 hover:border-blue-600 hover:bg-blue-50/40 transition-colors dark:border-slate-800 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
                >
                  <Building2
                    className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t('auth.createOrgTitle')}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {t('auth.createOrgDesc')}
                    </p>
                  </div>
                </Link>

                <Link
                  to="/register/join"
                  className="flex items-start gap-3 rounded-lg border border-slate-200 p-3.5 hover:border-blue-600 hover:bg-blue-50/40 transition-colors dark:border-slate-800 dark:hover:border-blue-500 dark:hover:bg-blue-950/30"
                >
                  <UserPlus
                    className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {t('auth.joinOrgTitle')}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {t('auth.joinOrgDesc')}
                    </p>
                  </div>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
        <span className="text-xs text-slate-400 dark:text-slate-500">
          {t('common.or')}
        </span>
        <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
      </div>

      <div className="space-y-3">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="w-full"
          onClick={handleExplorePreview}
          leftIcon={<Compass className="h-4 w-4" aria-hidden="true" />}
        >
          {t('common.explorePreview')}
        </Button>
        <p className="text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {t('auth.previewHelper')}
        </p>
        <div className="pt-1 text-center">
          <Link
            to="/welcome"
            className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
          >
            {t('auth.backToLanding')}
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
