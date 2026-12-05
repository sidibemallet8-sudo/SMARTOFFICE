import { ArrowLeft, CheckCircle2, Eye, EyeOff, Lock, Mail, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ApiClientError } from '../../services/api/apiClient';
import {
  registerUserAccount,
  type BackendUserResponse,
} from '../../services/api/authService';
import { validateEmail } from '../../utils/formatters';
import { AuthLayout } from './AuthLayout';

interface RegisterAccountErrors {
  nom?: string;
  prenom?: string;
  email?: string;
  mot_de_passe?: string;
  confirmation?: string;
}

export function RegisterAccountPage() {
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [email, setEmail] = useState('');
  const [motDePasse, setMotDePasse] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState<RegisterAccountErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [createdUser, setCreatedUser] = useState<BackendUserResponse | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validate = (): RegisterAccountErrors => {
    const next: RegisterAccountErrors = {};
    const cleanNom = nom.trim();
    const cleanPrenom = prenom.trim();

    if (cleanNom.length < 2 || cleanNom.length > 100) {
      next.nom = 'Le nom doit contenir entre 2 et 100 caractères.';
    }
    if (cleanPrenom.length < 2 || cleanPrenom.length > 100) {
      next.prenom = 'Le prénom doit contenir entre 2 et 100 caractères.';
    }
    if (!email.trim() || !validateEmail(email)) {
      next.email = 'Saisissez une adresse e-mail valide.';
    }
    if (motDePasse.length < 12 || motDePasse.length > 128) {
      next.mot_de_passe =
        'Le mot de passe doit contenir au moins 12 caractères.';
    }
    if (confirmation !== motDePasse) {
      next.confirmation = 'La confirmation ne correspond pas au mot de passe.';
    }
    return next;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    const validationErrors = validate();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await registerUserAccount({
        nom: nom.trim(),
        prenom: prenom.trim(),
        email: email.trim().toLowerCase(),
        mot_de_passe: motDePasse,
      });
      setMotDePasse('');
      setConfirmation('');
      setCreatedUser(user);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Impossible de finaliser l’inscription pour le moment.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Créer un compte SMARTOFFICE"
      subtitle="Démarrez en Mode Solo dès votre connexion ou rejoignez plus tard une organisation."
      maxWidthClass="max-w-md"
    >
      {createdUser ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              <div>
                <p className="font-semibold">Compte créé avec succès</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Bienvenue {createdUser.prenom} {createdUser.nom} (
                  {createdUser.email}). Connectez-vous pour ouvrir
                  immédiatement votre espace Mode Solo.
                </p>
              </div>
            </div>
          </div>

          <Link to="/login" className="block">
            <Button className="w-full" size="md">
              Aller à la page de connexion
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Nom *"
              name="nom"
              autoComplete="family-name"
              placeholder="Nom"
              value={nom}
              onChange={(e) => {
                setNom(e.target.value);
                if (errors.nom) setErrors((p) => ({ ...p, nom: undefined }));
              }}
              error={errors.nom}
              leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
            />
            <Input
              label="Prénom *"
              name="prenom"
              autoComplete="given-name"
              placeholder="Prénom"
              value={prenom}
              onChange={(e) => {
                setPrenom(e.target.value);
                if (errors.prenom)
                  setErrors((p) => ({ ...p, prenom: undefined }));
              }}
              error={errors.prenom}
              leftIcon={<User className="h-4 w-4" aria-hidden="true" />}
            />
          </div>

          <Input
            label="Adresse e-mail *"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="nom.prenom@organisation.fr"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
            }}
            error={errors.email}
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
          />

          <Input
            label="Mot de passe *"
            type={showPassword ? 'text' : 'password'}
            name="mot_de_passe"
            autoComplete="new-password"
            placeholder="Minimum 12 caractères"
            helperText="Au moins 12 caractères requis."
            value={motDePasse}
            onChange={(e) => {
              setMotDePasse(e.target.value);
              if (errors.mot_de_passe)
                setErrors((p) => ({ ...p, mot_de_passe: undefined }));
            }}
            error={errors.mot_de_passe}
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

          <Input
            label="Confirmation du mot de passe *"
            type={showPassword ? 'text' : 'password'}
            name="confirmation"
            autoComplete="new-password"
            placeholder="Confirmez votre mot de passe"
            value={confirmation}
            onChange={(e) => {
              setConfirmation(e.target.value);
              if (errors.confirmation)
                setErrors((p) => ({ ...p, confirmation: undefined }));
            }}
            error={errors.confirmation}
            leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
          />

          <Button
            type="submit"
            className="w-full"
            size="md"
            isLoading={isSubmitting}
          >
            Créer mon compte
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Déjà inscrit ? Se connecter</span>
        </Link>
      </div>
    </AuthLayout>
  );
}
