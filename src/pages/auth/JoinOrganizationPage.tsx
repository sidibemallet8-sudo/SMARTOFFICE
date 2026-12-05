import { ArrowLeft, Eye, EyeOff, KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import {
  submitEmployeeJoinContract,
  verifyInvitationCodeContract,
} from '../../services/api/authContracts';
import { validateEmail } from '../../utils/formatters';
import { AuthLayout } from './AuthLayout';

export function JoinOrganizationPage() {
  const [invitationCode, setInvitationCode] = useState('');
  const [codeCheckNotice, setCodeCheckNotice] = useState<string | null>(null);
  const [checkingCode, setCheckingCode] = useState(false);

  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitNotice, setSubmitNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleCheckCode = async () => {
    if (!invitationCode.trim()) {
      setErrors((prev) => ({
        ...prev,
        invitationCode: 'Saisissez le code d’invitation fourni par votre organisation.',
      }));
      return;
    }
    setErrors((prev) => ({ ...prev, invitationCode: '' }));
    setCheckingCode(true);
    const result = await verifyInvitationCodeContract(invitationCode.trim());
    setCheckingCode(false);
    setCodeCheckNotice(result.userMessage);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const next: Record<string, string> = {};

    if (!invitationCode.trim()) {
      next.invitationCode = 'Le code d’invitation est obligatoire.';
    }
    if (!lastName.trim()) next.lastName = 'Le nom est requis.';
    if (!firstName.trim()) next.firstName = 'Le prénom est requis.';
    if (!email.trim() || !validateEmail(email)) {
      next.email = 'Saisissez une adresse e-mail valide.';
    }
    if (!jobTitle.trim()) next.jobTitle = 'Le poste occupé est requis.';
    if (password.length < 12 || password.length > 128) {
      next.password =
        'Le mot de passe doit contenir entre 12 et 128 caractères.';
    }
    if (confirmPassword !== password) {
      next.confirmPassword = 'La confirmation ne correspond pas au mot de passe.';
    }

    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setIsSubmitting(true);
    const result = await submitEmployeeJoinContract({
      invitationCode: invitationCode.trim(),
      lastName: lastName.trim(),
      firstName: firstName.trim(),
      email: email.trim(),
      phone: phone.trim() || undefined,
      jobTitle: jobTitle.trim(),
      department: department.trim() || undefined,
      employeeCode: employeeCode.trim() || undefined,
      password,
    });
    setIsSubmitting(false);
    setSubmitNotice(result.userMessage);
  };

  return (
    <AuthLayout
      title="Rejoindre une organisation"
      subtitle="Inscription employé sur présentation d’un code d’invitation valide."
      maxWidthClass="max-w-xl"
    >
      {submitNotice ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <p className="leading-relaxed">{submitNotice}</p>
          </div>
          <Link to="/login" className="block">
            <Button
              variant="secondary"
              className="w-full"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
            >
              Retour à l’accueil d’accès
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Code d’invitation de l’organisation *"
                  placeholder="Code transmis par votre administrateur"
                  value={invitationCode}
                  onChange={(e) => setInvitationCode(e.target.value)}
                  error={errors.invitationCode}
                  leftIcon={<KeyRound className="h-4 w-4" aria-hidden="true" />}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                isLoading={checkingCode}
                onClick={() => void handleCheckCode()}
              >
                Vérifier le code
              </Button>
            </div>
            {codeCheckNotice && (
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {codeCheckNotice}
              </p>
            )}
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Selon la politique de l’organisation, votre adhésion pourra
              nécessiter l’approbation d’un administrateur avant l’ouverture des
              accès.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Nom *"
              placeholder="Nom de famille"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              error={errors.lastName}
            />
            <Input
              label="Prénom *"
              placeholder="Prénom"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              error={errors.firstName}
            />
            <Input
              label="Adresse e-mail *"
              type="email"
              placeholder="prenom.nom@organisation.fr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />
            <Input
              label="Téléphone (facultatif)"
              type="tel"
              placeholder="+33 6 00 00 00 00"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Poste occupé *"
              placeholder="Ex. Chargé de projet"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              error={errors.jobTitle}
            />
            <Input
              label="Département ou service (facultatif)"
              placeholder="Ex. Opérations, Finance"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
            />
            <div className="sm:col-span-2">
              <Input
                label="Identifiant professionnel (facultatif)"
                placeholder="Matricule interne si applicable"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value)}
              />
            </div>
            <Input
              label="Mot de passe *"
              type={showPassword ? 'text' : 'password'}
              placeholder="Minimum 12 caractères"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? 'Masquer' : 'Afficher'}
                  className="flex h-7 w-7 items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              }
            />
            <Input
              label="Confirmation du mot de passe *"
              type={showPassword ? 'text' : 'password'}
              placeholder="Confirmez le mot de passe"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              error={errors.confirmPassword}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <Link to="/login">
              <Button
                type="button"
                variant="ghost"
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Retour
              </Button>
            </Link>
            <Button type="submit" isLoading={isSubmitting}>
              Envoyer la demande d’adhésion
            </Button>
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
