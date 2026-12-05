import { ArrowLeft, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { submitPasswordRecoveryContract } from '../../services/api/authContracts';
import { validateEmail } from '../../utils/formatters';
import { AuthLayout } from './AuthLayout';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim() || !validateEmail(email)) {
      setError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    setError(undefined);
    setIsSubmitting(true);
    const result = await submitPasswordRecoveryContract(email);
    setIsSubmitting(false);
    setNotice(result.userMessage);
  };

  return (
    <AuthLayout
      title="Récupération de mot de passe"
      subtitle="Saisissez l’adresse e-mail associée à votre compte professionnel."
    >
      {notice ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <p className="text-xs leading-relaxed">{notice}</p>
          </div>
          <Link to="/login" className="block">
            <Button
              variant="secondary"
              className="w-full"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Retour à la connexion
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <Input
            label="Adresse e-mail du compte"
            type="email"
            placeholder="nom.prenom@organisation.fr"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(undefined);
            }}
            error={error}
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
          />

          <Button
            type="submit"
            className="w-full"
            size="lg"
            isLoading={isSubmitting}
          >
            Demander la réinitialisation
          </Button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline dark:text-blue-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Retour à la page de connexion</span>
        </Link>
      </div>
    </AuthLayout>
  );
}
