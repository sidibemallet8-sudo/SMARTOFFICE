import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Check,
  FolderKanban,
  GitPullRequest,
  Globe,
  HardDrive,
  Laptop,
  Menu,
  MessageSquare,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  UserCheck,
  Users,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import heroMonolithImg from '../../assets/images/airsign_hero_monolith_1796072169045.jpg';
import orgArchitectureImg from '../../assets/images/airsign_org_architecture_1796072171200.jpg';
import securityVaultImg from '../../assets/images/airsign_security_vault_1796072171309.jpg';
import soloStationImg from '../../assets/images/airsign_solo_station_1796072170665.jpg';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { changeAppLanguage } from '../../i18n';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../../i18n/languages';
import { cn } from '../../utils/cn';

interface PublicHomePageProps {
  onStartLaunch: () => void;
}

type DemoTabId = 'solo' | 'director' | 'drive' | 'meet';
type DualModeFocus = 'solo' | 'org';

function RevealSection({
  children,
  className,
  immediate = false,
}: {
  children: ReactNode;
  className?: string;
  immediate?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => {
    if (immediate || typeof window === 'undefined') return true;
    if (typeof IntersectionObserver === 'undefined') return true;
    return false;
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      className={cn(
        'airsign-reveal',
        visible && 'airsign-reveal-visible',
        className
      )}
    >
      {children}
    </div>
  );
}

function EditorialImage({
  src,
  alt,
  className,
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col items-center justify-center bg-[#E7E5DC] p-8 text-center text-[#191919] dark:bg-[#20201E] dark:text-[#F2F1EA]',
          className
        )}
      >
        <img
          src="/brand/smartoffice-icon-cutout.png"
          alt={fallbackTitle}
          className="h-16 w-16 object-contain opacity-80"
        />
        <p className="mt-4 font-airsign-display text-sm font-medium">
          {fallbackTitle}
        </p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}

export function PublicHomePage({ onStartLaunch }: PublicHomePageProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const { enterPreviewMode } = useAuth();
  const [activeDemo, setActiveDemo] = useState<DemoTabId>('solo');
  const [dualModeFocus, setDualModeFocus] = useState<DualModeFocus>('solo');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleExplorePreview = () => {
    enterPreviewMode('director');
    navigate('/');
  };

  const modulesList = [
    {
      num: '01',
      title: 'Vue générale & Mode Solo',
      desc: 'Tableau de bord adapté à votre statut : espace personnel Solo (projets, notes, listes, tableaux, calendrier) ou pilotage d’organisation.',
      status: 'available' as const,
      icon: Laptop,
    },
    {
      num: '02',
      title: 'SMART TOOLS · Meet & Mail',
      desc: 'Catalogue extensible regroupant SMART MEET (studio WebRTC), SMART MAIL (OAuth 2.0 Gmail / Outlook) et outils de productivité.',
      status: 'configuring' as const,
      icon: Wrench,
    },
    {
      num: '03',
      title: 'SMART DRIVE',
      desc: 'Importation multi-fichiers, glisser-déposer, dossiers, aperçu et téléchargement. Architecture documentée pour ONLYOFFICE et Collabora.',
      status: 'available' as const,
      icon: HardDrive,
    },
    {
      num: '04',
      title: 'SMART WORK & SMART FLOW',
      desc: 'Projets, tâches, échéances et circuits de validation administrative multi-niveaux.',
      status: 'available' as const,
      icon: FolderKanban,
    },
    {
      num: '05',
      title: 'SMART PEOPLE & SMART GUARD',
      desc: 'Annuaire d’entreprise, codes d’invitation, 7 niveaux de rôles et cloisonnement strict par organisation.',
      status: 'configuring' as const,
      icon: ShieldCheck,
    },
    {
      num: '06',
      title: 'SMART CONNECT, INSIGHT & AI',
      desc: 'Canaux internes, indicateurs d’activité autorisés et assistant intelligent respectueux des droits.',
      status: 'in_dev' as const,
      icon: MessageSquare,
    },
  ];

  const demoVisualByTab: Record<
    DemoTabId,
    { src: string; alt: string; caption: string }
  > = {
    solo: {
      src: soloStationImg,
      alt: 'Poste de travail minimaliste pour le Mode Solo SMARTOFFICE',
      caption: 'Mode Solo · Espace de travail individuel persistant',
    },
    director: {
      src: orgArchitectureImg,
      alt: 'Architecture modulaire cloisonnée par organisation SMARTOFFICE',
      caption: 'Organisation · Gouvernance, équipes et validations',
    },
    drive: {
      src: heroMonolithImg,
      alt: 'Gestion documentaire et stockage isolé SMART DRIVE',
      caption: 'SMART DRIVE · Dossiers, aperçus et architecture ONLYOFFICE',
    },
    meet: {
      src: securityVaultImg,
      alt: 'Studio WebRTC sécurisé SMART MEET',
      caption: 'SMART MEET · Visioconférence et partage d’écran contrôlés',
    },
  };

  return (
    <div className="font-airsign-body min-h-screen bg-[#F2F1EA] text-[#191919] transition-colors selection:bg-[#FAFF4B] selection:text-[#191919] dark:bg-[#141413] dark:text-[#F2F1EA]">
      {/* TOP BAR — Contrat 3 zones épuré Airsign (h-16 <= 15% mobile) */}
      <header className="sticky top-0 z-40 border-b border-[#191919]/12 bg-[#F2F1EA]/92 backdrop-blur-md dark:border-white/12 dark:bg-[#141413]/92">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-8 lg:px-12">
          {/* Zone 1 : Marque sur une ligne */}
          <a
            href="#hero"
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0474F2]"
          >
            <img
              src="/brand/smartoffice-icon-cutout.png"
              alt="SMARTOFFICE"
              className="h-7 w-7 object-contain"
            />
            <span className="font-airsign-display text-base font-semibold tracking-[-0.02em]">
              SMARTOFFICE
            </span>
          </a>

          {/* Zone 2 : 5 liens sobres en typographie épurée */}
          <nav
            aria-label="Navigation principale"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#191919]/75 dark:text-[#F2F1EA]/80"
          >
            <a
              href="#presentation"
              className="airsign-nav-link whitespace-nowrap shrink-0 hover:text-[#191919] dark:hover:text-white transition-colors"
            >
              {t('publicSite.navPresentation')}
            </a>
            <a
              href="#features"
              className="airsign-nav-link whitespace-nowrap shrink-0 hover:text-[#191919] dark:hover:text-white transition-colors"
            >
              {t('publicSite.navFeatures')}
            </a>
            <a
              href="#advantages"
              className="airsign-nav-link whitespace-nowrap shrink-0 hover:text-[#191919] dark:hover:text-white transition-colors"
            >
              {t('publicSite.navAdvantages')}
            </a>
            <a
              href="#tutorials"
              className="airsign-nav-link whitespace-nowrap shrink-0 hover:text-[#191919] dark:hover:text-white transition-colors"
            >
              {t('publicSite.navTutorials')}
            </a>
            <a
              href="#octa"
              className="airsign-nav-link whitespace-nowrap shrink-0 hover:text-[#191919] dark:hover:text-white transition-colors"
            >
              {t('publicSite.navOcta')}
            </a>
          </nav>

          {/* Zone 3 : Action principale + contrôles discrets */}
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t('header.appearance')}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#191919]/15 text-[#191919]/80 hover:border-[#191919] hover:text-[#191919] dark:border-white/15 dark:text-[#F2F1EA]/80 dark:hover:border-white dark:hover:text-white transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onStartLaunch}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#FAFF4B] px-5 text-xs font-semibold tracking-wide text-[#191919] hover:brightness-95 active:scale-[0.99] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{t('publicSite.heroPrimaryCta')}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={t('header.openNavigation')}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#191919]/15 lg:hidden dark:border-white/15 cursor-pointer"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Tiroir mobile épuré */}
        {mobileMenuOpen && (
          <div className="border-t border-[#191919]/12 bg-[#F2F1EA] px-4 py-5 lg:hidden dark:border-white/12 dark:bg-[#141413]">
            <nav
              aria-label="Navigation mobile"
              className="flex flex-col gap-3 text-base font-medium"
            >
              {[
                { href: '#presentation', label: t('publicSite.navPresentation') },
                { href: '#features', label: t('publicSite.navFeatures') },
                { href: '#advantages', label: t('publicSite.navAdvantages') },
                { href: '#tutorials', label: t('publicSite.navTutorials') },
                { href: '#octa', label: t('publicSite.navOcta') },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="py-1.5 border-b border-[#191919]/10 dark:border-white/10"
                >
                  {link.label}
                </a>
              ))}
              <div className="mt-2 flex items-center justify-between pt-2">
                <label
                  htmlFor="mobile-lang-select"
                  className="text-xs text-[#191919]/65 dark:text-[#F2F1EA]/65"
                >
                  {t('common.language')}
                </label>
                <select
                  id="mobile-lang-select"
                  value={i18n.language}
                  onChange={(e) =>
                    void changeAppLanguage(e.target.value as SupportedLanguage)
                  }
                  className="rounded-lg border border-[#191919]/20 bg-transparent px-3 py-1.5 text-xs font-medium dark:border-white/20"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option
                      key={l.code}
                      value={l.code}
                      className="bg-[#F2F1EA] text-[#191919] dark:bg-[#191919] dark:text-[#F2F1EA]"
                    >
                      {l.nativeLabel}
                    </option>
                  ))}
                </select>
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* SECTION 1 : HERO ÉDITORIAL AIRSIGN — PROPOSITION & OBJET ARCHITECTURAL */}
      <section
        id="hero"
        className="border-b border-[#191919]/12 pt-10 pb-16 sm:pt-16 sm:pb-24 dark:border-white/12"
      >
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Colonne texte éditoriale */}
            <div className="flex flex-col justify-between py-2 lg:col-span-6">
              <div>
                <p className="text-sm font-medium text-[#0474F2]">
                  {t('publicSite.heroEyebrow')}
                </p>

                <h1
                  className="font-airsign-display mt-5 font-semibold leading-[1.03] tracking-[-0.035em] text-balance"
                  style={{ fontSize: 'clamp(2.35rem, 4.3vw, 4.1rem)' }}
                >
                  {t('publicSite.heroTitle')}
                </h1>

                <p className="mt-6 max-w-xl text-base leading-relaxed text-[#191919]/75 sm:text-lg dark:text-[#F2F1EA]/75">
                  {t('publicSite.heroSubtitle')}
                </p>

                <div className="mt-9 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onStartLaunch}
                    className="inline-flex h-12 items-center gap-2.5 rounded-full bg-[#FAFF4B] px-7 text-sm font-semibold text-[#191919] hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('publicSite.heroPrimaryCta')}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleExplorePreview}
                    className="inline-flex h-12 items-center gap-2 rounded-full border border-[#191919]/25 px-7 text-sm font-medium text-[#191919] hover:border-[#191919] hover:bg-[#191919] hover:text-[#F2F1EA] dark:border-white/25 dark:text-[#F2F1EA] dark:hover:border-white dark:hover:bg-[#F2F1EA] dark:hover:text-[#191919] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('publicSite.heroSecondaryCta')}</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Métadonnées unboxed sans pilules ni points animés */}
              <div className="mt-12 border-t border-[#191919]/12 pt-6 dark:border-white/12">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-[#191919]/70 dark:text-[#F2F1EA]/70">
                  <span>{t('publicSite.heroBadgeSolo')}</span>
                  <span aria-hidden="true" className="text-[#0474F2]">
                    ·
                  </span>
                  <span>{t('publicSite.heroBadgeOrg')}</span>
                  <span aria-hidden="true" className="text-[#0474F2]">
                    ·
                  </span>
                  <span>{t('publicSite.heroBadgePwa')}</span>
                </div>
              </div>
            </div>

            {/* Colonne photographie studio Airsign + cartel produit SMARTOFFICE */}
            <div className="lg:col-span-6">
              <div className="group relative flex h-full min-h-[380px] flex-col overflow-hidden rounded-[28px] bg-[#E8E6DC] dark:bg-[#1E1E1C]">
                <div className="relative flex-1 overflow-hidden">
                  <EditorialImage
                    src={heroMonolithImg}
                    alt="Composition architecturale minimaliste illustrant la modularité SMARTOFFICE"
                    fallbackTitle="SMARTOFFICE · Environnement modulaire"
                    className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                  />
                </div>

                {/* Bandeau bas sombre #191919 intégrant notre emblème détouré */}
                <div className="flex flex-wrap items-center justify-between gap-4 bg-[#191919] px-6 py-5 text-[#F2F1EA] sm:px-8">
                  <div className="flex items-center gap-4">
                    <img
                      src="/brand/smartoffice-icon-cutout.png"
                      alt="Emblème SMARTOFFICE"
                      className="h-11 w-11 shrink-0 object-contain"
                    />
                    <div>
                      <p className="font-airsign-display text-sm font-semibold text-white">
                        SMARTOFFICE
                      </p>
                      <p className="text-xs text-white/65">
                        Outils conçus pour le travail contemporain
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleExplorePreview}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#FAFF4B] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <span>Aperçu interactif</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2 : DUAL ARCHITECTURE — IMAGE STICKY + RÉCIT ÉDITORIAL (STYLE AIRSIGN) */}
      <section
        id="presentation"
        className="border-b border-[#191919]/12 py-16 sm:py-28 dark:border-white/12"
      >
        <RevealSection>
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
            <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-16">
              {/* Visuel studio sticky à gauche */}
              <div className="lg:sticky lg:top-24 lg:col-span-6">
                <div className="overflow-hidden rounded-[24px] bg-[#E8E6DC] dark:bg-[#1E1E1C]">
                  <div className="aspect-[4/3] w-full overflow-hidden">
                    <EditorialImage
                      src={
                        dualModeFocus === 'solo'
                          ? soloStationImg
                          : orgArchitectureImg
                      }
                      alt={
                        dualModeFocus === 'solo'
                          ? 'Poste de travail individuel épuré pour le Mode Solo'
                          : 'Système modulaire interconnecté pour le Mode Organisation'
                      }
                      fallbackTitle={
                        dualModeFocus === 'solo'
                          ? 'Mode Solo'
                          : 'Mode Organisation'
                      }
                      className="h-full w-full object-cover transition-all duration-500 ease-out"
                    />
                  </div>
                  <div className="flex items-center justify-between border-t border-[#191919]/10 px-6 py-4 text-xs dark:border-white/10">
                    <span className="font-medium">
                      {dualModeFocus === 'solo'
                        ? '01. Mode Solo · Bureau individuel hors ligne'
                        : '02. Mode Organisation · Cloisonnement multi-équipes'}
                    </span>
                    <span className="text-[#0474F2] font-medium">
                      {dualModeFocus === 'solo' ? 'Personnel' : 'Entreprise'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Récit éditorial + sélecteur interactif à droite */}
              <div className="lg:col-span-6">
                <p className="text-sm font-medium text-[#0474F2]">
                  01. Architecture duale
                </p>
                <h2 className="font-airsign-display mt-3 text-3xl font-semibold leading-[1.1] tracking-[-0.025em] sm:text-5xl text-balance">
                  {t('publicSite.presentationTitle')}
                </h2>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-[#191919]/75 dark:text-[#F2F1EA]/75">
                  {t('publicSite.presentationSubtitle')}
                </p>

                <div className="mt-10 divide-y divide-[#191919]/15 border-y border-[#191919]/15 dark:divide-white/15 dark:border-white/15">
                  {/* Bloc 01 : Solo */}
                  <button
                    type="button"
                    onClick={() => setDualModeFocus('solo')}
                    onMouseEnter={() => setDualModeFocus('solo')}
                    className={cn(
                      'group block w-full py-8 text-left transition-colors cursor-pointer',
                      dualModeFocus === 'solo'
                        ? 'opacity-100'
                        : 'opacity-70 hover:opacity-100'
                    )}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-mono text-xs tabular-nums text-[#0474F2]">
                        01
                      </span>
                      <UserCheck
                        className={cn(
                          'h-5 w-5 transition-colors',
                          dualModeFocus === 'solo'
                            ? 'text-[#0474F2]'
                            : 'text-[#191919]/50 dark:text-white/50'
                        )}
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className="font-airsign-display mt-3 text-xl font-semibold tracking-tight sm:text-2xl">
                      {t('publicSite.soloCardTitle')}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#191919]/75 dark:text-[#F2F1EA]/75">
                      {t('publicSite.soloCardDesc')}
                    </p>
                    <p className="mt-4 text-xs font-medium text-[#191919]/60 dark:text-[#F2F1EA]/60">
                      Stockage IndexedDB isolé · Notes, listes et calendrier ·
                      Synchronisation incrémentale
                    </p>
                  </button>

                  {/* Bloc 02 : Organisation */}
                  <button
                    type="button"
                    onClick={() => setDualModeFocus('org')}
                    onMouseEnter={() => setDualModeFocus('org')}
                    className={cn(
                      'group block w-full py-8 text-left transition-colors cursor-pointer',
                      dualModeFocus === 'org'
                        ? 'opacity-100'
                        : 'opacity-70 hover:opacity-100'
                    )}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-mono text-xs tabular-nums text-[#0474F2]">
                        02
                      </span>
                      <Building2
                        className={cn(
                          'h-5 w-5 transition-colors',
                          dualModeFocus === 'org'
                            ? 'text-[#0474F2]'
                            : 'text-[#191919]/50 dark:text-white/50'
                        )}
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className="font-airsign-display mt-3 text-xl font-semibold tracking-tight sm:text-2xl">
                      {t('publicSite.orgCardTitle')}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#191919]/75 dark:text-[#F2F1EA]/75">
                      {t('publicSite.orgCardDesc')}
                    </p>
                    <p className="mt-4 text-xs font-medium text-[#191919]/60 dark:text-[#F2F1EA]/60">
                      Cloisonnement par identifiant d’organisation · 7 niveaux de
                      rôles · Gouvernance SMART GUARD
                    </p>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </RevealSection>
      </section>

      {/* SECTION 3 : GALERIE SOMBRE PLEINE LARGEUR (#191919) — EXPLORATION DES ESPACES */}
      <section className="bg-[#191919] py-20 text-[#F2F1EA] sm:py-28">
        <RevealSection>
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
            <div className="flex flex-col gap-8 border-b border-white/15 pb-10 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="text-sm font-medium text-[#FAFF4B]">
                  02. Environnements intégrés
                </p>
                <h2 className="font-airsign-display mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.025em] text-white sm:text-5xl text-balance">
                  {t('publicSite.demoTitle')}
                </h2>
                <p className="mt-4 text-base text-white/70">
                  {t('publicSite.demoSubtitle')}
                </p>
              </div>

              {/* Contrôle segmenté fonctionnel */}
              <div
                role="tablist"
                aria-label="Espaces SMARTOFFICE"
                className="inline-flex flex-wrap gap-1.5 rounded-full border border-white/15 bg-white/5 p-1.5"
              >
                {(
                  [
                    { id: 'solo', label: 'Mode Solo' },
                    { id: 'director', label: 'Direction' },
                    { id: 'drive', label: 'SMART DRIVE' },
                    { id: 'meet', label: 'SMART MEET' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeDemo === tab.id}
                    onClick={() => setActiveDemo(tab.id)}
                    className={cn(
                      'rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0',
                      activeDemo === tab.id
                        ? 'bg-[#FAFF4B] text-[#191919]'
                        : 'text-white/75 hover:text-white'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scène asymétrique 12 colonnes */}
            <div className="mt-12 grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-between lg:col-span-6">
                {activeDemo === 'solo' && (
                  <div className="divide-y divide-white/12">
                    <div className="pb-6">
                      <span className="font-mono text-xs tabular-nums text-[#FAFF4B]">
                        01
                      </span>
                      <h3 className="font-airsign-display mt-2 text-xl font-semibold text-white">
                        Carnet personnel persistant
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/70">
                        Créez vos notes, listes de contrôle et tableaux structurés
                        directement dans votre espace privé IndexedDB.
                      </p>
                    </div>
                    <div className="py-6">
                      <span className="font-mono text-xs tabular-nums text-[#0474F2]">
                        02
                      </span>
                      <h3 className="font-airsign-display mt-2 text-xl font-semibold text-white">
                        Projets et tâches hors ligne
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/70">
                        Poursuivez votre activité sans connexion réseau grâce à la
                        file d’attente locale de synchronisation.
                      </p>
                    </div>
                    <div className="pt-6">
                      <span className="font-mono text-xs tabular-nums text-white/60">
                        03
                      </span>
                      <h3 className="font-airsign-display mt-2 text-xl font-semibold text-white">
                        SMART DRIVE privé
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/70">
                        Importez, organisez par dossiers, prévisualisez et
                        téléchargez vos fichiers personnels en toute confidentialité.
                      </p>
                    </div>
                  </div>
                )}

                {activeDemo === 'director' && (
                  <div className="divide-y divide-white/12">
                    <div className="pb-6">
                      <div className="flex items-center gap-2.5 text-[#0474F2]">
                        <Users className="h-4 w-4" aria-hidden="true" />
                        <span className="font-mono text-xs tabular-nums">01</span>
                      </div>
                      <h3 className="font-airsign-display mt-2 text-xl font-semibold text-white">
                        SMART PEOPLE
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/70">
                        Gestion des collaborateurs, codes d’invitation dédiés et
                        validation des demandes d’adhésion.
                      </p>
                    </div>
                    <div className="py-6">
                      <div className="flex items-center gap-2.5 text-[#FAFF4B]">
                        <GitPullRequest className="h-4 w-4" aria-hidden="true" />
                        <span className="font-mono text-xs tabular-nums">02</span>
                      </div>
                      <h3 className="font-airsign-display mt-2 text-xl font-semibold text-white">
                        SMART FLOW
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/70">
                        Circuits structurés de validation pour congés, achats et
                        accès applicatifs internes.
                      </p>
                    </div>
                    <div className="pt-6">
                      <div className="flex items-center gap-2.5 text-white/70">
                        <BarChart3 className="h-4 w-4" aria-hidden="true" />
                        <span className="font-mono text-xs tabular-nums">03</span>
                      </div>
                      <h3 className="font-airsign-display mt-2 text-xl font-semibold text-white">
                        SMART INSIGHT
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-white/70">
                        Indicateurs et synthèses d’activité strictement limités à
                        l’organisation active.
                      </p>
                    </div>
                  </div>
                )}

                {activeDemo === 'drive' && (
                  <div className="flex h-full flex-col justify-center">
                    <p className="font-mono text-xs text-[#FAFF4B]">
                      SMART DRIVE
                    </p>
                    <h3 className="font-airsign-display mt-3 text-2xl font-semibold text-white sm:text-3xl">
                      Import glisser-déposer, validation MIME/taille et dossiers
                    </h3>
                    <p className="mt-4 text-sm leading-relaxed text-white/75">
                      En Mode Solo, vos documents restent stockés localement dans
                      IndexedDB. En Mode Organisation, les transferts passent par
                      l’API d’upload signé, avec architecture documentée pour
                      ONLYOFFICE et Collabora.
                    </p>
                  </div>
                )}

                {activeDemo === 'meet' && (
                  <div className="flex h-full flex-col justify-center">
                    <p className="font-mono text-xs text-[#0474F2]">
                      SMART MEET
                    </p>
                    <h3 className="font-airsign-display mt-3 text-2xl font-semibold text-white sm:text-3xl">
                      Visioconférence WebRTC, partage d’écran et accès par rôle
                    </h3>
                    <p className="mt-4 text-sm leading-relaxed text-white/75">
                      Préparez vos réunions instantanées ou planifiées, sélectionnez
                      les participants autorisés et vérifiez caméra, microphone et
                      partage d’écran avant connexion au serveur SFU.
                    </p>
                  </div>
                )}

                <div className="mt-8 border-t border-white/15 pt-6">
                  <button
                    type="button"
                    onClick={handleExplorePreview}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#FAFF4B] px-6 text-xs font-semibold text-[#191919] hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('publicSite.heroSecondaryCta')}</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Photographie associée à l'onglet actif */}
              <div className="lg:col-span-6">
                <div className="group flex h-full flex-col overflow-hidden rounded-[24px] bg-[#242422]">
                  <div className="aspect-[16/10] w-full flex-1 overflow-hidden">
                    <EditorialImage
                      src={demoVisualByTab[activeDemo].src}
                      alt={demoVisualByTab[activeDemo].alt}
                      fallbackTitle={demoVisualByTab[activeDemo].caption}
                      className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                    />
                  </div>
                  <div className="flex items-center justify-between border-t border-white/10 px-6 py-4 text-xs text-white/75">
                    <span>{demoVisualByTab[activeDemo].caption}</span>
                    <span className="font-mono text-[#FAFF4B] tabular-nums">
                      SMARTOFFICE
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </RevealSection>
      </section>

      {/* SECTION 4 : INDEX DES MODULES — MATRICE ÉDITORIALE À FILETS */}
      <section
        id="features"
        className="border-b border-[#191919]/12 py-16 sm:py-28 dark:border-white/12"
      >
        <RevealSection>
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <p className="text-sm font-medium text-[#0474F2]">
                  03. Catalogue modulaire
                </p>
                <h2 className="font-airsign-display mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.025em] sm:text-5xl text-balance">
                  {t('publicSite.featuresTitle')}
                </h2>
              </div>
              <p className="text-base leading-relaxed text-[#191919]/75 lg:col-span-5 dark:text-[#F2F1EA]/75">
                {t('publicSite.featuresSubtitle')}
              </p>
            </div>

            <div className="mt-14 divide-y divide-[#191919]/15 border-y border-[#191919]/15 dark:divide-white/15 dark:border-white/15">
              {modulesList.map((mod) => {
                const Icon = mod.icon;
                const statusLabel =
                  mod.status === 'available'
                    ? t('publicSite.statusAvailable')
                    : mod.status === 'configuring'
                      ? t('publicSite.statusConfiguring')
                      : t('publicSite.statusInDev');

                const statusToneClass =
                  mod.status === 'available'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : mod.status === 'configuring'
                      ? 'text-[#0474F2]'
                      : 'text-amber-700 dark:text-amber-400';

                return (
                  <div
                    key={mod.num}
                    className="grid grid-cols-1 items-baseline gap-4 py-7 transition-colors hover:bg-[#191919]/[0.025] md:grid-cols-12 md:gap-8 dark:hover:bg-white/[0.025]"
                  >
                    <div className="flex items-center gap-4 md:col-span-2">
                      <span className="font-mono text-xs tabular-nums text-[#191919]/50 dark:text-white/50">
                        {mod.num}
                      </span>
                      <Icon
                        className="h-4 w-4 text-[#0474F2]"
                        aria-hidden="true"
                      />
                    </div>

                    <div className="md:col-span-4">
                      <h3 className="font-airsign-display text-lg font-semibold tracking-tight sm:text-xl">
                        {mod.title}
                      </h3>
                    </div>

                    <div className="md:col-span-4">
                      <p className="text-sm leading-relaxed text-[#191919]/75 dark:text-[#F2F1EA]/75">
                        {mod.desc}
                      </p>
                    </div>

                    <div className="md:col-span-2 md:text-right">
                      <span className={cn('text-xs font-medium', statusToneClass)}>
                        {statusLabel}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </RevealSection>
      </section>

      {/* SECTION 5 : INGÉNIERIE & FIABILITÉ — PHOTOGRAPHIE STUDIO + SPÉCIFICATIONS */}
      <section
        id="advantages"
        className="border-b border-[#191919]/12 py-16 sm:py-28 dark:border-white/12"
      >
        <RevealSection>
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
            <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12 lg:gap-16">
              <div className="lg:col-span-5">
                <div className="group h-full overflow-hidden rounded-[24px] bg-[#E8E6DC] dark:bg-[#1E1E1C]">
                  <EditorialImage
                    src={securityVaultImg}
                    alt="Objet technique illustrant la séparation et la précision architecturale SMARTOFFICE"
                    fallbackTitle="Sécurité & Cloisonnement"
                    className="h-full min-h-[360px] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.02]"
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between lg:col-span-7">
                <div>
                  <p className="text-sm font-medium text-[#0474F2]">
                    04. Conception & fiabilité
                  </p>
                  <h2 className="font-airsign-display mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.025em] sm:text-5xl text-balance">
                    {t('publicSite.advantagesTitle')}
                  </h2>
                  <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#191919]/75 dark:text-[#F2F1EA]/75">
                    {t('publicSite.advantagesSubtitle')}
                  </p>
                </div>

                <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-10 border-t border-[#191919]/15 pt-10 sm:grid-cols-2 dark:border-white/15">
                  {[
                    {
                      num: '01',
                      icon: ShieldCheck,
                      title: 'Cloisonnement strict',
                      text: 'Séparation nette entre espace Solo, organisations et prévisualisation. Aucune donnée inter-tenants partagée.',
                    },
                    {
                      num: '02',
                      icon: Smartphone,
                      title: 'PWA Installable',
                      text: 'Installable sur Android, iOS, Windows et macOS avec accès direct à votre bureau applicatif.',
                    },
                    {
                      num: '03',
                      icon: Globe,
                      title: '7 Langues & RTL',
                      text: 'Français, Anglais, Espagnol, Allemand, Russe, Arabe (RTL complet) et Chinois simplifié.',
                    },
                    {
                      num: '04',
                      icon: Video,
                      title: 'Transparence technique',
                      text: 'Aucune donnée fabriquée ni faux état connecté : chaque module affiche fidèlement son état réel.',
                    },
                  ].map((adv) => {
                    const Icon = adv.icon;
                    return (
                      <div key={adv.title} className="space-y-3">
                        <div className="flex items-center justify-between text-xs text-[#191919]/55 dark:text-white/55">
                          <span className="font-mono tabular-nums">{adv.num}</span>
                          <Icon
                            className="h-4 w-4 text-[#0474F2]"
                            aria-hidden="true"
                          />
                        </div>
                        <h3 className="font-airsign-display text-lg font-semibold">
                          {adv.title}
                        </h3>
                        <p className="text-sm leading-relaxed text-[#191919]/75 dark:text-[#F2F1EA]/75">
                          {adv.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </RevealSection>
      </section>

      {/* SECTION 6 : MISE EN ROUTE EN 3 ÉTAPES */}
      <section
        id="tutorials"
        className="border-b border-[#191919]/12 py-16 sm:py-28 dark:border-white/12"
      >
        <RevealSection>
          <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#0474F2]">
                05. Prise en main
              </p>
              <h2 className="font-airsign-display mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.025em] sm:text-5xl text-balance">
                {t('publicSite.tutorialsTitle')}
              </h2>
              <p className="mt-4 text-base text-[#191919]/75 dark:text-[#F2F1EA]/75">
                {t('publicSite.tutorialsSubtitle')}
              </p>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-10 border-t border-[#191919]/15 pt-10 md:grid-cols-3 dark:border-white/15">
              {[
                {
                  step: '01',
                  title: 'Créez votre compte ou explorez',
                  text: 'Cliquez sur « Commencer », créez un accès personnel pour le Mode Solo ou connectez votre organisation.',
                },
                {
                  step: '02',
                  title: 'Ajustez langue et apparence',
                  text: 'Choisissez parmi 7 langues, le thème clair, sombre ou système, la typographie et la couleur d’accentuation.',
                },
                {
                  step: '03',
                  title: 'Travaillez et installez l’application',
                  text: 'Accédez à vos espaces quotidiens et installez la PWA sur votre poste ou mobile pour un lancement direct.',
                },
              ].map((item) => (
                <div key={item.step} className="space-y-4">
                  <span className="font-airsign-display block text-4xl font-semibold tabular-nums text-[#0474F2]">
                    {item.step}
                  </span>
                  <h3 className="font-airsign-display text-xl font-semibold tracking-tight">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#191919]/75 dark:text-[#F2F1EA]/75">
                    {item.text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </RevealSection>
      </section>

      {/* SECTION 7 : OCTA TECHNOLOGY GROUP — BLOC IDENTITAIRE NOIR #191919 */}
      <section id="octa" className="bg-[#191919] py-20 text-[#F2F1EA] sm:py-28">
        <RevealSection>
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-center gap-12 px-4 sm:px-8 lg:grid-cols-12 lg:px-12">
            <div className="lg:col-span-7">
              <p className="text-sm font-medium text-[#FAFF4B]">
                OCTA Technology Group
              </p>
              <h2 className="font-airsign-display mt-3 text-3xl font-semibold leading-[1.08] tracking-[-0.025em] text-white sm:text-5xl text-balance">
                {t('publicSite.octaTitle')}
              </h2>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-white/75">
                {t('publicSite.octaDesc')}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-6 text-xs text-white/70">
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#FAFF4B]" aria-hidden="true" />
                  <span>Architecture multi-organisations</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#FAFF4B]" aria-hidden="true" />
                  <span>Mode Solo persistant</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4 text-[#FAFF4B]" aria-hidden="true" />
                  <span>PWA multiplateforme</span>
                </span>
              </div>
            </div>

            <div className="flex flex-col items-start gap-6 rounded-[24px] border border-white/12 bg-white/[0.03] p-8 sm:p-10 lg:col-span-5 lg:items-center lg:text-center">
              <img
                src="/brand/octa-logo-cutout.png"
                alt="OCTA Technology Group"
                className="h-14 w-auto object-contain sm:h-16"
              />
              <div className="h-px w-full bg-white/12" />
              <div className="flex items-center gap-3">
                <img
                  src="/brand/smartoffice-icon-cutout.png"
                  alt="SMARTOFFICE"
                  className="h-9 w-9 object-contain"
                />
                <span className="font-airsign-display text-sm font-semibold text-white">
                  SMARTOFFICE
                </span>
              </div>
            </div>
          </div>
        </RevealSection>
      </section>

      {/* SECTION 8 : CONVERSION FINALE & PIED DE PAGE MULTI-COLONNES AIRSIGN */}
      <section className="border-b border-[#191919]/12 py-20 sm:py-28 dark:border-white/12">
        <RevealSection>
          <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="font-airsign-display text-3xl font-semibold leading-[1.06] tracking-[-0.03em] sm:text-5xl text-balance">
              {t('publicSite.ctaTitle')}
            </h2>
            <p className="mt-5 text-base text-[#191919]/75 sm:text-lg dark:text-[#F2F1EA]/75">
              {t('publicSite.ctaSubtitle')}
            </p>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <button
                type="button"
                onClick={onStartLaunch}
                className="inline-flex h-12 items-center gap-2.5 rounded-full bg-[#FAFF4B] px-8 text-sm font-semibold text-[#191919] hover:brightness-95 transition-all cursor-pointer whitespace-nowrap"
              >
                <span>{t('publicSite.heroPrimaryCta')}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleExplorePreview}
                className="inline-flex h-12 items-center gap-2 rounded-full border border-[#191919]/25 px-8 text-sm font-medium hover:border-[#191919] hover:bg-[#191919] hover:text-[#F2F1EA] dark:border-white/25 dark:hover:border-white dark:hover:bg-[#F2F1EA] dark:hover:text-[#191919] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{t('publicSite.heroSecondaryCta')}</span>
              </button>
            </div>
          </div>
        </RevealSection>
      </section>

      <footer className="py-14 text-sm text-[#191919]/75 dark:text-[#F2F1EA]/75">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-12">
          <div className="grid grid-cols-1 gap-10 border-b border-[#191919]/12 pb-12 sm:grid-cols-2 lg:grid-cols-12 dark:border-white/12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3">
                <img
                  src="/brand/smartoffice-icon-cutout.png"
                  alt="SMARTOFFICE"
                  className="h-8 w-8 object-contain"
                />
                <span className="font-airsign-display text-base font-semibold text-[#191919] dark:text-white">
                  SMARTOFFICE
                </span>
              </div>
              <p className="mt-4 max-w-sm text-xs leading-relaxed text-[#191919]/65 dark:text-[#F2F1EA]/65">
                {t('publicSite.footerNotice')}
              </p>
            </div>

            <div className="lg:col-span-3">
              <p className="text-xs font-semibold text-[#191919] dark:text-white">
                Explorer
              </p>
              <ul className="mt-4 space-y-2.5 text-xs">
                <li>
                  <a
                    href="#presentation"
                    className="hover:text-[#0474F2] transition-colors"
                  >
                    {t('publicSite.navPresentation')}
                  </a>
                </li>
                <li>
                  <a
                    href="#features"
                    className="hover:text-[#0474F2] transition-colors"
                  >
                    {t('publicSite.navFeatures')}
                  </a>
                </li>
                <li>
                  <a
                    href="#advantages"
                    className="hover:text-[#0474F2] transition-colors"
                  >
                    {t('publicSite.navAdvantages')}
                  </a>
                </li>
                <li>
                  <a
                    href="#tutorials"
                    className="hover:text-[#0474F2] transition-colors"
                  >
                    {t('publicSite.navTutorials')}
                  </a>
                </li>
                <li>
                  <a
                    href="#octa"
                    className="hover:text-[#0474F2] transition-colors"
                  >
                    {t('publicSite.navOcta')}
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <p className="text-xs font-semibold text-[#191919] dark:text-white">
                Accès
              </p>
              <ul className="mt-4 space-y-2.5 text-xs">
                <li>
                  <button
                    type="button"
                    onClick={onStartLaunch}
                    className="hover:text-[#0474F2] transition-colors cursor-pointer"
                  >
                    {t('common.signIn')}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={handleExplorePreview}
                    className="hover:text-[#0474F2] transition-colors cursor-pointer"
                  >
                    {t('publicSite.heroSecondaryCta')}
                  </button>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <label
                htmlFor="footer-lang-select"
                className="block text-xs font-semibold text-[#191919] dark:text-white"
              >
                {t('common.language')}
              </label>
              <select
                id="footer-lang-select"
                value={i18n.language}
                onChange={(e) =>
                  void changeAppLanguage(e.target.value as SupportedLanguage)
                }
                className="mt-4 w-full rounded-full border border-[#191919]/20 bg-transparent px-4 py-2 text-xs font-medium text-[#191919] focus:border-[#0474F2] focus:outline-none dark:border-white/20 dark:text-[#F2F1EA] cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option
                    key={l.code}
                    value={l.code}
                    className="bg-[#F2F1EA] text-[#191919] dark:bg-[#191919] dark:text-[#F2F1EA]"
                  >
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-8 flex flex-col items-start justify-between gap-4 text-xs text-[#191919]/60 sm:flex-row sm:items-center dark:text-[#F2F1EA]/60">
            <span>© 2026 OCTA Technology Group · SMARTOFFICE</span>
            <div className="inline-flex items-center rounded-md bg-[#191919] px-3 py-1.5">
              <img
                src="/brand/octa-logo-cutout.png"
                alt="OCTA Technology Group"
                className="h-4 w-auto object-contain"
              />
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
