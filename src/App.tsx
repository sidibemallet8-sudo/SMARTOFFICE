import { useCallback, useState, type ReactNode } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { LanguageFirstRunModal } from './components/onboarding/LanguageFirstRunModal';
import { LaunchSplashScreen } from './components/onboarding/LaunchSplashScreen';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { useInstallMode } from './hooks/useInstallMode';
import { AiPage } from './pages/ai/AiPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { JoinOrganizationPage } from './pages/auth/JoinOrganizationPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterAccountPage } from './pages/auth/RegisterAccountPage';
import { RegisterOrganizationPage } from './pages/auth/RegisterOrganizationPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ConnectPage } from './pages/connect/ConnectPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { DrivePage } from './pages/drive/DrivePage';
import { FlowPage } from './pages/flow/FlowPage';
import { GuardPage } from './pages/guard/GuardPage';
import { HelpPage } from './pages/help/HelpPage';
import { InsightPage } from './pages/insight/InsightPage';
import { LiaPage } from './pages/lia/LiaPage';
import { PeoplePage } from './pages/people/PeoplePage';
import { PublicHomePage } from './pages/public/PublicHomePage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { SmartCalendarPage } from './pages/tools/SmartCalendarPage';
import { SmartMailPage } from './pages/tools/SmartMailPage';
import { SmartMeetPage } from './pages/tools/SmartMeetPage';
import { ToolsCatalogPage } from './pages/tools/ToolsCatalogPage';
import { WorkPage } from './pages/work/WorkPage';

const PWA_SPLASH_SHOWN_KEY = 'smartoffice_pwa_splash_shown_v1';

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600 dark:bg-slate-950 dark:text-slate-300">
      Vérification de votre session en cours...
    </div>
  );
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { isEnteredWorkspace, isInitializingAuth } = useAuth();
  if (isInitializingAuth) {
    return <AuthLoadingScreen />;
  }
  if (!isEnteredWorkspace) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { isEnteredWorkspace, isInitializingAuth } = useAuth();
  if (isInitializingAuth) {
    return <AuthLoadingScreen />;
  }
  if (isEnteredWorkspace) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

/**
 * Route racine "/" :
 * - Session authentifiée ou aperçu actif -> Espace SMARTOFFICE (AppShell + Dashboard)
 * - PWA installée non connectée -> Splash Screen de démarrage (une fois par lancement) puis /login
 * - Navigateur web non connecté -> Site vitrine public SMARTOFFICE (et bouton "Commencer" -> Splash -> /login)
 */
function RootEntryGate({
  onTriggerSplashToLogin,
}: {
  onTriggerSplashToLogin: () => void;
}) {
  const { isEnteredWorkspace, isInitializingAuth } = useAuth();
  const { isInstalledPwa } = useInstallMode();

  if (isInitializingAuth) {
    return <AuthLoadingScreen />;
  }

  if (isEnteredWorkspace) {
    return <AppShell />;
  }

  if (isInstalledPwa) {
    return <Navigate to="/login" replace />;
  }

  return <PublicHomePage onStartLaunch={onTriggerSplashToLogin} />;
}

function AppRoutes() {
  const navigate = useNavigate();
  const { isInstalledPwa } = useInstallMode();
  const { isInitializingAuth } = useAuth();

  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const isStandalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!isStandalone) return false;
    const alreadyShown =
      window.sessionStorage.getItem(PWA_SPLASH_SHOWN_KEY) === '1';
    return !alreadyShown;
  });

  const [splashTargetAfter, setSplashTargetAfter] = useState<'/login' | null>(
    null
  );

  const handleTriggerSplashToLogin = useCallback(() => {
    setSplashTargetAfter('/login');
    setShowSplash(true);
  }, []);

  const handleSplashComplete = useCallback(() => {
    if (typeof window !== 'undefined' && isInstalledPwa) {
      window.sessionStorage.setItem(PWA_SPLASH_SHOWN_KEY, '1');
    }
    setShowSplash(false);
    if (splashTargetAfter) {
      const target = splashTargetAfter;
      setSplashTargetAfter(null);
      navigate(target);
    }
  }, [isInstalledPwa, navigate, splashTargetAfter]);

  return (
    <>
      {showSplash && !isInitializingAuth && (
        <LaunchSplashScreen onComplete={handleSplashComplete} />
      )}
      <LanguageFirstRunModal />

      <Routes>
        <Route
          path="/welcome"
          element={<PublicHomePage onStartLaunch={handleTriggerSplashToLogin} />}
        />
        <Route
          path="/login"
          element={
            <PublicOnlyRoute>
              <LoginPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register"
          element={
            <PublicOnlyRoute>
              <RegisterPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register/account"
          element={
            <PublicOnlyRoute>
              <RegisterAccountPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register/organization"
          element={
            <PublicOnlyRoute>
              <RegisterOrganizationPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/register/join"
          element={
            <PublicOnlyRoute>
              <JoinOrganizationPage />
            </PublicOnlyRoute>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <PublicOnlyRoute>
              <ForgotPasswordPage />
            </PublicOnlyRoute>
          }
        />

        <Route
          path="/"
          element={<RootEntryGate onTriggerSplashToLogin={handleTriggerSplashToLogin} />}
        >
          <Route index element={<DashboardPage />} />
          <Route path="people" element={<PeoplePage />} />
          <Route path="work" element={<WorkPage />} />
          <Route path="flow" element={<FlowPage />} />
          <Route path="drive" element={<DrivePage />} />
          <Route path="connect" element={<ConnectPage />} />
          <Route path="tools" element={<ToolsCatalogPage />} />
          <Route path="tools/meet" element={<SmartMeetPage />} />
          <Route path="tools/mail" element={<SmartMailPage />} />
          <Route path="tools/calendar" element={<SmartCalendarPage />} />
          <Route path="insight" element={<InsightPage />} />
          <Route path="ai" element={<AiPage />} />
          <Route path="guard" element={<GuardPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="lia" element={<LiaPage />} />
        </Route>

        {/* Routes protégées explicites si accès direct hors imbrication "/" */}
        <Route
          path="/tools/*"
          element={
            <ProtectedRoute>
              <Navigate to="/tools" replace />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <NotificationProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </NotificationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
