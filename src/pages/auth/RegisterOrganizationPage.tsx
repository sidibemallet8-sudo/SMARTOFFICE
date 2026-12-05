import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { submitOrganizationRegistrationContract } from '../../services/api/authContracts';
import type { OrganizationType } from '../../types/organization';
import { validateEmail } from '../../utils/formatters';
import { AuthLayout } from './AuthLayout';

const ORGANIZATION_TYPES: OrganizationType[] = [
  'Entreprise privée',
  'Association',
  'Établissement public',
  'Cabinet / Studio',
  'Autre',
];

export function RegisterOrganizationPage() {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Étape 1 : Informations de l'organisation
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationType>('Entreprise privée');
  const [sector, setSector] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [businessEmail, setBusinessEmail] = useState('');
  const [businessPhone, setBusinessPhone] = useState('');

  // Étape 2 : Informations du responsable
  const [lastName, setLastName] = useState('');
  const [firstName, setFirstName] = useState('');
  const [respEmail, setRespEmail] = useState('');
  const [respPhone, setRespPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Étape 3 : Vérification
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submissionNotice, setSubmissionNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateStep1 = () => {
    const next: Record<string, string> = {};
    if (!orgName.trim()) next.orgName = 'Le nom de l’organisation est requis.';
    if (!sector.trim()) next.sector = 'Le secteur d’activité est requis.';
    if (!country.trim()) next.country = 'Le pays est requis.';
    if (!city.trim()) next.city = 'La ville est requise.';
    if (!businessEmail.trim() || !validateEmail(businessEmail)) {
      next.businessEmail = 'Saisissez un e-mail professionnel valide.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const validateStep2 = () => {
    const next: Record<string, string> = {};
    if (!lastName.trim()) next.lastName = 'Le nom est requis.';
    if (!firstName.trim()) next.firstName = 'Le prénom est requis.';
    if (!respEmail.trim() || !validateEmail(respEmail)) {
      next.respEmail = 'Saisissez une adresse e-mail valide.';
    }
    if (!jobTitle.trim()) next.jobTitle = 'La fonction est requise.';
    if (password.length < 12 || password.length > 128) {
      next.password =
        'Le mot de passe doit contenir entre 12 et 128 caractères.';
    }
    if (confirmPassword !== password) {
      next.confirmPassword = 'La confirmation ne correspond pas au mot de passe.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) {
      setStep(2);
    } else if (step === 2 && validateStep2()) {
      setStep(3);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!acceptedTerms) {
      setErrors({
        acceptedTerms:
          'Veuillez accepter les conditions d’utilisation pour finaliser.',
      });
      return;
    }

    setErrors({});
    setIsSubmitting(true);
    const result = await submitOrganizationRegistrationContract({
      organization: {
        name: orgName.trim(),
        type: orgType,
        sector: sector.trim(),
        country: country.trim(),
        city: city.trim(),
        address: address.trim() || undefined,
        businessEmail: businessEmail.trim(),
        businessPhone: businessPhone.trim() || undefined,
      },
      responsible: {
        lastName: lastName.trim(),
        firstName: firstName.trim(),
        email: respEmail.trim(),
        phone: respPhone.trim() || undefined,
        jobTitle: jobTitle.trim(),
        password,
      },
      acceptedTerms,
    });
    setIsSubmitting(false);
    setSubmissionNotice(result.userMessage);
  };

  return (
    <AuthLayout
      title="Créer une organisation"
      subtitle={`Étape ${step} sur 3 · ${
        step === 1
          ? 'Informations de l’organisation'
          : step === 2
            ? 'Informations du responsable'
            : 'Vérification et validation'
      }`}
      maxWidthClass="max-w-xl"
    >
      {/* Barre d'étapes */}
      <div className="mb-6 grid grid-cols-3 gap-2">
        {[
          { num: 1, label: '1. Organisation' },
          { num: 2, label: '2. Responsable' },
          { num: 3, label: '3. Vérification' },
        ].map((item) => (
          <div
            key={item.num}
            className={`rounded-md border px-2.5 py-1.5 text-center text-xs font-medium ${
              step === item.num
                ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                : step > item.num
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                  : 'border-slate-200 text-slate-400 dark:border-slate-800 dark:text-slate-500'
            }`}
          >
            {item.label}
          </div>
        ))}
      </div>

      {submissionNotice ? (
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400" />
              <p className="leading-relaxed">{submissionNotice}</p>
            </div>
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
          {step === 1 && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Input
                  label="Nom de l’organisation *"
                  placeholder="Raison sociale ou nom officiel"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  error={errors.orgName}
                />
              </div>

              <div>
                <label
                  htmlFor="org-type"
                  className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Type d’organisation *
                </label>
                <select
                  id="org-type"
                  value={orgType}
                  onChange={(e) =>
                    setOrgType(e.target.value as OrganizationType)
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                >
                  {ORGANIZATION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="Secteur d’activité *"
                placeholder="Ex. Ingénierie, Santé, Services"
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                error={errors.sector}
              />

              <Input
                label="Pays *"
                placeholder="France"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                error={errors.country}
              />

              <Input
                label="Ville *"
                placeholder="Lyon"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                error={errors.city}
              />

              <div className="sm:col-span-2">
                <Input
                  label="Adresse professionnelle (facultatif)"
                  placeholder="Numéro, rue, code postal"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <Input
                label="E-mail professionnel *"
                type="email"
                placeholder="contact@organisation.fr"
                value={businessEmail}
                onChange={(e) => setBusinessEmail(e.target.value)}
                error={errors.businessEmail}
              />

              <Input
                label="Téléphone professionnel (facultatif)"
                type="tel"
                placeholder="+33 1 00 00 00 00"
                value={businessPhone}
                onChange={(e) => setBusinessPhone(e.target.value)}
              />
            </div>
          )}

          {step === 2 && (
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
                label="E-mail du responsable *"
                type="email"
                placeholder="prenom.nom@organisation.fr"
                value={respEmail}
                onChange={(e) => setRespEmail(e.target.value)}
                error={errors.respEmail}
              />
              <Input
                label="Téléphone (facultatif)"
                type="tel"
                placeholder="+33 6 00 00 00 00"
                value={respPhone}
                onChange={(e) => setRespPhone(e.target.value)}
              />
              <div className="sm:col-span-2">
                <Input
                  label="Fonction *"
                  placeholder="Ex. Dirigeant, Directeur général"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  error={errors.jobTitle}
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
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-950">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Récapitulatif de votre demande
                </p>
                <dl className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">
                      Organisation
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {orgName} ({orgType})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">
                      Localisation
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {city}, {country}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">
                      Responsable
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {firstName} {lastName} · {jobTitle}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">
                      E-mail du compte
                    </dt>
                    <dd className="font-medium text-slate-900 dark:text-slate-100">
                      {respEmail}
                    </dd>
                  </div>
                </dl>
                <p className="mt-3 border-t border-slate-200 pt-2.5 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  L’identifiant unique d’espace, la vérification des doublons et
                  l’attribution des droits initiaux sont effectués de manière
                  sécurisée lors de la création côté serveur.
                </p>
              </div>

              <div>
                <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>
                    Je confirme l’exactitude des informations saisies et
                    j’accepte les conditions d’utilisation de SMARTOFFICE.
                  </span>
                </label>
                {errors.acceptedTerms && (
                  <p className="mt-1 text-xs font-medium text-red-600 dark:text-red-400">
                    {errors.acceptedTerms}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2">
            {step > 1 ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                leftIcon={<ArrowLeft className="h-4 w-4" />}
              >
                Étape précédente
              </Button>
            ) : (
              <Link to="/login">
                <Button
                  type="button"
                  variant="ghost"
                  leftIcon={<ArrowLeft className="h-4 w-4" />}
                >
                  Annuler
                </Button>
              </Link>
            )}

            {step < 3 ? (
              <Button
                type="button"
                onClick={handleNext}
                leftIcon={<ArrowRight className="h-4 w-4" />}
              >
                Continuer
              </Button>
            ) : (
              <Button type="submit" isLoading={isSubmitting}>
                Créer l’organisation
              </Button>
            )}
          </div>
        </form>
      )}
    </AuthLayout>
  );
}
